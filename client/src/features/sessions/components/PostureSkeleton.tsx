import type { BodyPart, Capture } from '../types/sessions.types';
import { BODY_PART_LABELS, SKELETON_EDGES } from '../utils';
import { cn } from '@/utils/cn';

/** Marge autour du corps quand l'image est recadrée, en part de sa taille. */
const CROP_MARGIN = 0.15;

/**
 * Squelette d'une capture, dans le repère de l'image (imageWidth ×
 * imageHeight) : points et segments COCO ; les articulations absentes sont
 * sautées. L'image elle-même n'est jamais stockée.
 *
 * Options (page admin) : side ne garde que le côté vu de profil (le côté
 * caché est deviné par MoveNet), minConfidence écarte les points mal vus,
 * highlight trace par-dessus la chaîne de points mesurée (oreille → épaule →
 * hanche), crop recadre sur le corps.
 */
export function PostureSkeleton({
  capture,
  side,
  minConfidence,
  highlight,
  crop = false,
  className,
}: {
  capture: Pick<Capture, 'imageWidth' | 'imageHeight' | 'keypoints'>;
  side?: 'left' | 'right';
  minConfidence?: number;
  highlight?: BodyPart[];
  crop?: boolean;
  className?: string;
}) {
  const hidden = side === 'left' ? 'right_' : side === 'right' ? 'left_' : null;
  const keypoints = capture.keypoints.filter(
    (k) =>
      !(hidden && k.bodyPart.startsWith(hidden)) &&
      (minConfidence === undefined || (k.confidence ?? 0) >= minConfidence),
  );
  const points = new Map(keypoints.map((k) => [k.bodyPart, k]));
  const at = (part: BodyPart) => points.get(part);

  let [x, y, w, h] = [0, 0, capture.imageWidth, capture.imageHeight];
  if (crop && keypoints.length > 1) {
    const xs = keypoints.map((k) => k.x);
    const ys = keypoints.map((k) => k.y);
    const [left, top] = [Math.min(...xs), Math.min(...ys)];
    const [width, height] = [Math.max(...xs) - left, Math.max(...ys) - top];
    const margin = CROP_MARGIN * Math.max(width, height);
    [x, y] = [left - margin, top - margin];
    [w, h] = [width + 2 * margin, height + 2 * margin];
  }
  const r = Math.max(w, h) / (crop ? 60 : 90);
  const chain = (highlight ?? []).map(at).filter((p) => p !== undefined);

  return (
    <svg
      viewBox={`${x} ${y} ${w} ${h}`}
      role="img"
      aria-label={`Squelette : ${keypoints.length} articulations détectées`}
      className={cn('w-full rounded-lg bg-muted', className)}
    >
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        fill="none"
        stroke="var(--border)"
        strokeDasharray={`${r} ${r}`}
      />
      {SKELETON_EDGES.map(([a, b]) => {
        const p = at(a);
        const q = at(b);
        if (!p || !q) return null;
        return (
          <line
            key={`${a}-${b}`}
            x1={p.x}
            y1={p.y}
            x2={q.x}
            y2={q.y}
            stroke="var(--primary)"
            strokeOpacity={highlight ? 0.35 : 1}
            strokeWidth={r * 0.8}
            strokeLinecap="round"
          />
        );
      })}
      {chain.length > 1 && (
        <polyline
          points={chain.map((p) => `${p.x},${p.y}`).join(' ')}
          fill="none"
          stroke="var(--primary)"
          strokeWidth={r * 1.1}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {keypoints.map((k) => (
        <circle
          key={k.bodyPart}
          cx={k.x}
          cy={k.y}
          r={k.bodyPart === 'nose' ? r * 1.6 : r}
          fill="var(--card)"
          stroke="var(--secondary-foreground)"
          strokeWidth={r * 0.6}
        >
          <title>{BODY_PART_LABELS[k.bodyPart]}</title>
        </circle>
      ))}
    </svg>
  );
}
