/*
 * Session d'enregistrement (edge/docs/plan-enregistrement.md) : nom de chaque
 * consigne, posture d'exemple de la mascotte et son animation, Pi utilisable.
 * Mêmes valeurs que le site (client/src/features/sessions/components/recording).
 *
 * Fichier sans dépendance React Native : testé par tests/enregistrement.test.ts.
 */
import type { Device, RecordingLabel } from './types/sessions.types';

/** Nom de chaque consigne, sous la mascotte et au-dessus de la consigne. */
export const LIBELLES_ETAPES: Record<RecordingLabel, string> = {
  CALIBRATION: 'Travail normal',
  GOOD: 'Retour à la normale',
  FORWARD_HEAD: 'Tête en avant',
  TRUNK_FORWARD: 'Buste penché en avant',
  TRUNK_BACKWARD: 'Allongé dans la chaise',
  NECK_FLEXION: 'Regard sur le téléphone',
};

/** Postures demandées, dans l'ordre de la présentation (l'ordre réel est tiré au hasard). */
export const POSTURES_DEMANDEES: RecordingLabel[] = [
  'FORWARD_HEAD',
  'TRUNK_FORWARD',
  'TRUNK_BACKWARD',
  'NECK_FLEXION',
];

/** Le Pi annonce l'étape suivante 5 s avant (edge/posture/enregistrement.py, ANNONCE). */
export const ANNONCE_S = 5;

export interface Pose {
  /** Tronc : 0 = droit, positif = penché en avant, négatif = en arrière. */
  tronc: number;
  /** Cou : 90 = oreille au-dessus de l'épaule, moins = tête en avant. */
  cou: number;
  /** Fesses avancées sur l'assise (allongé dans la chaise). */
  avanceHanche: number;
  /** Téléphone tenu bas : 0 caché, 1 visible (fondu pendant l'animation). */
  telephone: number;
}

/** Partie du corps que la consigne fait bouger, en couleur. */
export const PARTIE_EN_MOUVEMENT: Partial<Record<RecordingLabel, 'cou' | 'tronc'>> = {
  FORWARD_HEAD: 'cou',
  TRUNK_FORWARD: 'tronc',
  TRUNK_BACKWARD: 'tronc',
  NECK_FLEXION: 'cou',
};

const NORMALE: Pose = { tronc: -5, cou: 85, avanceHanche: 0, telephone: 0 };

/**
 * Posture d'exemple de chaque consigne : ce qu'on demande, pas ce que voit le
 * Pi. Angles choisis au-delà des seuils d'alerte (edge/docs/algo-posture.md).
 */
export const POSES: Record<RecordingLabel, Pose> = {
  CALIBRATION: NORMALE,
  GOOD: NORMALE,
  FORWARD_HEAD: { tronc: 0, cou: 35, avanceHanche: 0, telephone: 0 },
  TRUNK_FORWARD: { tronc: 32, cou: 62, avanceHanche: 0, telephone: 0 },
  TRUNK_BACKWARD: { tronc: -35, cou: 80, avanceHanche: 26, telephone: 0 },
  NECK_FLEXION: { tronc: 0, cou: 55, avanceHanche: 0, telephone: 1 },
};

/** Entre deux postures : k = 0 → a, k = 1 → b. */
export const melanger = (a: Pose, b: Pose, k: number): Pose => ({
  tronc: a.tronc + (b.tronc - a.tronc) * k,
  cou: a.cou + (b.cou - a.cou) * k,
  avanceHanche: a.avanceHanche + (b.avanceHanche - a.avanceHanche) * k,
  telephone: a.telephone + (b.telephone - a.telephone) * k,
});

/** Départ et arrivée en douceur. */
export const adoucir = (k: number) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);

/** Passage d'une posture à la suivante. */
export const MOUVEMENT_MS = 1000;

/** Boucle de démonstration : posture normale, mouvement, posture tenue, retour. */
const DEMO: [number, (x: number) => number][] = [
  [1000, () => 0],
  [MOUVEMENT_MS, adoucir],
  [1800, () => 1],
  [MOUVEMENT_MS, (x) => 1 - adoucir(x)],
];
export const DEMO_MS = DEMO.reduce((total, [ms]) => total + ms, 0);

/** Avancement de la démonstration (0 = posture normale, 1 = posture demandée) à t ms. */
export function avancementDemo(t: number): number {
  let reste = t % DEMO_MS;
  for (const [ms, valeur] of DEMO) {
    if (reste < ms) return valeur(reste / ms);
    reste -= ms;
  }
  return 0;
}

/** Secondes avant la fin de l'étape, jamais négatives. */
export const secondesRestantes = (finEtape: string, maintenant: number) =>
  Math.max(0, Math.ceil((Date.parse(finEtape) - maintenant) / 1000));

/** « 0:25 » */
export const chrono = (secondes: number) =>
  `${Math.floor(secondes / 60)}:${String(secondes % 60).padStart(2, '0')}`;

/** Pi pour un enregistrement : en ligne et sans session en cours (le serveur refuse sinon). */
export const piEnregistrable = (pi: Device) =>
  pi.keyStatus === 'active' && pi.online === true && !pi.openSessionId;
