import type { AnalysisSession as AnalysisSessionRow } from '../generated/prisma/client.js';
import type { SessionKind } from './recording.js';
import { TimestampedEntity } from './base/base.entity.js';

/** Session d'analyse générale d'un utilisateur, sur un ou plusieurs appareils. */
export class AnalysisSession
  extends TimestampedEntity
  implements AnalysisSessionRow
{
  /** null : compte supprimé, session gardée anonyme. */
  userId: string | null;
  kind: SessionKind;
  /** Enregistrement seulement : heure de l'accord du volontaire. */
  recordingConsentAt: Date | null;
  /** Enregistrement seulement : pseudonyme du compte, gardé après sa suppression. */
  pseudonym: string | null;
  startedAt: Date | null;
  endedAt: Date | null;
}
