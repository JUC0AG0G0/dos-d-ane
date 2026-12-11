import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

const W = 720;
const H = 260;
const GROUND = 200;
const DONKEY_X = 140;
const SAFE_SPEED = 190;
const MIN_SPEED = 90;
const ACCEL = 220;
const BRAKE = 750;
const BEST_KEY = 'dos-d-ane:hihan-best';

const TIPS = [
  'Toutes les heures, lève-toi et marche quelques minutes.',
  'Haut de l’écran à hauteur des yeux, à une longueur de bras.',
  'Pieds à plat au sol, genoux à peu près à angle droit.',
  'Épaules relâchées, coudes près du corps pendant la frappe.',
  'Dos appuyé contre le dossier, le bas du dos soutenu.',
  'Roule doucement les épaules vers l’arrière, 10 fois.',
];

type Phase = 'ready' | 'playing' | 'over';

interface Bump {
  x: number;
  passed: boolean;
}

interface World {
  speed: number;
  distance: number;
  bonus: number;
  posture: number;
  elapsed: number;
  bumps: Bump[];
  braking: boolean;
  hop: number;
  shake: number;
  message: { text: string; color: string; ttl: number } | null;
}

function newWorld(): World {
  return {
    speed: 200,
    distance: 0,
    bonus: 0,
    posture: 100,
    elapsed: 0,
    bumps: [{ x: W + 200, passed: false }],
    braking: false,
    hop: 0,
    shake: 0,
    message: null,
  };
}

const score = (w: World) => Math.floor(w.distance / 20) + w.bonus;

function readBest() {
  return Number(localStorage.getItem(BEST_KEY)) || 0;
}

function step(w: World, dt: number) {
  w.elapsed += dt;
  const maxSpeed = Math.min(260 + w.elapsed * 7, 640);
  w.speed = w.braking
    ? Math.max(MIN_SPEED, w.speed - BRAKE * dt)
    : Math.min(maxSpeed, w.speed + ACCEL * dt);
  w.distance += w.speed * dt;
  w.posture -= dt * 1.2;
  w.hop = Math.max(0, w.hop - dt);
  w.shake = Math.max(0, w.shake - dt);
  if (w.message) {
    w.message.ttl -= dt;
    if (w.message.ttl <= 0) w.message = null;
  }

  for (const bump of w.bumps) {
    bump.x -= w.speed * dt;
    if (!bump.passed && bump.x <= DONKEY_X) {
      bump.passed = true;
      if (w.speed > SAFE_SPEED) {
        w.posture -= 34;
        w.shake = 0.4;
        w.speed *= 0.6;
        w.message = { text: 'Aïe, les lombaires !', color: '#b42318', ttl: 1 };
      } else {
        w.posture = Math.min(100, w.posture + 8);
        w.bonus += 25;
        w.hop = 0.35;
        w.message = { text: 'Tout en douceur +25', color: '#166534', ttl: 1 };
      }
    }
  }
  w.bumps = w.bumps.filter((b) => b.x > -80);
  const last = w.bumps[w.bumps.length - 1];
  const gap = 380 + Math.random() * 520;
  if (!last || last.x < W - gap) w.bumps.push({ x: W + 60, passed: false });
}

function drawDonkey(ctx: CanvasRenderingContext2D, w: World) {
  const hunch = (1 - Math.max(0, w.posture) / 100) * 26;
  const gait = (w.distance / 18) % (Math.PI * 2);
  const lift = w.hop > 0 ? Math.sin((w.hop / 0.35) * Math.PI) * 14 : 0;
  const x = DONKEY_X;
  const y = GROUND - 30 - lift;

  ctx.save();
  ctx.strokeStyle = '#5b5b5b';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  [
    [-26, 0],
    [-16, Math.PI],
    [16, Math.PI / 2],
    [26, (Math.PI * 3) / 2],
  ].forEach(([dx, phase]) => {
    const swing = Math.sin(gait + phase) * 7;
    ctx.beginPath();
    ctx.moveTo(x + dx, y + 8);
    ctx.lineTo(x + dx + swing, y + 30 + lift);
    ctx.stroke();
  });

  ctx.fillStyle = '#9a9a9a';
  ctx.beginPath();
  ctx.moveTo(x - 36, y + 10);
  ctx.quadraticCurveTo(x - 40, y - 10, x - 30, y - 14);
  ctx.quadraticCurveTo(x, y - 18 - hunch * 1.6, x + 30, y - 14);
  ctx.quadraticCurveTo(x + 40, y - 6, x + 36, y + 10);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#5b5b5b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 36, y - 6);
  ctx.quadraticCurveTo(x - 50, y, x - 46, y + 14);
  ctx.stroke();

  const headDrop = hunch * 0.9;
  ctx.fillStyle = '#9a9a9a';
  ctx.beginPath();
  ctx.moveTo(x + 26, y - 10);
  ctx.lineTo(x + 42, y - 34 + headDrop);
  ctx.lineTo(x + 52, y - 30 + headDrop);
  ctx.lineTo(x + 36, y + 2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x + 56, y - 30 + headDrop, 16, 9, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6f6f6f';
  ctx.beginPath();
  ctx.ellipse(x + 66, y - 25 + headDrop, 6, 5, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9a9a9a';
  for (const tilt of [-0.5, -0.15]) {
    ctx.beginPath();
    ctx.ellipse(x + 44, y - 46 + headDrop, 4, 12, tilt, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#0a0a0a';
  ctx.beginPath();
  ctx.arc(x + 56, y - 33 + headDrop, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBump(ctx: CanvasRenderingContext2D, x: number) {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, GROUND, 30, 12, 0, Math.PI, 0);
  ctx.clip();
  ctx.fillStyle = '#facc15';
  ctx.fillRect(x - 30, GROUND - 12, 60, 12);
  ctx.fillStyle = '#0a0a0a';
  for (let i = -30; i < 30; i += 15) ctx.fillRect(x + i, GROUND - 12, 7, 12);
  ctx.restore();

  const sx = x - 150;
  ctx.fillStyle = '#525252';
  ctx.fillRect(sx - 2, GROUND - 70, 4, 52);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#b42318';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(sx, GROUND - 98);
  ctx.lineTo(sx + 18, GROUND - 66);
  ctx.lineTo(sx - 18, GROUND - 66);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#0a0a0a';
  ctx.beginPath();
  ctx.ellipse(sx, GROUND - 72, 8, 6, 0, Math.PI, 0);
  ctx.fill();
}

function draw(ctx: CanvasRenderingContext2D, w: World, best: number) {
  ctx.save();
  if (w.shake > 0) {
    ctx.translate((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8);
  }
  ctx.fillStyle = '#f3faf5';
  ctx.fillRect(-10, -10, W + 20, H + 20);

  ctx.fillStyle = '#dcfce7';
  for (let i = 0; i < 4; i++) {
    const span = W + 280;
    const hx = (((i * 260 - w.distance * 0.2) % span) + span) % span;
    ctx.beginPath();
    ctx.ellipse(hx - 140, GROUND, 140, 60, 0, Math.PI, 0);
    ctx.fill();
  }

  ctx.fillStyle = '#d4d4d4';
  ctx.fillRect(-10, GROUND, W + 20, H - GROUND + 10);
  ctx.fillStyle = '#ffffff';
  const offset = w.distance % 60;
  for (let x = -offset; x < W; x += 60) ctx.fillRect(x, GROUND + 28, 30, 4);

  for (const bump of w.bumps) drawBump(ctx, bump.x);
  drawDonkey(ctx, w);
  ctx.restore();

  ctx.fillStyle = '#0a0a0a';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Score ${score(w)}`, 16, 28);
  ctx.fillStyle = '#525252';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`Record ${best}`, 16, 48);

  const barX = W - 196;
  ctx.textAlign = 'right';
  ctx.fillText('Dos', barX - 8, 30);
  ctx.fillText('Vitesse', barX - 8, 54);
  ctx.fillStyle = '#e5e5e5';
  ctx.fillRect(barX, 20, 180, 12);
  ctx.fillRect(barX, 44, 180, 12);
  const p = Math.max(0, w.posture) / 100;
  ctx.fillStyle = p > 0.6 ? '#16a34a' : p > 0.3 ? '#d97706' : '#b42318';
  ctx.fillRect(barX, 20, 180 * p, 12);
  const s = Math.min(1, w.speed / 640);
  ctx.fillStyle = w.speed > SAFE_SPEED ? '#d97706' : '#16a34a';
  ctx.fillRect(barX, 44, 180 * s, 12);
  ctx.fillStyle = '#0a0a0a';
  ctx.fillRect(barX + (180 * SAFE_SPEED) / 640, 40, 2, 20);

  if (w.message) {
    ctx.globalAlpha = Math.min(1, w.message.ttl * 2);
    ctx.fillStyle = w.message.color;
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(w.message.text, DONKEY_X + 40, GROUND - 110);
    ctx.globalAlpha = 1;
  }
}

export function DonkeyGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const world = useRef<World>(newWorld());
  const phaseRef = useRef<Phase>('ready');
  const bestRef = useRef(0);
  const [phase, setPhase] = useState<Phase>('ready');
  const [best, setBest] = useState(readBest);
  const [result, setResult] = useState({ score: 0, tip: '', record: false });

  const start = useCallback(() => {
    world.current = newWorld();
    phaseRef.current = 'playing';
    setPhase('playing');
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    bestRef.current = readBest();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const w = world.current;
      if (phaseRef.current === 'playing') {
        step(w, dt);
        if (w.posture <= 0) {
          phaseRef.current = 'over';
          const final = score(w);
          const previous = bestRef.current;
          if (final > previous) {
            bestRef.current = final;
            localStorage.setItem(BEST_KEY, String(final));
          }
          setBest(bestRef.current);
          setResult({
            score: final,
            tip: TIPS[Math.floor(Math.random() * TIPS.length)],
            record: final > previous,
          });
          setPhase('over');
        }
      }
      draw(ctx, w, bestRef.current);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const isBrakeKey = (e: KeyboardEvent) =>
      e.code === 'Space' || e.key === 'ArrowDown' || e.key === 'ArrowLeft';
    const onDown = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'playing') {
        if (e.key === 'Enter') {
          e.preventDefault();
          start();
        }
        return;
      }
      if (isBrakeKey(e)) {
        e.preventDefault();
        world.current.braking = true;
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (isBrakeKey(e)) world.current.braking = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [start]);

  const brakeOn = () => {
    world.current.braking = true;
  };
  const brakeOff = () => {
    world.current.braking = false;
  };

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-lg border">
        <canvas
          ref={canvasRef}
          className="block aspect-[72/26] w-full touch-none select-none"
          onPointerDown={brakeOn}
          onPointerUp={brakeOff}
          onPointerLeave={brakeOff}
          onPointerCancel={brakeOff}
          aria-label="Mini-jeu : un âne trotte sur une route à ralentisseurs"
        />
        {phase !== 'playing' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/85 p-4 text-center">
            {phase === 'ready' ? (
              <>
                <p className="max-w-md text-sm">
                  L’âne accélère tout seul. <strong>Maintiens Espace</strong>{' '}
                  (ou le doigt sur la route) pour freiner sous le trait avant
                  chaque dos d’âne. Trop vite, et c’est son dos qui trinque.
                </p>
                <Button onClick={start} autoFocus>
                  Hi-han, on y va !
                </Button>
              </>
            ) : (
              <>
                <p className="text-lg font-semibold">
                  Dos en compote ! Score {result.score}
                  {result.record && ' : nouveau record 🎉'}
                </p>
                <p className="max-w-md text-sm text-muted-foreground">
                  Conseil de l’âne : {result.tip}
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
        Record {best} · Jeu pour se détendre, il ne remplace pas l’avis d’un
        professionnel de santé.
      </p>
    </div>
  );
}
