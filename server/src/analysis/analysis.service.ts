import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  concat,
  interval,
  map,
  merge,
  type Observable,
  of,
  takeWhile,
} from 'rxjs';
import type { AuthContext } from '../auth/auth.guard.js';
import {
  type BodySide,
  DeviceType,
  type RecordingLabel,
  SessionKind,
} from '../entities/index.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { attached } from './attached.js';
import { PI_PROVENANCE, userCaptureProvenance } from './capture-provenance.js';
import { DeviceConnections } from './device-connections.js';
import { isFinal, type LiveMessage, LiveStates } from './live-states.js';
import type {
  CreateCaptureDto,
  SessionStatusFilter,
  StartAnalysisSessionDto,
} from './dto/analysis-inputs.dto.js';
import {
  AnalysisSessionStatus,
  type AnalysisSessionDetailDto,
  type AnalysisSessionSummaryDto,
  type AnalysisStatsDto,
  type CaptureDto,
  type CapturePageDto,
  type SessionTimelineDto,
} from './dto/analysis-responses.dto.js';

/** Un message au moins toutes les 30 s : nginx coupe une réponse muette au bout de 60 s. */
const LIVE_HEARTBEAT_MS = 30_000;

const captureSelect = {
  id: true,
  capturedAt: true,
  imageWidth: true,
  imageHeight: true,
  deviceSession: { select: { analysisSessionId: true, deviceId: true } },
  keypoints: {
    select: { bodyPart: true, x: true, y: true, confidence: true },
    orderBy: { bodyPart: 'asc' },
  },
} as const;

type CaptureRow = {
  id: string;
  capturedAt: Date;
  imageWidth: number;
  imageHeight: number;
  deviceSession: { analysisSessionId: string; deviceId: string | null };
  keypoints: CaptureDto['keypoints'];
};

type PauseDates = { startedAt: Date; endedAt: Date | null };
type SessionDates = {
  startedAt: Date | null;
  endedAt: Date | null;
  /** Au moins la pause ouverte, s'il y en a une. */
  pauses: PauseDates[];
};

const toCapture = ({ deviceSession, ...capture }: CaptureRow): CaptureDto => ({
  id: capture.id,
  analysisSessionId: deviceSession.analysisSessionId,
  deviceId: attached(deviceSession.deviceId),
  capturedAt: capture.capturedAt,
  imageWidth: capture.imageWidth,
  imageHeight: capture.imageHeight,
  keypoints: capture.keypoints,
});

const statusOf = ({ startedAt, endedAt, pauses }: SessionDates) =>
  !startedAt
    ? AnalysisSessionStatus.Setup
    : endedAt
      ? AnalysisSessionStatus.Ended
      : pauses.some((p) => !p.endedAt)
        ? AnalysisSessionStatus.Paused
        : AnalysisSessionStatus.Running;

/**
 * Durée active (fin ou maintenant, moins le début, moins les pauses), temps
 * de pause et début de la pause en cours. pauses doit contenir toutes les
 * pauses de la session.
 */
const timing = ({ startedAt, endedAt, pauses }: SessionDates) => {
  const end = (endedAt ?? new Date()).getTime();
  const pausedMs = pauses.reduce(
    (sum, p) =>
      sum +
      Math.max(
        0,
        Math.min(p.endedAt?.getTime() ?? end, end) - p.startedAt.getTime(),
      ),
    0,
  );
  return {
    durationSeconds: startedAt
      ? Math.max(0, Math.round((end - startedAt.getTime() - pausedMs) / 1000))
      : null,
    pausedSeconds: Math.round(pausedMs / 1000),
    pausedSince: pauses.find((p) => !p.endedAt)?.startedAt ?? null,
  };
};

const pauseSelect = {
  select: { startedAt: true, endedAt: true },
  orderBy: { startedAt: 'asc' },
} as const;

const sessionSelect = {
  id: true,
  kind: true,
  createdAt: true,
  startedAt: true,
  endedAt: true,
  pauses: pauseSelect,
  deviceSessions: {
    select: {
      startedAt: true,
      endedAt: true,
      device: { select: { id: true, name: true, type: true } },
      _count: { select: { captures: true, postureEvents: true } },
      captures: {
        select: { id: true, capturedAt: true },
        orderBy: [{ capturedAt: 'desc' }, { id: 'desc' }],
        take: 1,
      },
      // Pour le score : une ligne toutes les 5 min par Pi, peu de données.
      postureSummaries: {
        select: {
          score: true,
          secondsGreen: true,
          secondsOrange: true,
          secondsRed: true,
        },
      },
    },
    orderBy: { startedAt: 'asc' },
  },
} satisfies Prisma.AnalysisSessionSelect;

type SessionRow = Prisma.AnalysisSessionGetPayload<{
  select: typeof sessionSelect;
}>;

/** Capture la plus récente de la session, tous appareils confondus. */
const lastCaptureOf = (session: SessionRow) =>
  session.deviceSessions
    .flatMap((ds) =>
      ds.captures.map((c) => ({ ...c, deviceId: attached(ds.device).id })),
    )
    .reduce<{ id: string; deviceId: string; capturedAt: Date } | null>(
      (last, c) => (!last || c.capturedAt > last.capturedAt ? c : last),
      null,
    );

/**
 * Score de résumés : le score d'un résumé est le temps en bonne posture sur
 * son temps suivi (vert, orange, rouge), d'où une moyenne pondérée par ce
 * temps. Même calcul que le bilan du site (postureTotals) ; null sans temps suivi.
 */
const scoreOf = (
  summaries: {
    score: number | null;
    secondsGreen: number;
    secondsOrange: number;
    secondsRed: number;
  }[],
): number | null => {
  let good = 0;
  let tracked = 0;
  for (const s of summaries) {
    const seconds = s.secondsGreen + s.secondsOrange + s.secondsRed;
    if (s.score !== null && seconds > 0) {
      good += (s.score / 100) * seconds;
      tracked += seconds;
    }
  }
  return tracked ? Math.round((100 * good) / tracked) : null;
};

const toSummary = (session: SessionRow): AnalysisSessionSummaryDto => ({
  id: session.id,
  kind: session.kind,
  status: statusOf(session),
  createdAt: session.createdAt,
  startedAt: session.startedAt,
  endedAt: session.endedAt,
  ...timing(session),
  captureCount: session.deviceSessions.reduce(
    (sum, ds) => sum + ds._count.captures,
    0,
  ),
  alertCount: session.deviceSessions.reduce(
    (sum, ds) => sum + ds._count.postureEvents,
    0,
  ),
  score: scoreOf(session.deviceSessions.flatMap((ds) => ds.postureSummaries)),
  deviceCount: session.deviceSessions.length,
  lastCaptureAt: lastCaptureOf(session)?.capturedAt ?? null,
  devices: session.deviceSessions.map((ds) => ({
    ...attached(ds.device),
    captureCount: ds._count.captures,
    alertCount: ds._count.postureEvents,
    leftAt: ds.endedAt,
  })),
});

/** Filtre Prisma de la liste des sessions par état. */
const statusWhere: Record<
  SessionStatusFilter,
  Prisma.AnalysisSessionWhereInput
> = {
  setup: { startedAt: null },
  running: {
    startedAt: { not: null },
    endedAt: null,
    pauses: { none: { endedAt: null } },
  },
  paused: {
    startedAt: { not: null },
    endedAt: null,
    pauses: { some: { endedAt: null } },
  },
  ended: { endedAt: { not: null } },
  open: { endedAt: null },
};

/** Au-delà, la frise serait illisible et la requête inutilement lourde. */
const MAX_TIMELINE_BUCKETS = 2000;

const conflictFor = (status: AnalysisSessionStatus) =>
  new ConflictException(
    {
      setup: 'Session pas encore lancée',
      running: 'Session en cours',
      paused: 'Session en pause',
      ended: 'Session terminée',
    }[status],
  );

const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';

/** Étiquettes et étapes : réservées aux captures d'un Pi en enregistrement. */
const assertNoRecordingFields = (dto: CreateCaptureDto) => {
  if (
    dto.clientId !== undefined ||
    dto.label !== undefined ||
    dto.side !== undefined ||
    dto.step !== undefined
  ) {
    throw new BadRequestException(
      'clientId, label, side et step sont réservés aux enregistrements d’un Raspberry Pi',
    );
  }
};

/**
 * Lancée et pas terminée : en cours ou en pause. Pour le Pi, une session en
 * pause reste sa session (le serveur refuse ses captures pendant la pause).
 */
const isLaunched = (status: AnalysisSessionStatus) =>
  status === AnalysisSessionStatus.Running ||
  status === AnalysisSessionStatus.Paused;

/** Lancée et pas terminée : l'appareil y capture, même pendant une pause. */
const launchedWhere = {
  startedAt: { not: null },
  endedAt: null,
} satisfies Prisma.AnalysisSessionWhereInput;

const deviceBusy = () =>
  new ConflictException('Appareil déjà en capture dans une autre session');

/** Clé révoquée ou pas encore relevée : le Pi ne peut pas se connecter. */
const piWithoutKey = () =>
  new ConflictException(
    'Raspberry Pi sans clé : ajoutez-le de nouveau avec le code de son étiquette',
  );

const piOffline = () =>
  new ConflictException(
    'Raspberry Pi hors ligne : allumez-le ou vérifiez son réseau',
  );

@Injectable()
export class AnalysisService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly connections: DeviceConnections,
    private readonly liveStates: LiveStates,
  ) {}

  async create(
    auth: AuthContext,
    dto: StartAnalysisSessionDto,
  ): Promise<AnalysisSessionDetailDto> {
    if (dto.kind === SessionKind.recording) {
      return this.createRecording(auth, dto);
    }
    const devices: { deviceId: string; deviceType: string }[] = [];
    if (dto.deviceIds) {
      for (const deviceId of dto.deviceIds) {
        const device = await this.captureDevice(auth.userId, deviceId);
        this.assertOnline(deviceId, device.type);
        devices.push({ deviceId, deviceType: device.type });
      }
    } else {
      // Par défaut, l'appareil qui fait la requête, s'il peut capturer.
      const deviceId = await this.requestDeviceId(auth);
      const device = await this.prisma.device.findUniqueOrThrow({
        where: { id: deviceId },
        select: { captureEligible: true, type: true },
      });
      if (device.captureEligible) {
        devices.push({ deviceId, deviceType: device.type });
      }
    }
    const now = new Date();
    const session = await this.prisma.analysisSession.create({
      data: {
        userId: auth.userId,
        deviceSessions: {
          create: devices.map((d) => ({ ...d, startedAt: now })),
        },
      },
      select: { id: true },
    });
    return this.detail(auth.userId, session.id);
  }

  /**
   * Session d'enregistrement (edge/docs/liaison-serveur.md §9) : un seul
   * Raspberry Pi, l'accord du volontaire, et le pseudonyme du compte, donné à
   * son premier enregistrement et recopié sur la session.
   */
  private async createRecording(
    auth: AuthContext,
    dto: StartAnalysisSessionDto,
  ): Promise<AnalysisSessionDetailDto> {
    if (dto.recordingConsent !== true) {
      throw new BadRequestException(
        'Un enregistrement demande l’accord du volontaire',
      );
    }
    if (dto.deviceIds?.length !== 1) {
      throw new BadRequestException(
        'Un enregistrement se fait avec un seul Raspberry Pi',
      );
    }
    const [deviceId] = dto.deviceIds;
    const device = await this.captureDevice(auth.userId, deviceId);
    if (device.type !== DeviceType.Raspberry) {
      throw new BadRequestException(
        'Un enregistrement se fait avec un seul Raspberry Pi',
      );
    }
    this.assertOnline(deviceId, device.type);
    const session = await this.prisma.$transaction(async (tx) => {
      // Ne touche que le compte sans pseudonyme : deux enregistrements lancés
      // en même temps ne lui en donnent pas deux.
      await tx.$executeRaw`
        UPDATE users
        SET pseudonym = 'P' || lpad(nextval('"pseudonymSeq"')::text, 2, '0')
        WHERE id = ${auth.userId}::uuid AND pseudonym IS NULL`;
      const { pseudonym } = await tx.user.findUniqueOrThrow({
        where: { id: auth.userId },
        select: { pseudonym: true },
      });
      const now = new Date();
      return tx.analysisSession.create({
        data: {
          userId: auth.userId,
          kind: SessionKind.recording,
          recordingConsentAt: now,
          pseudonym,
          deviceSessions: {
            create: { deviceId, deviceType: device.type, startedAt: now },
          },
        },
        select: { id: true },
      });
    });
    return this.detail(auth.userId, session.id);
  }

  /**
   * Sessions de l'utilisateur : préparations d'abord, puis de la plus
   * récemment lancée à la plus ancienne.
   */
  async list(
    userId: string,
    status?: SessionStatusFilter,
    limit?: number,
  ): Promise<AnalysisSessionSummaryDto[]> {
    const sessions = await this.prisma.analysisSession.findMany({
      where: { userId, ...(status && statusWhere[status]) },
      select: sessionSelect,
      orderBy: [
        { startedAt: { sort: 'desc', nulls: 'first' } },
        { createdAt: 'desc' },
      ],
      take: limit,
    });
    return sessions.map(toSummary);
  }

  async detail(userId: string, id: string): Promise<AnalysisSessionDetailDto> {
    const session = await this.prisma.analysisSession.findFirst({
      where: { id, userId },
      select: sessionSelect,
    });
    if (!session) {
      throw new NotFoundException('Session introuvable');
    }
    return {
      ...toSummary(session),
      devices: session.deviceSessions.map((ds) => ({
        ...attached(ds.device),
        joinedAt: ds.startedAt,
        leftAt: ds.endedAt,
        captureCount: ds._count.captures,
        alertCount: ds._count.postureEvents,
        lastCaptureAt: ds.captures[0]?.capturedAt ?? null,
      })),
      lastCapture: lastCaptureOf(session),
      pauses: session.pauses,
    };
  }

  /**
   * Chiffres de la semaine (du lundi 00:00, heure de Paris, à maintenant) et
   * nombre de sessions de la semaine précédente. Une session compte dans la
   * semaine où elle a été lancée ; les captures et les alertes selon leur
   * propre heure.
   */
  async stats(userId: string): Promise<AnalysisStatsDto> {
    const [week] = await this.prisma.$queryRaw<
      { thisWeek: Date; lastWeek: Date }[]
    >`
      SELECT date_trunc('week', now() AT TIME ZONE 'Europe/Paris')
               AT TIME ZONE 'Europe/Paris' AS "thisWeek",
             (date_trunc('week', now() AT TIME ZONE 'Europe/Paris') - interval '7 days')
               AT TIME ZONE 'Europe/Paris' AS "lastWeek"`;
    const [sessions, lastWeekSessions, captures, alerts] = await Promise.all([
      this.prisma.analysisSession.findMany({
        where: { userId, startedAt: { gte: week.thisWeek } },
        select: { startedAt: true, endedAt: true, pauses: pauseSelect },
      }),
      this.prisma.analysisSession.count({
        where: {
          userId,
          startedAt: { gte: week.lastWeek, lt: week.thisWeek },
        },
      }),
      this.prisma.capture.count({
        where: {
          capturedAt: { gte: week.thisWeek },
          deviceSession: { analysisSession: { userId } },
        },
      }),
      this.prisma.postureEvent.count({
        where: {
          startedAt: { gte: week.thisWeek },
          deviceSession: { analysisSession: { userId } },
        },
      }),
    ]);
    return {
      thisWeek: {
        sessions: sessions.length,
        durationSeconds: sessions.reduce(
          (sum, s) => sum + (timing(s).durationSeconds ?? 0),
          0,
        ),
        captures,
        alerts,
      },
      lastWeek: { sessions: lastWeekSessions },
    };
  }

  /** Captures de la session, de la plus ancienne à la plus récente, par pages. */
  /**
   * Flux en direct de la session (SSE) : statut, états du Pi, alertes, et
   * `ping` quand rien ne passe ; se ferme à l'arrêt ou à la suppression.
   */
  async live(userId: string, id: string): Promise<Observable<LiveMessage>> {
    const status = await this.sessionStatus(userId, id);
    const opening = of<LiveMessage>({ type: 'status', data: { status } });
    if (status === AnalysisSessionStatus.Ended) {
      return opening;
    }
    const ping: LiveMessage = { type: 'ping', data: '' };
    return concat(
      opening,
      merge(
        this.liveStates.watch(id),
        interval(LIVE_HEARTBEAT_MS).pipe(map(() => ping)),
      ),
    ).pipe(takeWhile((message) => !isFinal(message), true));
  }

  /** Annonce le nouveau statut à ceux qui suivent la session. */
  private announce(id: string, status: AnalysisSessionStatus | 'deleted') {
    this.liveStates.publish(id, { type: 'status', data: { status } });
  }

  async captures(
    userId: string,
    id: string,
    cursor: string | undefined,
    limit: number,
  ): Promise<CapturePageDto> {
    await this.sessionStatus(userId, id);
    const rows = await this.prisma.capture.findMany({
      where: { deviceSession: { analysisSessionId: id } },
      select: {
        id: true,
        capturedAt: true,
        deviceSession: { select: { deviceId: true } },
        _count: { select: { keypoints: true } },
      },
      orderBy: [{ capturedAt: 'asc' }, { id: 'asc' }],
      take: limit + 1,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
    });
    const items = rows.slice(0, limit).map((c) => ({
      id: c.id,
      deviceId: attached(c.deviceSession.deviceId),
      capturedAt: c.capturedAt,
      keypointCount: c._count.keypoints,
    }));
    return {
      items,
      nextCursor: rows.length > limit ? items[items.length - 1].id : null,
    };
  }

  /**
   * Nombre de captures par tranche de bucketMinutes, du début à la fin (ou
   * maintenant) de la session, tranches vides comprises, et pauses.
   */
  async timeline(
    userId: string,
    id: string,
    bucketMinutes: number,
  ): Promise<SessionTimelineDto> {
    const session = await this.prisma.analysisSession.findFirst({
      where: { id, userId },
      select: { startedAt: true, endedAt: true, pauses: pauseSelect },
    });
    if (!session) {
      throw new NotFoundException('Session introuvable');
    }
    if (!session.startedAt) {
      return { buckets: [], pauses: [] };
    }
    const start = session.startedAt;
    const end = session.endedAt ?? new Date();
    const buckets =
      (end.getTime() - start.getTime()) / (bucketMinutes * 60_000);
    if (buckets > MAX_TIMELINE_BUCKETS) {
      throw new BadRequestException(
        'Taille de tranche trop petite pour la durée de la session',
      );
    }
    const rows = await this.prisma.$queryRaw<{ start: Date; count: number }[]>`
      SELECT b.start, COUNT(c.id)::int AS count
      FROM generate_series(
             ${start}::timestamptz,
             ${end}::timestamptz,
             make_interval(mins => ${bucketMinutes}::int)
           ) AS b(start)
      LEFT JOIN "deviceSessions" ds ON ds."analysisSessionId" = ${id}::uuid
      LEFT JOIN captures c
        ON c."deviceSessionId" = ds.id
       AND c."capturedAt" >= b.start
       AND c."capturedAt" < b.start + make_interval(mins => ${bucketMinutes}::int)
      GROUP BY b.start
      ORDER BY b.start`;
    return { buckets: rows, pauses: session.pauses };
  }

  async start(userId: string, id: string): Promise<AnalysisSessionDetailDto> {
    const status = await this.sessionStatus(userId, id);
    if (status !== AnalysisSessionStatus.Setup) {
      throw new ConflictException('Session déjà lancée');
    }
    const deviceIds = await this.openDeviceIds(id);
    if (deviceIds.length === 0) {
      throw new ConflictException(
        'Ajoutez un appareil avant de lancer la session',
      );
    }
    // Clé révoquée depuis son ajout. Hors ligne, il est accepté : `ready`
    // lui donne la session à son retour.
    const withoutKey = await this.prisma.device.count({
      where: {
        id: { in: deviceIds },
        type: DeviceType.Raspberry,
        keyHash: null,
      },
    });
    if (withoutKey > 0) {
      throw piWithoutKey();
    }
    const { kind } = await this.prisma.$transaction(async (tx) => {
      await this.assertFree(tx, id, deviceIds);
      return tx.analysisSession.update({
        where: { id },
        data: { startedAt: new Date() },
        select: { kind: true },
      });
    });
    this.notify(deviceIds, 'session:start', id, kind);
    this.announce(id, AnalysisSessionStatus.Running);
    return this.detail(userId, id);
  }

  /** Met en pause une session en cours : les captures sont refusées. */
  async pause(userId: string, id: string): Promise<AnalysisSessionDetailDto> {
    const status = await this.sessionStatus(userId, id);
    if (status !== AnalysisSessionStatus.Running) {
      throw status === AnalysisSessionStatus.Paused
        ? new ConflictException('Session déjà en pause')
        : conflictFor(status);
    }
    await this.assertNotRecording(
      id,
      'Un enregistrement ne se met pas en pause : arrêtez-le et recommencez',
    );
    try {
      await this.prisma.analysisSessionPause.create({
        data: { analysisSessionId: id, startedAt: new Date() },
      });
    } catch (error) {
      throw isUniqueViolation(error)
        ? new ConflictException('Session déjà en pause')
        : error;
    }
    // Le Pi termine son analyse et éteint sa webcam ; il reprendra au resume.
    this.notify(await this.openDeviceIds(id), 'session:stop', id);
    this.liveStates.clear(id);
    this.announce(id, AnalysisSessionStatus.Paused);
    return this.detail(userId, id);
  }

  /** Reprend une session en pause. */
  async resume(userId: string, id: string): Promise<AnalysisSessionDetailDto> {
    const status = await this.sessionStatus(userId, id);
    if (status !== AnalysisSessionStatus.Paused) {
      throw new ConflictException('Session pas en pause');
    }
    await this.prisma.analysisSessionPause.updateMany({
      where: { analysisSessionId: id, endedAt: null },
      data: { endedAt: new Date() },
    });
    // Un enregistrement ne se met jamais en pause : session normale.
    this.notify(
      await this.openDeviceIds(id),
      'session:start',
      id,
      SessionKind.normal,
    );
    this.announce(id, AnalysisSessionStatus.Running);
    return this.detail(userId, id);
  }

  /** Arrête une session en cours ou en pause (la pause est fermée). */
  async stop(userId: string, id: string): Promise<AnalysisSessionDetailDto> {
    const status = await this.sessionStatus(userId, id);
    if (
      status !== AnalysisSessionStatus.Running &&
      status !== AnalysisSessionStatus.Paused
    ) {
      throw new ConflictException(
        status === AnalysisSessionStatus.Setup
          ? 'Session pas encore lancée'
          : 'Session déjà terminée',
      );
    }
    await this.finish(id);
    return this.detail(userId, id);
  }

  /**
   * Fin du programme d'enregistrement annoncée par le Pi (`recording:end`) :
   * la session s'arrête comme avec stop. Seulement l'enregistrement en cours
   * de cet appareil ; sinon false (déjà arrêté par la personne, par exemple).
   */
  async endRecording(deviceId: string, sessionId: string): Promise<boolean> {
    const running = await this.runningSession(deviceId);
    if (running?.id !== sessionId || running.kind !== SessionKind.recording) {
      return false;
    }
    await this.finish(sessionId);
    return true;
  }

  /**
   * Termine une session en cours ou en pause et prévient Pi et écrans. Une
   * seule fois, même si la personne et le Pi l'arrêtent en même temps.
   */
  private async finish(id: string): Promise<void> {
    const deviceIds = await this.openDeviceIds(id);
    const endedAt = new Date();
    const ended = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.analysisSession.updateMany({
        where: { id, endedAt: null },
        data: { endedAt },
      });
      if (count === 0) {
        return false;
      }
      await tx.deviceSession.updateMany({
        where: { analysisSessionId: id, endedAt: null },
        data: { endedAt },
      });
      await tx.analysisSessionPause.updateMany({
        where: { analysisSessionId: id, endedAt: null },
        data: { endedAt },
      });
      return true;
    });
    if (!ended) {
      return;
    }
    this.notify(deviceIds, 'session:stop', id);
    this.liveStates.clear(id);
    this.announce(id, AnalysisSessionStatus.Ended);
  }

  async remove(userId: string, id: string): Promise<void> {
    const status = await this.sessionStatus(userId, id);
    const deviceIds = isLaunched(status) ? await this.openDeviceIds(id) : [];
    const { count } = await this.prisma.analysisSession.deleteMany({
      where: { id, userId },
    });
    if (count === 0) {
      throw new NotFoundException('Session introuvable');
    }
    this.notify(deviceIds, 'session:stop', id);
    this.liveStates.clear(id);
    this.announce(id, 'deleted');
  }

  /**
   * Session en cours (lancée, ni en pause ni terminée) à laquelle participe
   * l'appareil, avec son type, ou null : envoyée au Pi à chaque connexion
   * (`ready`), pour qu'il rattrape un start, un stop ou une pause manqués.
   */
  async runningSession(
    deviceId: string,
  ): Promise<{ id: string; kind: SessionKind } | null> {
    const deviceSession = await this.prisma.deviceSession.findFirst({
      where: {
        deviceId,
        endedAt: null,
        analysisSession: {
          startedAt: { not: null },
          endedAt: null,
          pauses: { none: { endedAt: null } },
        },
      },
      select: { analysisSession: { select: { id: true, kind: true } } },
    });
    return deviceSession?.analysisSession ?? null;
  }

  async addDevice(
    userId: string,
    id: string,
    deviceId: string,
  ): Promise<AnalysisSessionDetailDto> {
    const status = await this.openSession(userId, id);
    await this.assertNotRecording(
      id,
      'Un enregistrement se fait avec un seul Raspberry Pi',
    );
    const device = await this.captureDevice(userId, deviceId);
    this.assertOnline(deviceId, device.type);
    const existing = await this.prisma.deviceSession.findUnique({
      where: {
        analysisSessionId_deviceId: { analysisSessionId: id, deviceId },
      },
      select: { id: true, endedAt: true },
    });
    if (existing && !existing.endedAt) {
      throw new ConflictException('Appareil déjà dans la session');
    }
    try {
      await this.prisma.$transaction(async (tx) => {
        if (isLaunched(status)) {
          await this.assertFree(tx, id, [deviceId]);
        }
        if (existing) {
          await tx.deviceSession.update({
            where: { id: existing.id },
            data: { endedAt: null },
          });
        } else {
          await tx.deviceSession.create({
            data: {
              analysisSessionId: id,
              deviceId,
              deviceType: device.type,
              startedAt: new Date(),
            },
          });
        }
      });
    } catch (error) {
      throw isUniqueViolation(error)
        ? new ConflictException('Appareil déjà dans la session')
        : error;
    }
    if (isLaunched(status)) {
      this.notify([deviceId], 'session:start', id, SessionKind.normal);
    }
    return this.detail(userId, id);
  }

  async removeDevice(
    userId: string,
    id: string,
    deviceId: string,
  ): Promise<AnalysisSessionDetailDto> {
    const status = await this.openSession(userId, id);
    const where = { analysisSessionId: id, deviceId, endedAt: null };
    const { count } =
      status === AnalysisSessionStatus.Setup
        ? await this.prisma.deviceSession.deleteMany({ where })
        : await this.prisma.deviceSession.updateMany({
            where,
            data: { endedAt: new Date() },
          });
    if (count === 0) {
      throw new NotFoundException('Appareil absent de la session');
    }
    if (isLaunched(status)) {
      this.notify([deviceId], 'session:stop', id);
    }
    return this.detail(userId, id);
  }

  async addCapture(
    auth: AuthContext,
    sessionId: string,
    dto: CreateCaptureDto,
  ): Promise<CaptureDto> {
    if (auth.kind === 'device') {
      return this.addRecordingCapture(auth, sessionId, dto);
    }
    assertNoRecordingFields(dto);
    const status = await this.sessionStatus(auth.userId, sessionId);
    if (status !== AnalysisSessionStatus.Running) {
      throw conflictFor(status);
    }
    const data = this.captureData(dto);
    // Refusée aussi si elle a été prise pendant une pause déjà terminée.
    const inPause = await this.prisma.analysisSessionPause.count({
      where: {
        analysisSessionId: sessionId,
        startedAt: { lte: data.capturedAt },
        OR: [{ endedAt: null }, { endedAt: { gt: data.capturedAt } }],
      },
    });
    if (inPause > 0) {
      throw conflictFor(AnalysisSessionStatus.Paused);
    }
    const deviceId = dto.deviceId ?? (await this.requestDeviceId(auth));
    const deviceSession = await this.prisma.deviceSession.findFirst({
      where: { analysisSessionId: sessionId, deviceId, endedAt: null },
      select: { id: true, deviceType: true },
    });
    if (!deviceSession) {
      throw new ConflictException(
        'Appareil absent de la session : ajoutez-le avant d’envoyer des captures',
      );
    }
    const capture = await this.prisma.capture.create({
      data: {
        deviceSessionId: deviceSession.id,
        ...data,
        ...userCaptureProvenance(deviceSession.deviceType, dto.model),
      },
      select: captureSelect,
    });
    return toCapture(capture);
  }

  /**
   * Capture étiquetée envoyée par un Raspberry Pi (edge/docs/liaison-serveur.md
   * §9) : seulement dans un enregistrement, sinon 403. Acceptée aussi après la
   * fin (la file d'envoi du Pi peut avoir du retard). Même clientId : la
   * capture déjà reçue est renvoyée, sans doublon. L'étape est créée à sa
   * première capture.
   */
  private async addRecordingCapture(
    auth: AuthContext,
    sessionId: string,
    dto: CreateCaptureDto,
  ): Promise<CaptureDto> {
    const { clientId, label, step } = dto;
    if (dto.model) {
      throw new BadRequestException(
        'model est réservé au téléphone : celui du Pi est connu du serveur',
      );
    }
    if (!clientId || !label || !step || !dto.capturedAt) {
      throw new BadRequestException(
        'Capture d’enregistrement incomplète : clientId, capturedAt, label et step sont obligatoires',
      );
    }
    const session = await this.prisma.analysisSession.findFirst({
      where: { id: sessionId, userId: auth.userId },
      select: { kind: true, startedAt: true },
    });
    if (!session) {
      throw new NotFoundException('Session introuvable');
    }
    if (session.kind !== SessionKind.recording) {
      throw new ForbiddenException(
        'Un Raspberry Pi n’envoie des points que dans une session d’enregistrement',
      );
    }
    if (!session.startedAt) {
      throw conflictFor(AnalysisSessionStatus.Setup);
    }
    const deviceId = await this.requestDeviceId(auth);
    if (dto.deviceId && dto.deviceId !== deviceId) {
      throw new BadRequestException(
        'Un Raspberry Pi n’envoie que ses propres captures',
      );
    }
    const deviceSession = await this.prisma.deviceSession.findUnique({
      where: {
        analysisSessionId_deviceId: { analysisSessionId: sessionId, deviceId },
      },
      select: { id: true },
    });
    if (!deviceSession) {
      throw new ConflictException('Appareil absent de la session');
    }
    const key = {
      deviceSessionId_clientId: { deviceSessionId: deviceSession.id, clientId },
    };
    const existing = await this.prisma.capture.findUnique({
      where: key,
      select: captureSelect,
    });
    if (existing) {
      return toCapture(existing);
    }
    const data = this.captureData(dto);
    for (let attempt = 1; ; attempt++) {
      try {
        return toCapture(
          await this.createRecordingCapture(
            sessionId,
            deviceSession.id,
            { clientId, label, side: dto.side ?? null, step },
            data,
          ),
        );
      } catch (error) {
        if (!isUniqueViolation(error)) {
          throw error;
        }
        // Le même clientId reçu deux fois en même temps : une seule capture.
        const done = await this.prisma.capture.findUnique({
          where: key,
          select: captureSelect,
        });
        if (done) {
          return toCapture(done);
        }
        // Sinon, l'étape vient d'être créée par une autre capture : elle
        // existe maintenant, un second essai la retrouve.
        if (attempt === 2) {
          throw error;
        }
      }
    }
  }

  private createRecordingCapture(
    sessionId: string,
    deviceSessionId: string,
    {
      clientId,
      label,
      side,
      step,
    }: {
      clientId: string;
      label: RecordingLabel;
      side: BodySide | null;
      step: { index: number; label: RecordingLabel };
    },
    data: ReturnType<AnalysisService['captureData']>,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const recordingStep = await tx.recordingStep.upsert({
        where: {
          analysisSessionId_index: {
            analysisSessionId: sessionId,
            index: step.index,
          },
        },
        create: {
          analysisSessionId: sessionId,
          index: step.index,
          label: step.label,
        },
        update: {},
        select: { id: true, label: true },
      });
      if (recordingStep.label !== step.label) {
        throw new BadRequestException(
          `L’étape ${step.index} a déjà la consigne ${recordingStep.label}`,
        );
      }
      return tx.capture.create({
        data: {
          deviceSessionId,
          clientId,
          label,
          side,
          stepId: recordingStep.id,
          ...data,
          ...PI_PROVENANCE,
        },
        select: captureSelect,
      });
    });
  }

  async addStandaloneCapture(
    auth: AuthContext,
    dto: CreateCaptureDto,
  ): Promise<CaptureDto> {
    assertNoRecordingFields(dto);
    const deviceId = dto.deviceId ?? (await this.requestDeviceId(auth));
    const device = await this.captureDevice(auth.userId, deviceId);
    // Un appareil dont la session est en pause n'envoie rien, même seul.
    const paused = await this.prisma.deviceSession.count({
      where: {
        deviceId,
        endedAt: null,
        analysisSession: { endedAt: null, pauses: { some: { endedAt: null } } },
      },
    });
    if (paused > 0) {
      throw conflictFor(AnalysisSessionStatus.Paused);
    }
    const data = this.captureData(dto);
    const at = data.capturedAt;
    const session = await this.prisma.analysisSession.create({
      data: {
        userId: auth.userId,
        startedAt: at,
        endedAt: at,
        deviceSessions: {
          create: {
            deviceId,
            deviceType: device.type,
            startedAt: at,
            endedAt: at,
            captures: {
              create: {
                ...data,
                ...userCaptureProvenance(device.type, dto.model),
              },
            },
          },
        },
      },
      select: {
        deviceSessions: { select: { captures: { select: captureSelect } } },
      },
    });
    return toCapture(session.deviceSessions[0].captures[0]);
  }

  async getCapture(userId: string, id: string): Promise<CaptureDto> {
    const capture = await this.prisma.capture.findFirst({
      where: { id, deviceSession: { analysisSession: { userId } } },
      select: captureSelect,
    });
    if (!capture) {
      throw new NotFoundException('Capture introuvable');
    }
    return toCapture(capture);
  }

  async removeCapture(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.capture.deleteMany({
      where: { id, deviceSession: { analysisSession: { userId } } },
    });
    if (count === 0) {
      throw new NotFoundException('Capture introuvable');
    }
  }

  private captureData(dto: CreateCaptureDto) {
    const outside = dto.keypoints.find(
      (k) => k.x > dto.imageWidth || k.y > dto.imageHeight,
    );
    if (outside) {
      throw new BadRequestException(
        `Point ${outside.bodyPart} en dehors de l’image`,
      );
    }
    return {
      capturedAt: dto.capturedAt ? new Date(dto.capturedAt) : new Date(),
      imageWidth: dto.imageWidth,
      imageHeight: dto.imageHeight,
      keypoints: {
        createMany: {
          data: dto.keypoints.map((k) => ({
            bodyPart: k.bodyPart,
            x: k.x,
            y: k.y,
            confidence: k.confidence ?? null,
          })),
        },
      },
    };
  }

  private async requestDeviceId(auth: AuthContext): Promise<string> {
    const { deviceId } = await this.prisma.authSession.findUniqueOrThrow({
      where: { id: auth.sessionId },
      select: { deviceId: true },
    });
    return deviceId;
  }

  /**
   * Vérifie que l'appareil est à l'utilisateur et peut capturer : un
   * Raspberry Pi doit avoir une clé.
   */
  private async captureDevice(
    userId: string,
    deviceId: string,
  ): Promise<{ type: string }> {
    const device = await this.prisma.device.findFirst({
      where: { id: deviceId, userId },
      select: { type: true, captureEligible: true, keyHash: true },
    });
    if (!device) {
      throw new NotFoundException('Appareil introuvable');
    }
    if (!device.captureEligible) {
      throw new BadRequestException(
        'Cet appareil ne peut pas envoyer de captures (navigateur web)',
      );
    }
    if (device.type === DeviceType.Raspberry && !device.keyHash) {
      throw piWithoutKey();
    }
    return { type: device.type };
  }

  /** Un Raspberry Pi n'est ajouté à une session que connecté (WebSocket ouverte). */
  private assertOnline(deviceId: string, type: string): void {
    if (
      type === DeviceType.Raspberry &&
      !this.connections.isConnected(deviceId)
    ) {
      throw piOffline();
    }
  }

  /**
   * Refuse un appareil qui capture déjà dans une autre session lancée. Ses
   * lignes restent verrouillées jusqu'à la fin de la transaction : deux
   * lancements simultanés ne prennent pas le même appareil.
   */
  private async assertFree(
    tx: Prisma.TransactionClient,
    sessionId: string,
    deviceIds: string[],
  ): Promise<void> {
    await tx.$queryRaw`
      SELECT id FROM devices
      WHERE id = ANY(${deviceIds}::uuid[])
      ORDER BY id
      FOR UPDATE`;
    const busy = await tx.deviceSession.count({
      where: {
        deviceId: { in: deviceIds },
        endedAt: null,
        analysisSessionId: { not: sessionId },
        analysisSession: launchedWhere,
      },
    });
    if (busy > 0) {
      throw deviceBusy();
    }
  }

  private async sessionStatus(
    userId: string,
    id: string,
  ): Promise<AnalysisSessionStatus> {
    const session = await this.prisma.analysisSession.findFirst({
      where: { id, userId },
      select: {
        startedAt: true,
        endedAt: true,
        pauses: { where: { endedAt: null }, select: pauseSelect.select },
      },
    });
    if (!session) {
      throw new NotFoundException('Session introuvable');
    }
    return statusOf(session);
  }

  private async openSession(
    userId: string,
    id: string,
  ): Promise<AnalysisSessionStatus> {
    const status = await this.sessionStatus(userId, id);
    if (status === AnalysisSessionStatus.Ended) {
      throw new ConflictException('Session terminée');
    }
    return status;
  }

  private async openDeviceIds(id: string): Promise<string[]> {
    const deviceSessions = await this.prisma.deviceSession.findMany({
      where: { analysisSessionId: id, endedAt: null },
      select: { deviceId: true },
    });
    return deviceSessions.map((ds) => attached(ds.deviceId));
  }

  /** Refuse une action qui n'a pas de sens pendant un enregistrement. */
  private async assertNotRecording(id: string, message: string) {
    const session = await this.prisma.analysisSession.findUniqueOrThrow({
      where: { id },
      select: { kind: true },
    });
    if (session.kind === SessionKind.recording) {
      throw new ConflictException(message);
    }
  }

  /**
   * Prévient les Pi connectés ; les autres se mettront à jour à leur connexion
   * (`ready`). session:start porte le type de session : le Pi lance l'analyse
   * ou le programme d'enregistrement.
   */
  private notify(
    deviceIds: string[],
    event: 'session:start',
    sessionId: string,
    kind: SessionKind,
  ): void;
  private notify(
    deviceIds: string[],
    event: 'session:stop',
    sessionId: string,
  ): void;
  private notify(
    deviceIds: string[],
    event: 'session:start' | 'session:stop',
    sessionId: string,
    kind?: SessionKind,
  ) {
    const data = kind ? { sessionId, kind } : { sessionId };
    for (const deviceId of deviceIds) {
      this.connections.send(deviceId, event, data);
    }
  }
}
