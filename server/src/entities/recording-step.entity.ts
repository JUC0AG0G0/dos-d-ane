import type { RecordingStep as RecordingStepRow } from '../generated/prisma/client.js';
import type { RecordingLabel, StepStatus } from './recording.js';
import { TimestampedEntity } from './base/base.entity.js';

/** Étape du programme d'un enregistrement, vérifiée ensuite par l'admin. */
export class RecordingStep
  extends TimestampedEntity
  implements RecordingStepRow
{
  analysisSessionId: string;
  /** À partir de 1. */
  index: number;
  /** Consigne de l'étape, jamais TRANSITION. */
  label: RecordingLabel;
  status: StepStatus;
}
