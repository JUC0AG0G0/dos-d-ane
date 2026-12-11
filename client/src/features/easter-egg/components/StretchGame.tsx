import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/cn';

const BEST_KEY = 'dos-d-ane:etirement-best';

const MOVES = {
  up: { label: 'Bras au ciel', key: 'ArrowUp', Icon: ArrowUp },
  left: { label: 'Penche à gauche', key: 'ArrowLeft', Icon: ArrowLeft },
  right: { label: 'Penche à droite', key: 'ArrowRight', Icon: ArrowRight },
  down: { label: 'Rentre le menton', key: 'ArrowDown', Icon: ArrowDown },
} as const;

type Move = keyof typeof MOVES;
const ORDER: Move[] = ['up', 'left', 'right', 'down'];

type Phase = 'ready' | 'showing' | 'input' | 'over';

const randomMove = () => ORDER[Math.floor(Math.random() * ORDER.length)];

function readBest() {
  return Number(localStorage.getItem(BEST_KEY)) || 0;
}

function Pose({ move, active }: { move: Move; active: boolean }) {
  const color = active ? '#16a34a' : '#525252';
  const tilt = move === 'left' ? -18 : move === 'right' ? 18 : 0;
  const headX = move === 'down' ? 37 : 40;
  const arms =
    move === 'down'
      ? 'M40 34 L28 46 M40 34 L52 46'
      : 'M40 36 L33 34 L26 6 M40 36 L47 34 L54 6';
  return (
    <svg viewBox="0 0 80 96" className="h-full w-full" aria-hidden>
      <g transform={`rotate(${tilt} 40 70)`}>
        <circle cx={headX} cy={20} r="7" fill={color} />
        <path
          d={`M40 30 V68 ${arms}`}
          stroke={color}
          strokeWidth="6"
          strokeLinecap="round"
          fill="none"
        />
      </g>
      <path
        d="M40 68 L32 92 M40 68 L48 92"
        stroke={color}
        strokeWidth="6"
        strokeLinecap="round"
      />
      {move === 'down' && (
        <path
          d="M56 20 H48 M51 16 L47 20 L51 24"
          stroke={color}
          strokeWidth="2"
          fill="none"
        />
      )}
    </svg>
  );
}

export function StretchGame() {
  const [phase, setPhase] = useState<Phase>('ready');
  const [sequence, setSequence] = useState<Move[]>([]);
  const [position, setPosition] = useState(0);
  const [lit, setLit] = useState<{ move: Move; ok: boolean } | null>(null);
  const [best, setBest] = useState(readBest);
  const [record, setRecord] = useState(false);
  const flashTimer = useRef<number | undefined>(undefined);
  const nextTimer = useRef<number | undefined>(undefined);

  const start = useCallback(() => {
    setSequence([randomMove()]);
    setPosition(0);
    setRecord(false);
    setPhase('showing');
  }, []);

  useEffect(() => {
    if (phase !== 'showing') return;
    const on = Math.max(320, 650 - sequence.length * 25);
    const gap = 220;
    const timers: number[] = [];
    sequence.forEach((move, i) => {
      const at = 600 + i * (on + gap);
      timers.push(window.setTimeout(() => setLit({ move, ok: true }), at));
      timers.push(window.setTimeout(() => setLit(null), at + on));
    });
    timers.push(
      window.setTimeout(
        () => setPhase('input'),
        600 + sequence.length * (on + gap),
      ),
    );
    return () => timers.forEach(clearTimeout);
  }, [phase, sequence]);

  useEffect(
    () => () => {
      clearTimeout(flashTimer.current);
      clearTimeout(nextTimer.current);
    },
    [],
  );

  const press = useCallback(
    (move: Move) => {
      if (phase !== 'input') return;
      const ok = sequence[position] === move;
      setLit({ move, ok });
      clearTimeout(flashTimer.current);
      flashTimer.current = window.setTimeout(() => setLit(null), 250);

      if (!ok) {
        const score = sequence.length - 1;
        if (score > readBest()) {
          localStorage.setItem(BEST_KEY, String(score));
          setRecord(true);
        }
        setBest(Math.max(readBest(), score));
        setPhase('over');
        return;
      }
      if (position + 1 < sequence.length) {
        setPosition(position + 1);
        return;
      }
      setPosition(0);
      setPhase('ready');
      nextTimer.current = window.setTimeout(() => {
        setSequence((s) => [...s, randomMove()]);
        setPhase('showing');
      }, 500);
    },
    [phase, sequence, position],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((phase === 'over' || sequence.length === 0) && e.key === 'Enter') {
        e.preventDefault();
        start();
        return;
      }
      const move = ORDER.find((m) => MOVES[m].key === e.key);
      if (move) {
        e.preventDefault();
        press(move);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, sequence.length, press, start]);

  const status =
    phase === 'showing'
      ? 'Regarde bien l’enchaînement…'
      : phase === 'input'
        ? `À toi ! ${position} / ${sequence.length}`
        : sequence.length > 0 && phase === 'ready'
          ? 'Bravo, on rallonge !'
          : '';

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold">
          Série {Math.max(0, sequence.length - (phase === 'over' ? 1 : 0))}
        </span>
        <span className="text-muted-foreground">{status}</span>
        <span className="text-muted-foreground">Record {best}</span>
      </div>
      <div className="relative">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {ORDER.map((move) => {
            const { label, Icon } = MOVES[move];
            const active = lit?.move === move;
            return (
              <button
                key={move}
                type="button"
                onPointerDown={() => press(move)}
                className={cn(
                  'flex flex-col items-center gap-1 rounded-lg border bg-card p-2 transition-all select-none',
                  active &&
                    lit?.ok &&
                    'scale-105 border-primary bg-success shadow-md',
                  active && !lit?.ok && 'border-destructive bg-destructive/10',
                )}
              >
                <span className="h-28 w-24">
                  <Pose move={move} active={active && !!lit?.ok} />
                </span>
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Icon className="size-3" />
                  {label}
                </span>
              </button>
            );
          })}
        </div>
        {(phase === 'over' || sequence.length === 0) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-lg bg-background/90 p-4 text-center">
            {phase === 'over' ? (
              <>
                <p className="text-lg font-semibold">
                  Raté ! Série de {sequence.length - 1}
                  {record && ' : nouveau record 🎉'}
                </p>
                <p className="max-w-md text-sm text-muted-foreground">
                  Pour de vrai : fais ces mouvements lentement, sans forcer, et
                  arrête si ça fait mal.
                </p>
                <Button onClick={start} autoFocus>
                  Rejouer (Entrée)
                </Button>
              </>
            ) : (
              <>
                <p className="max-w-md text-sm">
                  L’âne coach montre un enchaînement d’étirements.{' '}
                  <strong>Refais-le dans l’ordre</strong> en cliquant ou avec
                  les flèches du clavier. Il s’allonge d’un mouvement à chaque
                  tour.
                </p>
                <Button onClick={start} autoFocus>
                  C’est parti
                </Button>
              </>
            )}
          </div>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Jeu pour se détendre, il ne remplace pas l’avis d’un professionnel de
        santé.
      </p>
    </div>
  );
}
