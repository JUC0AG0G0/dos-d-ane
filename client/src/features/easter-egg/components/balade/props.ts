import * as THREE from 'three';
import {
  beamTexture,
  bumpTexture,
  carrotTexture,
  glowTexture,
  signTexture,
} from './textures';

const glowMaterial = (map: THREE.Texture, color: string, opacity: number) =>
  new THREE.MeshBasicMaterial({
    map,
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

export function createCarrotFactory() {
  const profile = [
    [0.0, -0.5],
    [0.05, -0.38],
    [0.11, -0.12],
    [0.16, 0.16],
    [0.17, 0.26],
    [0.12, 0.32],
    [0.0, 0.33],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const body = new THREE.LatheGeometry(profile, 14);
  const bodyMaterial = new THREE.MeshStandardMaterial({
    map: carrotTexture(),
    roughness: 0.6,
    emissive: '#7c2d12',
    emissiveIntensity: 0.25,
  });
  const leaf = new THREE.ConeGeometry(0.05, 0.42, 5);
  leaf.translate(0, 0.21, 0);
  const leafMaterial = new THREE.MeshStandardMaterial({
    color: '#22c55e',
    roughness: 0.7,
    flatShading: true,
  });
  const glow = glowMaterial(glowTexture(), '#fb923c', 0.55);
  const beam = glowMaterial(beamTexture(), '#fdba74', 0.35);
  const disc = new THREE.CircleGeometry(0.9, 24);
  disc.rotateX(-Math.PI / 2);
  const column = new THREE.CylinderGeometry(0.25, 0.25, 7, 12, 1, true);
  column.translate(0, 3.5, 0);

  return () => {
    const carrot = new THREE.Group();
    const floating = new THREE.Group();
    const root = new THREE.Mesh(body, bodyMaterial);
    root.castShadow = true;
    floating.add(root);
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(leaf, leafMaterial);
      blade.position.y = 0.3;
      blade.rotation.set(
        0.35 * Math.cos(i * 1.6),
        i * 1.6,
        0.35 * Math.sin(i * 1.6),
      );
      blade.castShadow = true;
      floating.add(blade);
    }
    floating.rotation.z = 0.3;
    const halo = new THREE.Mesh(disc, glow);
    halo.position.y = 0.03;
    const light = new THREE.Mesh(column, beam);
    carrot.add(floating, halo, light);
    carrot.userData = { floating, halo, pop: 0 };
    return carrot;
  };
}

export function animateCarrot(
  carrot: THREE.Group,
  elapsed: number,
  dt: number,
) {
  const { floating, halo } = carrot.userData;
  carrot.userData.pop = Math.min(1, carrot.userData.pop + dt * 2.5);
  const pop = carrot.userData.pop;
  const scale =
    pop < 1 ? Math.sin(pop * Math.PI * 0.75) / Math.sin(Math.PI * 0.75) : 1;
  floating.scale.setScalar(Math.min(1.25, scale));
  floating.rotation.y += dt * 1.8;
  floating.position.y = 0.75 + Math.sin(elapsed * 3 + carrot.position.x) * 0.15;
  halo.scale.setScalar(1 + Math.sin(elapsed * 4 + carrot.position.z) * 0.12);
}

export function createBumpFactory() {
  const map = bumpTexture();
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.5 });
  const shape = new THREE.CylinderGeometry(
    0.45,
    0.45,
    3,
    20,
    1,
    false,
    0,
    Math.PI,
  );
  shape.rotateZ(Math.PI / 2);
  shape.scale(1, 0.5, 1.35);
  const cap = new THREE.SphereGeometry(
    0.45,
    16,
    10,
    0,
    Math.PI * 2,
    0,
    Math.PI / 2,
  );
  cap.scale(0.4, 0.5, 1.35);
  const capMaterial = new THREE.MeshStandardMaterial({
    color: '#18181b',
    roughness: 0.6,
  });
  const pole = new THREE.CylinderGeometry(0.04, 0.04, 1.7, 6);
  pole.translate(0, 0.85, 0);
  const poleMaterial = new THREE.MeshStandardMaterial({
    color: '#a1a1aa',
    metalness: 0.6,
    roughness: 0.4,
  });
  const panel = new THREE.PlaneGeometry(0.75, 0.75);
  const panelMaterial = new THREE.MeshStandardMaterial({
    map: signTexture(),
    transparent: true,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
  });

  return () => {
    const holder = new THREE.Group();
    const bump = new THREE.Mesh(shape, material);
    bump.receiveShadow = true;
    bump.castShadow = true;
    holder.add(bump);
    for (const side of [-1, 1]) {
      const end = new THREE.Mesh(cap, capMaterial);
      end.position.x = side * 1.5;
      end.castShadow = true;
      holder.add(end);
    }
    const sign = new THREE.Group();
    sign.position.set(2.1, 0, 0.3);
    sign.add(new THREE.Mesh(pole, poleMaterial));
    const board = new THREE.Mesh(panel, panelMaterial);
    board.position.y = 1.85;
    board.castShadow = true;
    sign.add(board);
    sign.traverse((child) => (child.castShadow = true));
    holder.add(sign);
    return holder;
  };
}

export function createGuide() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.5);
  shape.lineTo(0.35, 0);
  shape.lineTo(0.12, 0);
  shape.lineTo(0.12, -0.35);
  shape.lineTo(-0.12, -0.35);
  shape.lineTo(-0.12, 0);
  shape.lineTo(-0.35, 0);
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape);
  geometry.rotateX(-Math.PI / 2);
  geometry.rotateY(Math.PI);
  const arrow = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      color: '#f97316',
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    }),
  );
  const guide = new THREE.Group();
  arrow.position.set(0, 0.06, 2.2);
  guide.add(arrow);
  return { guide, arrow };
}
