import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { SessionKind } from '../entities/index.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { expiredBefore } from './retention.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Suppression automatique des enregistrements arrivés au bout de leur durée
 * de conservation (retention.ts) : au démarrage du serveur, puis chaque jour.
 * La session part avec ses étapes, captures et points (suppression en cascade).
 */
@Injectable()
export class RecordingsPurgeService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(RecordingsPurgeService.name);
  private timer?: ReturnType<typeof setInterval>;

  constructor(private readonly prisma: PrismaService) {}

  onApplicationBootstrap() {
    void this.purge();
    this.timer = setInterval(() => void this.purge(), DAY_MS);
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  async purge(now = new Date()): Promise<number> {
    try {
      const before = expiredBefore(now);
      const { count } = await this.prisma.analysisSession.deleteMany({
        where: {
          kind: SessionKind.recording,
          ...(before && { createdAt: { lt: before } }),
        },
      });
      if (count > 0) {
        this.logger.log(
          `${count} enregistrement(s) supprimé(s) : conservation terminée`,
        );
      }
      return count;
    } catch (error) {
      // Réessayé le lendemain ; le serveur ne doit pas s'arrêter pour ça.
      this.logger.error(
        'Suppression des enregistrements expirés impossible',
        error,
      );
      return 0;
    }
  }
}
