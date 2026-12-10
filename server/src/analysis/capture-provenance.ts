import { DeviceType, KeypointProcessing } from '../entities/index.js';

/**
 * Format commun des captures (server/docs/etude-harmonisation-donnees.md).
 * À augmenter quand le sens d'un champ change : un programme qui relit les
 * captures refuse une version qu'il ne connaît pas.
 */
export const CAPTURE_FORMAT_VERSION = 1;

/** Jeu de points : les 17 de COCO (enum BodyPart). */
export const KEYPOINT_SCHEMA = 'coco17';

/** Repère des points : pixels de l'image, origine en haut à gauche. */
export const COORDINATE_SPACE = 'image_px_topleft';

/**
 * Modèle du Pi : celui par défaut d'edge/posture/movenet.py. Le Pi ne l'envoie
 * pas, le serveur le note à sa place (aucune modification du Pi).
 */
export const PI_MODEL = 'movenet-thunder';

/** Modèles que le téléphone peut annoncer (mobile/src/features/analysis/modeles.ts). */
export const PHONE_MODELS = ['movenet-lightning', 'movenet-thunder'] as const;
export type PhoneModel = (typeof PHONE_MODELS)[number];

export type CaptureProvenance = {
  formatVersion: number;
  model: string | null;
  processing: KeypointProcessing | null;
};

/** Captures d'un Pi (enregistrement) : points bruts de MoveNet Thunder. */
export const PI_PROVENANCE: CaptureProvenance = {
  formatVersion: CAPTURE_FORMAT_VERSION,
  model: PI_MODEL,
  processing: KeypointProcessing.raw,
};

/**
 * Captures envoyées avec le jeton d'un compte (téléphone, ordinateur) : le
 * téléphone lisse ses points (mobile/src/features/analysis/pose.ts) et peut
 * annoncer son modèle ; le reste est inconnu. Un Pi n'envoie ses points
 * qu'avec son propre jeton (PI_PROVENANCE) : une capture postée par un
 * compte pour un Pi reste de provenance inconnue.
 */
export function userCaptureProvenance(
  deviceType: string | null,
  announcedModel?: string,
): CaptureProvenance {
  return {
    formatVersion: CAPTURE_FORMAT_VERSION,
    model: announcedModel ?? null,
    processing:
      deviceType === DeviceType.Mobile ? KeypointProcessing.smoothed : null,
  };
}
