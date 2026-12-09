import type { Keypoint } from '@/features/sessions';

/** Consigne d'une étape ou étiquette d'une image (TRANSITION : la personne bouge encore). */
export type RecordingLabel =
  | 'CALIBRATION'
  | 'GOOD'
  | 'FORWARD_HEAD'
  | 'TRUNK_FORWARD'
  | 'TRUNK_BACKWARD'
  | 'NECK_FLEXION'
  | 'TRANSITION';

/** to_check : personne n'a regardé ; validated : sert à l'entraînement ; removed : points supprimés. */
export type StepStatus = 'to_check' | 'validated' | 'removed';

export interface RecordingSummary {
  id: string;
  /** P05… ; recopié sur la session, il reste si le compte est supprimé. */
  pseudonym: string | null;
  startedAt: string;
  /** null : en cours. */
  endedAt: string | null;
  /** Suppression automatique (6 mois, au plus tard le 1er août 2027). */
  expiresAt: string;
  captureCount: number;
  stepCount: number;
  /** Étapes, calibration non comprise. */
  toCheck: number;
  validated: number;
  removed: number;
}

export interface RecordingStep {
  index: number;
  label: RecordingLabel;
  status: StepStatus;
  captureCount: number;
}

export interface RecordingDetail extends RecordingSummary {
  steps: RecordingStep[];
}

export interface StepCapture {
  capturedAt: string;
  label: RecordingLabel;
  side: 'left' | 'right' | null;
  imageWidth: number;
  imageHeight: number;
  keypoints: Keypoint[];
}

export interface StepCaptures extends RecordingStep {
  captures: StepCapture[];
}
