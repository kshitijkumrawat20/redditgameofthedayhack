import * as THREE from 'three';

const textureCache = new Map<string, Promise<THREE.Texture>>();

export function loadCrispSvgTexture(
  url: string,
  width = 512,
  height = 704
): Promise<THREE.Texture> {
  const key = `${url}:${width}x${height}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const promise = new Promise<THREE.Texture>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('2D canvas unavailable for SVG rasterization'));
        return;
      }
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      resolve(tex);
    };
    img.onerror = () => {
      textureCache.delete(key);
      reject(new Error(`Failed to load artwork: ${url}`));
    };
    img.src = url;
  });

  textureCache.set(key, promise);
  return promise;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(2, 6, 23, 0.86)');
  grad.addColorStop(0.55, 'rgba(2, 6, 23, 0.45)');
  grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSoftGlowParticleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.72)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCrackedPlazaTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Base dark ruined Battleworld stone/asphalt plaza
  const baseGrad = ctx.createRadialGradient(512, 256, 40, 512, 256, 520);
  baseGrad.addColorStop(0, '#1e293b');
  baseGrad.addColorStop(0.58, '#0f172a');
  baseGrad.addColorStop(1, '#050812');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle tile / slab joints
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.48)';
  ctx.lineWidth = 2;
  for (let x = 64; x < 1024; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (let y = 64; y < 512; y += 96) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  // Inked comic fracture cracks across battle deck
  ctx.strokeStyle = '#020617';
  ctx.lineWidth = 4;
  const cracks = [
    [[140, 320], [260, 275], [385, 295], [510, 240], [645, 260], [780, 215]],
    [[480, 110], [520, 190], [495, 255], [540, 345], [510, 440]],
    [[680, 120], [730, 185], [705, 250], [775, 320]],
    [[220, 145], [275, 210], [240, 278], [290, 370]],
  ];
  for (const line of cracks) {
    ctx.beginPath();
    line.forEach(([cx, cy], idx) => {
      if (idx === 0) ctx.moveTo(cx!, cy!);
      else ctx.lineTo(cx!, cy!);
    });
    ctx.stroke();
  }

  // Glowing dimensional rift seam under the battle clash center
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(492, 140);
  ctx.lineTo(506, 256);
  ctx.lineTo(486, 375);
  ctx.stroke();

  // Scattered asphalt rubble speckling
  for (let i = 0; i < 160; i++) {
    const rx = (i * 73) % 1024;
    const ry = (i * 41) % 512;
    const r = 1.5 + (i % 3);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(148, 163, 184, 0.2)' : 'rgba(2, 6, 23, 0.55)';
    ctx.beginPath();
    ctx.arc(rx, ry, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
