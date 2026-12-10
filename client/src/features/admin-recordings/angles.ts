import type { BodyPart, Keypoint } from '@/features/sessions';
import type { StepCapture } from './types/recordings.types';

/*
 * Copie, pour l'affichage seulement, du calcul des angles du Pi
 * (edge/posture/angles.py, edge/docs/algo-posture.md §4) : mêmes formules,
 * mêmes contrôles. L'entraînement garde le code Python.
 */

/** Seuil de confiance d'un point (edge/posture/points.py, CONF_MIN). */
export const CONF_MIN = 0.2;
/** Au-delà, la personne n'est pas de profil. */
const ECART_EPAULES_MAX = 0.35;
/** Angles impossibles pour une personne assise : points fantômes. */
const TETE_MIN = 0;
const TRONC_MAX = 70;
const LONGUEUR_TRONC_MIN = 80;

const SIDES = {
  left: ['left_ear', 'left_shoulder', 'left_hip'],
  right: ['right_ear', 'right_shoulder', 'right_hip'],
} as const satisfies Record<string, readonly [BodyPart, BodyPart, BodyPart]>;

export interface Angles {
  /** 90° : oreille à la verticale de l'épaule ; plus petit : tête en avant. */
  head: number;
  /** 0° : droit ; > 0 : penché en avant ; < 0 : en arrière. */
  trunk: number;
  /** Oreille → nez sous l'horizontale ; grandit quand on regarde vers le bas. null si le nez est mal vu. */
  neck: number | null;
}

const deg = (rad: number) => (rad * 180) / Math.PI;

type Side = keyof typeof SIDES;

const confidences = (capture: Pick<StepCapture, 'keypoints'>) => {
  const points = new Map(capture.keypoints.map((k) => [k.bodyPart, k]));
  return (part: BodyPart) => points.get(part)?.confidence ?? 0;
};

/** Côté envoyé par le Pi ; sinon, comme le Pi, le mieux vu sur cette image. */
export function sideOf(capture: Pick<StepCapture, 'side' | 'keypoints'>): Side {
  if (capture.side) return capture.side;
  const conf = confidences(capture);
  const total = (s: Side) => SIDES[s].reduce((t, p) => t + conf(p), 0);
  return total('right') > total('left') ? 'right' : 'left';
}

/** Points mesurés (oreille, épaule, hanche) d'un côté. */
export const measuredParts = (side: Side): BodyPart[] => [...SIDES[side]];

/** Angles d'une image, comme le Pi les calcule ; null si l'image est mal vue (le Pi l'ignore aussi). */
export function anglesOf(
  capture: Pick<StepCapture, 'side' | 'keypoints'>,
): Angles | null {
  const points = new Map(capture.keypoints.map((k) => [k.bodyPart, k]));
  const conf = confidences(capture);
  const at = (part: BodyPart) => points.get(part) as Keypoint;
  const [o, e, h] = SIDES[sideOf(capture)];
  if (Math.min(conf(o), conf(e), conf(h)) < CONF_MIN) return null;
  const ear = at(o);
  const shoulder = at(e);
  const hip = at(h);
  const trunkLength = Math.hypot(shoulder.x - hip.x, shoulder.y - hip.y);

  if (
    Math.min(conf('left_shoulder'), conf('right_shoulder'), conf(h)) >=
      CONF_MIN &&
    trunkLength > 0 &&
    Math.abs(at('left_shoulder').x - at('right_shoulder').x) / trunkLength >
      ECART_EPAULES_MAX
  )
    return null;

  const nose = points.get('nose');
  const noseSeen = conf('nose') >= CONF_MIN && nose;
  // Sens du regard : +1 si la personne regarde vers la droite de l'image.
  const sens = noseSeen
    ? nose.x >= ear.x
      ? 1
      : -1
    : ear.x >= shoulder.x
      ? 1
      : -1;
  const head = deg(Math.atan2(shoulder.y - ear.y, (ear.x - shoulder.x) * sens));
  const trunk = deg(
    Math.atan2((shoulder.x - hip.x) * sens, hip.y - shoulder.y),
  );
  if (
    head < TETE_MIN ||
    Math.abs(trunk) > TRONC_MAX ||
    trunkLength < LONGUEUR_TRONC_MIN
  )
    return null;
  const neck = noseSeen
    ? deg(Math.atan2(nose.y - ear.y, Math.abs(nose.x - ear.x)))
    : null;
  return { head, trunk, neck };
}

/** Médiane (null sans valeur). */
export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Seuils d'alerte fixes du Pi (edge/posture/regles.py, SEUILS ; algo-posture.md §5). */
const ALERT_HEAD = 50;
const ALERT_TRUNK_FORWARD = 20;
const ALERT_TRUNK_BACKWARD = -30;
const ALERT_NECK = 42;

/**
 * Angles au-delà d'un seuil d'alerte du Pi (tête en avant, dos penché ou
 * allongé, cou penché), chacun seul : le Pi ne garde en plus qu'une cause
 * vers l'avant (dos penché avant cou penché), ce qui ne change pas le dessin.
 */
export function alertsOf(posture: {
  head: number;
  trunk: number;
  neck?: number | null;
}) {
  return {
    head: posture.head < ALERT_HEAD,
    trunk:
      posture.trunk > ALERT_TRUNK_FORWARD ||
      posture.trunk < ALERT_TRUNK_BACKWARD,
    neck: posture.neck != null && posture.neck > ALERT_NECK,
  };
}

/** Bonne posture de la personne : médiane de sa calibration. */
export type Reference = Record<keyof Angles, number | null>;

/** Médiane de chaque angle sur les images de la posture (sans la transition). */
export function referenceOf(captures: StepCapture[]): Reference {
  const measured = captures
    .filter((c) => c.label !== 'TRANSITION')
    .map(anglesOf)
    .filter((a) => a !== null);
  return {
    head: median(measured.map((a) => a.head)),
    trunk: median(measured.map((a) => a.trunk)),
    neck: median(measured.flatMap((a) => (a.neck === null ? [] : [a.neck]))),
  };
}

/**
 * Image la plus proche des médianes de la posture (sans la transition, avec
 * angles) : une image qui ressemble à ce que la personne a tenu, pas le
 * début ou la fin de l'étape. null sans image mesurée.
 */
export function representativeOf(
  captures: StepCapture[],
  posture: Reference,
): StepCapture | null {
  const gap = (a: number | null, m: number | null) =>
    a === null || m === null ? 0 : Math.abs(a - m);
  let best: StepCapture | null = null;
  let bestGap = Infinity;
  for (const capture of captures) {
    if (capture.label === 'TRANSITION') continue;
    const a = anglesOf(capture);
    if (!a) continue;
    const total =
      gap(a.head, posture.head) +
      gap(a.trunk, posture.trunk) +
      gap(a.neck, posture.neck);
    if (total < bestGap) [best, bestGap] = [capture, total];
  }
  return best;
}
