import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/cn';

const SEATS = 9;
const LIVES = 3;
const TICK_MS = 50;
const BEST_KEY = 'dos-d-ane:redresse-best';
const KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3'];
const NAMES = [
  'Léa',
  'Malik',
  'Inès',
  'Tom',
  'Zoé',
  'Yanis',
  'Chloé',
  'Noah',
  'Sarah',
];

const TIPS = [
  'Toutes les 30 à 60 minutes, change de position ou lève-toi.',
  'Rapproche le clavier pour ne pas avancer les épaules.',
  'Le haut de l’écran à hauteur des yeux évite de pencher la tête.',
  'Un dossier qui soutient le bas du dos aide à ne pas s’avachir.',
  'Aucune posture n’est parfaite longtemps : bouger reste le meilleur conseil.',
];

type Phase = 'ready' | 'playing' | 'over';

interface Seat {
  /** Début de l'avachissement (ms de jeu), null si la personne est droite. */
  since: number | null;
  /** Fin de l'animation de retour (rouge si raté, vert si redressé). */
  flash: { until: number; ok: boolean } | null;
}

const freshSeats = (): Seat[] =>
  Array.from({ length: SEATS }, () => ({ since: null, flash: null }));

/** Temps laissé pour redresser quelqu'un, de 2,4 s à 1 s. */
const limitAt = (t: number) => Math.max(1000, 2400 - t * 0.025);
/** Écart entre deux avachissements, de 1,2 s à 0,4 s. */
const spawnEvery = (t: number) => Math.max(400, 1200 - t * 0.02);

function readBest() {
  return Number(localStorage.getItem(BEST_KEY)) || 0;
}

function Coder({ hunch, color }: { hunch: number; color: string }) {
  const headX = 30 + hunch * 12;
  const headY = 16 + hunch * 12;
  const backX = 22 - hunch * 8;
  return (
    <svg viewBox="0 0 80 72" className="h-full w-full" aria-hidden>
      <rect x="54" y="30" width="20" height="14" rx="2" fill="#525252" />
      <rect x="62" y="44" width="4" height="8" fill="#525252" />
      <rect x="44" y="52" width="34" height="4" rx="1" fill="#a3a3a3" />
      <path d="M14 22 V56 H34" stroke="#a3a3a3" strokeWidth="4" fill="none" />
      <path
        d={`M26 52 Q${backX} ${36 - hunch * 6} ${headX - 2} ${headY + 8}`}
        stroke={color}
        strokeWidth="7"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d={`M${headX} ${headY + 12} L52 ${44 + hunch * 2}`}
        stroke={color}
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M27 54 H42 V68"
        stroke="#525252"
        strokeWidth="5"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx={headX} cy={headY} r="7" fill="#e0b48a" />
    </svg>
  );
}

export function StraightenGame() {
  const [phase, setPhase] = useState<Phase>('ready');
  const [seats, setSeats] = useState<Seat[]>(freshSeats);
  const [time, setTime] = useState(0);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(LIVES);
  const [best, setBest] = useState(readBest);
  const [tip, setTip] = useState('');
  const [record, setRecord] = useState(false);
  const game = useRef({
    time: 0,
    nextSpawn: 600,
    lives: LIVES,
    score: 0,
    seats: freshSeats(),
  });

  const start = useCallback(() => {
    game.current = {
      time: 0,
      nextSpawn: 600,
      lives: LIVES,
      score: 0,
      seats: freshSeats(),
    };
    setSeats(game.current.seats);
    setTime(0);
    setScore(0);
    setLives(LIVES);
    setRecord(false);
    setPhase('playing');
  }, []);

  useEffect(() => {
    if (phase !== 'playing') return;
    const timer = setInterval(() => {
      const g = game.current;
      g.time += TICK_MS;
      const now = g.time;
      const limit = limitAt(now);
      let missed = 0;
      g.seats = g.seats.map((seat) => {
        if (seat.since !== null && now - seat.since > limit) {
          missed += 1;
          return { since: null, flash: { until: now + 500, ok: false } };
        }
        if (seat.flash && seat.flash.until < now)
          return { ...seat, flash: null };
        return seat;
      });
      if (now >= g.nextSpawn) {
        g.nextSpawn = now + spawnEvery(now);
        const free = g.seats
          .map((seat, i) => (seat.since === null && !seat.flash ? i : -1))
          .filter((i) => i >= 0);
        if (free.length) {
          const i = free[Math.floor(Math.random() * free.length)];
          g.seats[i] = { since: now, flash: null };
        }
      }
      setSeats(g.seats);
      setTime(now);
      if (missed) {
        g.lives -= missed;
        setLives(Math.max(0, g.lives));
        if (g.lives <= 0) {
          const previous = readBest();
          if (g.score > previous) {
            localStorage.setItem(BEST_KEY, String(g.score));
            setRecord(true);
          }
          setBest(Math.max(previous, g.score));
          setTip(TIPS[Math.floor(Math.random() * TIPS.length)]);
          setPhase('over');
        }
      }
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [phase]);

  const straighten = useCallback(
    (index: number) => {
      if (phase !== 'playing') return;
      const g = game.current;
      const seat = g.seats[index];
      g.seats = [...g.seats];
      if (seat.since === null) {
        g.score = Math.max(0, g.score - 5);
        g.seats[index] = {
          since: null,
          flash: { until: g.time + 300, ok: false },
        };
      } else {
        const reaction = g.time - seat.since;
        g.score +=
          10 + Math.max(0, Math.round((limitAt(g.time) - reaction) / 100));
        g.seats[index] = {
          since: null,
          flash: { until: g.time + 400, ok: true },
        };
      }
      setSeats(g.seats);
      setScore(g.score);
    },
    [phase],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phase !== 'playing') {
        if (e.key === 'Enter') {
          e.preventDefault();
          start();
        }
        return;
      }
      const index = KEYS.indexOf(e.key);
      if (index >= 0) {
        e.preventDefault();
        straighten(index);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, start, straighten]);

  const limit = limitAt(time);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold">Score {score}</span>
        <span aria-label={`${lives} vies`}>
          {'💚'.repeat(lives)}
          <span className="opacity-25">{'💚'.repeat(LIVES - lives)}</span>
        </span>
        <span className="text-muted-foreground">Record {best}</span>
      </div>
      <div className="relative">
        <div className="grid grid-cols-3 gap-2">
          {seats.map((seat, i) => {
            const hunch =
              seat.since === null
                ? 0
                : Math.min(1, (time - seat.since) / limit);
            const color =
              hunch === 0 ? '#16a34a' : hunch < 0.6 ? '#d97706' : '#b42318';
            return (
              <button
                key={NAMES[i]}
                type="button"
                onPointerDown={() => straighten(i)}
                className={cn(
                  'relative flex h-28 flex-col items-center rounded-lg border bg-card p-1 transition-colors select-none',
                  seat.flash?.ok === true && 'border-primary bg-success',
                  seat.flash?.ok === false &&
                    'border-destructive bg-destructive/10',
                )}
              >
                <span className="h-20 w-24">
                  <Coder hunch={hunch} color={color} />
                </span>
                <span className="text-xs text-muted-foreground">
                  {NAMES[i]}{' '}
                  <kbd className="hidden rounded border px-1 sm:inline">
                    {KEYS[i]}
                  </kbd>
                </span>
              </button>
            );
          })}
        </div>
        {phase !== 'playing' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-lg bg-background/90 p-4 text-center">
            {phase === 'ready' ? (
              <>
                <p className="max-w-md text-sm">
                  Dès que quelqu’un se voûte, <strong>clique dessus</strong> (ou
                  tape son chiffre du pavé numérique) pour qu’il se redresse.
                  Trop tard et tu perds un cœur ; cliquer sur quelqu’un de droit
                  coûte des points.
                </p>
                <Button onClick={start} autoFocus>
                  Tout le monde droit !
                </Button>
              </>
            ) : (
              <>
                <p className="text-lg font-semibold">
                  Open space avachi ! Score {score}
                  {record && ' : nouveau record 🎉'}
                </p>
                <p className="max-w-md text-sm text-muted-foreground">
                  Conseil : {tip}
                </p>
                <Button onClick={start} autoFocus>
                  Rejouer (Entrée)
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
