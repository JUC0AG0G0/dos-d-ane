import * as THREE from 'three';

interface ParticleOptions {
  count: number;
  color: string;
  size: number;
  gravity: number;
  additive?: boolean;
}

export class Particles {
  readonly points: THREE.Points;
  private readonly positions: Float32Array;
  private readonly lives: Float32Array;
  private readonly velocities: Float32Array;
  private readonly ages: Float32Array;
  private readonly durations: Float32Array;
  private readonly gravity: number;
  private cursor = 0;
  private readonly material: THREE.ShaderMaterial;

  constructor({ count, color, size, gravity, additive }: ParticleOptions) {
    this.gravity = gravity;
    this.positions = new Float32Array(count * 3).fill(-999);
    this.lives = new Float32Array(count);
    this.velocities = new Float32Array(count * 3);
    this.ages = new Float32Array(count);
    this.durations = new Float32Array(count).fill(1);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(this.positions, 3),
    );
    geometry.setAttribute('life', new THREE.BufferAttribute(this.lives, 1));
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: {
        color: { value: new THREE.Color(color) },
        size: { value: size },
        scale: { value: 400 },
      },
      vertexShader: `
        attribute float life;
        varying float vLife;
        uniform float size;
        uniform float scale;
        void main() {
          vLife = life;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * scale * (0.5 + (1.0 - life) * 0.8) / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 color;
        varying float vLife;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5 || vLife <= 0.0) discard;
          gl_FragColor = vec4(color, (1.0 - d * 2.0) * vLife);
        }`,
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
  }

  setViewportHeight(height: number) {
    this.material.uniforms.scale.value = height;
  }

  emit(origin: THREE.Vector3, velocity: THREE.Vector3, duration: number) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.lives.length;
    origin.toArray(this.positions, i * 3);
    velocity.toArray(this.velocities, i * 3);
    this.ages[i] = 0;
    this.durations[i] = duration;
    this.lives[i] = 1;
  }

  update(dt: number) {
    for (let i = 0; i < this.lives.length; i++) {
      if (this.lives[i] <= 0) continue;
      this.ages[i] += dt;
      this.lives[i] = Math.max(0, 1 - this.ages[i] / this.durations[i]);
      this.velocities[i * 3 + 1] -= this.gravity * dt;
      const drag = Math.exp(-dt * 1.5);
      for (let k = 0; k < 3; k++) {
        this.velocities[i * 3 + k] *= drag;
        this.positions[i * 3 + k] += this.velocities[i * 3 + k] * dt;
      }
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.life.needsUpdate = true;
  }
}
