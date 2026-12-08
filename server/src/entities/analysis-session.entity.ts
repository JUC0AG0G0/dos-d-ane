import type { AnalysisSession as AnalysisSessionRow } from '../generated/prisma/client.js';
import { TimestampedEntity } from './base/base.entity.js';

/** Session d'analyse générale d'un utilisateur, sur un ou plusieurs appareils. */
export class AnalysisSession
  extends TimestampedEntity
  implements AnalysisSessionRow
{
  /** null : compte supprimé, session gardée anonyme. */
  userId: string | null;
  startedAt: Date | null;
  endedAt: Date | null;
}
