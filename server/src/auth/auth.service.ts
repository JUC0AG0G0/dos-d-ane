import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '../generated/prisma/client.js';
import { CONSENT_VERSION, consentRequired } from '../consent/consent.js';
import { DeviceType, Role } from '../entities/index.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthContext, SessionKind } from './auth.guard.js';
import type { LoginDeviceType } from './dto/device-input.dto.js';
import { hashDeviceKey, sameKeyHash } from './device-key.js';
import type { DeviceLoginDto } from './dto/device-login.dto.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';
import type {
  LoginResponseDto,
  SessionDto,
  UserDto,
} from './dto/auth-responses.dto.js';
import type { ClientInfo } from './client-info.js';
import { hashPassword, verifyPassword } from './password.js';

/**
 * Contenu du JWT : l'utilisateur et la session qu'il représente. Le JWT n'a
 * pas d'expiration propre : c'est la session en base qui expire, et chaque
 * requête la prolonge (expiration glissante).
 */
interface JwtPayload {
  sub: string;
  sid: string;
}

/**
 * La session n'est prolongée (lastUsedAt et expiresAt) qu'au-delà de ce
 * délai depuis la dernière prolongation, pour ne pas écrire en base à
 * chaque requête. L'expiration est donc juste à une minute près.
 */
const RENEW_PRECISION_MS = 60 * 1000;

const userSelect = {
  id: true,
  email: true,
  displayName: true,
  role: true,
  createdAt: true,
  consentedAt: true,
  consentVersion: true,
} satisfies Prisma.UserSelect;

type UserRow = Prisma.UserGetPayload<{ select: typeof userSelect }>;

const toUser = ({
  consentedAt,
  consentVersion,
  ...user
}: UserRow): UserDto => ({
  ...user,
  consentRequired: consentRequired({ consentedAt, consentVersion }),
});

@Injectable()
export class AuthService {
  /** Hash calculé une fois, comparé quand l'email est inconnu (voir login). */
  private readonly dummyHash = hashPassword('dummy-password');

  /** Durée d'inactivité après laquelle une session expire. */
  private readonly sessionTtlMs: number;

  private readonly production: boolean;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    config: ConfigService,
  ) {
    this.sessionTtlMs =
      config.getOrThrow<number>('SESSION_TTL_MINUTES') * 60 * 1000;
    this.production = config.get<string>('APP_ENV') === 'production';
  }

  /**
   * Crée le compte, avec le rôle user. Hors production, le tout premier
   * compte est admin (en production, l'admin vient de ADMIN_EMAIL et
   * ADMIN_PASSWORD, voir AdminAccount). Ne connecte pas : le client appelle
   * ensuite login.
   */
  async register(dto: RegisterDto): Promise<UserDto> {
    const email = normalizeEmail(dto.email);
    const displayName = dto.displayName.trim();
    await this.assertAvailable(email, displayName);
    try {
      const user = await this.prisma.user.create({
        data: {
          email,
          displayName,
          passwordHash: await hashPassword(dto.password),
          role: (await this.isFirstDevUser()) ? Role.admin : Role.user,
          consentedAt: new Date(),
          consentVersion: CONSENT_VERSION,
        },
        select: userSelect,
      });
      return toUser(user);
    } catch (error) {
      // Inscription simultanée avec le même email ou nom : l'index unique
      // de la base tranche.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        await this.assertAvailable(email, displayName);
      }
      throw error;
    }
  }

  private async isFirstDevUser() {
    return !this.production && (await this.prisma.user.count()) === 0;
  }

  /** Refuse un email ou un nom affiché déjà pris (casse ignorée pour le nom). */
  private async assertAvailable(email: string, displayName: string) {
    const taken = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email },
          { displayName: { equals: displayName, mode: 'insensitive' } },
        ],
      },
      select: { email: true },
    });
    if (taken) {
      throw new ConflictException(
        taken.email === email
          ? 'Un compte existe déjà avec cet email'
          : 'Ce nom affiché est déjà pris',
      );
    }
  }

  async login(dto: LoginDto, client: ClientInfo): Promise<LoginResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { email: normalizeEmail(dto.email) },
      select: { ...userSelect, passwordHash: true },
    });
    const valid = await verifyPassword(
      dto.password,
      user?.passwordHash ?? (await this.dummyHash),
    );
    if (!user || !valid) {
      throw new UnauthorizedException('Email ou mot de passe incorrect');
    }
    const { passwordHash: _, ...publicUser } = user;
    return this.openSession(toUser(publicUser), dto.device, client);
  }

  /**
   * Connexion d'un Raspberry Pi par sa clé (à la place d'un mot de passe) :
   * ouvre la même session qu'un login, sur cet appareil. Même erreur si
   * l'appareil n'existe pas, n'a pas de clé ou si la clé est fausse.
   */
  async deviceLogin(
    dto: DeviceLoginDto,
    client: ClientInfo,
  ): Promise<LoginResponseDto> {
    const device = await this.prisma.device.findUnique({
      where: { id: dto.deviceId },
      select: { type: true, keyHash: true, user: { select: userSelect } },
    });
    const keyHash = hashDeviceKey(dto.key);
    if (
      !device?.keyHash ||
      device.type !== DeviceType.Raspberry ||
      !sameKeyHash(keyHash, device.keyHash)
    ) {
      throw new UnauthorizedException('Appareil ou clé invalide');
    }
    return this.openSession(
      toUser(device.user),
      { id: dto.deviceId, type: DeviceType.Raspberry },
      client,
      'device',
    );
  }

  /**
   * Vérifie la signature du JWT, puis que sa session est toujours active :
   * une session révoquée invalide son JWT immédiatement. Prolonge la session
   * (expiresAt = maintenant + SESSION_TTL_MINUTES). Renvoie null si le token
   * n'est pas valable.
   */
  async authenticate(token: string): Promise<AuthContext | null> {
    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token);
    } catch {
      return null;
    }
    const session = await this.prisma.authSession.findFirst({
      where: { id: payload.sid, userId: payload.sub },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        revokedAt: true,
        lastUsedAt: true,
        kind: true,
        user: {
          select: { role: true, consentedAt: true, consentVersion: true },
        },
      },
    });
    const now = new Date();
    if (!session || session.revokedAt || session.expiresAt <= now) {
      return null;
    }
    let expiresAt = session.expiresAt;
    if (now.getTime() - session.lastUsedAt.getTime() > RENEW_PRECISION_MS) {
      expiresAt = new Date(now.getTime() + this.sessionTtlMs);
      await this.prisma.authSession.update({
        where: { id: session.id },
        data: { lastUsedAt: now, expiresAt },
      });
    }
    return {
      userId: session.userId,
      role: session.user.role,
      sessionId: session.id,
      expiresAt,
      kind: session.kind as SessionKind,
      consentRequired: consentRequired(session.user),
    };
  }

  /**
   * Prolonge une session encore active, comme le fait une requête
   * (authenticate) : utilisé quand un Raspberry Pi répond au ping de sa
   * WebSocket, sinon un Pi qui attend une session expirerait au bout de
   * SESSION_TTL_MINUTES alors qu'il est connecté. Au plus une écriture par
   * minute.
   */
  async extendSession(sessionId: string): Promise<void> {
    const now = new Date();
    await this.prisma.authSession.updateMany({
      where: {
        id: sessionId,
        revokedAt: null,
        expiresAt: { gt: now },
        lastUsedAt: { lt: new Date(now.getTime() - RENEW_PRECISION_MS) },
      },
      data: {
        lastUsedAt: now,
        expiresAt: new Date(now.getTime() + this.sessionTtlMs),
      },
    });
  }

  /** Appareil sur lequel la session a été ouverte (au login). */
  async sessionDevice(
    sessionId: string,
  ): Promise<{ id: string; type: string }> {
    const { device } = await this.prisma.authSession.findUniqueOrThrow({
      where: { id: sessionId },
      select: { device: { select: { id: true, type: true } } },
    });
    return device;
  }

  async me(auth: AuthContext): Promise<UserDto> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: auth.userId },
      select: userSelect,
    });
    return toUser(user);
  }

  /** Sessions de l'utilisateur, actives et passées, les plus récentes d'abord. */
  async listSessions(auth: AuthContext): Promise<SessionDto[]> {
    const sessions = await this.prisma.authSession.findMany({
      where: { userId: auth.userId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        createdAt: true,
        lastUsedAt: true,
        expiresAt: true,
        revokedAt: true,
        ipAddress: true,
        device: { select: { id: true, name: true, type: true, model: true } },
      },
    });
    const now = new Date();
    return sessions.map((s) => ({
      ...s,
      active: !s.revokedAt && s.expiresAt > now,
      current: s.id === auth.sessionId,
    }));
  }

  /** Déconnecte une session de l'utilisateur (la sienne ou un autre appareil). */
  async revokeSession(auth: AuthContext, sessionId: string): Promise<void> {
    const session = await this.prisma.authSession.findFirst({
      where: { id: sessionId, userId: auth.userId },
      select: { id: true },
    });
    if (!session) {
      throw new NotFoundException('Session introuvable');
    }
    await this.prisma.authSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /**
   * Déconnecte toutes les autres sessions actives de l'utilisateur ouvertes
   * par mot de passe. Pas celles des Raspberry Pi : un Pi refait un login seul
   * avec sa clé ; on le coupe en révoquant sa clé (DevicesService.revokeKey).
   */
  async revokeOtherSessions(auth: AuthContext): Promise<number> {
    const { count } = await this.prisma.authSession.updateMany({
      where: {
        userId: auth.userId,
        id: { not: auth.sessionId },
        kind: 'user',
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { revokedAt: new Date() },
    });
    return count;
  }

  /**
   * Ouvre une session sur l'appareil indiqué (réutilisé s'il appartient à
   * l'utilisateur, créé sinon à partir du User-Agent). Les sessions encore
   * ouvertes sur cet appareil sont fermées : une seule session active par
   * appareil.
   */
  private async openSession(
    user: UserDto,
    deviceInput: SessionDeviceInput = {},
    client: ClientInfo,
    kind: SessionKind = 'user',
  ): Promise<LoginResponseDto> {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.sessionTtlMs);

    const session = await this.prisma.$transaction(async (tx) => {
      const device = await findOrCreateDevice(tx, user.id, deviceInput, client);
      await tx.authSession.updateMany({
        where: { deviceId: device.id, revokedAt: null, expiresAt: { gt: now } },
        data: { revokedAt: now },
      });
      return tx.authSession.create({
        data: {
          userId: user.id,
          deviceId: device.id,
          expiresAt,
          ipAddress: client.ipAddress,
          userAgent: client.userAgent,
          kind,
        },
        select: { id: true, deviceId: true },
      });
    });

    const payload: JwtPayload = { sub: user.id, sid: session.id };
    return {
      accessToken: await this.jwt.signAsync(payload),
      expiresAt,
      sessionId: session.id,
      deviceId: session.deviceId,
      user,
    };
  }
}

/**
 * Appareil d'une session : celui du login par mot de passe (jamais un
 * Raspberry Pi, refusé par DeviceInputDto) ou le Pi de device-login.
 */
type SessionDeviceInput = { id?: string; type?: LoginDeviceType };

const defaultDeviceNames: Record<LoginDeviceType, string> = {
  [DeviceType.Web]: 'Navigateur',
  [DeviceType.Mobile]: 'Téléphone',
  [DeviceType.Desktop]: 'Application desktop',
  [DeviceType.Raspberry]: 'Raspberry Pi',
};

async function findOrCreateDevice(
  tx: Prisma.TransactionClient,
  userId: string,
  input: SessionDeviceInput,
  client: ClientInfo,
) {
  const type = input.type ?? DeviceType.Web;
  if (input.id) {
    const existing = await tx.device.findFirst({
      where: { id: input.id, userId, type },
      select: { id: true },
    });
    if (existing) return existing;
  }
  const capture = type !== DeviceType.Web;
  return tx.device.create({
    data: {
      userId,
      type,
      name: client.deviceName ?? defaultDeviceNames[type],
      model: client.deviceModel,
      // Mobile, desktop et Raspberry peuvent capturer ; un navigateur jamais.
      captureEligible: capture,
    },
    select: { id: true },
  });
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}
