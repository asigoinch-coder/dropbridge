import * as THREE from 'three';
import type { PlanetId } from './campaign';

export interface TexturePair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
}

function configureWorldTexture(
  tex: THREE.CanvasTexture,
  repeatX: number,
  repeatY: number,
  isColor = true
): THREE.CanvasTexture {
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  return tex;
}

function seededNoise(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function strokeWrappedPath(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  size: number
): void {
  for (const ox of [-size, 0, size]) {
    for (const oy of [-size, 0, size]) {
      ctx.beginPath();
      pts.forEach(([px, py], idx) => {
        if (idx === 0) ctx.moveTo(px + ox, py + oy);
        else ctx.lineTo(px + ox, py + oy);
      });
      ctx.stroke();
    }
  }
}

let cachedAsphalt: TexturePair | null = null;
export function getAsphaltTextures(): TexturePair {
  if (cachedAsphalt) return cachedAsphalt;

  const w = 512;
  const h = 512;
  const diff = document.createElement('canvas');
  diff.width = w;
  diff.height = h;
  const dctx = diff.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = w;
  bump.height = h;
  const bctx = bump.getContext('2d')!;

  // Rich weathered tarmac so glowing bolts and white lane lines pop cleanly
  dctx.fillStyle = '#4e535c';
  dctx.fillRect(0, 0, w, h);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, w, h);

  // Stronger darker tire tracks in left & right lanes
  const trackGradL = dctx.createLinearGradient(w * 0.14, 0, w * 0.42, 0);
  trackGradL.addColorStop(0, 'rgba(24,27,32,0)');
  trackGradL.addColorStop(0.5, 'rgba(20,23,28,0.34)');
  trackGradL.addColorStop(1, 'rgba(24,27,32,0)');
  dctx.fillStyle = trackGradL;
  dctx.fillRect(w * 0.14, 0, w * 0.28, h);

  const trackGradR = dctx.createLinearGradient(w * 0.58, 0, w * 0.86, 0);
  trackGradR.addColorStop(0, 'rgba(24,27,32,0)');
  trackGradR.addColorStop(0.5, 'rgba(20,23,28,0.34)');
  trackGradR.addColorStop(1, 'rgba(24,27,32,0)');
  dctx.fillStyle = trackGradR;
  dctx.fillRect(w * 0.58, 0, w * 0.28, h);

  // Aggregate speckles for crisp surface detail
  const rand = seededNoise(1337);
  for (let i = 0; i < 6500; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const size = 1 + rand() * 2.2;
    const light = rand() > 0.5;
    dctx.fillStyle = light ? 'rgba(215,218,224,0.12)' : 'rgba(30,32,38,0.18)';
    dctx.fillRect(x, y, size, size);
    bctx.fillStyle = light ? 'rgba(220,220,220,0.28)' : 'rgba(55,55,55,0.28)';
    bctx.fillRect(x, y, size, size);
  }

  // Subtle weathered longitudinal micro-cracks wrapped seamlessly across tile edges
  dctx.strokeStyle = 'rgba(35, 36, 40, 0.25)';
  dctx.lineWidth = 1.4;
  for (let c = 0; c < 6; c++) {
    let cx = 60 + rand() * (w - 120);
    let cy = rand() * h;
    const pts: Array<[number, number]> = [[cx, cy]];
    for (let s = 0; s < 8; s++) {
      cx += (rand() - 0.5) * 14;
      cy += 18 + rand() * 22;
      pts.push([cx, cy]);
    }
    strokeWrappedPath(dctx, pts, h);
  }

  for (const jy of [h * 0.25, h * 0.75]) {
    dctx.fillStyle = 'rgba(20, 22, 27, 0.42)';
    dctx.fillRect(0, jy, w, 4);
    bctx.fillStyle = '#383838';
    bctx.fillRect(0, jy, w, 4);
  }

  const map = configureWorldTexture(new THREE.CanvasTexture(diff), 1, 14, true);
  const bumpMap = configureWorldTexture(new THREE.CanvasTexture(bump), 1, 14, false);

  cachedAsphalt = { map, bumpMap };
  return cachedAsphalt;
}

let cachedSand: TexturePair | null = null;
export function getSandTextures(): TexturePair {
  if (cachedSand) return cachedSand;

  const size = 512;
  const diff = document.createElement('canvas');
  diff.width = size;
  diff.height = size;
  const dctx = diff.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bctx = bump.getContext('2d')!;

  dctx.fillStyle = '#cfa97a';
  dctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Wind-sculpted sand ripples
  for (let y = 0; y < size; y += 8) {
    const wave = Math.sin((y / size) * Math.PI * 12) * 0.5 + 0.5;
    dctx.fillStyle = `rgba(182, 136, 86, ${0.06 + wave * 0.08})`;
    dctx.fillRect(0, y, size, 5);
    const bVal = Math.round(115 + wave * 34);
    bctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bctx.fillRect(0, y, size, 6);
  }

  const rand = seededNoise(9041);
  for (let i = 0; i < 4500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 2;
    dctx.fillStyle = rand() > 0.5 ? 'rgba(245, 224, 186, 0.14)' : 'rgba(145, 104, 62, 0.14)';
    dctx.fillRect(x, y, r, r);
  }

  const map = configureWorldTexture(new THREE.CanvasTexture(diff), 16, 20, true);
  const bumpMap = configureWorldTexture(new THREE.CanvasTexture(bump), 16, 20, false);

  cachedSand = { map, bumpMap };
  return cachedSand;
}

let cachedDrum: TexturePair | null = null;
export function getMilitaryDrumTextures(): TexturePair {
  if (cachedDrum) return cachedDrum;

  const w = 512;
  const h = 256;
  const diff = document.createElement('canvas');
  diff.width = w;
  diff.height = h;
  const dctx = diff.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = w;
  bump.height = h;
  const bctx = bump.getContext('2d')!;

  // Brushed tactical titanium-olive armor plating
  const baseGrad = dctx.createLinearGradient(0, 0, w, 0);
  baseGrad.addColorStop(0, '#363d47');
  baseGrad.addColorStop(0.5, '#47505c');
  baseGrad.addColorStop(1, '#313740');
  dctx.fillStyle = baseGrad;
  dctx.fillRect(0, 0, w, h);

  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, w, h);

  // Panel seams + rivets
  const panels = 8;
  const panelW = w / panels;
  for (let i = 0; i < panels; i++) {
    const px = i * panelW;
    dctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    dctx.fillRect(px, 0, 2, h);
    bctx.fillStyle = '#303030';
    bctx.fillRect(px, 0, 2, h);

    for (const ry of [24, 92, 164, 232]) {
      dctx.fillStyle = '#94a3b8';
      dctx.beginPath();
      dctx.arc(px + 9, ry, 2.5, 0, Math.PI * 2);
      dctx.fill();
      bctx.fillStyle = '#e5e5e5';
      bctx.beginPath();
      bctx.arc(px + 9, ry, 2.5, 0, Math.PI * 2);
      bctx.fill();
    }
  }

  // Tactical amber/black hazard stripe band across the center
  const bandY = 104;
  const bandH = 48;
  dctx.save();
  dctx.beginPath();
  dctx.rect(0, bandY, w, bandH);
  dctx.clip();
  dctx.fillStyle = '#f59e0b';
  dctx.fillRect(0, bandY, w, bandH);
  dctx.fillStyle = '#18181b';
  for (let sx = -64; sx < w + 64; sx += 36) {
    dctx.beginPath();
    dctx.moveTo(sx, bandY);
    dctx.lineTo(sx + 18, bandY);
    dctx.lineTo(sx - 6, bandY + bandH);
    dctx.lineTo(sx - 24, bandY + bandH);
    dctx.closePath();
    dctx.fill();
  }
  dctx.restore();

  // Subtle metallic wear scratches
  const rand = seededNoise(402);
  for (let i = 0; i < 95; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 8 + rand() * 26;
    dctx.strokeStyle = rand() > 0.5 ? 'rgba(226, 232, 240, 0.16)' : 'rgba(15, 23, 42, 0.22)';
    dctx.lineWidth = 1.2;
    dctx.beginPath();
    dctx.moveTo(x, y);
    dctx.lineTo(x + (rand() - 0.5) * len, y + (rand() - 0.5) * len);
    dctx.stroke();
  }

  const map = new THREE.CanvasTexture(diff);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = 8;

  cachedDrum = { map, bumpMap };
  return cachedDrum;
}

let cachedGlow: THREE.CanvasTexture | null = null;
export function getGlowSpriteTexture(): THREE.CanvasTexture {
  if (cachedGlow) return cachedGlow;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.72)');
  grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.16)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  cachedGlow = new THREE.CanvasTexture(canvas);
  cachedGlow.colorSpace = THREE.SRGBColorSpace;
  return cachedGlow;
}

let cachedImpactRing: THREE.CanvasTexture | null = null;
export function getImpactRingTexture(): THREE.CanvasTexture {
  if (cachedImpactRing) return cachedImpactRing;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, 58);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
  grad.addColorStop(0.55, 'rgba(200, 245, 255, 0.95)');
  grad.addColorStop(0.8, 'rgba(255, 255, 255, 0.9)');
  grad.addColorStop(1, 'rgba(120, 220, 255, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  cachedImpactRing = new THREE.CanvasTexture(canvas);
  cachedImpactRing.colorSpace = THREE.SRGBColorSpace;
  return cachedImpactRing;
}

let cachedShadowBlob: THREE.CanvasTexture | null = null;
export function getShadowBlobTexture(): THREE.CanvasTexture {
  if (cachedShadowBlob) return cachedShadowBlob;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(10, 12, 18, 0.52)');
  grad.addColorStop(0.6, 'rgba(10, 12, 18, 0.22)');
  grad.addColorStop(1, 'rgba(10, 12, 18, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  cachedShadowBlob = new THREE.CanvasTexture(canvas);
  cachedShadowBlob.colorSpace = THREE.SRGBColorSpace;
  return cachedShadowBlob;
}

let cachedLavaPit: THREE.CanvasTexture | null = null;
export function getLavaPitTexture(): THREE.CanvasTexture {
  if (cachedLavaPit) return cachedLavaPit;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Blazing orange-gold molten base
  const baseGrad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size * 0.65);
  baseGrad.addColorStop(0, '#fef08a');
  baseGrad.addColorStop(0.42, '#fb923c');
  baseGrad.addColorStop(0.8, '#ea580c');
  baseGrad.addColorStop(1, '#9a3412');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  const rand = seededNoise(9917);
  // Glowing hot pools
  for (let i = 0; i < 18; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const pr = 18 + rand() * 34;
    const g = ctx.createRadialGradient(px, py, 2, px, py, pr);
    g.addColorStop(0, 'rgba(254, 249, 195, 0.92)');
    g.addColorStop(0.5, 'rgba(249, 115, 22, 0.55)');
    g.addColorStop(1, 'rgba(234, 88, 12, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  }

  // Dark cooled basalt crust islands floating on the molten pit
  for (let i = 0; i < 22; i++) {
    const cx = 18 + rand() * (size - 36);
    const cy = 18 + rand() * (size - 36);
    const rx = 8 + rand() * 18;
    const ry = 6 + rand() * 14;
    ctx.fillStyle = 'rgba(28, 15, 13, 0.86)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.65)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedLavaPit = tex;
  return tex;
}

let cachedRoadCrack: THREE.CanvasTexture | null = null;
export function getRoadCrackTexture(): THREE.CanvasTexture {
  if (cachedRoadCrack) return cachedRoadCrack;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  // Soft charred tarmac halo around the crater edge
  const scorch = ctx.createRadialGradient(cx, cy, size * 0.16, cx, cy, size * 0.48);
  scorch.addColorStop(0, 'rgba(10, 8, 8, 0.85)');
  scorch.addColorStop(0.45, 'rgba(18, 14, 14, 0.46)');
  scorch.addColorStop(0.8, 'rgba(20, 18, 20, 0.14)');
  scorch.addColorStop(1, 'rgba(20, 18, 20, 0)');
  ctx.fillStyle = scorch;
  ctx.fillRect(0, 0, size, size);

  // Subtle molten underglow fading out from the fracture
  const heat = ctx.createRadialGradient(cx, cy, size * 0.1, cx, cy, size * 0.34);
  heat.addColorStop(0, 'rgba(234, 88, 12, 0.45)');
  heat.addColorStop(1, 'rgba(234, 88, 12, 0)');
  ctx.fillStyle = heat;
  ctx.fillRect(0, 0, size, size);

  // Spiderweb asphalt fracture cracks radiating outward
  const rand = seededNoise(5173);
  for (let i = 0; i < 16; i++) {
    let ang = (i / 16) * Math.PI * 2 + (rand() - 0.5) * 0.28;
    let r = size * 0.16;
    let x = cx + Math.cos(ang) * r;
    let y = cy + Math.sin(ang) * r;

    ctx.strokeStyle = 'rgba(10, 12, 16, 0.92)';
    ctx.lineWidth = 2.6 - rand() * 1.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);

    const steps = 4 + Math.floor(rand() * 3);
    for (let s = 0; s < steps; s++) {
      ang += (rand() - 0.5) * 0.65;
      r += 10 + rand() * 15;
      x = cx + Math.cos(ang) * r;
      y = cy + Math.sin(ang) * r;
      ctx.lineTo(x, y);

      if (s === 1 && rand() > 0.45) {
        const bAng = ang + (rand() > 0.5 ? 0.55 : -0.55);
        const bx = x + Math.cos(bAng) * (14 + rand() * 14);
        const by = y + Math.sin(bAng) * (14 + rand() * 14);
        ctx.moveTo(x, y);
        ctx.lineTo(bx, by);
        ctx.moveTo(x, y);
      }
    }
    ctx.stroke();

    // Faint ember bleed on inner crack tips
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * (size * 0.15), cy + Math.sin(ang) * (size * 0.15));
    ctx.lineTo(cx + Math.cos(ang) * (size * 0.25), cy + Math.sin(ang) * (size * 0.25));
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedRoadCrack = tex;
  return tex;
}

let cachedCourtyard: TexturePair | null = null;
export function getCourtyardTextures(): TexturePair {
  if (cachedCourtyard) return cachedCourtyard;

  const size = 512;
  const diff = document.createElement('canvas');
  diff.width = size;
  diff.height = size;
  const dctx = diff.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bctx = bump.getContext('2d')!;

  // Armored military concrete foundation
  dctx.fillStyle = '#3b424d';
  dctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Segmented blast-plate grid (4x4 slabs)
  const step = size / 4;
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const shade = (gx + gy) % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
      dctx.fillStyle = shade;
      dctx.fillRect(gx * step + 2, gy * step + 2, step - 4, step - 4);
    }
  }

  // Expansion seams between concrete slabs
  dctx.strokeStyle = 'rgba(15, 20, 28, 0.58)';
  dctx.lineWidth = 3;
  bctx.strokeStyle = '#363636';
  bctx.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    const pos = i * step;
    dctx.beginPath();
    dctx.moveTo(pos, 0);
    dctx.lineTo(pos, size);
    dctx.moveTo(0, pos);
    dctx.lineTo(size, pos);
    dctx.stroke();

    bctx.beginPath();
    bctx.moveTo(pos, 0);
    bctx.lineTo(pos, size);
    bctx.moveTo(0, pos);
    bctx.lineTo(size, pos);
    bctx.stroke();
  }

  // Subtle industrial caution trim strips on left/right edges
  for (const sx of [10, size - 22]) {
    dctx.fillStyle = 'rgba(245, 158, 11, 0.28)';
    for (let y = 0; y < size; y += 32) {
      dctx.fillRect(sx, y + 4, 12, 16);
    }
  }

  // Gritty concrete aggregate & blast scorch specks
  const rand = seededNoise(7723);
  for (let i = 0; i < 5500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 1 + rand() * 2;
    const light = rand() > 0.5;
    dctx.fillStyle = light ? 'rgba(203, 213, 225, 0.08)' : 'rgba(15, 23, 42, 0.14)';
    dctx.fillRect(x, y, s, s);
    bctx.fillStyle = light ? 'rgba(205, 205, 205, 0.22)' : 'rgba(60, 60, 60, 0.24)';
    bctx.fillRect(x, y, s, s);
  }

  const map = configureWorldTexture(new THREE.CanvasTexture(diff), 1, 4, true);
  const bumpMap = configureWorldTexture(new THREE.CanvasTexture(bump), 1, 4, false);

  cachedCourtyard = { map, bumpMap };
  return cachedCourtyard;
}

let cachedSunsetEnv: THREE.CanvasTexture | null = null;
export function getSunsetEnvTexture(): THREE.CanvasTexture {
  if (cachedSunsetEnv) return cachedSunsetEnv;
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Smooth equirectangular sky-to-sand gradient (no discrete ceiling lights!)
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#38bdf8'); // zenith sky blue
  grad.addColorStop(0.28, '#93c5fd');
  grad.addColorStop(0.42, '#fef3c7'); // warm golden upper horizon
  grad.addColorStop(0.51, '#fdba74'); // sunset peach horizon
  grad.addColorStop(0.62, '#d4a373'); // desert sand bounce
  grad.addColorStop(1.0, '#8f653e'); // warm ground shadow
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft solar highlight on the upper-left horizon for clean glossy helmet rim reflection
  const sunGlow = ctx.createRadialGradient(w * 0.28, h * 0.3, 8, w * 0.28, h * 0.3, 190);
  sunGlow.addColorStop(0, 'rgba(255, 251, 235, 0.96)');
  sunGlow.addColorStop(0.42, 'rgba(254, 240, 199, 0.44)');
  sunGlow.addColorStop(1, 'rgba(254, 240, 199, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, w, h);

  // Warm sunlit cirrus clouds
  const rand = seededNoise(1927);
  for (let i = 0; i < 18; i++) {
    const cx = rand() * w;
    const cy = h * (0.18 + rand() * 0.24);
    const rw = 55 + rand() * 120;
    const rh = 10 + rand() * 20;
    const cGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, rw);
    cGrad.addColorStop(0, 'rgba(255, 247, 237, 0.48)');
    cGrad.addColorStop(1, 'rgba(255, 237, 213, 0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, rh / rw);
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.arc(0, 0, rw, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Distant layered canyon mesas & silhouette ridges along the horizon band
  const drawRidge = (baseY: number, color: string, stepW: number, maxH: number) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.62);
    let x = 0;
    while (x < w) {
      const peakH = (0.28 + rand() * 0.72) * maxH;
      const flatW = stepW * (0.4 + rand() * 0.6);
      ctx.lineTo(x + stepW * 0.25, baseY - peakH);
      ctx.lineTo(x + stepW * 0.25 + flatW, baseY - peakH);
      x += stepW * 0.55 + flatW;
      ctx.lineTo(x, baseY - peakH * 0.25);
    }
    ctx.lineTo(w, h * 0.62);
    ctx.closePath();
    ctx.fill();
  };
  drawRidge(h * 0.535, 'rgba(180, 120, 74, 0.42)', 72, 34);
  drawRidge(h * 0.555, 'rgba(138, 84, 48, 0.55)', 54, 24);

  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedSunsetEnv = tex;
  return tex;
}

const cachedBiomeFloors = new Map<PlanetId, TexturePair>();
export function getBiomeFloorTextures(planetId: PlanetId): TexturePair {
  if (planetId === 'valkar') return getSandTextures();
  const existing = cachedBiomeFloors.get(planetId);
  if (existing) return existing;

  const size = 512;
  const diff = document.createElement('canvas');
  diff.width = size;
  diff.height = size;
  const dctx = diff.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bctx = bump.getContext('2d')!;

  let emissiveMap: THREE.CanvasTexture | undefined;

  if (planetId === 'kryos') {
    const grad = dctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#8cc4eb');
    grad.addColorStop(0.5, '#a8d4f2');
    grad.addColorStop(1, '#7bb7e5');
    dctx.fillStyle = grad;
    dctx.fillRect(0, 0, size, size);

    bctx.fillStyle = '#828282';
    bctx.fillRect(0, 0, size, size);

    // Wind-packed snow drifts
    for (let y = 0; y < size; y += 10) {
      const wave = Math.sin((y / size) * Math.PI * 10) * 0.5 + 0.5;
      dctx.fillStyle = `rgba(56, 189, 248, ${0.14 + wave * 0.14})`;
      dctx.fillRect(0, y, size, 6);
      const bVal = Math.round(118 + wave * 36);
      bctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bctx.fillRect(0, y, size, 7);
    }

    // Crisp glacial fractures (toroidally wrapped for seamless tiling)
    const rand = seededNoise(2197);
    for (let c = 0; c < 14; c++) {
      let cx = rand() * size;
      let cy = rand() * size;
      const pts: Array<[number, number]> = [[cx, cy]];
      for (let s = 0; s < 7; s++) {
        cx += (rand() - 0.5) * 68;
        cy += (rand() - 0.5) * 68;
        pts.push([cx, cy]);
      }
      dctx.strokeStyle = c % 2 === 0 ? 'rgba(3, 105, 161, 0.65)' : 'rgba(14, 165, 233, 0.62)';
      dctx.lineWidth = 2.0 + rand() * 1.6;
      dctx.lineCap = 'round';
      dctx.lineJoin = 'round';
      strokeWrappedPath(dctx, pts, size);

      bctx.strokeStyle = '#282828';
      bctx.lineWidth = 2.4;
      bctx.lineCap = 'round';
      bctx.lineJoin = 'round';
      strokeWrappedPath(bctx, pts, size);
    }

    for (let i = 0; i < 3600; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1 + rand() * 2;
      dctx.fillStyle = rand() > 0.45 ? 'rgba(224, 242, 254, 0.28)' : 'rgba(12, 74, 110, 0.16)';
      dctx.fillRect(x, y, r, r);
    }
  } else if (planetId === 'pyros') {
    const emissive = document.createElement('canvas');
    emissive.width = size;
    emissive.height = size;
    const ectx = emissive.getContext('2d')!;

    // Dark charred basalt crust
    dctx.fillStyle = '#221513';
    dctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#909090';
    bctx.fillRect(0, 0, size, size);
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, size, size);

    const rand = seededNoise(6619);
    for (let i = 0; i < 5000; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1 + rand() * 3.2;
      const light = rand() > 0.5;
      dctx.fillStyle = light ? 'rgba(68, 42, 36, 0.35)' : 'rgba(15, 9, 8, 0.42)';
      dctx.fillRect(x, y, r, r);
      bctx.fillStyle = light ? 'rgba(200,200,200,0.28)' : 'rgba(40,40,40,0.34)';
      bctx.fillRect(x, y, r, r);
    }

    // Molten lava fissures (wrapped across all 9 tile offsets so zero straight seam lines appear)
    const drawVein = (ctx: CanvasRenderingContext2D, pts: Array<[number, number]>, width: number, stroke: string) => {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      strokeWrappedPath(ctx, pts, size);
    };

    for (let v = 0; v < 14; v++) {
      let vx = rand() * size;
      let vy = rand() * size;
      const pts: Array<[number, number]> = [[vx, vy]];
      for (let s = 0; s < 6; s++) {
        vx += (rand() - 0.5) * 95;
        vy += 35 + rand() * 55;
        pts.push([vx, vy]);
      }
      drawVein(dctx, pts, 14, 'rgba(185, 28, 28, 0.72)');
      drawVein(dctx, pts, 7, '#f97316');
      drawVein(dctx, pts, 2.5, '#fde047');

      drawVein(ectx, pts, 12, '#b91c1c');
      drawVein(ectx, pts, 6, '#f97316');
      drawVein(ectx, pts, 2.2, '#fde047');

      drawVein(bctx, pts, 10, '#282828');
    }

    emissiveMap = configureWorldTexture(new THREE.CanvasTexture(emissive), 14, 18, true);
  } else {
    // 'nexo': Orbital cyber-grid & glowing circuit deck
    const emissive = document.createElement('canvas');
    emissive.width = size;
    emissive.height = size;
    const ectx = emissive.getContext('2d')!;

    dctx.fillStyle = '#0b1024';
    dctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, size, size);
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, size, size);

    const step = size / 4;
    for (let i = 0; i <= 4; i++) {
      const p = i * step;
      const isMajor = i % 2 === 0;
      const strokeDiff = isMajor ? 'rgba(56, 189, 248, 0.7)' : 'rgba(168, 85, 247, 0.55)';
      const strokeGlow = isMajor ? '#0ea5e9' : '#9333ea';
      const lw = isMajor ? 4 : 2.2;

      for (const [ctx, col] of [
        [dctx, strokeDiff],
        [ectx, strokeGlow]
      ] as const) {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, size);
        ctx.moveTo(0, p);
        ctx.lineTo(size, p);
        ctx.stroke();
      }

      bctx.strokeStyle = '#484848';
      bctx.lineWidth = lw;
      bctx.beginPath();
      bctx.moveTo(p, 0);
      bctx.lineTo(p, size);
      bctx.moveTo(0, p);
      bctx.lineTo(size, p);
      bctx.stroke();
    }

    // Luminous circuit nodes at grid intersections
    for (let gx = 0; gx < 4; gx++) {
      for (let gy = 0; gy < 4; gy++) {
        const cx = gx * step + step * 0.5;
        const cy = gy * step + step * 0.5;
        const nodeCol = (gx + gy) % 2 === 0 ? '#22d3ee' : '#c084fc';
        dctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
        dctx.fillRect(cx - 22, cy - 22, 44, 44);
        ectx.strokeStyle = nodeCol;
        ectx.lineWidth = 2;
        ectx.strokeRect(cx - 18, cy - 18, 36, 36);
        ectx.fillStyle = nodeCol;
        ectx.fillRect(cx - 4, cy - 4, 8, 8);
      }
    }

    emissiveMap = configureWorldTexture(new THREE.CanvasTexture(emissive), 14, 18, true);
  }

  const repeatX = planetId === 'kryos' ? 16 : 14;
  const repeatY = planetId === 'kryos' ? 20 : 18;

  const map = configureWorldTexture(new THREE.CanvasTexture(diff), repeatX, repeatY, true);
  const bumpMap = configureWorldTexture(new THREE.CanvasTexture(bump), repeatX, repeatY, false);

  const pair: TexturePair = { map, bumpMap, emissiveMap };
  cachedBiomeFloors.set(planetId, pair);
  return pair;
}

const cachedBiomeSkies = new Map<PlanetId, THREE.CanvasTexture>();
export function getBiomeSkyTexture(planetId: PlanetId): THREE.CanvasTexture {
  if (planetId === 'valkar') return getSunsetEnvTexture();
  const existing = cachedBiomeSkies.get(planetId);
  if (existing) return existing;

  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  if (planetId === 'kryos') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#082f49');
    grad.addColorStop(0.28, '#0284c7');
    grad.addColorStop(0.48, '#bae6fd');
    grad.addColorStop(0.6, '#e0f2fe');
    grad.addColorStop(1.0, '#93c5fd');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Rich multi-ribbon aurora borealis in upper sky
    const aur1 = ctx.createLinearGradient(0, h * 0.06, w, h * 0.34);
    aur1.addColorStop(0, 'rgba(52, 211, 153, 0)');
    aur1.addColorStop(0.3, 'rgba(52, 211, 153, 0.46)');
    aur1.addColorStop(0.65, 'rgba(103, 232, 249, 0.5)');
    aur1.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = aur1;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.22);
    ctx.bezierCurveTo(w * 0.25, h * 0.05, w * 0.7, h * 0.28, w, h * 0.12);
    ctx.lineTo(w, h * 0.3);
    ctx.bezierCurveTo(w * 0.65, h * 0.4, w * 0.3, h * 0.16, 0, h * 0.34);
    ctx.closePath();
    ctx.fill();

    const aur2 = ctx.createLinearGradient(0, h * 0.16, w, h * 0.4);
    aur2.addColorStop(0, 'rgba(167, 139, 250, 0)');
    aur2.addColorStop(0.4, 'rgba(56, 189, 248, 0.34)');
    aur2.addColorStop(0.75, 'rgba(110, 231, 183, 0.38)');
    aur2.addColorStop(1, 'rgba(167, 139, 250, 0)');
    ctx.fillStyle = aur2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.3);
    ctx.bezierCurveTo(w * 0.35, h * 0.18, w * 0.62, h * 0.38, w, h * 0.22);
    ctx.lineTo(w, h * 0.36);
    ctx.bezierCurveTo(w * 0.68, h * 0.45, w * 0.28, h * 0.26, 0, h * 0.4);
    ctx.closePath();
    ctx.fill();

    const polarSun = ctx.createRadialGradient(w * 0.3, h * 0.36, 8, w * 0.3, h * 0.36, 185);
    polarSun.addColorStop(0, 'rgba(255, 255, 255, 0.94)');
    polarSun.addColorStop(0.45, 'rgba(224, 242, 254, 0.46)');
    polarSun.addColorStop(1, 'rgba(224, 242, 254, 0)');
    ctx.fillStyle = polarSun;
    ctx.fillRect(0, 0, w, h);

    // Distant jagged glacial mountain peaks along horizon
    const rand = seededNoise(3191);
    const drawPeaks = (baseY: number, color: string, maxH: number, segs: number) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.64);
      for (let i = 0; i <= segs; i++) {
        const px = (i / segs) * w;
        const py = baseY - (i % 2 === 0 ? rand() * 0.28 : 0.45 + rand() * 0.55) * maxH;
        ctx.lineTo(px, py);
      }
      ctx.lineTo(w, h * 0.64);
      ctx.closePath();
      ctx.fill();
    };
    drawPeaks(h * 0.54, 'rgba(56, 130, 184, 0.46)', 64, 26);
    drawPeaks(h * 0.56, 'rgba(30, 88, 138, 0.56)', 40, 32);
  } else if (planetId === 'pyros') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#140504');
    grad.addColorStop(0.28, '#451206');
    grad.addColorStop(0.47, '#c2410c');
    grad.addColorStop(0.55, '#fb923c');
    grad.addColorStop(0.7, '#7c2d12');
    grad.addColorStop(1.0, '#290d07');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Glowing caldera haze + volcanic ash plumes
    const calderaGlow = ctx.createRadialGradient(w * 0.5, h * 0.52, 16, w * 0.5, h * 0.52, 320);
    calderaGlow.addColorStop(0, 'rgba(253, 224, 71, 0.62)');
    calderaGlow.addColorStop(0.45, 'rgba(249, 115, 22, 0.42)');
    calderaGlow.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = calderaGlow;
    ctx.fillRect(0, 0, w, h);

    const rand = seededNoise(8801);
    for (let i = 0; i < 24; i++) {
      const sx = rand() * w;
      const sy = rand() * h * 0.44;
      const sr = 42 + rand() * 98;
      const smoke = ctx.createRadialGradient(sx, sy, 4, sx, sy, sr);
      smoke.addColorStop(0, 'rgba(18, 9, 8, 0.48)');
      smoke.addColorStop(1, 'rgba(18, 9, 8, 0)');
      ctx.fillStyle = smoke;
      ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
    }

    // Distant volcanic cones & obsidian caldera silhouettes
    ctx.fillStyle = 'rgba(28, 12, 10, 0.72)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.65);
    for (let i = 0; i <= 20; i++) {
      const px = (i / 20) * w;
      const peak = i % 3 === 1 ? 48 + rand() * 38 : 10 + rand() * 18;
      ctx.lineTo(px, h * 0.55 - peak);
    }
    ctx.lineTo(w, h * 0.65);
    ctx.closePath();
    ctx.fill();
  } else {
    // 'nexo': Deep orbital starfield + dual-tone nebula + colossal mega-ring silhouettes
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#020617');
    grad.addColorStop(0.35, '#0f172a');
    grad.addColorStop(0.52, '#312e81');
    grad.addColorStop(0.68, '#1e1b4b');
    grad.addColorStop(1.0, '#090d1f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const nebula = ctx.createLinearGradient(0, h * 0.14, w, h * 0.48);
    nebula.addColorStop(0, 'rgba(56, 189, 248, 0)');
    nebula.addColorStop(0.32, 'rgba(192, 132, 252, 0.4)');
    nebula.addColorStop(0.68, 'rgba(34, 211, 238, 0.36)');
    nebula.addColorStop(1, 'rgba(192, 132, 252, 0)');
    ctx.fillStyle = nebula;
    ctx.fillRect(0, h * 0.08, w, h * 0.44);

    // Subtle colossal orbital mega-ring arc across the horizon sky
    ctx.save();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.24)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.56, w * 0.68, h * 0.34, -0.1, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const rand = seededNoise(4242);
    for (let i = 0; i < 420; i++) {
      const sx = rand() * w;
      const sy = rand() * h * 0.66;
      const r = rand() > 0.88 ? 2.4 : rand() > 0.6 ? 1.5 : 1.0;
      ctx.fillStyle =
        rand() > 0.7 ? 'rgba(125, 211, 252, 0.92)' : rand() > 0.4 ? 'rgba(232, 121, 249, 0.88)' : 'rgba(255,255,255,0.9)';
      ctx.fillRect(sx, sy, r, r);
    }

    // Distant cybernetic spire silhouettes along the horizon
    ctx.fillStyle = 'rgba(8, 12, 32, 0.72)';
    for (let x = 0; x < w; x += 26 + rand() * 34) {
      const bw = 12 + rand() * 24;
      const bh = 20 + rand() * 64;
      ctx.fillRect(x, h * 0.56 - bh, bw, bh + h * 0.1);
      if (rand() > 0.45) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(34, 211, 238, 0.55)' : 'rgba(192, 132, 252, 0.55)';
        ctx.fillRect(x + bw * 0.35, h * 0.56 - bh + 6, Math.max(2, bw * 0.3), 3);
        ctx.fillStyle = 'rgba(8, 12, 32, 0.72)';
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedBiomeSkies.set(planetId, tex);
  return tex;
}

const cachedBiomeIbl = new Map<PlanetId, THREE.CanvasTexture>();
export function getBiomeIblTexture(planetId: PlanetId): THREE.CanvasTexture {
  if (planetId === 'valkar') return getSunsetEnvTexture();
  const existing = cachedBiomeIbl.get(planetId);
  if (existing) return existing;

  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (planetId === 'kryos') {
    grad.addColorStop(0.0, '#60a5fa');
    grad.addColorStop(0.45, '#e0f2fe');
    grad.addColorStop(0.58, '#bae6fd');
    grad.addColorStop(1.0, '#64748b');
  } else if (planetId === 'pyros') {
    grad.addColorStop(0.0, '#fb923c');
    grad.addColorStop(0.35, '#fde68a');
    grad.addColorStop(0.52, '#ffedd5');
    grad.addColorStop(1.0, '#78716c');
  } else {
    grad.addColorStop(0.0, '#818cf8');
    grad.addColorStop(0.38, '#e0f2fe');
    grad.addColorStop(0.55, '#c084fc');
    grad.addColorStop(1.0, '#475569');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft overhead studio softbox highlight so metallic armor, mechs & barrels catch crisp rims
  const key = ctx.createRadialGradient(w * 0.3, h * 0.28, 6, w * 0.3, h * 0.28, 120);
  key.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
  key.addColorStop(0.5, 'rgba(255, 255, 255, 0.35)');
  key.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = key;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedBiomeIbl.set(planetId, tex);
  return tex;
}

const cachedBiomeRoads = new Map<PlanetId, TexturePair>();
export function getBiomeRoadTextures(planetId: PlanetId): TexturePair {
  if (planetId === 'valkar') return getAsphaltTextures();
  const existing = cachedBiomeRoads.get(planetId);
  if (existing) return existing;

  const w = 512;
  const h = 512;
  const diff = document.createElement('canvas');
  diff.width = w;
  diff.height = h;
  const dctx = diff.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = w;
  bump.height = h;
  const bctx = bump.getContext('2d')!;

  let emissiveMap: THREE.CanvasTexture | undefined;

  if (planetId === 'kryos') {
    // Frosted steel arctic causeway with snowdrift edges (darkened deck for crisp figure-ground contrast)
    dctx.fillStyle = '#2e4156';
    dctx.fillRect(0, 0, w, h);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, w, h);

    // Subtle frosted steel plate seams
    for (const py of [0, h * 0.25, h * 0.5, h * 0.75]) {
      dctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
      dctx.fillRect(0, py, w, 4);
      bctx.fillStyle = '#404040';
      bctx.fillRect(0, py, w, 4);
    }
    for (const px of [w * 0.33, w * 0.67]) {
      dctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
      dctx.fillRect(px, 0, 3, h);
      bctx.fillStyle = '#505050';
      bctx.fillRect(px, 0, 3, h);
    }

    // Snowdrift frost buildup along outer highway edges (0..14% & 86..100%)
    const snowL = dctx.createLinearGradient(0, 0, w * 0.16, 0);
    snowL.addColorStop(0, 'rgba(219, 234, 254, 0.92)');
    snowL.addColorStop(0.65, 'rgba(186, 230, 253, 0.45)');
    snowL.addColorStop(1, 'rgba(186, 230, 253, 0)');
    dctx.fillStyle = snowL;
    dctx.fillRect(0, 0, w * 0.16, h);

    const snowR = dctx.createLinearGradient(w, 0, w * 0.84, 0);
    snowR.addColorStop(0, 'rgba(219, 234, 254, 0.92)');
    snowR.addColorStop(0.65, 'rgba(186, 230, 253, 0.45)');
    snowR.addColorStop(1, 'rgba(186, 230, 253, 0)');
    dctx.fillStyle = snowR;
    dctx.fillRect(w * 0.84, 0, w * 0.16, h);

    // Iced tire tracks & frost crystal dust
    const rand = seededNoise(3117);
    for (let i = 0; i < 4200; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 1 + rand() * 2;
      dctx.fillStyle = rand() > 0.42 ? 'rgba(224, 242, 254, 0.18)' : 'rgba(15, 23, 42, 0.16)';
      dctx.fillRect(x, y, r, r);
      bctx.fillStyle = rand() > 0.5 ? 'rgba(205,205,205,0.22)' : 'rgba(55,55,55,0.22)';
      bctx.fillRect(x, y, r, r);
    }
  } else if (planetId === 'pyros') {
    // Forged volcanic iron-grate highway with amber/black hazard edges (lifted slate tone for readability)
    dctx.fillStyle = '#4a3e3a';
    dctx.fillRect(0, 0, w, h);
    bctx.fillStyle = '#7e7e7e';
    bctx.fillRect(0, 0, w, h);

    // Steel ribbed grate pattern
    dctx.strokeStyle = 'rgba(22, 16, 14, 0.44)';
    dctx.lineWidth = 2;
    bctx.strokeStyle = '#383838';
    bctx.lineWidth = 2;
    for (let y = 0; y < h; y += 24) {
      dctx.beginPath();
      dctx.moveTo(0, y);
      dctx.lineTo(w, y);
      dctx.stroke();
      bctx.beginPath();
      bctx.moveTo(0, y);
      bctx.lineTo(w, y);
      bctx.stroke();
    }

    // Riveted iron expansion beams
    for (const py of [h * 0.25, h * 0.75]) {
      dctx.fillStyle = '#332926';
      dctx.fillRect(0, py - 5, w, 10);
      bctx.fillStyle = '#c8c8c8';
      bctx.fillRect(0, py - 5, w, 10);
      for (let rx = 28; rx < w; rx += 42) {
        dctx.fillStyle = '#a8a29e';
        dctx.beginPath();
        dctx.arc(rx, py, 3, 0, Math.PI * 2);
        dctx.fill();
      }
    }

    // Hazard chevron bands along outer edges
    for (const ex of [0, w - 26]) {
      dctx.save();
      dctx.beginPath();
      dctx.rect(ex, 0, 26, h);
      dctx.clip();
      dctx.fillStyle = '#f97316';
      dctx.fillRect(ex, 0, 26, h);
      dctx.fillStyle = '#18181b';
      for (let sy = -32; sy < h + 32; sy += 32) {
        dctx.beginPath();
        dctx.moveTo(ex, sy);
        dctx.lineTo(ex + 26, sy + 14);
        dctx.lineTo(ex + 26, sy + 30);
        dctx.lineTo(ex, sy + 16);
        dctx.closePath();
        dctx.fill();
      }
      dctx.restore();
    }

    const rand = seededNoise(7703);
    for (let i = 0; i < 4800; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const s = 1 + rand() * 2.4;
      dctx.fillStyle = rand() > 0.5 ? 'rgba(120, 113, 108, 0.14)' : 'rgba(12, 10, 9, 0.24)';
      dctx.fillRect(x, y, s, s);
    }
  } else {
    // 'nexo': Orbital cyber-skyway deck with glowing cyan & violet conduits
    const emissive = document.createElement('canvas');
    emissive.width = w;
    emissive.height = h;
    const ectx = emissive.getContext('2d')!;

    dctx.fillStyle = '#263054';
    dctx.fillRect(0, 0, w, h);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, w, h);
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, w, h);

    // Subtle carbon-tech tile grid
    dctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
    dctx.lineWidth = 1.6;
    bctx.strokeStyle = '#4a4a4a';
    bctx.lineWidth = 2;
    for (let y = 0; y < h; y += 64) {
      dctx.beginPath();
      dctx.moveTo(0, y);
      dctx.lineTo(w, y);
      dctx.stroke();
      bctx.beginPath();
      bctx.moveTo(0, y);
      bctx.lineTo(w, y);
      bctx.stroke();
    }

    // Glowing longitudinal neon lane conduits
    for (const [lx, col] of [
      [w * 0.12, '#22d3ee'],
      [w * 0.34, '#a855f7'],
      [w * 0.66, '#a855f7'],
      [w * 0.88, '#22d3ee']
    ] as const) {
      dctx.fillStyle = col;
      dctx.fillRect(lx - 3, 0, 6, h);
      ectx.fillStyle = col;
      ectx.fillRect(lx - 2.5, 0, 5, h);
    }

    // Transverse pulse nodes every half-tile
    for (const py of [h * 0.25, h * 0.75]) {
      dctx.fillStyle = 'rgba(34, 211, 238, 0.28)';
      dctx.fillRect(w * 0.12, py - 2, w * 0.76, 4);
      ectx.fillStyle = '#38bdf8';
      ectx.fillRect(w * 0.12, py - 1.5, w * 0.76, 3);
    }

    emissiveMap = configureWorldTexture(new THREE.CanvasTexture(emissive), 1, 14, true);
  }

  const map = configureWorldTexture(new THREE.CanvasTexture(diff), 1, 14, true);
  const bumpMap = configureWorldTexture(new THREE.CanvasTexture(bump), 1, 14, false);

  const pair: TexturePair = { map, bumpMap, emissiveMap };
  cachedBiomeRoads.set(planetId, pair);
  return pair;
}

const cachedBiomeBarrels = new Map<PlanetId, TexturePair>();
export function getBiomeBarrelTextures(planetId: PlanetId): TexturePair {
  if (planetId === 'valkar') return getMilitaryDrumTextures();
  const existing = cachedBiomeBarrels.get(planetId);
  if (existing) return existing;

  const w = 512;
  const h = 256;
  const diff = document.createElement('canvas');
  diff.width = w;
  diff.height = h;
  const dctx = diff.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = w;
  bump.height = h;
  const bctx = bump.getContext('2d')!;

  let emissiveMap: THREE.CanvasTexture | undefined;

  if (planetId === 'kryos') {
    // Dark frosted steel-navy drum so white HP numbers & ice-cyan band pop sharply
    const grad = dctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#24384e');
    grad.addColorStop(0.5, '#334d68');
    grad.addColorStop(1, '#1e3044');
    dctx.fillStyle = grad;
    dctx.fillRect(0, 0, w, h);
    bctx.fillStyle = '#909090';
    bctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 8; i++) {
      const px = i * (w / 8);
      dctx.fillStyle = 'rgba(125, 211, 252, 0.35)';
      dctx.fillRect(px, 0, 2, h);
      bctx.fillStyle = '#404040';
      bctx.fillRect(px, 0, 2, h);
    }

    // High-contrast cyan cryo-pressure stripe band with amber ticks
    dctx.fillStyle = '#0284c7';
    dctx.fillRect(0, 96, w, 64);
    dctx.fillStyle = '#38bdf8';
    for (let sx = -48; sx < w + 48; sx += 36) {
      dctx.fillRect(sx, 108, 16, 40);
    }
    dctx.fillStyle = '#fbbf24';
    dctx.fillRect(0, 92, w, 5);
    dctx.fillRect(0, 159, w, 5);
  } else if (planetId === 'pyros') {
    const emissive = document.createElement('canvas');
    emissive.width = w;
    emissive.height = h;
    const ectx = emissive.getContext('2d')!;

    dctx.fillStyle = '#4f403c';
    dctx.fillRect(0, 0, w, h);
    bctx.fillStyle = '#8e8e8e';
    bctx.fillRect(0, 0, w, h);
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, w, h);

    // Glowing molten furnace vents + volcanic hazard band
    dctx.fillStyle = '#302420';
    dctx.fillRect(0, 96, w, 64);
    for (let sx = 12; sx < w; sx += 44) {
      dctx.fillStyle = '#fb923c';
      dctx.fillRect(sx, 108, 22, 40);
      ectx.fillStyle = '#fb923c';
      ectx.fillRect(sx + 2, 110, 18, 36);
      bctx.fillStyle = '#303030';
      bctx.fillRect(sx, 108, 22, 40);
    }

    emissiveMap = new THREE.CanvasTexture(emissive);
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
    emissiveMap.wrapS = THREE.RepeatWrapping;
    emissiveMap.wrapT = THREE.ClampToEdgeWrapping;
  } else {
    // 'nexo': Cyber energy cell with glowing cyan & magenta circuit conduits
    const emissive = document.createElement('canvas');
    emissive.width = w;
    emissive.height = h;
    const ectx = emissive.getContext('2d')!;

    dctx.fillStyle = '#3a4773';
    dctx.fillRect(0, 0, w, h);
    bctx.fillStyle = '#888888';
    bctx.fillRect(0, 0, w, h);
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, w, h);

    for (let i = 0; i < 8; i++) {
      const px = i * (w / 8);
      dctx.fillStyle = '#202847';
      dctx.fillRect(px, 0, 3, h);
      ectx.fillStyle = i % 2 === 0 ? '#22d3ee' : '#e879f9';
      ectx.fillRect(px + 12, 26, 5, h - 52);
    }

    dctx.fillStyle = '#4c4899';
    dctx.fillRect(0, 102, w, 52);
    ectx.fillStyle = '#c084fc';
    ectx.fillRect(0, 114, w, 28);
    ectx.fillStyle = '#67e8f9';
    ectx.fillRect(0, 124, w, 8);

    emissiveMap = new THREE.CanvasTexture(emissive);
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
    emissiveMap.wrapS = THREE.RepeatWrapping;
    emissiveMap.wrapT = THREE.ClampToEdgeWrapping;
  }

  const map = new THREE.CanvasTexture(diff);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = 8;

  const pair: TexturePair = { map, bumpMap, emissiveMap };
  cachedBiomeBarrels.set(planetId, pair);
  return pair;
}

const cachedBiomeCourtyards = new Map<PlanetId, TexturePair>();
export function getBiomeCourtyardTextures(planetId: PlanetId): TexturePair {
  if (planetId === 'valkar') return getCourtyardTextures();
  const existing = cachedBiomeCourtyards.get(planetId);
  if (existing) return existing;

  const size = 512;
  const diff = document.createElement('canvas');
  diff.width = size;
  diff.height = size;
  const dctx = diff.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bctx = bump.getContext('2d')!;

  const baseColor =
    planetId === 'kryos' ? '#364b61' : planetId === 'pyros' ? '#251b1a' : '#12162d';
  const seamColor =
    planetId === 'kryos'
      ? 'rgba(125, 211, 252, 0.38)'
      : planetId === 'pyros'
        ? 'rgba(249, 115, 22, 0.35)'
        : 'rgba(56, 189, 248, 0.42)';
  const edgeColor =
    planetId === 'kryos'
      ? 'rgba(56, 189, 248, 0.45)'
      : planetId === 'pyros'
        ? 'rgba(249, 115, 22, 0.48)'
        : 'rgba(192, 132, 252, 0.5)';

  dctx.fillStyle = baseColor;
  dctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const step = size / 4;
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      dctx.fillStyle = (gx + gy) % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
      dctx.fillRect(gx * step + 2, gy * step + 2, step - 4, step - 4);
    }
  }

  dctx.strokeStyle = seamColor;
  dctx.lineWidth = 3;
  bctx.strokeStyle = '#363636';
  bctx.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    const pos = i * step;
    dctx.beginPath();
    dctx.moveTo(pos, 0);
    dctx.lineTo(pos, size);
    dctx.moveTo(0, pos);
    dctx.lineTo(size, pos);
    dctx.stroke();

    bctx.beginPath();
    bctx.moveTo(pos, 0);
    bctx.lineTo(pos, size);
    bctx.moveTo(0, pos);
    bctx.lineTo(size, pos);
    bctx.stroke();
  }

  for (const sx of [10, size - 22]) {
    dctx.fillStyle = edgeColor;
    for (let y = 0; y < size; y += 32) {
      dctx.fillRect(sx, y + 4, 12, 16);
    }
  }

  const map = configureWorldTexture(new THREE.CanvasTexture(diff), 1, 4, true);
  const bumpMap = configureWorldTexture(new THREE.CanvasTexture(bump), 1, 4, false);

  const pair: TexturePair = { map, bumpMap };
  cachedBiomeCourtyards.set(planetId, pair);
  return pair;
}

// =========================================================================
// Reusable Neutral-Luminance Procedural PBR Kits (Characters, Bosses, Structures)
// =========================================================================

let cachedSciFiArmor: TexturePair | null = null;
/** Brushed neutral sci-fi armor plating with beveled panel seams, hex rivets & micro battle scratches. */
export function getSciFiArmorTextures(): TexturePair {
  if (cachedSciFiArmor) return cachedSciFiArmor;
  const size = 512;
  const diff = document.createElement('canvas');
  diff.width = size;
  diff.height = size;
  const dctx = diff.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bctx = bump.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rctx = rough.getContext('2d')!;

  // Bright neutral alloy base so material .color tints cleanly without darkening
  dctx.fillStyle = '#dfe4ec';
  dctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#9a9a9a';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#707070'; // glossy painted metal base
  rctx.fillRect(0, 0, size, size);

  const rand = seededNoise(3301);

  // Subtle directional brushed metal grain
  for (let i = 0; i < 650; i++) {
    const y = rand() * size;
    const x = rand() * size;
    const w = 24 + rand() * 88;
    const light = rand() > 0.5;
    dctx.fillStyle = light ? 'rgba(255,255,255,0.08)' : 'rgba(60,72,92,0.07)';
    dctx.fillRect(x, y, w, 1.5);
    rctx.fillStyle = light ? 'rgba(85,85,85,0.22)' : 'rgba(135,135,135,0.22)';
    rctx.fillRect(x, y, w, 1.5);
  }

  // Asymmetric sci-fi armor panels with slight tonal variance & beveled highlight edges
  const panels: Array<[number, number, number, number]> = [
    [0, 0, 256, 256],
    [256, 0, 256, 160],
    [256, 160, 128, 352],
    [384, 160, 128, 192],
    [384, 352, 128, 160],
    [0, 256, 160, 256],
    [160, 256, 96, 256]
  ];
  for (const [px, py, pw, ph] of panels) {
    const delta = (rand() - 0.5) * 18;
    dctx.fillStyle = delta >= 0 ? `rgba(255,255,255,${(delta / 255).toFixed(3)})` : `rgba(20,30,45,${(-delta / 255).toFixed(3)})`;
    dctx.fillRect(px + 2, py + 2, pw - 4, ph - 4);

    // Recessed panel seam
    dctx.strokeStyle = 'rgba(42, 52, 68, 0.52)';
    dctx.lineWidth = 3.5;
    dctx.strokeRect(px + 1, py + 1, pw - 2, ph - 2);

    bctx.strokeStyle = '#282828';
    bctx.lineWidth = 4;
    bctx.strokeRect(px + 1, py + 1, pw - 2, ph - 2);

    rctx.strokeStyle = '#e0e0e0';
    rctx.lineWidth = 5;
    rctx.strokeRect(px + 1, py + 1, pw - 2, ph - 2);

    // Specular bevel edge highlight
    dctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    dctx.lineWidth = 1.5;
    dctx.beginPath();
    dctx.moveTo(px + 4, py + ph - 5);
    dctx.lineTo(px + 4, py + 4);
    dctx.lineTo(px + pw - 5, py + 4);
    dctx.stroke();

    // Corner hex rivets
    const inset = 14;
    const rivets: Array<[number, number]> = [
      [px + inset, py + inset],
      [px + pw - inset, py + inset],
      [px + inset, py + ph - inset],
      [px + pw - inset, py + ph - inset]
    ];
    for (const [rx, ry] of rivets) {
      dctx.fillStyle = 'rgba(55, 65, 82, 0.65)';
      dctx.beginPath();
      dctx.arc(rx, ry, 4.2, 0, Math.PI * 2);
      dctx.fill();
      dctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      dctx.beginPath();
      dctx.arc(rx - 0.8, ry - 0.8, 2.2, 0, Math.PI * 2);
      dctx.fill();
      bctx.fillStyle = '#e8e8e8';
      bctx.beginPath();
      bctx.arc(rx, ry, 3.8, 0, Math.PI * 2);
      bctx.fill();
      rctx.fillStyle = '#484848';
      rctx.beginPath();
      rctx.arc(rx, ry, 3.8, 0, Math.PI * 2);
      rctx.fill();
    }
  }

  // Subtle combat edge wear & fine scratches
  for (let i = 0; i < 120; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 8 + rand() * 26;
    const ang = (rand() - 0.5) * 1.4;
    dctx.strokeStyle = rand() > 0.4 ? 'rgba(255,255,255,0.28)' : 'rgba(52,62,78,0.2)';
    dctx.lineWidth = 1.1;
    dctx.beginPath();
    dctx.moveTo(x, y);
    dctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    dctx.stroke();
    rctx.strokeStyle = '#c8c8c8';
    rctx.lineWidth = 1.2;
    rctx.beginPath();
    rctx.moveTo(x, y);
    rctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    rctx.stroke();
  }

  cachedSciFiArmor = {
    map: configureWorldTexture(new THREE.CanvasTexture(diff), 1, 1, true),
    bumpMap: configureWorldTexture(new THREE.CanvasTexture(bump), 1, 1, false),
    roughnessMap: configureWorldTexture(new THREE.CanvasTexture(rough), 1, 1, false)
  };
  return cachedSciFiArmor;
}

let cachedTechFrame: TexturePair | null = null;
/** Industrial ribbed titanium/carbon chassis texture for joints, undersuits, guns, and turret mounts. */
export function getTechFrameTextures(): TexturePair {
  if (cachedTechFrame) return cachedTechFrame;
  const size = 512;
  const diff = document.createElement('canvas');
  diff.width = size;
  diff.height = size;
  const dctx = diff.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bctx = bump.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rctx = rough.getContext('2d')!;

  dctx.fillStyle = '#c4cbd6';
  dctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#787878';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#909090';
  rctx.fillRect(0, 0, size, size);

  // Diagonal carbon-ribbed industrial weave
  const step = 32;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const alt = ((x + y) / step) % 2 === 0;
      dctx.fillStyle = alt ? 'rgba(255,255,255,0.09)' : 'rgba(20,26,38,0.12)';
      dctx.fillRect(x, y, step, step);
      bctx.fillStyle = alt ? '#969696' : '#5c5c5c';
      bctx.fillRect(x + 2, y + 2, step - 4, step - 4);
      rctx.fillStyle = alt ? '#787878' : '#b8b8b8';
      rctx.fillRect(x + 2, y + 2, step - 4, step - 4);
    }
  }

  // Horizontal mechanical louver cooling vents
  for (let row = 0; row < 2; row++) {
    const vy = 96 + row * 256;
    for (let s = 0; s < 5; s++) {
      dctx.fillStyle = 'rgba(18, 24, 34, 0.48)';
      dctx.fillRect(48, vy + s * 14, size - 96, 6);
      dctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      dctx.fillRect(48, vy + s * 14 + 6, size - 96, 2);
      bctx.fillStyle = '#222222';
      bctx.fillRect(48, vy + s * 14, size - 96, 6);
    }
  }

  // Bold structural seam cross
  dctx.strokeStyle = 'rgba(20, 26, 38, 0.5)';
  dctx.lineWidth = 4;
  bctx.strokeStyle = '#202020';
  bctx.lineWidth = 5;
  for (const p of [0, size * 0.5]) {
    dctx.beginPath();
    dctx.moveTo(0, p);
    dctx.lineTo(size, p);
    dctx.moveTo(p, 0);
    dctx.lineTo(p, size);
    dctx.stroke();
    bctx.beginPath();
    bctx.moveTo(0, p);
    bctx.lineTo(size, p);
    bctx.moveTo(p, 0);
    bctx.lineTo(p, size);
    bctx.stroke();
  }

  cachedTechFrame = {
    map: configureWorldTexture(new THREE.CanvasTexture(diff), 1, 1, true),
    bumpMap: configureWorldTexture(new THREE.CanvasTexture(bump), 1, 1, false),
    roughnessMap: configureWorldTexture(new THREE.CanvasTexture(rough), 1, 1, false)
  };
  return cachedTechFrame;
}

let cachedTacticalFabric: TexturePair | null = null;
/** Woven ballistic nylon / stitched leather texture for marine pouches & webbing. */
export function getTacticalFabricTextures(): TexturePair {
  if (cachedTacticalFabric) return cachedTacticalFabric;
  const size = 256;
  const diff = document.createElement('canvas');
  diff.width = size;
  diff.height = size;
  const dctx = diff.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bctx = bump.getContext('2d')!;

  dctx.fillStyle = '#dcd4c8';
  dctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Fine cross-hatch ballistic nylon weave
  for (let y = 0; y < size; y += 6) {
    dctx.fillStyle = y % 12 === 0 ? 'rgba(60,42,24,0.12)' : 'rgba(255,250,240,0.12)';
    dctx.fillRect(0, y, size, 3);
    bctx.fillStyle = y % 12 === 0 ? '#606060' : '#a4a4a4';
    bctx.fillRect(0, y, size, 3);
  }
  for (let x = 0; x < size; x += 6) {
    dctx.fillStyle = x % 12 === 0 ? 'rgba(60,42,24,0.09)' : 'rgba(255,250,240,0.09)';
    dctx.fillRect(x, 0, 3, size);
  }

  // Reinforced border stitch seams
  dctx.save();
  dctx.strokeStyle = 'rgba(255, 245, 224, 0.55)';
  dctx.lineWidth = 2.5;
  dctx.setLineDash([8, 6]);
  dctx.strokeRect(14, 14, size - 28, size - 28);
  dctx.restore();

  cachedTacticalFabric = {
    map: configureWorldTexture(new THREE.CanvasTexture(diff), 1, 1, true),
    bumpMap: configureWorldTexture(new THREE.CanvasTexture(bump), 1, 1, false)
  };
  return cachedTacticalFabric;
}

let cachedBunkerConcrete: TexturePair | null = null;
/** Precast reinforced military concrete with formwork tie-holes, grime streaks & expansion joints. */
export function getBunkerConcreteTextures(): TexturePair {
  if (cachedBunkerConcrete) return cachedBunkerConcrete;
  const size = 512;
  const diff = document.createElement('canvas');
  diff.width = size;
  diff.height = size;
  const dctx = diff.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bctx = bump.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rctx = rough.getContext('2d')!;

  dctx.fillStyle = '#cfd4dc';
  dctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#888888';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#d8d8d8';
  rctx.fillRect(0, 0, size, size);

  const rand = seededNoise(6011);

  // Gritty concrete aggregate speckles
  for (let i = 0; i < 6500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 1 + rand() * 2.8;
    const light = rand() > 0.5;
    dctx.fillStyle = light ? 'rgba(255,255,255,0.11)' : 'rgba(40,46,56,0.12)';
    dctx.fillRect(x, y, s, s);
    bctx.fillStyle = light ? 'rgba(210,210,210,0.28)' : 'rgba(55,55,55,0.28)';
    bctx.fillRect(x, y, s, s);
  }

  // Subtle vertical weathered rain/grime streaks
  for (let i = 0; i < 28; i++) {
    const x = rand() * size;
    const w = 6 + rand() * 18;
    const g = dctx.createLinearGradient(0, 0, 0, size * (0.4 + rand() * 0.5));
    g.addColorStop(0, 'rgba(30, 36, 44, 0.22)');
    g.addColorStop(1, 'rgba(30, 36, 44, 0)');
    dctx.fillStyle = g;
    dctx.fillRect(x, 0, w, size);
  }

  // Precast slab joints + formwork tie holes
  const slab = 256;
  for (let gy = 0; gy < 2; gy++) {
    for (let gx = 0; gx < 2; gx++) {
      const px = gx * slab;
      const py = gy * slab;
      dctx.strokeStyle = 'rgba(25, 30, 38, 0.58)';
      dctx.lineWidth = 4;
      dctx.strokeRect(px + 2, py + 2, slab - 4, slab - 4);
      bctx.strokeStyle = '#242424';
      bctx.lineWidth = 6;
      bctx.strokeRect(px + 2, py + 2, slab - 4, slab - 4);

      for (const [hx, hy] of [
        [px + 34, py + 34],
        [px + slab - 34, py + 34],
        [px + 34, py + slab - 34],
        [px + slab - 34, py + slab - 34]
      ]) {
        dctx.fillStyle = 'rgba(28, 32, 40, 0.6)';
        dctx.beginPath();
        dctx.arc(hx, hy, 5, 0, Math.PI * 2);
        dctx.fill();
        bctx.fillStyle = '#181818';
        bctx.beginPath();
        bctx.arc(hx, hy, 5.5, 0, Math.PI * 2);
        bctx.fill();
      }
    }
  }

  cachedBunkerConcrete = {
    map: configureWorldTexture(new THREE.CanvasTexture(diff), 1, 1, true),
    bumpMap: configureWorldTexture(new THREE.CanvasTexture(bump), 1, 1, false),
    roughnessMap: configureWorldTexture(new THREE.CanvasTexture(rough), 1, 1, false)
  };
  return cachedBunkerConcrete;
}

let cachedCityFacade: TexturePair | null = null;
/** Armored sci-fi skyscraper facade with mullions & white-on-black emissive window strips (tinted per planet). */
export function getCityFacadeTextures(): TexturePair {
  if (cachedCityFacade) return cachedCityFacade;
  const size = 512;
  const diff = document.createElement('canvas');
  diff.width = size;
  diff.height = size;
  const dctx = diff.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bctx = bump.getContext('2d')!;

  const emissive = document.createElement('canvas');
  emissive.width = size;
  emissive.height = size;
  const ectx = emissive.getContext('2d')!;

  dctx.fillStyle = '#9ea8b8';
  dctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);

  const rand = seededNoise(9941);

  // Armored floor bands + structural vertical mullions
  const rows = 16;
  const cols = 8;
  const rw = size / cols;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    const py = r * rh;
    // Heavy metallic floor spandrel
    dctx.fillStyle = 'rgba(20, 26, 38, 0.42)';
    dctx.fillRect(0, py, size, 9);
    bctx.fillStyle = '#b4b4b4';
    bctx.fillRect(0, py, size, 9);

    for (let c = 0; c < cols; c++) {
      const px = c * rw;
      const lit = rand() > 0.46;
      const bright = 0.55 + rand() * 0.45;
      // Recessed window bay
      dctx.fillStyle = lit ? '#e2e8f0' : 'rgba(15, 22, 34, 0.72)';
      dctx.fillRect(px + 6, py + 12, rw - 12, rh - 16);
      bctx.fillStyle = '#363636';
      bctx.fillRect(px + 6, py + 12, rw - 12, rh - 16);
      if (lit) {
        const v = Math.round(bright * 255);
        ectx.fillStyle = `rgb(${v},${v},${v})`;
        ectx.fillRect(px + 8, py + 14, rw - 16, rh - 20);
      }
    }
  }

  for (let c = 0; c <= cols; c++) {
    dctx.fillStyle = 'rgba(18, 22, 32, 0.65)';
    dctx.fillRect(c * rw - 2, 0, 4, size);
    bctx.fillStyle = '#d0d0d0';
    bctx.fillRect(c * rw - 2, 0, 4, size);
  }

  cachedCityFacade = {
    map: configureWorldTexture(new THREE.CanvasTexture(diff), 1, 2, true),
    bumpMap: configureWorldTexture(new THREE.CanvasTexture(bump), 1, 2, false),
    emissiveMap: configureWorldTexture(new THREE.CanvasTexture(emissive), 1, 2, true)
  };
  return cachedCityFacade;
}
