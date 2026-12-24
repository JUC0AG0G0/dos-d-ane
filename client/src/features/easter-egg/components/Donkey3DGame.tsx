import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Button } from '@/components/ui/button';
import { buildDonkey } from './balade/donkey';
import { random } from './balade/noise';
import { Particles } from './balade/particles';
import {
  animateCarrot,
  createBumpFactory,
  createCarrotFactory,
  createGuide,
} from './balade/props';
import { ARENA, buildWorld, SKY_HORIZON } from './balade/world';

const BEST_KEY = 'dos-d-ane:balade-best';
const DURATION = 60;
const CARROTS = 5;
const BUMPS = 12;
const SAFE_SPEED = 3;
const MAX_SPEED = 8;

type Phase = 'ready' | 'playing' | 'over';
type Control = 'up' | 'down' | 'left' | 'right' | 'brake';

const KEYMAP: Record<string, Control> = {
  ArrowUp: 'up',
  z: 'up',
  w: 'up',
  ArrowDown: 'down',
  s: 'down',
  ArrowLeft: 'left',
  q: 'left',
  a: 'left',
  ArrowRight: 'right',
  d: 'right',
  ' ': 'brake',
};

interface Hud {
  score: number;
  time: number;
  back: number;
  speed: number;
  message: string;
}

function readBest() {
  return Number(localStorage.getItem(BEST_KEY)) || 0;
}

export default function Donkey3DGame() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [controls] = useState(() => new Set<Control>());
  const phaseRef = useRef<Phase>('ready');
  const resetRef = useRef<() => void>(() => undefined);
  const [phase, setPhase] = useState<Phase>('ready');
  const [hud, setHud] = useState<Hud>({
    score: 0,
    time: DURATION,
    back: 3,
    speed: 0,
    message: '',
  });
  const [best, setBest] = useState(readBest);
  const [result, setResult] = useState({ score: 0, reason: '', record: false });

  useEffect(() => {
    const freeSpot = (avoid: THREE.Vector3, minDistance: number) => {
      const spot = new THREE.Vector3();
      do {
        spot.set(
          random(-ARENA + 2, ARENA - 2),
          0,
          random(-ARENA + 2, ARENA - 2),
        );
      } while (spot.distanceTo(avoid) < minDistance);
      return spot;
    };

    const mount = mountRef.current;
    if (!mount) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    mount.appendChild(renderer.domElement);
    renderer.domElement.className = 'block h-full w-full';

    const scene = new THREE.Scene();
    scene.background = SKY_HORIZON.clone();
    scene.fog = new THREE.Fog(SKY_HORIZON, 45, 280);

    const camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 900);
    scene.add(new THREE.HemisphereLight('#dff3ff', '#5b7a2e', 1.4));
    const sun = new THREE.DirectionalLight('#fff1d6', 2.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 3;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, {
      left: -22,
      right: 22,
      top: 22,
      bottom: -22,
      near: 1,
      far: 90,
    });
    scene.add(sun, sun.target);

    const updateWorld = buildWorld(scene);

    const {
      root: donkey,
      update: animateDonkey,
      land: shakeDonkey,
    } = buildDonkey();
    scene.add(donkey);

    const dust = new Particles({
      count: 260,
      color: '#c9a77c',
      size: 0.55,
      gravity: -0.4,
    });
    const sparkles = new Particles({
      count: 160,
      color: '#fde68a',
      size: 0.35,
      gravity: 3,
      additive: true,
    });
    scene.add(dust.points, sparkles.points);

    const { guide, arrow } = createGuide();
    scene.add(guide);

    const makeBump = createBumpFactory();
    const bumps: THREE.Group[] = [];
    for (let i = 0; i < BUMPS; i++) {
      const bump = makeBump();
      scene.add(bump);
      bumps.push(bump);
    }
    const makeCarrot = createCarrotFactory();
    const carrots: THREE.Group[] = [];
    for (let i = 0; i < CARROTS; i++) {
      const carrot = makeCarrot();
      scene.add(carrot);
      carrots.push(carrot);
    }

    const state = {
      heading: 0,
      speed: 0,
      turn: 0,
      score: 0,
      time: DURATION,
      back: 3,
      stun: 0,
      bounce: 0,
      shake: 0,
      dustTimer: 0,
      message: '',
      messageTtl: 0,
      lastBump: null as THREE.Group | null,
      hudTimer: 0,
    };

    const reset = () => {
      Object.assign(state, {
        heading: 0,
        speed: 0,
        turn: 0,
        score: 0,
        time: DURATION,
        back: 3,
        stun: 0,
        bounce: 0,
        shake: 0,
        message: '',
        messageTtl: 0,
        lastBump: null,
      });
      donkey.position.set(0, 0, 0);
      for (const bump of bumps) {
        bump.position.copy(freeSpot(donkey.position, 5));
        bump.rotation.y = random(0, Math.PI);
      }
      for (const carrot of carrots) {
        carrot.position.copy(freeSpot(donkey.position, 4));
        carrot.userData.pop = 0;
      }
      camera.position.set(0, 5, -8);
    };
    reset();
    resetRef.current = reset;

    const say = (message: string) => {
      state.message = message;
      state.messageTtl = 1.2;
    };

    const end = (reason: string) => {
      phaseRef.current = 'over';
      const previous = readBest();
      if (state.score > previous) {
        localStorage.setItem(BEST_KEY, String(state.score));
      }
      setBest(Math.max(previous, state.score));
      setResult({ score: state.score, reason, record: state.score > previous });
      setPhase('over');
    };

    const resize = () => {
      const width = mount.clientWidth;
      const height = mount.clientHeight;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      const pixels = height * renderer.getPixelRatio();
      dust.setViewportHeight(pixels);
      sparkles.setViewportHeight(pixels);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(mount);
    resize();

    const local = new THREE.Vector3();
    const target = new THREE.Vector3();
    const look = new THREE.Vector3();
    const forward = new THREE.Vector3();
    const spot = new THREE.Vector3();
    const velocity = new THREE.Vector3();

    const burst = (
      particles: Particles,
      origin: THREE.Vector3,
      count: number,
      force: number,
      lift: number,
      duration: number,
    ) => {
      for (let i = 0; i < count; i++) {
        const angle = random(0, Math.PI * 2);
        velocity.set(
          Math.cos(angle) * force * random(0.4, 1),
          lift * random(0.5, 1),
          Math.sin(angle) * force * random(0.4, 1),
        );
        particles.emit(origin, velocity, duration * random(0.6, 1));
      }
    };

    let frame = 0;
    let last = performance.now();
    let elapsed = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      elapsed += dt;
      const input = controls;
      const playing = phaseRef.current === 'playing';
      let turn = 0;

      if (playing) {
        state.time -= dt;
        state.stun = Math.max(0, state.stun - dt);
        if (state.stun === 0) {
          if (input.has('left')) turn += 1;
          if (input.has('right')) turn -= 1;
          state.heading += turn * 2.6 * dt;
          if (input.has('brake')) {
            state.speed *= Math.exp(-6 * dt);
          } else if (input.has('up')) {
            state.speed = Math.min(MAX_SPEED, state.speed + 6 * dt);
          } else if (input.has('down')) {
            state.speed = Math.max(-2.5, state.speed - 8 * dt);
          } else {
            state.speed *= Math.exp(-1.5 * dt);
          }
        } else {
          state.speed *= Math.exp(-8 * dt);
        }

        donkey.position.x += Math.sin(state.heading) * state.speed * dt;
        donkey.position.z += Math.cos(state.heading) * state.speed * dt;
        donkey.position.x = THREE.MathUtils.clamp(
          donkey.position.x,
          -ARENA,
          ARENA,
        );
        donkey.position.z = THREE.MathUtils.clamp(
          donkey.position.z,
          -ARENA,
          ARENA,
        );

        for (const carrot of carrots) {
          if (carrot.position.distanceTo(donkey.position) < 1.4) {
            state.score += 1;
            say('Miam ! +1 🥕');
            spot.copy(carrot.position).setY(0.8);
            burst(sparkles, spot, 28, 4, 4, 0.9);
            carrot.position.copy(freeSpot(donkey.position, 8));
            carrot.userData.pop = 0;
          }
        }

        let onBump: THREE.Group | null = null;
        for (const bump of bumps) {
          local.copy(donkey.position);
          bump.worldToLocal(local);
          if (Math.abs(local.x) < 1.6 && Math.abs(local.z) < 0.6) onBump = bump;
        }
        if (onBump && onBump !== state.lastBump) {
          spot.copy(donkey.position).setY(0.2);
          if (Math.abs(state.speed) > SAFE_SPEED) {
            state.back -= 1;
            state.stun = 0.9;
            state.bounce = 0.6;
            state.shake = 0.5;
            shakeDonkey(1);
            burst(dust, spot, 30, 3.5, 2, 1.2);
            say('Aïe, le dos !');
          } else {
            state.bounce = 0.3;
            shakeDonkey(0.3);
            burst(dust, spot, 6, 0.8, 0.6, 0.8);
            say('En douceur 👍');
          }
        }
        state.lastBump = onBump;

        if (state.back <= 0)
          end('Dos en compote : trop de dos d’âne pris à fond.');
        else if (state.time <= 0) end('Temps écoulé !');
      }

      state.turn += (turn - state.turn) * Math.min(1, dt * 8);
      state.bounce = Math.max(0, state.bounce - dt);
      state.shake = Math.max(0, state.shake - dt);
      state.messageTtl = Math.max(0, state.messageTtl - dt);

      forward.set(Math.sin(state.heading), 0, Math.cos(state.heading));
      state.dustTimer -= dt * Math.abs(state.speed);
      if (state.dustTimer <= 0 && Math.abs(state.speed) > 1.5) {
        state.dustTimer = 0.6;
        spot
          .copy(donkey.position)
          .addScaledVector(forward, -0.6)
          .add(local.set(random(-0.3, 0.3), 0.1, random(-0.3, 0.3)));
        velocity.set(random(-0.3, 0.3), random(0.3, 0.8), random(-0.3, 0.3));
        dust.emit(spot, velocity, random(0.6, 1.1));
      }

      donkey.rotation.y = state.heading;
      donkey.position.y =
        state.bounce > 0 ? Math.sin((state.bounce / 0.6) * Math.PI) * 0.5 : 0;
      animateDonkey(dt, {
        speed: state.speed,
        turn: state.turn,
        hunch: (3 - state.back) / 3,
        stun: state.stun,
        elapsed,
      });

      let nearest: THREE.Group | null = null;
      let nearestDistance = Infinity;
      for (const carrot of carrots) {
        animateCarrot(carrot, elapsed, dt);
        const distance = carrot.position.distanceTo(donkey.position);
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearest = carrot;
        }
      }
      guide.visible = playing && nearest !== null && nearestDistance > 5;
      if (nearest) {
        guide.position.set(donkey.position.x, 0, donkey.position.z);
        guide.rotation.y = Math.atan2(
          nearest.position.x - donkey.position.x,
          nearest.position.z - donkey.position.z,
        );
        arrow.material.opacity = 0.55 + Math.sin(elapsed * 6) * 0.3;
      }

      updateWorld(elapsed, dt);
      dust.update(dt);
      sparkles.update(dt);

      if (phaseRef.current === 'ready') {
        target.set(
          Math.sin(elapsed * 0.25) * 9,
          3.2 + Math.sin(elapsed * 0.4) * 0.8,
          Math.cos(elapsed * 0.25) * 9,
        );
        look.set(0, 1.3, 0);
      } else {
        const behind = playing ? 7.5 + Math.abs(state.speed) * 0.25 : 6;
        target
          .copy(donkey.position)
          .addScaledVector(forward, -behind)
          .add(local.set(0, 3.6, 0));
        target.x = THREE.MathUtils.clamp(target.x, -ARENA, ARENA);
        target.z = THREE.MathUtils.clamp(target.z, -ARENA, ARENA);
        look.copy(donkey.position).addScaledVector(forward, 2.5).setY(1.3);
      }
      camera.position.lerp(target, 1 - Math.exp(-dt * 3.5));
      if (state.shake > 0) {
        const amount = state.shake * 0.35;
        camera.position.add(
          local.set(random(-amount, amount), random(-amount, amount), 0),
        );
      }
      camera.lookAt(look);
      const fov = 58 + Math.min(1, Math.abs(state.speed) / MAX_SPEED) * 10;
      if (Math.abs(camera.fov - fov) > 0.05) {
        camera.fov += (fov - camera.fov) * Math.min(1, dt * 3);
        camera.updateProjectionMatrix();
      }

      sun.position.copy(donkey.position).add(local.set(18, 30, 24));
      sun.target.position.copy(donkey.position);

      renderer.render(scene, camera);

      state.hudTimer -= dt;
      if (playing && state.hudTimer <= 0) {
        state.hudTimer = 0.1;
        setHud({
          score: state.score,
          time: Math.max(0, Math.ceil(state.time)),
          back: state.back,
          speed: Math.abs(state.speed),
          message: state.messageTtl > 0 ? state.message : '',
        });
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material)
            ? object.material
            : [object.material];
          materials.forEach((m) => {
            m.map?.dispose();
            m.dispose();
          });
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [controls]);

  const start = useCallback(() => {
    resetRef.current();
    controls.clear();
    phaseRef.current = 'playing';
    setHud({ score: 0, time: DURATION, back: 3, speed: 0, message: '' });
    setPhase('playing');
  }, [controls]);

  useEffect(() => {
    const control = (e: KeyboardEvent) =>
      KEYMAP[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    const onDown = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'playing') {
        if (e.key === 'Enter') {
          e.preventDefault();
          start();
        }
        return;
      }
      const c = control(e);
      if (c) {
        e.preventDefault();
        controls.add(c);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      const c = control(e);
      if (c) controls.delete(c);
    };
    const onBlur = () => controls.clear();
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [controls, start]);

  const touch = (c: Control) => ({
    onPointerDown: () => controls.add(c),
    onPointerUp: () => controls.delete(c),
    onPointerLeave: () => controls.delete(c),
    onPointerCancel: () => controls.delete(c),
  });

  return (
    <div className="space-y-3">
      <div className="relative aspect-video overflow-hidden rounded-lg border">
        <div ref={mountRef} className="absolute inset-0" />
        {phase === 'playing' && (
          <>
            <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-between p-3 text-sm font-semibold">
              <span className="rounded-md bg-card/80 px-2 py-1">
                🥕 {hud.score}
              </span>
              <span className="rounded-md bg-card/80 px-2 py-1">
                ⏱ {hud.time} s
              </span>
              <span className="rounded-md bg-card/80 px-2 py-1">
                Dos {'💚'.repeat(hud.back)}
                <span className="opacity-25">{'💚'.repeat(3 - hud.back)}</span>
              </span>
            </div>
            <div className="pointer-events-none absolute bottom-3 left-3 w-48 rounded-md bg-card/80 px-2 py-1.5 text-xs">
              <div className="flex justify-between">
                <span className="mr-2">Vitesse</span>
                <span
                  className={
                    hud.speed > SAFE_SPEED
                      ? 'text-warning-icon'
                      : 'text-primary'
                  }
                >
                  {hud.speed > SAFE_SPEED ? 'trop vite !' : 'au pas'}
                </span>
              </div>
              <div className="relative mt-1 h-1.5 rounded-full bg-muted">
                <div
                  className={`h-full rounded-full transition-[width] duration-100 ${
                    hud.speed > SAFE_SPEED ? 'bg-warning-icon' : 'bg-primary'
                  }`}
                  style={{ width: `${(hud.speed / MAX_SPEED) * 100}%` }}
                />
                <div
                  className="absolute -top-0.5 h-2.5 w-0.5 bg-foreground/60"
                  style={{ left: `${(SAFE_SPEED / MAX_SPEED) * 100}%` }}
                />
              </div>
            </div>
            {hud.message && (
              <p className="pointer-events-none absolute inset-x-0 top-1/3 text-center text-2xl font-bold text-foreground drop-shadow">
                {hud.message}
              </p>
            )}
            <div className="absolute right-3 bottom-3 grid grid-cols-3 gap-1 sm:hidden">
              <span />
              <Button size="icon" variant="secondary" {...touch('up')}>
                ↑
              </Button>
              <span />
              <Button size="icon" variant="secondary" {...touch('left')}>
                ←
              </Button>
              <Button size="icon" variant="secondary" {...touch('down')}>
                ↓
              </Button>
              <Button size="icon" variant="secondary" {...touch('right')}>
                →
              </Button>
            </div>
          </>
        )}
        {phase !== 'playing' && (
          <div className="absolute inset-0 flex flex-col items-center justify-end gap-3 bg-gradient-to-t from-background/95 via-background/40 to-transparent p-6 text-center">
            {phase === 'ready' ? (
              <>
                <p className="max-w-md text-sm">
                  Promène l’âne avec les <strong>flèches</strong> (ou ZQSD) et
                  ramasse un maximum de carottes en {DURATION} s. Les dos d’âne
                  se passent <strong>au pas</strong> : freine avec Espace ou ↓,
                  sinon c’est son dos qui prend.
                </p>
                <Button onClick={start} autoFocus>
                  En route !
                </Button>
              </>
            ) : (
              <>
                <p className="text-lg font-semibold">
                  {result.reason} {result.score} carotte
                  {result.score > 1 ? 's' : ''}
                  {result.record && ' : nouveau record 🎉'}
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
        Record {best} 🥕 · Jeu pour se détendre, il ne remplace pas l’avis d’un
        professionnel de santé.
      </p>
    </div>
  );
}
