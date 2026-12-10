import type { Keypoint } from '@/features/sessions';

export type SessionKind = 'normal' | 'recording';

/**
 * Capture au format commun (server/docs/etude-harmonisation-donnees.md §4) :
 * ni compte ni appareil, seulement le pseudonyme des enregistrements.
 */
export interface CommonCapture {
  formatVersion: number;
  captureId: string;
  session: { id: string; kind: SessionKind; pseudonym: string | null };
  stream: {
    id: string;
    deviceType: string | null;
    modality: 'pose2d';
    model: string | null;
    processing: 'raw' | 'smoothed' | null;
    keypointSchema: 'coco17';
    coordinateSpace: string;
  };
  capturedAt: string;
  receivedAt: string;
  image: { width: number; height: number };
  label: string | null;
  side: 'left' | 'right' | null;
  step: { index: number; label: string; status: string } | null;
  keypoints: (Keypoint & { xn: number; yn: number })[];
}

export interface CapturePage {
  items: CommonCapture[];
  nextCursor: string | null;
  total: number;
}

export interface CaptureFilters {
  kind?: SessionKind;
  deviceType?: string;
}
