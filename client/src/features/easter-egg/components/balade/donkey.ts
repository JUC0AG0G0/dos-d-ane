import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { random } from './noise';

export interface DonkeyPose {
  speed: number;
  turn: number;
  hunch: number;
  stun: number;
  elapsed: number;
}

const rounded = (w: number, h: number, d: number, r = 0.08) =>
  new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2));

function part(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

function starShape() {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.05 : 0.12;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false });
}

/** L'âne, tourné vers +z. */
export function buildDonkey() {
  const coat = new THREE.MeshStandardMaterial({
    color: '#8f8a84',
    roughness: 1,
  });
  const light = new THREE.MeshStandardMaterial({
    color: '#ebe5d9',
    roughness: 1,
  });
  const dark = new THREE.MeshStandardMaterial({
    color: '#3b3632',
    roughness: 1,
  });
  const pink = new THREE.MeshStandardMaterial({
    color: '#d99a95',
    roughness: 1,
  });
  const white = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.3,
  });
  const pupil = new THREE.MeshStandardMaterial({
    color: '#111111',
    roughness: 0.2,
  });
  const saddle = new THREE.MeshStandardMaterial({
    color: '#16a34a',
    roughness: 0.8,
  });

  const root = new THREE.Group();
  const torso = new THREE.Group();
  root.add(torso);

  torso.add(part(rounded(0.8, 0.74, 1.65, 0.3), coat, 0, 1.2, 0));
  torso.add(part(rounded(0.66, 0.22, 1.2, 0.1), light, 0, 0.9, 0));
  torso.add(
    part(new THREE.BoxGeometry(0.12, 0.03, 1.4), dark, 0, 1.575, -0.05),
  );

  const blanket = part(rounded(0.84, 0.06, 0.62, 0.03), saddle, 0, 1.56, -0.1);
  torso.add(blanket);
  for (const side of [-1, 1]) {
    const flap = part(new THREE.BoxGeometry(0.04, 0.42, 0.62), saddle);
    flap.position.set(side * 0.41, 1.36, -0.1);
    torso.add(flap);
  }

  const hump = part(new THREE.SphereGeometry(0.42, 20, 14), coat, 0, 1.5, -0.1);
  hump.scale.set(1, 0.05, 1.3);
  torso.add(hump);

  const neck = part(rounded(0.4, 0.9, 0.52, 0.18), coat, 0, 1.68, 0.78);
  neck.rotation.x = 0.55;
  torso.add(neck);
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const tuft = part(rounded(0.09, 0.2, 0.16, 0.04), dark);
    tuft.position.set(0, 1.9 + t * 0.42, 0.52 + t * 0.32);
    tuft.rotation.x = 0.55;
    torso.add(tuft);
  }

  const head = new THREE.Group();
  head.position.set(0, 2.02, 1.08);
  torso.add(head);
  head.add(part(rounded(0.48, 0.48, 0.62, 0.16), coat, 0, 0, 0.15));
  head.add(part(rounded(0.44, 0.38, 0.4, 0.15), light, 0, -0.1, 0.56));
  for (const side of [-1, 1]) {
    head.add(
      part(
        new THREE.SphereGeometry(0.035, 8, 6),
        dark,
        side * 0.1,
        -0.06,
        0.77,
      ),
    );
  }
  head.add(part(rounded(0.1, 0.12, 0.18, 0.04), dark, 0, 0.27, 0.2));

  const eyes: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(side * 0.23, 0.08, 0.28);
    eye.add(part(new THREE.SphereGeometry(0.075, 12, 10), white));
    eye.add(
      part(
        new THREE.SphereGeometry(0.045, 10, 8),
        pupil,
        side * 0.035,
        0,
        0.03,
      ),
    );
    head.add(eye);
    eyes.push(eye);
  }

  const ears: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const ear = new THREE.Group();
    ear.position.set(side * 0.14, 0.2, 0.05);
    ear.add(part(rounded(0.15, 0.62, 0.08, 0.04), coat, 0, 0.31, 0));
    ear.add(part(new THREE.BoxGeometry(0.08, 0.46, 0.02), pink, 0, 0.3, 0.04));
    ear.add(part(rounded(0.155, 0.12, 0.085, 0.04), dark, 0, 0.58, 0));
    ear.userData.side = side;
    head.add(ear);
    ears.push(ear);
  }

  const tail = new THREE.Group();
  tail.position.set(0, 1.4, -0.82);
  tail.add(part(rounded(0.07, 0.55, 0.07, 0.03), coat, 0, -0.27, 0));
  const tip = part(new THREE.SphereGeometry(0.09, 8, 8), dark, 0, -0.58, 0);
  tip.scale.set(1, 1.8, 1);
  tail.add(tip);
  torso.add(tail);

  const legs: { hip: THREE.Group; knee: THREE.Group; phase: number }[] = [];
  for (const [x, z, phase] of [
    [-0.24, 0.6, 0],
    [0.24, 0.6, Math.PI],
    [-0.24, -0.6, Math.PI],
    [0.24, -0.6, 0],
  ]) {
    const hip = new THREE.Group();
    hip.position.set(x, 0.95, z);
    hip.add(part(rounded(0.2, 0.52, 0.22, 0.08), coat, 0, -0.24, 0));
    const knee = new THREE.Group();
    knee.position.y = -0.5;
    knee.add(part(rounded(0.14, 0.38, 0.14, 0.05), light, 0, -0.19, 0));
    knee.add(part(rounded(0.17, 0.1, 0.2, 0.03), dark, 0, -0.42, 0.01));
    hip.add(knee);
    root.add(hip);
    legs.push({ hip, knee, phase });
  }

  const stars = new THREE.Group();
  const starMaterial = new THREE.MeshBasicMaterial({ color: '#fde047' });
  const starGeometry = starShape();
  for (let i = 0; i < 3; i++) {
    const star = new THREE.Mesh(starGeometry, starMaterial);
    stars.add(star);
  }
  stars.position.set(0, 0.7, 0.2);
  head.add(stars);

  let gait = 0;
  let blink = random(2, 5);
  let twitch = random(1, 4);
  let twitchEar = 0;
  let squash = 0;
  let lean = 0;

  const land = (strength: number) => {
    squash = strength;
  };

  const update = (dt: number, pose: DonkeyPose) => {
    const pace = Math.min(1, Math.abs(pose.speed) / 6);
    gait += pose.speed * dt * 2.3;

    for (const { hip, knee, phase } of legs) {
      const swing = Math.sin(gait + phase);
      hip.rotation.x = swing * 0.6 * pace;
      knee.rotation.x = Math.max(0, Math.cos(gait + phase)) * 0.9 * pace;
    }

    const bob = Math.abs(Math.sin(gait)) * 0.07 * pace;
    const breathe = Math.sin(pose.elapsed * 2.2) * 0.012 * (1 - pace);
    torso.position.y = bob;
    torso.scale.set(1 + breathe, 1 + breathe, 1);
    lean +=
      (THREE.MathUtils.clamp(-pose.turn * pace * 0.12, -0.15, 0.15) - lean) *
      Math.min(1, dt * 6);
    torso.rotation.z = lean;
    torso.rotation.x = pose.hunch * 0.06;

    hump.scale.y = 0.05 + pose.hunch * 0.9;
    blanket.position.y = 1.56 + pose.hunch * 0.3;
    head.position.y =
      2.02 - pose.hunch * 0.45 + Math.sin(gait * 2) * 0.04 * pace;
    head.rotation.x = pose.hunch * 0.45 + Math.sin(gait * 2 + 1) * 0.06 * pace;
    head.rotation.y =
      pose.stun > 0 ? Math.sin(pose.elapsed * 14) * 0.25 : -pose.turn * 0.12;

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
      ear.rotation.z =
        side * (-0.3 - pose.hunch * 0.5 - (pose.stun > 0 ? 0.6 : 0)) + flick;
      ear.rotation.x = -0.15 - pace * 0.45 + Math.sin(gait * 2) * 0.08 * pace;
    });

    tail.rotation.z = Math.sin(pose.elapsed * 3) * 0.35;
    tail.rotation.x = -0.35 - pace * 0.5;

    stars.visible = pose.stun > 0;
    stars.rotation.y = pose.elapsed * 5;
    stars.children.forEach((star, i) => {
      const a = (i / 3) * Math.PI * 2;
      star.position.set(
        Math.cos(a) * 0.4,
        Math.sin(pose.elapsed * 8 + i) * 0.05,
        Math.sin(a) * 0.4,
      );
      star.rotation.y = -pose.elapsed * 5;
    });

    squash = Math.max(0, squash - dt * 3);
    const wobble = Math.sin(squash * 18) * squash * 0.25;
    root.scale.set(1 + wobble * 0.5, 1 - wobble, 1 + wobble * 0.5);
  };

  return { root, update, land };
}
