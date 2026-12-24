import * as THREE from 'three';

function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  repeat = 1,
) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  if (repeat !== 1) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeat, repeat);
  }
  return texture;
}

export function grassTexture(repeat: number) {
  return canvasTexture(
    256,
    256,
    (ctx) => {
      ctx.fillStyle = '#d9dcd0';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 2600; i++) {
        const shade = 190 + Math.random() * 65;
        ctx.strokeStyle = `rgb(${shade - 20},${shade},${shade - 35})`;
        ctx.lineWidth = 1 + Math.random();
        const x = Math.random() * 256;
        const y = Math.random() * 256;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (Math.random() - 0.5) * 4, y - 3 - Math.random() * 5);
        ctx.stroke();
      }
    },
    repeat,
  );
}

export function woodTexture() {
  return canvasTexture(
    64,
    256,
    (ctx) => {
      ctx.fillStyle = '#b07a45';
      ctx.fillRect(0, 0, 64, 256);
      for (let i = 0; i < 40; i++) {
        ctx.strokeStyle = `rgba(80,45,20,${0.15 + Math.random() * 0.25})`;
        ctx.lineWidth = 1 + Math.random() * 2;
        const x = Math.random() * 64;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.bezierCurveTo(x + 4, 80, x - 4, 170, x + 2, 256);
        ctx.stroke();
      }
    },
    1,
  );
}

export function barkTexture() {
  return canvasTexture(64, 128, (ctx) => {
    ctx.fillStyle = '#6b4226';
    ctx.fillRect(0, 0, 64, 128);
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = `rgba(30,15,5,${0.2 + Math.random() * 0.3})`;
      ctx.fillRect(
        Math.random() * 64,
        Math.random() * 128,
        2,
        6 + Math.random() * 14,
      );
    }
  });
}

export function bumpTexture() {
  return canvasTexture(64, 256, (ctx) => {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, 64, 256);
    ctx.fillStyle = '#18181b';
    for (let i = -1; i < 9; i++) {
      ctx.beginPath();
      ctx.moveTo(0, i * 32);
      ctx.lineTo(64, i * 32 + 14);
      ctx.lineTo(64, i * 32 + 30);
      ctx.lineTo(0, i * 32 + 16);
      ctx.fill();
    }
  });
}

export function signTexture() {
  return canvasTexture(256, 256, (ctx) => {
    ctx.lineJoin = 'round';
    const triangle = (inset: number) => {
      ctx.beginPath();
      ctx.moveTo(128, 18 + inset);
      ctx.lineTo(240 - inset, 220 - inset * 0.6);
      ctx.lineTo(16 + inset, 220 - inset * 0.6);
      ctx.closePath();
    };
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 18;
    triangle(0);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    triangle(26);
    ctx.fill();
    ctx.fillStyle = '#111111';
    ctx.fillRect(70, 170, 116, 10);
    ctx.beginPath();
    ctx.ellipse(128, 170, 30, 26, 0, Math.PI, 0);
    ctx.fill();
  });
}

export function carrotTexture() {
  return canvasTexture(64, 128, (ctx) => {
    ctx.fillStyle = '#f97316';
    ctx.fillRect(0, 0, 64, 128);
    for (let i = 0; i < 14; i++) {
      ctx.strokeStyle = 'rgba(154,52,18,0.45)';
      ctx.lineWidth = 1.5;
      const y = 8 + Math.random() * 112;
      const x = Math.random() * 64;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 10 + Math.random() * 14, y + 1);
      ctx.stroke();
    }
  });
}

export function hayTexture() {
  return canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = '#e2b553';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 500; i++) {
      ctx.strokeStyle = `rgba(${120 + Math.random() * 80},90,20,0.35)`;
      const x = Math.random() * 128;
      const y = Math.random() * 128;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (Math.random() - 0.5) * 18, y + (Math.random() - 0.5) * 4);
      ctx.stroke();
    }
  });
}

export function planksTexture(color: string) {
  return canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 32) {
      ctx.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.08})`;
      ctx.fillRect(x, 0, 32, 256);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(x, 0, 2, 256);
    }
  });
}

export function roofTexture() {
  return canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 16) {
      for (let x = (y / 16) % 2 ? -8 : 0; x < 128; x += 16) {
        ctx.fillStyle = `rgba(${140 + Math.random() * 40},50,25,1)`;
        ctx.beginPath();
        ctx.ellipse(x + 8, y + 10, 8, 8, 0, 0, Math.PI);
        ctx.fill();
      }
    }
  });
}

export function glowTexture() {
  return canvasTexture(128, 128, (ctx) => {
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.35, 'rgba(255,255,255,0.6)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
  });
}

export function beamTexture() {
  return canvasTexture(4, 128, (ctx) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, 128);
    gradient.addColorStop(0, 'rgba(255,255,255,0)');
    gradient.addColorStop(1, 'rgba(255,255,255,0.9)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 4, 128);
  });
}
