import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm, random, smoothstep } from './noise';
import {
  barkTexture,
  grassTexture,
  hayTexture,
  planksTexture,
  roofTexture,
  woodTexture,
} from './textures';

export const ARENA = 26;
const FLAT = ARENA + 13;
const BARN = new THREE.Vector2(-10, ARENA + 9);
const MILL = new THREE.Vector2(15, ARENA + 10);
const POND = new THREE.Vector2(-ARENA - 8, -8);
const GATE_X = BARN.x;

export const SKY_HORIZON = new THREE.Color('#dcefe6');

export function terrainHeight(x: number, z: number) {
  const d = Math.max(Math.abs(x), Math.abs(z)) - FLAT;
  if (d <= 0) return 0;
  return smoothstep(0, 45, d) * (3 + fbm(x * 0.025 + 7, z * 0.025) * 26);
}

function pathDistance(x: number, z: number) {
  const angle = Math.atan2(z, x);
  const radius = 16 + 3 * Math.sin(3 * angle) + 1.5 * Math.cos(5 * angle + 1);
  const ring = Math.abs(Math.hypot(x, z) - radius);
  const toGate =
    z > 10 && z < BARN.y - 2
      ? Math.abs(x - GATE_X - Math.sin(z * 0.25) * 1.2)
      : Infinity;
  return Math.min(ring, toGate);
}

const isOnPath = (x: number, z: number) => pathDistance(x, z) < 1.6;

function standard(options: THREE.MeshStandardMaterialParameters) {
  return new THREE.MeshStandardMaterial({ roughness: 0.9, ...options });
}

function shadowed<T extends THREE.Object3D>(object: T, receive = false) {
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = receive;
    }
  });
  return object;
}

function mergeStatic(group: THREE.Object3D) {
  group.updateMatrixWorld(true);
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const settings = new Map<THREE.Material, boolean>();
  group.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const material = child.material as THREE.Material;
    const geometry = child.geometry.index
      ? child.geometry.toNonIndexed()
      : child.geometry.clone();
    geometry.applyMatrix4(child.matrixWorld);
    for (const name of Object.keys(geometry.attributes)) {
      if (!['position', 'normal', 'uv'].includes(name)) {
        geometry.deleteAttribute(name);
      }
    }
    byMaterial.set(material, [...(byMaterial.get(material) ?? []), geometry]);
    settings.set(material, child.receiveShadow);
  });
  const merged = new THREE.Group();
  for (const [material, geometries] of byMaterial) {
    const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
    mesh.castShadow = true;
    mesh.receiveShadow = settings.get(material) ?? false;
    merged.add(mesh);
    geometries.forEach((g) => g.dispose());
  }
  return merged;
}

function buildSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color('#5aa9e6') },
      horizon: { value: SKY_HORIZON },
      sunDir: { value: new THREE.Vector3(0.45, 0.55, 0.7).normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 top;
      uniform vec3 horizon;
      uniform vec3 sunDir;
      varying vec3 vDir;
      void main() {
        float h = max(vDir.y, 0.0);
        vec3 color = mix(horizon, top, pow(h, 0.6));
        float sun = max(dot(normalize(vDir), sunDir), 0.0);
        color += vec3(1.0, 0.9, 0.7) * (pow(sun, 600.0) * 2.0 + pow(sun, 12.0) * 0.25);
        gl_FragColor = vec4(color, 1.0);
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(450, 32, 16), material);
}

function buildArenaGround() {
  const size = ARENA * 2 + 6;
  const geometry = new THREE.PlaneGeometry(size, size, 140, 140);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const grass = new THREE.Color();
  const dirt = new THREE.Color('#c8a06a');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const patch = fbm(x * 0.12, z * 0.12);
    grass.setHSL(0.27 + patch * 0.05, 0.5, 0.36 + patch * 0.16);
    const path = 1 - smoothstep(0.9, 1.9, pathDistance(x, z));
    grass.lerp(dirt, path * (0.75 + fbm(x * 0.8, z * 0.8) * 0.3));
    grass.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const ground = new THREE.Mesh(
    geometry,
    standard({ map: grassTexture(size / 3), vertexColors: true }),
  );
  ground.receiveShadow = true;
  return ground;
}

function buildTerrain() {
  const geometry = new THREE.PlaneGeometry(700, 700, 180, 180);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const color = new THREE.Color();
  const rock = new THREE.Color('#8b8f7a');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const h = terrainHeight(x, z);
    position.setY(i, h - 0.03);
    const patch = fbm(x * 0.05, z * 0.05);
    color.setHSL(0.25 + patch * 0.06 - h * 0.002, 0.45, 0.32 + patch * 0.14);
    color.lerp(rock, smoothstep(14, 26, h) * 0.6);
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const terrain = new THREE.Mesh(
    geometry,
    standard({ map: grassTexture(120), vertexColors: true }),
  );
  terrain.receiveShadow = true;
  return terrain;
}

function buildMountains() {
  const group = new THREE.Group();
  const rock = standard({ color: '#7d8ca3', flatShading: true });
  const snow = standard({ color: '#f8fafc', flatShading: true });
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2 + random(-0.1, 0.1);
    const radius = random(240, 290);
    const height = random(50, 95);
    const width = random(45, 70);
    const mountain = new THREE.Mesh(
      new THREE.ConeGeometry(width, height, 7, 1),
      rock,
    );
    mountain.position.set(
      Math.cos(angle) * radius,
      height / 2 - 4,
      Math.sin(angle) * radius,
    );
    mountain.rotation.y = random(0, Math.PI);
    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(width * 0.32, height * 0.32, 7, 1),
      snow,
    );
    cap.position.y = height * 0.34 + 0.2;
    mountain.add(cap);
    group.add(mountain);
  }
  return group;
}

function buildClouds() {
  const material = standard({
    color: '#ffffff',
    emissive: '#dfe9f2',
    emissiveIntensity: 0.35,
    flatShading: true,
  });
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const clouds: THREE.Group[] = [];
  for (let i = 0; i < 14; i++) {
    const cloud = new THREE.Group();
    const puffs = 4 + Math.floor(Math.random() * 4);
    for (let j = 0; j < puffs; j++) {
      const puff = new THREE.Mesh(geometry, material);
      const s = random(3, 6);
      puff.scale.set(s, s * 0.7, s);
      puff.position.set(j * 3.5 - puffs * 1.7, random(-1, 1.5), random(-2, 2));
      cloud.add(puff);
    }
    cloud.position.set(random(-220, 220), random(45, 80), random(-220, 220));
    cloud.userData.speed = random(1, 2.5);
    clouds.push(cloud);
  }
  return clouds;
}

const pineMaterials = ['#1f6f3a', '#2d7d46', '#18603a'].map((color) =>
  standard({ color, flatShading: true }),
);
const leafMaterials = ['#4d9a3c', '#6aab3f', '#3f8a44', '#8fb63c'].map(
  (color) => standard({ color, flatShading: true }),
);

function buildPine(trunk: THREE.Material) {
  const tree = new THREE.Group();
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.28, 1.4, 6),
    trunk,
  );
  stem.position.y = 0.7;
  tree.add(stem);
  const material = pineMaterials[Math.floor(Math.random() * 3)];
  for (let i = 0; i < 3; i++) {
    const layer = new THREE.Mesh(
      new THREE.ConeGeometry(1.5 - i * 0.35, 1.8 - i * 0.2, 7),
      material,
    );
    layer.position.y = 1.7 + i * 0.95;
    layer.rotation.y = random(0, Math.PI);
    tree.add(layer);
  }
  return tree;
}

function buildLeafy(trunk: THREE.Material) {
  const tree = new THREE.Group();
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.32, 2, 6),
    trunk,
  );
  stem.position.y = 1;
  tree.add(stem);
  const material = leafMaterials[Math.floor(Math.random() * 4)];
  for (let i = 0; i < 4; i++) {
    const blob = new THREE.Mesh(
      new THREE.IcosahedronGeometry(random(0.9, 1.4), 1),
      material,
    );
    blob.position.set(random(-0.7, 0.7), random(2.3, 3.3), random(-0.7, 0.7));
    tree.add(blob);
  }
  return tree;
}

function buildFence() {
  const group = new THREE.Group();
  const wood = standard({ map: woodTexture() });
  const post = new THREE.BoxGeometry(0.22, 1.2, 0.22);
  const rail = new THREE.BoxGeometry(2.05, 0.12, 0.08);
  const edge = ARENA + 1;
  for (let i = -ARENA - 1; i < ARENA + 1; i += 2) {
    for (const side of [0, 1, 2, 3]) {
      const along = i + 1;
      const x = side < 2 ? along : side === 2 ? -edge : edge;
      const z = side < 2 ? (side === 0 ? -edge : edge) : along;
      if (side === 1 && Math.abs(along - GATE_X) < 2.5) continue;
      for (const y of [0.45, 0.9]) {
        const r = new THREE.Mesh(rail, wood);
        r.position.set(x, y, z);
        r.rotation.y = side < 2 ? 0 : Math.PI / 2;
        r.rotation.z = random(-0.02, 0.02);
        group.add(r);
      }
      const p = new THREE.Mesh(post, wood);
      const px = side < 2 ? i : x;
      const pz = side < 2 ? z : i;
      p.position.set(px, 0.6, pz);
      p.rotation.y = random(-0.1, 0.1);
      group.add(p);
    }
  }
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.2, 0.35), wood);
    pillar.position.set(GATE_X + side * 2, 1.1, edge);
    group.add(pillar);
  }
  const corner = new THREE.Mesh(post, wood);
  corner.position.set(edge, 0.6, edge);
  group.add(corner);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.3, 0.3), wood);
  lintel.position.set(GATE_X, 2.2, edge);
  group.add(lintel);
  return shadowed(group);
}

function buildBarn() {
  const barn = new THREE.Group();
  const walls = standard({ map: planksTexture('#b91c1c') });
  const trim = standard({ color: '#fafaf9' });
  const roof = standard({ map: roofTexture() });

  const body = new THREE.Mesh(new THREE.BoxGeometry(7, 4, 6), walls);
  body.position.y = 2;
  barn.add(body);

  const shape = new THREE.Shape();
  shape.moveTo(-3.9, 0);
  shape.lineTo(0, 2.6);
  shape.lineTo(3.9, 0);
  shape.closePath();
  const gable = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: 6, bevelEnabled: false }),
    walls,
  );
  gable.position.set(0, 4, -3);
  barn.add(gable);
  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.18, 6.8), roof);
    panel.position.set(side * 1.95, 5.35, 0);
    panel.rotation.z = side * -0.59;
    barn.add(panel);
  }
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 3, 0.1),
    standard({ map: planksTexture('#7f1d1d') }),
  );
  door.position.set(0, 1.5, -3.02);
  barn.add(door);
  for (const [w, h, x, y, rz] of [
    [2.8, 0.18, 0, 3.05, 0],
    [0.18, 3.1, -1.4, 1.5, 0],
    [0.18, 3.1, 1.4, 1.5, 0],
    [3.6, 0.16, 0, 1.5, 0.86],
    [3.6, 0.16, 0, 1.5, -0.86],
  ]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.14), trim);
    bar.position.set(x, y, -3.08);
    bar.rotation.z = rz;
    barn.add(bar);
  }
  const loft = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1, 0.1), trim);
  loft.position.set(0, 4.9, -3.05);
  barn.add(loft);

  barn.position.set(BARN.x, 0, BARN.y);
  return shadowed(barn, true);
}

function buildHay() {
  const group = new THREE.Group();
  const side = standard({ map: hayTexture() });
  const geometry = new THREE.CylinderGeometry(0.75, 0.75, 1.2, 18);
  for (const [x, z, standing] of [
    [-4.5, -4.6, 0],
    [-3.2, -5.2, 0],
    [-3.9, -4.9, 1],
    [4.6, -4.2, 0],
  ]) {
    const bale = new THREE.Mesh(geometry, side);
    if (standing) bale.position.set(x, 2.1, z);
    else {
      bale.rotation.z = Math.PI / 2;
      bale.rotation.y = random(-0.4, 0.4);
      bale.position.set(x, 0.75, z);
    }
    group.add(bale);
  }
  group.position.set(BARN.x, 0, BARN.y);
  return shadowed(group, true);
}

function buildWindmill() {
  const mill = new THREE.Group();
  const stone = standard({ color: '#e7e0d3', flatShading: true });
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2, 7, 8), stone);
  tower.position.y = 3.5;
  mill.add(tower);
  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(1.6, 1.8, 8),
    standard({ map: roofTexture() }),
  );
  cap.position.y = 7.9;
  mill.add(cap);
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 1.6, 0.2),
    standard({ color: '#713f12' }),
  );
  door.position.set(0, 0.8, -1.9);
  mill.add(door);
  const rotor = new THREE.Group();
  rotor.position.set(0, 6.6, -1.6);
  const sail = standard({
    map: planksTexture('#f5f5f4'),
    side: THREE.DoubleSide,
  });
  const arm = standard({ color: '#57534e' });
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Group();
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.15, 4.6, 0.12), arm);
    beam.position.y = 2.3;
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.4, 0.04), sail);
    cloth.position.set(0.62, 2.8, 0);
    blade.add(beam, cloth);
    blade.rotation.z = (i * Math.PI) / 2;
    rotor.add(blade);
  }
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), arm);
  rotor.add(hub);
  mill.add(rotor);
  mill.position.set(MILL.x, 0, MILL.y);
  return { mill: shadowed(mill, true), rotor };
}

function buildPond() {
  const pond = new THREE.Group();
  const shore = new THREE.Mesh(
    new THREE.CircleGeometry(5.4, 32),
    standard({ color: '#c9b088' }),
  );
  shore.rotation.x = -Math.PI / 2;
  shore.position.y = 0.01;
  shore.receiveShadow = true;
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(4.6, 32),
    new THREE.MeshStandardMaterial({
      color: '#3b9ccc',
      roughness: 0.08,
      metalness: 0.2,
      transparent: true,
      opacity: 0.88,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.04;
  water.receiveShadow = true;
  pond.add(shore, water);
  const pad = standard({ color: '#4d7c0f', side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const lily = new THREE.Mesh(
      new THREE.CircleGeometry(0.35, 12, 0.3, Math.PI * 1.8),
      pad,
    );
    lily.rotation.x = -Math.PI / 2;
    const a = random(0, Math.PI * 2);
    const r = random(0.5, 3.8);
    lily.position.set(Math.cos(a) * r, 0.06, Math.sin(a) * r);
    pond.add(lily);
  }
  const reed = standard({ color: '#556b2f' });
  const reedGeometry = new THREE.CylinderGeometry(0.03, 0.05, 1.6, 4);
  for (let i = 0; i < 26; i++) {
    const stalk = new THREE.Mesh(reedGeometry, reed);
    const a = random(0, Math.PI * 2);
    const r = random(4.3, 5.2);
    stalk.position.set(Math.cos(a) * r, 0.8, Math.sin(a) * r);
    stalk.rotation.set(random(-0.15, 0.15), 0, random(-0.15, 0.15));
    pond.add(stalk);
  }
  pond.position.set(POND.x, 0, POND.y);
  return { pond, water };
}

function buildGrass(time: { value: number }) {
  const blades = new THREE.BufferGeometry();
  const vertices: number[] = [];
  const colors: number[] = [];
  const base = new THREE.Color('#2f6b2a');
  const tip = new THREE.Color('#a3d36b');
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const lean = random(0.06, 0.14);
    const h = random(0.18, 0.34);
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    vertices.push(
      -dz * 0.05,
      0,
      dx * 0.05,
      dz * 0.05,
      0,
      -dx * 0.05,
      dx * lean,
      h,
      dz * lean,
    );
    colors.push(...base.toArray(), ...base.toArray(), ...tip.toArray());
  }
  blades.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(vertices, 3),
  );
  blades.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  blades.computeVertexNormals();

  const material = new THREE.MeshLambertMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader =
      `uniform float uTime;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      vec4 root = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float sway = sin(uTime * 2.2 + root.x * 0.35 + root.z * 0.25) * 0.5 + 0.5;
      transformed.x += sway * position.y * 0.35;
      transformed.z += sway * position.y * 0.15;`,
      );
  };

  const count = 7000;
  const mesh = new THREE.InstancedMesh(blades, material, count);
  const dummy = new THREE.Object3D();
  let placed = 0;
  while (placed < count) {
    const inside = placed < 4600;
    const span = inside ? ARENA + 0.5 : FLAT + 4;
    const x = random(-span, span);
    const z = random(-span, span);
    const edge = Math.max(Math.abs(x), Math.abs(z));
    if (!inside && edge < ARENA + 2) continue;
    if (isOnPath(x, z)) continue;
    if (Math.hypot(x - POND.x, z - POND.y) < 5.6) continue;
    dummy.position.set(x, terrainHeight(x, z), z);
    dummy.rotation.y = random(0, Math.PI * 2);
    dummy.scale.setScalar(random(0.6, 1.4));
    dummy.updateMatrix();
    mesh.setMatrixAt(placed++, dummy.matrix);
  }
  mesh.receiveShadow = true;
  return mesh;
}

function buildFlowers() {
  const count = 450;
  const heads = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.075, 0),
    standard({ roughness: 0.6 }),
    count,
  );
  const stems = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.3, 3),
    standard({ color: '#3f7d2a' }),
    count,
  );
  const palette = ['#facc15', '#f472b6', '#ffffff', '#a78bfa', '#fb7185'].map(
    (c) => new THREE.Color(c),
  );
  const dummy = new THREE.Object3D();
  let placed = 0;
  while (placed < count) {
    const cluster = new THREE.Vector2(random(-FLAT, FLAT), random(-FLAT, FLAT));
    const color = palette[Math.floor(Math.random() * palette.length)];
    for (let i = 0; i < 9 && placed < count; i++) {
      const x = cluster.x + random(-1.5, 1.5);
      const z = cluster.y + random(-1.5, 1.5);
      if (isOnPath(x, z) || Math.abs(Math.abs(x) - ARENA - 1) < 0.4) continue;
      if (Math.hypot(x - POND.x, z - POND.y) < 5.6) continue;
      const y = terrainHeight(x, z);
      dummy.position.set(x, y + 0.15, z);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      stems.setMatrixAt(placed, dummy.matrix);
      dummy.position.y = y + 0.31;
      dummy.scale.setScalar(random(0.8, 1.3));
      dummy.updateMatrix();
      heads.setMatrixAt(placed, dummy.matrix);
      heads.setColorAt(placed, color);
      placed++;
    }
  }
  return [heads, stems];
}

function buildRocks() {
  const group = new THREE.Group();
  const material = standard({ color: '#9ca3af', flatShading: true });
  for (let i = 0; i < 40; i++) {
    const x = random(-90, 90);
    const z = random(-90, 90);
    if (Math.max(Math.abs(x), Math.abs(z)) < ARENA + 3) continue;
    if (Math.hypot(x - BARN.x, z - BARN.y) < 9) continue;
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(random(0.4, 1.4), 0),
      material,
    );
    rock.position.set(x, terrainHeight(x, z) + 0.2, z);
    rock.rotation.set(random(0, 3), random(0, 3), random(0, 3));
    rock.scale.y = random(0.5, 0.9);
    group.add(rock);
  }
  return shadowed(group, true);
}

function buildTrees() {
  const group = new THREE.Group();
  const trunk = standard({ map: barkTexture() });
  let placed = 0;
  while (placed < 110) {
    const x = random(-110, 110);
    const z = random(-110, 110);
    const edge = Math.max(Math.abs(x), Math.abs(z));
    if (edge < ARENA + 4) continue;
    if (Math.hypot(x - BARN.x, z - BARN.y) < 9) continue;
    if (Math.hypot(x - MILL.x, z - MILL.y) < 6) continue;
    if (Math.hypot(x - POND.x, z - POND.y) < 7) continue;
    if (Math.abs(x - GATE_X) < 4 && z > 0 && z < FLAT + 6) continue;
    const tree = Math.random() < 0.55 ? buildPine(trunk) : buildLeafy(trunk);
    tree.position.set(x, terrainHeight(x, z) - 0.1, z);
    tree.rotation.y = random(0, Math.PI * 2);
    tree.scale.setScalar(random(0.9, 1.7) * (edge > 60 ? 1.3 : 1));
    group.add(tree);
    placed++;
  }
  return shadowed(group);
}

function buildButterflies() {
  const butterflies: THREE.Group[] = [];
  const colors = ['#f59e0b', '#38bdf8', '#f472b6', '#fde047', '#ffffff'];
  const wingGeometry = new THREE.CircleGeometry(0.16, 8);
  for (let i = 0; i < 8; i++) {
    const butterfly = new THREE.Group();
    const material = new THREE.MeshLambertMaterial({
      color: colors[i % colors.length],
      side: THREE.DoubleSide,
    });
    for (const side of [-1, 1]) {
      const hinge = new THREE.Group();
      const wing = new THREE.Mesh(wingGeometry, material);
      wing.position.x = side * 0.15;
      wing.rotation.x = -Math.PI / 2;
      hinge.add(wing);
      hinge.userData.side = side;
      butterfly.add(hinge);
    }
    butterfly.userData = {
      center: new THREE.Vector3(random(-20, 20), 0, random(-20, 20)),
      phase: random(0, 10),
      radius: random(2, 6),
    };
    butterflies.push(butterfly);
  }
  return butterflies;
}

export function buildWorld(scene: THREE.Scene) {
  const time = { value: 0 };
  scene.add(buildSky(), buildTerrain(), buildArenaGround());
  const scenery = new THREE.Group();
  scenery.add(buildMountains(), buildFence(), buildBarn(), buildHay());
  scenery.add(buildRocks(), buildTrees());
  scene.add(mergeStatic(scenery));
  const clouds = buildClouds();
  const { mill, rotor } = buildWindmill();
  const { pond, water } = buildPond();
  const butterflies = buildButterflies();
  scene.add(mill, pond, buildGrass(time), ...buildFlowers());
  scene.add(...clouds, ...butterflies);

  return (elapsed: number, dt: number) => {
    time.value = elapsed;
    rotor.rotation.z -= dt * 0.6;
    water.material.color.setHSL(0.55, 0.58, 0.5 + Math.sin(elapsed) * 0.02);
    for (const cloud of clouds) {
      cloud.position.x += cloud.userData.speed * dt;
      if (cloud.position.x > 240) cloud.position.x = -240;
    }
    for (const butterfly of butterflies) {
      const { center, phase, radius } = butterfly.userData;
      const t = elapsed * 0.6 + phase;
      butterfly.position.set(
        center.x + Math.cos(t) * radius + Math.sin(t * 2.3) * 0.8,
        0.9 + Math.sin(t * 3.1) * 0.4,
        center.z + Math.sin(t * 1.3) * radius,
      );
      butterfly.rotation.y = -t + Math.PI / 2;
      for (const hinge of butterfly.children) {
        hinge.rotation.z =
          hinge.userData.side * Math.sin(elapsed * 18 + phase) * 0.9;
      }
    }
  };
}
