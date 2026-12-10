import type { Capture as CaptureRow } from '../generated/prisma/client.js';
import type {
  BodySide,
  KeypointProcessing,
  RecordingLabel,
} from './recording.js';
import { CreatedEntity } from './base/base.entity.js';

/** Prise de vue d'un appareil. L'image n'est pas stockée, seulement sa taille en pixels. */
export class Capture extends CreatedEntity implements CaptureRow {
  deviceSessionId: string;
  /** Enregistrement seulement (comme label et stepId) : id donné par le Pi. */
  clientId: string | null;
  capturedAt: Date;
  imageWidth: number;
  imageHeight: number;
  /** Version du format commun (CAPTURE_FORMAT_VERSION). */
  formatVersion: number;
  /** Modèle de pose qui a donné les points (ex. movenet-thunder), null si inconnu. */
  model: string | null;
  /** Points bruts ou lissés, null si inconnu. */
  processing: KeypointProcessing | null;
  label: RecordingLabel | null;
  side: BodySide | null;
  stepId: string | null;
}
