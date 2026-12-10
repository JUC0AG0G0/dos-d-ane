import type { RecordingLabel, StepStatus } from './types/recordings.types';

/** Nom de chaque consigne (le même que l'écran du volontaire). */
export const STEP_LABELS: Record<RecordingLabel, string> = {
  CALIBRATION: 'Calibration (travail normal)',
  GOOD: 'Retour à la normale',
  FORWARD_HEAD: 'Tête en avant',
  TRUNK_FORWARD: 'Buste penché en avant',
  TRUNK_BACKWARD: 'Allongé dans la chaise',
  NECK_FLEXION: 'Regard sur le téléphone',
  TRANSITION: 'Transition',
};

export const STATUS_BADGES: Record<
  StepStatus,
  { label: string; variant: 'warning' | 'success' | 'outline' }
> = {
  to_check: { label: 'À vérifier', variant: 'warning' },
  validated: { label: 'Validée', variant: 'success' },
  removed: { label: 'Retirée', variant: 'outline' },
};
