import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Button } from '@/components/ui/button';

const BEST_KEY = 'dos-d-ane:balade-best';
const DURATION = 60;
const ARENA = 26;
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

const random = (min: number, max: number) => min + Math.random() * (max - min);

function mat(color: string) {
  return new THREE.MeshLambertMaterial({ color });
}

function box(w: number, h: number, d: number, material: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.castShadow = true;
  return mesh;
}

/** L'âne, tourné vers +z. Renvoie ses pattes (pour la marche) et sa bosse. */
function buildDonkey() {
  const grey = mat('#9a9a9a');
  const dark = mat('#5b5b5b');
  const light = mat('#d4d4d4');
  const donkey = new THREE.Group();

  const body = box(0.75, 0.7, 1.6, grey);
  body.position.y = 1.15;
  donkey.add(body);

  const belly = box(0.6, 0.15, 1.2, light);
  belly.position.set(0, 0.78, 0);
  donkey.add(belly);

  const hump = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), grey);
  hump.position.set(0, 1.45, -0.1);
  hump.scale.set(1, 0.05, 1.4);
  hump.castShadow = true;
  donkey.add(hump);

  const neck = box(0.4, 0.8, 0.45, grey);
  neck.position.set(0, 1.6, 0.8);
  neck.rotation.x = 0.5;
  donkey.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 2.0, 1.05);
  const skull = box(0.45, 0.45, 0.7, grey);
  skull.position.z = 0.2;
  const muzzle = box(0.4, 0.35, 0.3, dark);
  muzzle.position.set(0, -0.05, 0.6);
  head.add(skull, muzzle);
  for (const side of [-1, 1]) {
    const ear = box(0.1, 0.55, 0.15, grey);
    ear.position.set(side * 0.15, 0.45, 0);
    ear.rotation.z = side * -0.25;
    head.add(ear);
    const eye = box(0.05, 0.08, 0.08, mat('#0a0a0a'));
    eye.position.set(side * 0.23, 0.08, 0.3);
    head.add(eye);
  }
  donkey.add(head);

  const mane = box(0.08, 0.15, 0.8, dark);
  mane.position.set(0, 1.95, 0.7);
  mane.rotation.x = 0.5;
  donkey.add(mane);

  const tail = box(0.08, 0.6, 0.08, dark);
  tail.position.set(0, 1.0, -0.85);
  tail.rotation.x = -0.4;
  donkey.add(tail);

  const legs: THREE.Group[] = [];
  for (const [x, z] of [
    [-0.25, 0.6],
    [0.25, 0.6],
    [-0.25, -0.6],
    [0.25, -0.6],
  ]) {
    const hip = new THREE.Group();
    hip.position.set(x, 0.85, z);
    const leg = box(0.16, 0.85, 0.16, grey);
    leg.position.y = -0.42;
    const hoof = box(0.18, 0.1, 0.2, dark);
    hoof.position.y = -0.82;
    hip.add(leg, hoof);
    donkey.add(hip);
    legs.push(hip);
  }

  return { donkey, legs, hump, head };
}

function buildCarrot() {
  const carrot = new THREE.Group();
  const root = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.8, 10),
    mat('#f97316'),
  );
  root.rotation.x = Math.PI;
  const leaves = new THREE.Mesh(
    new THREE.ConeGeometry(0.15, 0.35, 6),
    mat('#16a34a'),
  );
  leaves.position.y = 0.55;
  carrot.add(root, leaves);
  carrot.children.forEach((c) => (c.castShadow = true));
  return carrot;
}

function stripedTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 ? '#0a0a0a' : '#facc15';
    ctx.fillRect(0, i * 8, 8, 8);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildBump(material: THREE.Material) {
  const bump = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.4, 3, 16, 1, false, 0, Math.PI),
    material,
  );
  bump.rotation.z = Math.PI / 2;
  const holder = new THREE.Group();
  holder.add(bump);
  bump.receiveShadow = true;
  return holder;
}

function buildTree() {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.25, 1.2),
    mat('#92400e'),
  );
  trunk.position.y = 0.6;
  const top = new THREE.Mesh(
    new THREE.ConeGeometry(1.1, 2.4, 8),
    mat('#15803d'),
  );
  top.position.y = 2.2;
  trunk.castShadow = top.castShadow = true;
  tree.add(trunk, top);
  return tree;
}

function freeSpot(avoid: THREE.Vector3, minDistance = 6) {
  const spot = new THREE.Vector3();
  do {
    spot.set(random(-ARENA + 2, ARENA - 2), 0, random(-ARENA + 2, ARENA - 2));
  } while (spot.distanceTo(avoid) < minDistance);
  return spot;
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
    const mount = mountRef.current;
    if (!mount) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    mount.appendChild(renderer.domElement);
    renderer.domElement.className = 'block h-full w-full';

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#cfeedd');
    scene.fog = new THREE.Fog('#cfeedd', 25, 60);

    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 200);
    scene.add(new THREE.HemisphereLight('#ffffff', '#4d7c0f', 1.6));
    const sun = new THREE.DirectionalLight('#ffffff', 1.8);
    sun.position.set(12, 20, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, {
      left: -30,
      right: 30,
      top: 30,
      bottom: -30,
    });
    scene.add(sun);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(ARENA * 2 + 20, ARENA * 2 + 20),
      mat('#86c98f'),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const fence = mat('#a16207');
    for (let i = -ARENA; i <= ARENA; i += 2) {
      for (const [x, z] of [
        [i, -ARENA - 1],
        [i, ARENA + 1],
        [-ARENA - 1, i],
        [ARENA + 1, i],
      ]) {
        const post = box(0.2, 1, 0.2, fence);
        post.position.set(x, 0.5, z);
        scene.add(post);
      }
    }
    for (let i = 0; i < 18; i++) {
      const tree = buildTree();
      const angle = random(0, Math.PI * 2);
      const radius = random(ARENA + 4, ARENA + 9);
      tree.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      scene.add(tree);
    }

    const { donkey, legs, hump, head } = buildDonkey();
    scene.add(donkey);

    const bumpMaterial = new THREE.MeshLambertMaterial({
      map: stripedTexture(),
    });
    const bumps: THREE.Group[] = [];
    for (let i = 0; i < BUMPS; i++) {
      const bump = buildBump(bumpMaterial);
      scene.add(bump);
      bumps.push(bump);
    }
    const carrots: THREE.Group[] = [];
    for (let i = 0; i < CARROTS; i++) {
      const carrot = buildCarrot();
      scene.add(carrot);
      carrots.push(carrot);
    }

    const state = {
      heading: 0,
      speed: 0,
      score: 0,
      time: DURATION,
      back: 3,
      stun: 0,
      bounce: 0,
      gait: 0,
      message: '',
      messageTtl: 0,
      lastBump: null as THREE.Group | null,
      hudTimer: 0,
    };

    const reset = () => {
      Object.assign(state, {
        heading: 0,
        speed: 0,
        score: 0,
        time: DURATION,
        back: 3,
        stun: 0,
        bounce: 0,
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
    };
    const observer = new ResizeObserver(resize);
    observer.observe(mount);
    resize();

    const local = new THREE.Vector3();
    const target = new THREE.Vector3();
    let frame = 0;
    let last = performance.now();
    let elapsed = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      elapsed += dt;
      const input = controls;
      const playing = phaseRef.current === 'playing';

      if (playing) {
        state.time -= dt;
        state.stun = Math.max(0, state.stun - dt);
        if (state.stun === 0) {
          if (input.has('left')) state.heading += 2.6 * dt;
          if (input.has('right')) state.heading -= 2.6 * dt;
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
            carrot.position.copy(freeSpot(donkey.position, 8));
          }
        }

        let onBump: THREE.Group | null = null;
        for (const bump of bumps) {
          local.copy(donkey.position);
          bump.worldToLocal(local);
          if (Math.abs(local.x) < 1.6 && Math.abs(local.z) < 0.6) onBump = bump;
        }
        if (onBump && onBump !== state.lastBump) {
          if (Math.abs(state.speed) > SAFE_SPEED) {
            state.back -= 1;
            state.stun = 0.9;
            state.bounce = 0.6;
            say('Aïe, le dos !');
          } else {
            state.bounce = 0.3;
            say('En douceur 👍');
          }
        }
        state.lastBump = onBump;

        if (state.back <= 0)
          end('Dos en compote : trop de dos d’âne pris à fond.');
        else if (state.time <= 0) end('Temps écoulé !');
      }

      state.bounce = Math.max(0, state.bounce - dt);
      state.messageTtl = Math.max(0, state.messageTtl - dt);
      state.gait += Math.abs(state.speed) * dt * 2.2;

      donkey.rotation.y = state.heading;
      donkey.position.y =
        state.bounce > 0 ? Math.sin((state.bounce / 0.6) * Math.PI) * 0.5 : 0;
      legs.forEach((leg, i) => {
        const phase = i === 0 || i === 3 ? 0 : Math.PI;
        leg.rotation.x =
          Math.sin(state.gait + phase) *
          Math.min(0.7, Math.abs(state.speed) / 6);
      });
      const hunch = (3 - state.back) / 3;
      hump.scale.y = 0.05 + hunch * 0.9;
      head.position.y = 2.0 - hunch * 0.5;
      head.rotation.x = hunch * 0.5;

      for (const carrot of carrots) {
        carrot.rotation.y += dt * 2;
        carrot.position.y =
          0.6 + Math.sin(elapsed * 3 + carrot.position.x) * 0.15;
      }

      const forward = new THREE.Vector3(
        Math.sin(state.heading),
        0,
        Math.cos(state.heading),
      );
      target
        .copy(donkey.position)
        .addScaledVector(
          forward,
          playing || phaseRef.current === 'over' ? -7 : 6,
        )
        .add(new THREE.Vector3(0, 4, 0));
      if (!playing && phaseRef.current === 'ready') {
        target.set(
          Math.sin(elapsed * 0.3) * 7,
          3.5,
          Math.cos(elapsed * 0.3) * 7,
        );
      }
      camera.position.lerp(target, 1 - Math.exp(-dt * 4));
      camera.lookAt(donkey.position.x, 1.2, donkey.position.z);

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
        if (object instanceof THREE.Mesh) {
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
            <div className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-card/80 px-2 py-1 text-xs">
              Vitesse{' '}
              <span
                className={
                  hud.speed > SAFE_SPEED ? 'text-warning-icon' : 'text-primary'
                }
              >
                {hud.speed > SAFE_SPEED ? 'trop vite pour un dos d’âne' : 'ok'}
              </span>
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
