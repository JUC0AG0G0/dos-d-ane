import { useState } from 'react';

const W = 320;
const H = 110;
const PAD = { top: 8, right: 8, bottom: 18, left: 30 };

export interface AnglePoint {
  /** Secondes depuis le début de l'étape. */
  t: number;
  value: number;
}

/**
 * Courbe d'un angle sur une étape : une seule série (le titre la nomme), la
 * bonne posture de la personne en pointillés, la transition (la personne
 * bouge encore) grisée. Survol : seconde et valeur de l'image la plus proche.
 */
export function AngleChart({
  title,
  points,
  reference,
  transitionEnd,
  duration,
}: {
  title: string;
  points: AnglePoint[];
  /** Médiane de la calibration ; null si inconnue. */
  reference: number | null;
  /** Fin de la transition (s) ; 0 sans transition. */
  transitionEnd: number;
  duration: number;
}) {
  const [hover, setHover] = useState<AnglePoint | null>(null);
  const values = points.map((p) => p.value);
  if (reference !== null) values.push(reference);
  // Axe au multiple de 10 au-dessous et au-dessus, sur au moins 20°.
  const max =
    values.length === 0 ? 90 : Math.ceil((Math.max(...values) + 5) / 10) * 10;
  const min =
    values.length === 0
      ? 0
      : Math.min(Math.floor((Math.min(...values) - 5) / 10) * 10, max - 20);
  const span = Math.max(duration, 1);
  const x = (t: number) => PAD.left + (t / span) * (W - PAD.left - PAD.right);
  const y = (v: number) =>
    PAD.top + ((max - v) / (max - min)) * (H - PAD.top - PAD.bottom);
  const path = points
    .map(
      (p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.value).toFixed(1)}`,
    )
    .join('');

  const onMove = (event: React.PointerEvent<SVGRectElement>) => {
    if (points.length === 0) return;
    const box = event.currentTarget.getBoundingClientRect();
    const t = ((event.clientX - box.left) / box.width) * span;
    setHover(
      points.reduce((best, p) =>
        Math.abs(p.t - t) < Math.abs(best.t - t) ? p : best,
      ),
    );
  };

  return (
    <figure className="grid gap-1">
      <figcaption className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">{title}</span>
        <span className="text-muted-foreground tabular-nums">
          {hover
            ? `${Math.round(hover.t)} s : ${Math.round(hover.value)}°`
            : reference !== null
              ? `référence ${Math.round(reference)}°`
              : ''}
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label={`${title} : ${points.length} images mesurées`}
      >
        {transitionEnd > 0 && (
          <rect
            x={x(0)}
            y={PAD.top}
            width={x(Math.min(transitionEnd, span)) - x(0)}
            height={H - PAD.top - PAD.bottom}
            fill="var(--foreground)"
            fillOpacity={0.07}
          />
        )}
        {[min, max].map((v) => (
          <g key={v}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(v)}
              y2={y(v)}
              stroke="var(--border)"
            />
            <text
              x={PAD.left - 4}
              y={y(v) + 4}
              textAnchor="end"
              fontSize={10}
              fill="var(--muted-foreground)"
            >
              {v}°
            </text>
          </g>
        ))}
        <text
          x={W - PAD.right}
          y={H - 4}
          textAnchor="end"
          fontSize={10}
          fill="var(--muted-foreground)"
        >
          {Math.round(span)} s
        </text>
        {reference !== null && (
          <line
            x1={PAD.left}
            x2={W - PAD.right}
            y1={y(reference)}
            y2={y(reference)}
            stroke="var(--muted-foreground)"
            strokeWidth={1.5}
            strokeDasharray="4 4"
          />
        )}
        <path
          d={path}
          fill="none"
          stroke="var(--primary)"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {hover && (
          <>
            <line
              x1={x(hover.t)}
              x2={x(hover.t)}
              y1={PAD.top}
              y2={H - PAD.bottom}
              stroke="var(--muted-foreground)"
              strokeWidth={1}
            />
            <circle
              cx={x(hover.t)}
              cy={y(hover.value)}
              r={4}
              fill="var(--primary)"
              stroke="var(--card)"
              strokeWidth={2}
            />
          </>
        )}
        <rect
          x={PAD.left}
          y={0}
          width={W - PAD.left - PAD.right}
          height={H}
          fill="transparent"
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        />
      </svg>
    </figure>
  );
}
