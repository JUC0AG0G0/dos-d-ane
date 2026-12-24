import * as THREE from 'three';
import { random } from './noise';

export interface DonkeyPose {
  speed: number;
  turn: number;
  hunch: number;
  stun: number;
  elapsed: number;
}

const SPHERE = new THREE.SphereGeometry(1, 32, 24);

function blob(
  material: THREE.Material,
  [rx, ry, rz]: [number, number, number],
  [x, y, z]: [number, number, number] = [0, 0, 0],
) {
  const mesh = new THREE.Mesh(SPHERE, material);
  mesh.scale.set(rx, ry, rz);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

/** Segment conique qui part de l'origine vers le bas, arrondi en haut. */
function segment(
  material: THREE.Material,
  top: number,
  bottom: number,
  length: number,
) {
  const group = new THREE.Group();
  const geometry = new THREE.CylinderGeometry(top, bottom, length, 20);
  geometry.translate(0, -length / 2, 0);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  group.add(mesh, blob(material, [top, top, top]));
  return group;
}

function earGeometry() {
  const profile = [
    [0, 0],
    [0.06, 0.04],
    [0.085, 0.2],
    [0.075, 0.4],
    [0.035, 0.56],
    [0, 0.6],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const geometry = new THREE.LatheGeometry(profile, 20);
  geometry.scale(1, 1, 0.42);
  return geometry;
}

function starGeometry() {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.05 : 0.12;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false });
}

interface Leg {
  hip: THREE.Group;
  knee: THREE.Group;
  fetlock: THREE.Group;
  phase: number;
  hind: boolean;
}

const standard = (color: string, roughness = 0.95) =>
  new THREE.MeshStandardMaterial({ color, roughness });

/** L'âne, tourné vers +z. */
export function buildDonkey() {
  const coat = standard('#8f8982');
  const shin = standard('#b3aca2');
  const light = standard('#ece6da');
  const dark = standard('#3b3632', 0.9);
  const hoofMaterial = standard('#2a2522', 0.6);
  const pink = standard('#d9a19b', 0.9);
  const white = standard('#ffffff', 0.25);
  const pupil = standard('#141210', 0.15);
  const saddle = new THREE.MeshStandardMaterial({
    color: '#16a34a',
    roughness: 0.8,
    side: THREE.DoubleSide,
  });

  const root = new THREE.Group();
  const torso = new THREE.Group();
  root.add(torso);

  torso.add(
    blob(coat, [0.41, 0.4, 0.78], [0, 1.24, -0.02]),
    blob(coat, [0.37, 0.42, 0.42], [0, 1.24, 0.5]),
    blob(coat, [0.39, 0.42, 0.44], [0, 1.3, -0.52]),
    blob(light, [0.31, 0.2, 0.6], [0, 1.0, 0.02]),
    blob(dark, [0.05, 0.03, 0.85], [0, 1.635, -0.05]),
  );

  const blanketGeometry = new THREE.CylinderGeometry(
    0.43,
    0.43,
    0.5,
    32,
    1,
    true,
    Math.PI - 1.25,
    2.5,
  );
  blanketGeometry.rotateX(Math.PI / 2);
  const blanket = new THREE.Mesh(blanketGeometry, saddle);
  blanket.position.set(0, 1.23, -0.05);
  blanket.castShadow = true;
  torso.add(blanket);

  const hump = blob(coat, [0.32, 0.05, 0.42], [0, 1.58, -0.08]);
  torso.add(hump);

  const neck = new THREE.Group();
  neck.position.set(0, 1.4, 0.68);
  torso.add(neck);
  const neckShape = segment(coat, 0.27, 0.19, 0.8);
  neckShape.rotation.x = Math.PI;
  neck.add(neckShape, blob(dark, [0.055, 0.42, 0.11], [0, 0.42, -0.17]));

  const head = new THREE.Group();
  head.position.set(0, 0.78, 0.02);
  neck.add(head);
  head.add(
    blob(coat, [0.23, 0.25, 0.28], [0, 0, 0.02]),
    blob(coat, [0.18, 0.2, 0.3], [0, -0.07, 0.3]),
    blob(light, [0.175, 0.16, 0.16], [0, -0.12, 0.52]),
    blob(dark, [0.03, 0.04, 0.02], [-0.075, -0.09, 0.67]),
    blob(dark, [0.03, 0.04, 0.02], [0.075, -0.09, 0.67]),
    blob(dark, [0.07, 0.09, 0.1], [0, 0.23, 0.06]),
  );

  const eyes: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    head.add(blob(light, [0.05, 0.07, 0.07], [side * 0.19, 0.04, 0.15]));
    const eye = new THREE.Group();
    eye.position.set(side * 0.205, 0.05, 0.16);
    eye.add(blob(white, [0.055, 0.06, 0.06]));
    eye.add(blob(pupil, [0.035, 0.04, 0.04], [side * 0.025, 0, 0.018]));
    head.add(eye);
    eyes.push(eye);
  }

  const ears: THREE.Group[] = [];
  const earShape = earGeometry();
  for (const side of [-1, 1]) {
    const ear = new THREE.Group();
    ear.position.set(side * 0.11, 0.18, -0.06);
    const outer = new THREE.Mesh(earShape, coat);
    outer.castShadow = true;
    ear.add(outer);
    ear.add(blob(pink, [0.05, 0.22, 0.012], [0, 0.28, 0.028]));
    ear.add(blob(dark, [0.035, 0.07, 0.022], [0, 0.55, 0]));
    ear.userData.side = side;
    head.add(ear);
    ears.push(ear);
  }

  const tail = new THREE.Group();
  tail.position.set(0, 1.45, -0.94);
  tail.add(segment(coat, 0.045, 0.032, 0.42));
  const tailTip = new THREE.Group();
  tailTip.position.y = -0.42;
  tailTip.add(segment(coat, 0.032, 0.025, 0.12));
  tailTip.add(blob(dark, [0.07, 0.18, 0.07], [0, -0.22, 0]));
  tail.add(tailTip);
  torso.add(tail);

  const legs: Leg[] = [];
  for (const [x, z, phase, hind] of [
    [-0.19, 0.58, 0, 0],
    [0.19, 0.58, Math.PI, 0],
    [-0.19, -0.6, -Math.PI / 2, 1],
    [0.19, -0.6, Math.PI / 2, 1],
  ]) {
    const upperLength = hind ? 0.5 : 0.46;
    const hip = new THREE.Group();
    hip.position.set(x, hind ? 1.06 : 1.04, z);
    hip.add(
      hind
        ? blob(coat, [0.15, 0.3, 0.22], [0, -0.08, -0.02])
        : blob(coat, [0.13, 0.26, 0.17], [0, -0.06, 0]),
    );
    hip.add(segment(coat, hind ? 0.11 : 0.1, 0.07, upperLength));

    const knee = new THREE.Group();
    knee.position.y = -upperLength;
    knee.add(segment(shin, 0.072, 0.055, 0.36));
    hip.add(knee);

    const fetlock = new THREE.Group();
    fetlock.position.y = -0.36;
    fetlock.add(segment(shin, 0.058, 0.05, 0.1));
    const hoof = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.078, 0.1, 18),
      hoofMaterial,
    );
    hoof.position.y = -0.14;
    hoof.castShadow = true;
    fetlock.add(hoof);
    knee.add(fetlock);

    root.add(hip);
    legs.push({ hip, knee, fetlock, phase, hind: hind === 1 });
  }

  const stars = new THREE.Group();
  const starMaterial = new THREE.MeshBasicMaterial({ color: '#fde047' });
  const star = starGeometry();
  for (let i = 0; i < 3; i++) stars.add(new THREE.Mesh(star, starMaterial));
  stars.position.set(0, 0.62, 0.1);
  head.add(stars);

  let gait = 0;
  let blink = random(2, 5);
  let twitch = random(1, 4);
  let twitchEar = 0;
  let squash = 0;
  let lean = 0;
  let amplitude = 0;

  const land = (strength: number) => {
    squash = strength;
  };

  const update = (dt: number, pose: DonkeyPose) => {
    const speed = Math.abs(pose.speed);
    const pace = Math.min(1, speed / 6);
    const moving = Math.min(1, speed / 2.5);
    amplitude += (moving - amplitude) * Math.min(1, dt * 6);
    if (amplitude > 0.02) {
      gait += Math.sign(pose.speed || 1) * (2 + speed * 1.5) * dt;
    }
    const stride = 0.32 + pace * 0.25;

    for (const { hip, knee, fetlock, phase, hind } of legs) {
      const p = gait + phase;
      const swing = Math.sin(p) * stride * amplitude;
      const lift = Math.max(0, Math.cos(p)) * amplitude;
      if (hind) {
        hip.rotation.x = 0.3 - swing;
        knee.rotation.x = -0.55 + lift * 0.9;
        fetlock.rotation.x = 0.25 + lift * 0.8;
      } else {
        hip.rotation.x = -swing;
        knee.rotation.x = lift * 1.2;
        fetlock.rotation.x = 0.12 + lift * 0.7;
      }
    }

    const breathe = Math.sin(pose.elapsed * 2.2) * 0.012 * (1 - amplitude);
    torso.position.y = Math.cos(gait * 2) * 0.025 * amplitude;
    torso.scale.set(1 + breathe, 1 + breathe, 1);
    const targetLean = THREE.MathUtils.clamp(
      -pose.turn * pace * 0.12,
      -0.15,
      0.15,
    );
    lean += (targetLean - lean) * Math.min(1, dt * 6);
    torso.rotation.z = lean + Math.sin(gait) * 0.02 * amplitude;
    torso.rotation.x = pose.hunch * 0.05;

    hump.scale.y = 0.05 + pose.hunch * 0.28;
    blanket.position.y = 1.23 + pose.hunch * 0.12;
    neck.rotation.x =
      0.55 + pose.hunch * 0.55 + Math.sin(gait * 2) * 0.05 * amplitude;
    head.rotation.x = 0.35 - neck.rotation.x + pose.hunch * 0.2;
    head.rotation.y =
      pose.stun > 0 ? Math.sin(pose.elapsed * 14) * 0.25 : -pose.turn * 0.15;

    blink -= dt;
    const closing = blink < 0.12 && blink > 0;
    if (blink <= 0) blink = random(2, 5);
    for (const eye of eyes) eye.scale.y = closing || pose.stun > 0 ? 0.15 : 1;

    twitch -= dt;
    if (twitch <= 0) {
      twitch = random(1.5, 4);
      twitchEar = 0.35;
    }
    twitchEar = Math.max(0, twitchEar - dt);
    ears.forEach((ear, i) => {
      const side = ear.userData.side;
      const flick =
        i === 0 && twitchEar > 0 ? Math.sin(twitchEar * 40) * 0.3 : 0;
      const droop = 0.25 + pose.hunch * 0.6 + (pose.stun > 0 ? 0.7 : 0);
      ear.rotation.z = -side * droop + flick;
      ear.rotation.x =
        -0.2 - pace * 0.4 + Math.sin(gait * 2) * 0.08 * amplitude;
    });

    tail.rotation.z = Math.sin(pose.elapsed * 2.6) * 0.3;
    tail.rotation.x = -0.25 - pace * 0.5;
    tailTip.rotation.z = Math.sin(pose.elapsed * 2.6 - 1) * 0.4;

    stars.visible = pose.stun > 0;
    stars.rotation.y = pose.elapsed * 5;
    stars.children.forEach((child, i) => {
      const a = (i / 3) * Math.PI * 2;
      child.position.set(
        Math.cos(a) * 0.4,
        Math.sin(pose.elapsed * 8 + i) * 0.05,
        Math.sin(a) * 0.4,
      );
      child.rotation.y = -pose.elapsed * 5;
    });

    squash = Math.max(0, squash - dt * 3);
    const wobble = Math.sin(squash * 18) * squash * 0.25;
    root.scale.set(1 + wobble * 0.5, 1 - wobble, 1 + wobble * 0.5);
  };

  return { root, update, land };
}
