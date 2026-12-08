import {
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { DeviceConnections } from '../analysis/device-connections.js';
import { CloseCode } from '../analysis/devices.gateway.js';
import type { AuthContext } from '../auth/auth.guard.js';
import { verifyPassword } from '../auth/password.js';
import { PrismaService } from '../prisma/prisma.service.js';

/**
 * Supprime le compte et ses informations personnelles (appareils, connexions,
 * appairages, par cascade). Les données de posture sont gardées, détachées du
 * compte et de ses appareils, pour l'entraînement des modèles.
 */
@Injectable()
export class AccountDeletionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly connections: DeviceConnections,
  ) {}

  async delete(auth: AuthContext, password: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: auth.userId },
      select: { passwordHash: true, devices: { select: { id: true } } },
    });
    if (!(await verifyPassword(password, user.passwordHash))) {
      throw new ForbiddenException('Mot de passe incorrect');
    }
    const userId = auth.userId;
    await this.prisma.$transaction(async (tx) => {
      const admins = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM users WHERE role = 'admin' FOR UPDATE`;
      if (admins.length === 1 && admins[0].id === userId) {
        throw new ConflictException(
          'Impossible de supprimer le dernier administrateur',
        );
      }
      const now = new Date();
      const mine = { analysisSession: { userId } };
      await tx.analysisSessionPause.updateMany({
        where: { ...mine, endedAt: null },
        data: { endedAt: now },
      });
      await tx.deviceSession.updateMany({
        where: { ...mine, endedAt: null },
        data: { endedAt: now },
      });
      await tx.analysisSession.updateMany({
        where: { userId, startedAt: { not: null }, endedAt: null },
        data: { endedAt: now },
      });
      // Une session en préparation n'a aucune donnée de posture.
      await tx.analysisSession.deleteMany({
        where: { userId, startedAt: null },
      });
      await tx.deviceSession.updateMany({
        where: { device: { userId } },
        data: { deviceId: null },
      });
      await tx.analysisSession.updateMany({
        where: { userId },
        data: { userId: null },
      });
      await tx.user.delete({ where: { id: userId } });
    });
    for (const device of user.devices) {
      this.connections.close(
        device.id,
        CloseCode.Unauthorized,
        'Compte supprimé',
      );
    }
  }
}
