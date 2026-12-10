import { useEffect, useRef, useState } from 'react';
import { cn } from '@/utils/cn';
import type { RecordingLabel } from '../../types/sessions.types';

/** Couleurs de la mascotte de l'app mobile (Mascotte.tsx). */
const BODY = '#bbf7d0';
const DECOR = '#d8ebdd';
const BACKGROUND = '#f0fdf4';
const POINT = '#15803d';
const STILL = '#16a34a';
/** Partie du corps à bouger, et regard vers le téléphone. */
const MOVE = '#d97706';

/** Repère (viewBox) 320 × 300, comme sur mobile ; la chaise reste à sa place. */
const W = 320;
const H = 300;
const HIP = { x: 150, y: 196 };
const TRUNK = 92;
const NECK = 34;

interface Pose {
  /** Tronc : 0 = droit, positif = penché en avant, négatif = en arrière. */
  trunk: number;
  /** Cou : 90 = oreille au-dessus de l'épaule, moins = tête en avant. */
  neck: number;
  /** Fesses avancées sur l'assise (allongé dans la chaise). */
  hipShift?: number;
  /** Partie du corps que la consigne fait bouger, en couleur. */
  moves?: 'neck' | 'trunk';
  phone?: boolean;
}

/**
 * Posture d'exemple de chaque consigne : ce qu'on demande, pas ce que voit le
 * Pi. Angles choisis au-delà des seuils d'alerte (edge/docs/algo-posture.md).
 */
const POSES: Record<RecordingLabel, Pose> = {
  CALIBRATION: { trunk: -5, neck: 85 },
  GOOD: { trunk: -5, neck: 85 },
  FORWARD_HEAD: { trunk: 0, neck: 35, moves: 'neck' },
  TRUNK_FORWARD: { trunk: 32, neck: 62, moves: 'trunk' },
  TRUNK_BACKWARD: { trunk: -35, neck: 80, hipShift: 26, moves: 'trunk' },
  NECK_FLEXION: { trunk: 0, neck: 55, moves: 'neck', phone: true },
};

type XY = { x: number; y: number };

/** Ce qui bouge d'une posture à l'autre ; phone : 0 caché, 1 visible. */
interface Frame {
  trunk: number;
  neck: number;
  hipShift: number;
  phone: number;
}

const frameOf = (pose: Pose): Frame => ({
  trunk: pose.trunk,
  neck: pose.neck,
  hipShift: pose.hipShift ?? 0,
  phone: pose.phone ? 1 : 0,
});

/** Angles mesurés par le Pi (médianes d'une étape), mêmes conventions que Pose. */
export interface MeasuredPosture {
  /** 0 = droit, positif = penché en avant, négatif = en arrière. */
  trunk: number;
  /** 90 = oreille au-dessus de l'épaule, moins = tête en avant. */
  head: number;
  /** Oreille → nez sous l'horizontale, grandit en regardant vers le bas ; null si le nez est mal vu. */
  neck?: number | null;
}

/** Longueur du trait de regard, depuis l'oreille. */
const GAZE = 80;

/** Bout du trait de regard : de l'oreille, vers l'avant, neck degrés sous l'horizontale. */
function gazeEnd(ear: XY, neck: number): XY {
  const n = (neck * Math.PI) / 180;
  return { x: ear.x + GAZE * Math.cos(n), y: ear.y + GAZE * Math.sin(n) };
}

/**
 * Posture mesurée. Le Pi ne mesure pas où sont les fesses : quand le tronc
 * part en arrière, elles avancent juste assez pour que le dos ne traverse pas
 * le dossier (choix de dessin, comme hipShift dans POSES).
 */
function measuredFrame({ trunk, head }: MeasuredPosture): Frame {
  const back = -TRUNK * Math.sin((trunk * Math.PI) / 180);
  return {
    trunk,
    neck: head,
    hipShift: Math.max(0, back - 25),
    phone: 0,
  };
}

const mix = (a: Frame, b: Frame, k: number): Frame => ({
  trunk: a.trunk + (b.trunk - a.trunk) * k,
  neck: a.neck + (b.neck - a.neck) * k,
  hipShift: a.hipShift + (b.hipShift - a.hipShift) * k,
  phone: a.phone + (b.phone - a.phone) * k,
});

const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);

/** Passage d'une posture à la suivante. */
const MOVE_MS = 1_000;
/** Boucle de démonstration : posture normale, mouvement, posture tenue, retour. */
const DEMO: [number, (x: number) => number][] = [
  [1_000, () => 0],
  [MOVE_MS, ease],
  [1_800, () => 1],
  [MOVE_MS, (x) => 1 - ease(x)],
];
const DEMO_MS = DEMO.reduce((sum, [ms]) => sum + ms, 0);

/** Avancement (0 = posture normale, 1 = posture demandée) à l'instant t de la boucle. */
function demoProgress(t: number) {
  let left = t % DEMO_MS;
  for (const [ms, at] of DEMO) {
    if (left < ms) return at(left / ms);
    left -= ms;
  }
  return 0;
}

const reducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Posture affichée : glisse vers la nouvelle posture quand label change ; avec
 * demo, va et vient sans fin entre la posture normale et la posture demandée.
 */
function useAnimatedFrame(label: RecordingLabel, demo: boolean) {
  const [frame, setFrame] = useState(() =>
    frameOf(POSES[demo ? 'GOOD' : label]),
  );
  const shown = useRef(frame);
  useEffect(() => {
    const target = frameOf(POSES[label]);
    const from = demo ? frameOf(POSES.GOOD) : shown.current;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = now - start;
      const still = reducedMotion();
      const k = still
        ? 1
        : demo
          ? demoProgress(t)
          : ease(Math.min(1, t / MOVE_MS));
      shown.current = mix(from, target, k);
      setFrame(shown.current);
      if (!still && (demo || k < 1)) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [label, demo]);
  return frame;
}

function figure({ trunk, neck, hipShift }: Frame) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const t = rad(trunk);
  const c = rad(neck);
  const hip = { x: HIP.x + hipShift, y: HIP.y };
  const shoulder = {
    x: hip.x + TRUNK * Math.sin(t),
    y: hip.y - TRUNK * Math.cos(t),
  };
  const ear = {
    x: shoulder.x + NECK * Math.cos(c),
    y: shoulder.y - NECK * Math.sin(c),
  };
  const knee = { x: hip.x + 78, y: hip.y + 4 };
  const ankle = { x: knee.x + 4, y: 270 };
  const elbow = { x: shoulder.x + 14, y: shoulder.y + 50 };
  return {
    hip,
    shoulder,
    ear,
    knee,
    ankle,
    foot: { x: ankle.x + 20, y: 270 },
    elbow,
    wrist: { x: elbow.x + 44, y: elbow.y - 4 },
  };
}

function Segment({
  a,
  b,
  color,
  width,
  dashed,
}: {
  a: XY;
  b: XY;
  color: string;
  width: number;
  dashed?: boolean;
}) {
  return (
    <line
      x1={a.x}
      y1={a.y}
      x2={b.x}
      y2={b.y}
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      strokeDasharray={dashed ? '6 6' : undefined}
    />
  );
}

/**
 * Mascotte assise à son bureau, dans la posture demandée par une consigne
 * d'enregistrement : un exemple à imiter. Avec measured, elle prend à la
 * place les angles mesurés (page admin) : bras et jambes restent dessinés à
 * leur place, seuls le tronc, la tête et le regard viennent de la personne.
 */
export function RecordingMascot({
  label,
  demo = false,
  measured,
  reference,
  alerts,
  className,
}: {
  label: RecordingLabel;
  /** Montre le mouvement en boucle (page de préparation). */
  demo?: boolean;
  /** Angles mesurés : remplacent la posture d'exemple, sans animation. */
  measured?: MeasuredPosture | null;
  /** Avec measured : posture de comparaison (calibration), en pointillés. */
  reference?: MeasuredPosture | null;
  /** Avec measured : parties en orange (au-delà d'un seuil d'alerte). */
  alerts?: { trunk: boolean; head: boolean; neck?: boolean };
  className?: string;
}) {
  const pose = POSES[label];
  const animated = useAnimatedFrame(label, demo);
  const frame = measured ? measuredFrame(measured) : animated;
  const p = figure(frame);
  const ghost = measured && reference ? figure(measuredFrame(reference)) : null;
  const trunkMoves = measured ? alerts?.trunk : pose.moves === 'trunk';
  const neckMoves = measured ? alerts?.head : pose.moves === 'neck';
  const head = { x: p.ear.x + 4, y: p.ear.y - 4 };
  const phone = { x: p.wrist.x + 4, y: p.wrist.y + 6 };
  const deco = (x1: number, y1: number, x2: number, y2: number) => (
    <Segment
      a={{ x: x1, y: y1 }}
      b={{ x: x2, y: y2 }}
      color={DECOR}
      width={6}
    />
  );
  const shape: [XY, XY][] = [
    [p.hip, p.knee],
    [p.knee, p.ankle],
    [p.ankle, p.foot],
    [p.shoulder, p.elbow],
    [p.elbow, p.wrist],
    [p.hip, p.shoulder],
    [p.shoulder, p.ear],
  ];

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={measured ? 'Posture mesurée' : 'Posture demandée'}
      className={cn('w-full rounded-lg', className)}
    >
      <rect width={W} height={H} fill={BACKGROUND} />
      <line x1={20} y1={282} x2={300} y2={282} stroke={DECOR} strokeWidth={3} />
      {deco(HIP.x - 34, 108, HIP.x - 34, 212)}
      {deco(HIP.x - 34, 212, HIP.x + 50, 212)}
      {deco(HIP.x + 8, 212, HIP.x + 8, 282)}
      <rect x={268} y={100} width={18} height={62} rx={5} fill={DECOR} />
      {deco(236, 176, 310, 176)}
      {deco(296, 176, 296, 282)}

      {shape.map(([a, b], i) => (
        <Segment key={i} a={a} b={b} color={BODY} width={26} />
      ))}
      <circle cx={head.x} cy={head.y} r={24} fill={BODY} />

      {frame.phone > 0 && (
        <g opacity={frame.phone}>
          <Segment a={head} b={phone} color={MOVE} width={2} dashed />
          <rect
            x={phone.x - 7}
            y={phone.y - 12}
            width={14}
            height={24}
            rx={3}
            fill="#334155"
            transform={`rotate(-30 ${phone.x} ${phone.y})`}
          />
        </g>
      )}
      {ghost && (
        <g opacity={0.55}>
          <circle
            cx={ghost.ear.x + 4}
            cy={ghost.ear.y - 4}
            r={24}
            fill="none"
            stroke={POINT}
            strokeWidth={2}
            strokeDasharray="6 6"
          />
          <Segment
            a={ghost.hip}
            b={ghost.shoulder}
            color={POINT}
            width={3}
            dashed
          />
          <Segment
            a={ghost.shoulder}
            b={ghost.ear}
            color={POINT}
            width={3}
            dashed
          />
          {reference?.neck != null && (
            <Segment
              a={ghost.ear}
              b={gazeEnd(ghost.ear, reference.neck)}
              color={POINT}
              width={2}
              dashed
            />
          )}
        </g>
      )}
      {measured?.neck != null && (
        <Segment
          a={p.ear}
          b={gazeEnd(p.ear, measured.neck)}
          color={alerts?.neck ? MOVE : STILL}
          width={3}
          dashed
        />
      )}
      <Segment
        a={p.hip}
        b={p.shoulder}
        color={trunkMoves ? MOVE : STILL}
        width={5}
      />
      <Segment
        a={p.shoulder}
        b={p.ear}
        color={neckMoves ? MOVE : STILL}
        width={5}
      />
      {[p.hip, p.shoulder, p.ear].map((q, i) => (
        <circle
          key={i}
          cx={q.x}
          cy={q.y}
          r={7}
          fill="#ffffff"
          stroke={POINT}
          strokeWidth={3}
        />
      ))}
    </svg>
  );
}
