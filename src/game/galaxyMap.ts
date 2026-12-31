import {
  CAMPAIGN_PLANETS,
  getPlanetConqueredZonesCount,
  isPlanetConquered,
  isPlanetUnlocked,
  type PlanetDef,
  type PlanetId
} from './campaign';
import { t, tPlace } from './i18n';

interface StarSpec {
  nx: number;
  ny: number;
  r: number;
  color: string;
  phase: number;
  speed: number;
  flare: boolean;
}

interface HitRegion {
  idx: number;
  cx: number;
  cy: number;
  cr: number;
  rx: number;
  ry: number;
  rw: number;
  rh: number;
}

interface LayoutSlot {
  nx: number;
  ny: number;
  cardSide: 1 | -1;
}

// Portrait-optimized ascending S-curve constellation (respects topbar & travel CTA)
const PLANET_LAYOUT: LayoutSlot[] = [
  { nx: 0.24, ny: 0.76, cardSide: 1 },
  { nx: 0.76, ny: 0.57, cardSide: -1 },
  { nx: 0.24, ny: 0.38, cardSide: 1 },
  { nx: 0.75, ny: 0.19, cardSide: -1 }
];

const STAR_COLORS = ['#ffffff', '#bae6fd', '#fef08a', '#ddd6fe'];

// Compact deterministic 3D value noise / fBM for crisp spherical planet sprites
function hash3(x: number, y: number, z: number, seed: number): number {
  let n =
    Math.imul(x, 374761393) +
    Math.imul(y, 668265263) +
    Math.imul(z, 2147483647) +
    Math.imul(seed, 1597334677);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function noise3(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const fz = smooth(z - iz);

  const n000 = hash3(ix, iy, iz, seed);
  const n100 = hash3(ix + 1, iy, iz, seed);
  const n010 = hash3(ix, iy + 1, iz, seed);
  const n110 = hash3(ix + 1, iy + 1, iz, seed);
  const n001 = hash3(ix, iy, iz + 1, seed);
  const n101 = hash3(ix + 1, iy, iz + 1, seed);
  const n011 = hash3(ix, iy + 1, iz + 1, seed);
  const n111 = hash3(ix + 1, iy + 1, iz + 1, seed);

  const nx00 = lerp(n000, n100, fx);
  const nx10 = lerp(n010, n110, fx);
  const nx01 = lerp(n001, n101, fx);
  const nx11 = lerp(n011, n111, fx);

  return lerp(lerp(nx00, nx10, fy), lerp(nx01, nx11, fy), fz);
}

function fbm3(x: number, y: number, z: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3(x * freq, y * freq, z * freq, seed + i * 37);
    norm += amp;
    amp *= 0.5;
    freq *= 2.06;
  }
  return sum / norm;
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k
  ];
}

function evalQuadBezier(
  ax: number,
  ay: number,
  cx: number,
  cy: number,
  bx: number,
  by: number,
  t: number
): [number, number] {
  const u = 1 - t;
  return [u * u * ax + 2 * u * t * cx + t * t * bx, u * u * ay + 2 * u * t * cy + t * t * by];
}

// Pre-rendered 192×192 sunlit 3D-shaded sphere sprite matching each planet's 3D biome
function buildPlanetSprite(planet: PlanetDef): HTMLCanvasElement {
  const size = 192;
  const half = size * 0.5;
  const rad = size * 0.44;
  const can = document.createElement('canvas');
  can.width = size;
  can.height = size;
  const ctx = can.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const seed = planet.order * 1013 + 29;
  const atmoHex = planet.biome.globeAtmosphere;
  const atmoRgb: [number, number, number] = [
    (atmoHex >> 16) & 255,
    (atmoHex >> 8) & 255,
    atmoHex & 255
  ];

  // Key sunlight from upper-left front
  const lx = -0.58;
  const ly = -0.44;
  const lz = 0.68;
  const lLen = Math.hypot(lx, ly, lz);
  const sLx = lx / lLen;
  const sLy = ly / lLen;
  const sLz = lz / lLen;
  const hx = sLx;
  const hy = sLy;
  const hz = sLz + 1;
  const hLen = Math.hypot(hx, hy, hz);
  const sHx = hx / hLen;
  const sHy = hy / hLen;
  const sHz = hz / hLen;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const dx = (px + 0.5 - half) / rad;
      const dy = (py + 0.5 - half) / rad;
      const d2 = dx * dx + dy * dy;
      if (d2 > 1.04) continue;

      const edgeAlpha = d2 <= 0.96 ? 1 : Math.max(0, 1 - (Math.sqrt(d2) - 0.98) / 0.04);
      if (edgeAlpha <= 0) continue;

      const dz = Math.sqrt(Math.max(0, 1 - d2));
      // Slight planetary tilt for more natural continents
      const ux = dx * 0.94 - dz * 0.34;
      const uy = -dy;
      const uz = dx * 0.34 + dz * 0.94;
      const absLat = Math.abs(uy);

      const elev = fbm3(ux * 2.3, uy * 2.3, uz * 2.3, seed, 4);
      const detail = fbm3(ux * 6.5, uy * 6.5, uz * 6.5, seed + 503, 3);
      const ridge = 1 - Math.abs(fbm3(ux * 4.0, uy * 4.0, uz * 4.0, seed + 809, 3) * 2 - 1);

      let rgb: [number, number, number] = [120, 120, 120];
      let emRgb: [number, number, number] = [0, 0, 0];
      let specPow = 0;
      let specAmt = 0;

      if (planet.id === 'valkar') {
        if (absLat > 0.86 - elev * 0.08) {
          rgb = mixRgb([214, 206, 194], [248, 242, 232], detail);
        } else if (elev < 0.42) {
          rgb = mixRgb([58, 40, 32], [126, 80, 48], elev / 0.42);
        } else if (elev < 0.64) {
          rgb = mixRgb([178, 118, 66], [234, 180, 116], (elev - 0.42) / 0.22);
          if (detail > 0.65 && absLat < 0.65) emRgb = [255, 196, 108];
        } else {
          rgb = mixRgb([138, 82, 48], [212, 166, 124], ridge * 0.7 + detail * 0.3);
        }
      } else if (planet.id === 'kryos') {
        if (elev < 0.48 && absLat < 0.8) {
          if (elev > 0.42) {
            rgb = mixRgb([18, 96, 158], [72, 192, 224], (elev - 0.42) / 0.06);
          } else {
            rgb = mixRgb([8, 30, 68], [24, 82, 148], elev / 0.42);
          }
          specPow = 28;
          specAmt = 0.65;
        } else {
          rgb = mixRgb([138, 204, 242], [246, 252, 255], Math.min(1, (elev - 0.46) * 2.3 + detail * 0.25));
          if (detail > 0.69 && elev < 0.68) emRgb = [130, 228, 255];
        }
      } else if (planet.id === 'pyros') {
        const crack = Math.abs(fbm3(ux * 5.2, uy * 5.2, uz * 5.2, seed + 211, 3) - 0.5) * 2;
        if (crack < 0.1 && elev < 0.62) {
          const heat = 1 - crack / 0.1;
          const core = heat * heat;
          rgb = mixRgb([178, 38, 8], [255, 242, 152], core);
          emRgb = mixRgb([210, 48, 8], [255, 222, 92], core);
        } else {
          rgb = mixRgb([24, 18, 22], [88, 52, 42], elev * 0.7 + ridge * 0.3);
        }
      } else {
        const gx = Math.abs((((ux * 22) % 1) + 1) % 1 - 0.5);
        const gz = Math.abs((((uz * 22) % 1) + 1) % 1 - 0.5);
        const grid = gx < 0.038 || gz < 0.038;
        const hub = gx < 0.09 && gz < 0.09 && detail > 0.54;
        if ((elev > 0.46 && detail > 0.46 && grid) || hub) {
          rgb = [148, 205, 255];
          emRgb = detail > 0.6 || hub ? [204, 118, 255] : [64, 212, 255];
        } else {
          rgb = mixRgb([14, 20, 42], [62, 78, 122], elev * 0.75 + ridge * 0.25);
          specPow = 18;
          specAmt = 0.26;
        }
      }

      // Soft drifting cloud wisps
      if (planet.id !== 'nexo') {
        const cloud = fbm3(ux * 3.1 + 1.4, uy * 3.7, uz * 3.1 - 0.6, seed + 991, 3);
        const cAmt = Math.max(0, Math.min(0.62, (cloud - 0.52) * 2.4));
        if (cAmt > 0) {
          const cCol: [number, number, number] =
            planet.id === 'pyros' ? [232, 168, 130] : [248, 250, 255];
          rgb = mixRgb(rgb, cCol, cAmt);
        }
      }

      // Lighting + subtle bump relief perturbation
      const bEps = fbm3((ux + 0.03) * 2.3, uy * 2.3, uz * 2.3, seed, 2) - elev;
      const nx = dx + bEps * 0.6;
      const ny = dy;
      const nz = dz;
      const nLen = Math.hypot(nx, ny, nz);
      const snx = nx / nLen;
      const sny = ny / nLen;
      const snz = nz / nLen;

      const ndl = snx * sLx + sny * sLy + snz * sLz;
      const diff = Math.max(0, ndl);
      const ambient = 0.14;
      const lit = ambient + diff * 0.94;
      const spec = specAmt > 0 && diff > 0 ? Math.pow(Math.max(0, snx * sHx + sny * sHy + snz * sHz), specPow) * specAmt : 0;

      // Fresnel atmospheric limb glow strongest on sunlit edge
      const fresnel = Math.pow(1 - Math.max(0, dz), 3.0);
      const sunTerm = Math.max(0.22, Math.min(1, (ndl + 0.35) / 1.05));
      const rim = fresnel * sunTerm * 0.85;

      // Emissive stays brightly visible on the dark night hemisphere
      const emBoost = planet.id === 'pyros' || planet.id === 'nexo' ? 1.0 : 0.72 * (1 - diff * 0.82);

      const r = Math.min(255, rgb[0] * lit + emRgb[0] * emBoost + spec * 255 + atmoRgb[0] * rim);
      const g = Math.min(255, rgb[1] * lit + emRgb[1] * emBoost + spec * 255 + atmoRgb[1] * rim);
      const b = Math.min(255, rgb[2] * lit + emRgb[2] * emBoost + spec * 255 + atmoRgb[2] * rim);

      const o = (py * size + px) * 4;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      data[o + 3] = Math.round(edgeAlpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  return can;
}

// Pre-rendered 256×256 ray-shaded 3D shattered planet sprite matching intact planet realism
function buildDestroyedNexoSprite(): HTMLCanvasElement {
  const size = 256;
  const half = size * 0.5;
  const rad = size * 0.30; // Leaves generous room for outward-blown chunks without clipping
  const can = document.createElement('canvas');
  can.width = size;
  can.height = size;
  const ctx = can.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const seed = 4 * 1013 + 29;
  const lx = -0.58;
  const ly = -0.44;
  const lz = 0.68;
  const lLen = Math.hypot(lx, ly, lz);
  const sLx = lx / lLen;
  const sLy = ly / lLen;
  const sLz = lz / lLen;
  const hx = sLx;
  const hy = sLy;
  const hz = sLz + 1;
  const hLen = Math.hypot(hx, hy, hz);
  const sHx = hx / hLen;
  const sHy = hy / hLen;
  const sHz = hz / hLen;

  // Five crustal chunks arranged like a cracked-open 3D sphere, each blown radially outward
  const chunks = [
    { cx: -0.52, cy: -0.46, cz: 0.72, ox: -0.18, oy: -0.16, rot: -0.09 },
    { cx: 0.56, cy: -0.34, cz: 0.75, ox: 0.24, oy: -0.12, rot: 0.08 },
    { cx: -0.58, cy: 0.42, cz: 0.69, ox: -0.22, oy: 0.14, rot: 0.07 },
    { cx: 0.46, cy: 0.52, cz: 0.72, ox: 0.17, oy: 0.20, rot: -0.10 },
    { cx: 0.02, cy: -0.78, cz: 0.62, ox: 0.03, oy: -0.28, rot: 0.04 }
  ];

  const writePixel = (px: number, py: number, r: number, g: number, b: number, a: number) => {
    const o = (py * size + px) * 4;
    const srcA = Math.max(0, Math.min(1, a));
    const dstA = data[o + 3] / 255;
    const outA = srcA + dstA * (1 - srcA);
    if (outA <= 0) return;
    data[o] = Math.min(255, (r * srcA + data[o] * dstA * (1 - srcA)) / outA);
    data[o + 1] = Math.min(255, (g * srcA + data[o + 1] * dstA * (1 - srcA)) / outA);
    data[o + 2] = Math.min(255, (b * srcA + data[o + 2] * dstA * (1 - srcA)) / outA);
    data[o + 3] = Math.round(outA * 255);
  };

  // Pass 1: Glowing molten exposed planetary core at center
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const gx = (px + 0.5 - half) / rad;
      const gy = (py + 0.5 - half) / rad;
      const dist = Math.hypot(gx, gy);
      if (dist > 1.55) continue;

      const coreN = fbm3(gx * 2.8, gy * 2.8, 0.4, seed + 701, 3);
      const t = Math.max(0, 1 - dist / 1.48);
      const glow = Math.pow(t, 2.2) * (0.78 + coreN * 0.42);
      const whiteHot = Math.pow(Math.max(0, 1 - dist / 0.44), 2.8);

      let col = mixRgb([76, 18, 92], [234, 88, 12], Math.min(1, glow * 1.45));
      col = mixRgb(col, [255, 224, 128], Math.min(1, Math.pow(t, 3.0) * 1.25));
      col = mixRgb(col, [255, 250, 236], whiteHot);

      const alpha = Math.min(0.95, glow * 0.92 + whiteHot * 0.65);
      if (alpha > 0.01) writePixel(px, py, col[0], col[1], col[2], alpha);
    }
  }

  // Pass 2: Shaded 3D curved crustal chunks pulled apart from the exploding center
  for (let cIdx = 0; cIdx < chunks.length; cIdx++) {
    const ch = chunks[cIdx];
    const cosR = Math.cos(-ch.rot);
    const sinR = Math.sin(-ch.rot);

    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const wx = (px + 0.5 - half) / rad;
        const wy = (py + 0.5 - half) / rad;

        // Undo chunk displacement + slight spin to sample pre-explosion sphere
        const tx = wx - ch.ox;
        const ty = wy - ch.oy;
        const dx = tx * cosR - ty * sinR;
        const dy = tx * sinR + ty * cosR;
        const d2 = dx * dx + dy * dy;
        if (d2 > 1.03) continue;

        const dz = Math.sqrt(Math.max(0, 1 - d2));
        const ux = dx * 0.94 - dz * 0.34;
        const uy = -dy;
        const uz = dx * 0.34 + dz * 0.94;

        // Jagged fBm-warped Voronoi fracture boundary on the unit sphere
        const warp = (fbm3(ux * 3.8, uy * 3.8, uz * 3.8, seed + 419, 3) - 0.5) * 0.24;
        const warp2 = (fbm3(ux * 8.2, uy * 8.2, uz * 8.2, seed + 613, 2) - 0.5) * 0.08;
        const pLen = Math.hypot(dx, dy, dz);
        const sx = dx / pLen;
        const sy = dy / pLen;
        const sz = dz / pLen;

        // Dot product to own chunk seed vs nearest neighbor chunk seed
        const dOwn = sx * ch.cx + sy * ch.cy + sz * ch.cz;
        let maxOther = -2;
        for (let k = 0; k < chunks.length; k++) {
          if (k === cIdx) continue;
          const o = chunks[k];
          const dot = sx * o.cx + sy * o.cy + sz * o.cz;
          if (dot > maxOther) maxOther = dot;
        }

        // Carve an irregular central blast hole around (0, 0) + plate gaps
        const gapFromNeighbor = dOwn - maxOther + warp + warp2;
        const blastHole = Math.hypot(sx, sy) - 0.34 + warp * 0.65;
        const margin = Math.min(gapFromNeighbor - 0.075, blastHole);
        if (margin <= -0.02) continue;

        const outerEdge = d2 <= 0.96 ? 1 : Math.max(0, 1 - (Math.sqrt(d2) - 0.96) / 0.055);
        const innerEdge = Math.max(0, Math.min(1, (margin + 0.02) / 0.032));
        const edgeAlpha = outerEdge * innerEdge;
        if (edgeAlpha <= 0.01) continue;

        const elev = fbm3(ux * 2.3, uy * 2.3, uz * 2.3, seed, 4);
        const detail = fbm3(ux * 6.5, uy * 6.5, uz * 6.5, seed + 503, 3);
        const ridge = 1 - Math.abs(fbm3(ux * 4.0, uy * 4.0, uz * 4.0, seed + 809, 3) * 2 - 1);

        // Nexo Zero gunmetal plating + muted dying violet/cyan circuit lines
        const gx = Math.abs((((ux * 22) % 1) + 1) % 1 - 0.5);
        const gz = Math.abs((((uz * 22) % 1) + 1) % 1 - 0.5);
        const grid = gx < 0.038 || gz < 0.038;
        const hub = gx < 0.09 && gz < 0.09 && detail > 0.56;
        const aliveFactor = Math.max(0, Math.min(1, (margin - 0.08) * 3.0));

        let rgb = mixRgb([12, 16, 30], [54, 66, 102], elev * 0.72 + ridge * 0.28);
        let emRgb: [number, number, number] = [0, 0, 0];
        if ((elev > 0.48 && detail > 0.48 && grid) || hub) {
          rgb = mixRgb(rgb, [104, 150, 210], aliveFactor * 0.65);
          emRgb = detail > 0.6 || hub
            ? [168 * aliveFactor * 0.65, 85 * aliveFactor * 0.65, 247 * aliveFactor * 0.65]
            : [48 * aliveFactor * 0.55, 180 * aliveFactor * 0.55, 235 * aliveFactor * 0.55];
        }

        // Scorched charcoal near fracture + glowing molten amber/white torn seam
        const scorch = Math.max(0, Math.min(1, 1 - margin / 0.24));
        rgb = mixRgb(rgb, [24, 14, 18], scorch * 0.72);

        const crackGlow = Math.pow(Math.max(0, 1 - margin / 0.13), 2.1);
        const whiteSeam = Math.pow(Math.max(0, 1 - margin / 0.032), 2.0);
        const seamEm = mixRgb(
          mixRgb([180, 42, 10], [251, 146, 60], crackGlow),
          [255, 244, 188],
          whiteSeam
        );

        // Directional sunlit 3D shading + specular metallic gleam
        const bEps = fbm3((ux + 0.03) * 2.3, uy * 2.3, uz * 2.3, seed, 2) - elev;
        const nLen = Math.hypot(dx + bEps * 0.7, dy, dz);
        const snx = (dx + bEps * 0.7) / nLen;
        const sny = dy / nLen;
        const snz = dz / nLen;

        const ndl = snx * sLx + sny * sLy + snz * sLz;
        const diff = Math.max(0, ndl);
        const lit = 0.16 + diff * 0.92;
        const spec = diff > 0 ? Math.pow(Math.max(0, snx * sHx + sny * sHy + snz * sHz), 18) * 0.28 : 0;

        // Warm core bounce light on inner broken faces pointing back toward (0,0)
        const cLen = Math.max(0.01, Math.hypot(wx, wy));
        const toCore = Math.max(0, -(snx * wx + sny * wy) / cLen);
        const bounce = toCore * Math.max(0, 1 - cLen / 1.15) * 0.52;

        // Subtle violet/orange atmospheric rim along outer silhouette
        const fresnel = Math.pow(1 - Math.max(0, dz), 3.0);
        const rimR = fresnel * (crackGlow > 0.15 ? 249 : 168) * 0.55;
        const rimG = fresnel * (crackGlow > 0.15 ? 115 : 85) * 0.45;
        const rimB = fresnel * (crackGlow > 0.15 ? 22 : 247) * 0.55;

        const r = rgb[0] * lit + emRgb[0] + seamEm[0] * crackGlow * 1.18 + bounce * 251 + spec * 255 + rimR;
        const g = rgb[1] * lit + emRgb[1] + seamEm[1] * crackGlow * 1.12 + bounce * 130 + spec * 255 + rimG;
        const b = rgb[2] * lit + emRgb[2] + seamEm[2] * crackGlow * 0.95 + bounce * 42 + spec * 255 + rimB;

        writePixel(px, py, r, g, b, edgeAlpha);
      }
    }
  }

  // Pass 3: 18 tiny 3D-shaded rocklets & molten slag flecks scattered naturally outward
  let rs = 9187;
  const rand = () => {
    rs = (Math.imul(1664525, rs) + 1013904223) >>> 0;
    return rs / 4294967296;
  };
  for (let i = 0; i < 18; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = rad * (0.35 + rand() * 1.05);
    const rx = half + Math.cos(ang) * dist;
    const ry = half + Math.sin(ang) * dist;
    const rr = 1.6 + rand() * 3.8;
    const isHot = i % 3 === 0;
    const minX = Math.max(0, Math.floor(rx - rr - 1));
    const maxX = Math.min(size - 1, Math.ceil(rx + rr + 1));
    const minY = Math.max(0, Math.floor(ry - rr - 1));
    const maxY = Math.min(size - 1, Math.ceil(ry + rr + 1));
    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const dx = (px + 0.5 - rx) / rr;
        const dy = (py + 0.5 - ry) / rr;
        const d2 = dx * dx + dy * dy;
        if (d2 > 1) continue;
        const dz = Math.sqrt(Math.max(0, 1 - d2));
        const ndl = Math.max(0, dx * sLx + dy * sLy + dz * sLz);
        const a = Math.max(0, Math.min(1, (1 - Math.sqrt(d2)) * 3.2));
        if (isHot) {
          writePixel(px, py, 255, 168 + ndl * 72, 64 + ndl * 80, a);
        } else {
          const lit = 0.22 + ndl * 0.88;
          writePixel(px, py, 56 * lit + 28 * (1 - ndl), 62 * lit + 14 * (1 - ndl), 92 * lit + 18 * (1 - ndl), a);
        }
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  return can;
}

export class GalaxyMapView {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly stars: StarSpec[] = [];
  private readonly planetSprites = new Map<PlanetId, HTMLCanvasElement>();
  private destroyedNexoSprite: HTMLCanvasElement | null = null;
  private bgCache: HTMLCanvasElement | null = null;
  private bgCacheW = 0;
  private bgCacheH = 0;

  private visible = false;
  private animRaf = 0;
  private clock = 0;
  private lastTime = 0;

  private activePlanetIdx = 0;
  private targetPlanetIdx = 0;
  private conqueredCities: string[] = [];
  private defendedZones: string[] = [];
  private previewPlanet: PlanetId | null = null;
  private previewGalaxy = false;
  private planetPendingCoins: number[] = [];
  private hitRegions: HitRegion[] = [];

  private readonly onSelectPlanetNode: (planetIdx: number) => void;

  constructor(canvas: HTMLCanvasElement, onSelectPlanetNode: (planetIdx: number) => void) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.onSelectPlanetNode = onSelectPlanetNode;

    // 220 deterministic multi-color stars + 10 hero cross-flare stars
    let s = 4219;
    const rand = () => {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < 220; i++) {
      const flare = i < 10;
      this.stars.push({
        nx: rand(),
        ny: rand(),
        r: flare ? 1.9 + rand() * 0.9 : 0.65 + rand() * 1.15,
        color: STAR_COLORS[i % STAR_COLORS.length],
        phase: rand() * Math.PI * 2,
        speed: 0.9 + rand() * 1.9,
        flare
      });
    }

    this.bindInput();
    this.lastTime = performance.now();
  }

  private getPlanetSprite(planet: PlanetDef): HTMLCanvasElement {
    let spr = this.planetSprites.get(planet.id);
    if (!spr) {
      spr = buildPlanetSprite(planet);
      this.planetSprites.set(planet.id, spr);
    }
    return spr;
  }

  private getBackdrop(w: number, h: number): HTMLCanvasElement {
    const rw = Math.max(1, Math.round(w));
    const rh = Math.max(1, Math.round(h));
    if (this.bgCache && this.bgCacheW === rw && this.bgCacheH === rh) {
      return this.bgCache;
    }
    const can = document.createElement('canvas');
    can.width = rw;
    can.height = rh;
    const ctx = can.getContext('2d')!;

    // Deep space base gradient
    const bg = ctx.createRadialGradient(rw * 0.5, rh * 0.45, 24, rw * 0.5, rh * 0.5, Math.max(rw, rh) * 0.85);
    bg.addColorStop(0, '#0e1733');
    bg.addColorStop(0.55, '#070b1a');
    bg.addColorStop(1, '#02040a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, rw, rh);

    // Sweeping diagonal Milky Way / Sector Aether volumetric nebula clouds
    const puffs: Array<[number, number, number, string]> = [
      [0.2, 0.78, 0.55, 'rgba(245, 158, 11, 0.10)'],
      [0.42, 0.64, 0.52, 'rgba(56, 189, 248, 0.11)'],
      [0.68, 0.52, 0.56, 'rgba(14, 165, 233, 0.13)'],
      [0.32, 0.36, 0.52, 'rgba(249, 115, 22, 0.10)'],
      [0.62, 0.24, 0.58, 'rgba(168, 85, 247, 0.14)'],
      [0.82, 0.18, 0.42, 'rgba(56, 189, 248, 0.12)']
    ];
    for (const [px, py, pr, col] of puffs) {
      const rr = Math.max(rw, rh) * pr;
      const g = ctx.createRadialGradient(px * rw, py * rh, 8, px * rw, py * rh, rr);
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, rw, rh);
    }

    // Subtle sci-fi war-room astrometry radar arcs & coordinate lines
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.065)';
    ctx.lineWidth = 1;
    const cx = rw * 0.5;
    const cy = rh * 1.08;
    for (const frac of [0.34, 0.54, 0.74, 0.94]) {
      ctx.beginPath();
      ctx.arc(cx, cy, rh * frac, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    }
    ctx.setLineDash([4, 8]);
    ctx.beginPath();
    ctx.moveTo(rw * 0.5, 0);
    ctx.lineTo(rw * 0.5, rh);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = '600 9px "Chakra Petch", "Inter", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.textAlign = 'left';
    for (let i = 0; i < PLANET_LAYOUT.length; i++) {
      const y = PLANET_LAYOUT[i].ny * rh;
      ctx.fillText(`SEC-0${i + 1}`, 10, y - 4);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.045)';
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(rw, y);
      ctx.stroke();
    }
    ctx.restore();

    this.bgCache = can;
    this.bgCacheW = rw;
    this.bgCacheH = rh;
    return can;
  }

  private bindInput(): void {
    this.canvas.addEventListener('click', (e) => {
      if (!this.visible) return;
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      // Hit-test both the planet sphere and its tactical callout card
      for (const h of this.hitRegions) {
        const onSphere = Math.hypot(h.cx - x, h.cy - y) <= h.cr + 12;
        const onCard = x >= h.rx && x <= h.rx + h.rw && y >= h.ry && y <= h.ry + h.rh;
        if (onSphere || onCard) {
          this.onSelectPlanetNode(h.idx);
          return;
        }
      }
    });

    window.addEventListener('resize', () => {
      if (this.visible) this.resize();
    });
  }

  public setVisible(visible: boolean): void {
    this.visible = visible;
    if (visible) {
      this.resize();
      if (!this.animRaf) {
        this.lastTime = performance.now();
        this.loop(this.lastTime);
      }
    } else if (this.animRaf) {
      cancelAnimationFrame(this.animRaf);
      this.animRaf = 0;
    }
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    const w = parent ? parent.clientWidth : 380;
    const h = parent ? parent.clientHeight : 540;
    if (w <= 0 || h <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public syncState(
    activePlanetIdx: number,
    targetPlanetIdx: number,
    conqueredCities: string[],
    defendedZones: string[],
    previewPlanet: PlanetId | null,
    previewGalaxy: boolean,
    planetPendingCoins: number[] = []
  ): void {
    this.activePlanetIdx = activePlanetIdx;
    this.targetPlanetIdx = targetPlanetIdx;
    this.conqueredCities = conqueredCities;
    this.defendedZones = defendedZones;
    this.previewPlanet = previewPlanet;
    this.previewGalaxy = previewGalaxy;
    this.planetPendingCoins = planetPendingCoins;
  }

  private isNodeUnlocked(idx: number): boolean {
    if (this.previewGalaxy) return true;
    const p = CAMPAIGN_PLANETS[idx];
    if (!p) return false;
    return (
      isPlanetUnlocked(idx, this.conqueredCities, this.defendedZones) ||
      this.previewPlanet === p.id
    );
  }

  private drawNexoRingHalf(x: number, y: number, r: number, front: boolean, unlocked: boolean): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.34);
    const start = front ? 0 : Math.PI;
    const end = front ? Math.PI : Math.PI * 2;
    ctx.lineCap = 'round';

    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.56, r * 0.42, 0, start, end);
    ctx.strokeStyle = unlocked ? 'rgba(192, 132, 252, 0.72)' : 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = unlocked ? 3.2 : 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.38, r * 0.36, 0, start, end);
    ctx.strokeStyle = unlocked ? 'rgba(56, 189, 248, 0.65)' : 'rgba(100, 116, 139, 0.22)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  private getDestroyedNexoSprite(): HTMLCanvasElement {
    if (!this.destroyedNexoSprite) {
      this.destroyedNexoSprite = buildDestroyedNexoSprite();
    }
    return this.destroyedNexoSprite;
  }

  private drawDestroyedNexoRingHalf(x: number, y: number, r: number, front: boolean): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.34);
    ctx.lineCap = 'round';
    const segs: Array<[number, number]> = front
      ? [
          [0.14, 1.05],
          [1.62, 2.86]
        ]
      : [
          [Math.PI + 0.18, Math.PI + 1.28],
          [Math.PI + 1.88, Math.PI * 2 - 0.22]
        ];
    for (const [s, e] of segs) {
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.56, r * 0.42, 0, s, e);
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.48)';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.38, r * 0.36, 0, s + 0.06, e - 0.05);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawDestroyedNexo(x: number, y: number, r: number): void {
    const ctx = this.ctx;
    const pulse = 0.78 + 0.22 * Math.sin(this.clock * 2.1);

    ctx.save();
    // Soft dying amber-violet nebula haze
    const haze = ctx.createRadialGradient(x, y, r * 0.1, x, y, r * 1.9);
    haze.addColorStop(0, `rgba(249, 115, 22, ${(0.34 * pulse).toFixed(2)})`);
    haze.addColorStop(0.45, `rgba(126, 34, 206, ${(0.22 * pulse).toFixed(2)})`);
    haze.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = haze;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.9, 0, Math.PI * 2);
    ctx.fill();

    // Back half of shattered orbital ring
    this.drawDestroyedNexoRingHalf(x, y, r, false);

    // Pre-rendered 256×256 ray-shaded 3D shattered planet core & crustal chunks
    const spr = this.getDestroyedNexoSprite();
    const drawSize = r * 3.1;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(this.clock * 0.18) * 0.03);
    ctx.drawImage(spr, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
    ctx.restore();

    // Front half of shattered orbital ring
    this.drawDestroyedNexoRingHalf(x, y, r, true);

    // Subtle drifting pinpoint embers radiating from the exposed core
    for (let i = 0; i < 9; i++) {
      const ang = i * 0.7 + Math.sin(this.clock * 0.35 + i) * 0.18;
      const cycle = (this.clock * (0.22 + (i % 3) * 0.08) + i * 0.17) % 1;
      const er = r * (0.18 + cycle * 1.25);
      const ex = x + Math.cos(ang) * er;
      const ey = y + Math.sin(ang) * er * 0.88;
      const alpha = (1 - cycle) * 0.85;
      ctx.fillStyle =
        i % 3 === 0
          ? `rgba(254, 240, 138, ${alpha.toFixed(2)})`
          : i % 3 === 1
            ? `rgba(251, 146, 60, ${alpha.toFixed(2)})`
            : `rgba(232, 121, 249, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(ex, ey, 1.1 + (1 - cycle) * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawOrbitingMoon(
    x: number,
    y: number,
    r: number,
    orbitR: number,
    speed: number,
    phase: number,
    frontPass: boolean,
    color: string
  ): void {
    const ang = this.clock * speed + phase;
    const s = Math.sin(ang);
    if ((frontPass && s < 0) || (!frontPass && s >= 0)) return;
    const mx = x + Math.cos(ang) * orbitR;
    const my = y + s * orbitR * 0.32;
    const mr = Math.max(2.6, r * 0.115 * (0.85 + 0.15 * s));
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawDropshipOrbit(x: number, y: number, r: number): void {
    const ctx = this.ctx;
    const rx = r + 13;
    const ry = r * 0.56 + 7;
    const tilt = -0.28;
    const ang = this.clock * 1.25;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);

    // Subtle ion trail behind ship
    for (let i = 1; i <= 5; i++) {
      const ta = ang - i * 0.12;
      const tx = Math.cos(ta) * rx;
      const ty = Math.sin(ta) * ry;
      ctx.fillStyle = `rgba(56, 189, 248, ${(0.55 - i * 0.09).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(tx, ty, Math.max(1, 2.8 - i * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }

    // Ship chevron rotated along orbit tangent
    const sx = Math.cos(ang) * rx;
    const sy = Math.sin(ang) * ry;
    const vx = -Math.sin(ang) * rx;
    const vy = Math.cos(ang) * ry;
    ctx.translate(sx, sy);
    ctx.rotate(Math.atan2(vy, vx));
    ctx.fillStyle = '#e0f2fe';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(6.5, 0);
    ctx.lineTo(-4.5, -3.8);
    ctx.lineTo(-2.5, 0);
    ctx.lineTo(-4.5, 3.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private loop = (now: number): void => {
    if (!this.visible) {
      this.animRaf = 0;
      return;
    }
    this.animRaf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.clock += dt;

    this.render();
  };

  private render(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.width / dpr;
    const h = this.canvas.height / dpr;
    if (w <= 0 || h <= 0) return;

    const ctx = this.ctx;
    ctx.drawImage(this.getBackdrop(w, h), 0, 0, w, h);

    // Multi-color twinkling starfield + hero diffraction flares
    for (const s of this.stars) {
      const tw = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(this.clock * s.speed + s.phase));
      const sx = s.nx * w;
      const sy = s.ny * h;
      ctx.save();
      ctx.globalAlpha = tw;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();
      if (s.flare) {
        const len = s.r * 3.8;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 0.9;
        ctx.globalAlpha = tw * 0.65;
        ctx.beginPath();
        ctx.moveTo(sx - len, sy);
        ctx.lineTo(sx + len, sy);
        ctx.moveTo(sx, sy - len);
        ctx.lineTo(sx, sy + len);
        ctx.stroke();
      }
      ctx.restore();
    }

    const scale = Math.max(0.78, Math.min(1.08, w / 450));
    const nodes = CAMPAIGN_PLANETS.map((planet, idx) => {
      const slot = PLANET_LAYOUT[idx] ?? { nx: 0.5, ny: 0.5, cardSide: 1 as const };
      return {
        planet,
        idx,
        x: slot.nx * w,
        y: slot.ny * h,
        r: Math.round((idx === 3 ? 37 : 32) * scale),
        cardSide: slot.cardSide
      };
    });

    const nexoDestroyed = isPlanetConquered(
      CAMPAIGN_PLANETS[3],
      this.conqueredCities,
      this.defendedZones
    );

    // Multi-pass animated hyperspace warp lanes
    for (let i = 0; i < nodes.length - 1; i++) {
      const a = nodes[i];
      const b = nodes[i + 1];
      const routeOpen = this.isNodeUnlocked(i + 1);
      const routeDestroyed = i === 2 && nexoDestroyed;
      const ctrlX = (a.x + b.x) * 0.5 + (i % 2 === 0 ? w * 0.14 : -w * 0.14);
      const ctrlY = (a.y + b.y) * 0.5;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(ctrlX, ctrlY, b.x, b.y);
      if (routeDestroyed) {
        ctx.setLineDash([4, 8]);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else if (routeOpen) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.2)';
        ctx.lineWidth = 8;
        ctx.stroke();

        ctx.setLineDash([10, 7]);
        ctx.lineDashOffset = -this.clock * 28;
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.setLineDash([]);

        // Two glowing plasma warp packets gliding smoothly along the lane
        for (let k = 0; k < 2; k++) {
          const t = (this.clock * 0.34 + k * 0.5) % 1;
          const [px, py] = evalQuadBezier(a.x, a.y, ctrlX, ctrlY, b.x, b.y, t);
          const pg = ctx.createRadialGradient(px, py, 1, px, py, 10);
          pg.addColorStop(0, 'rgba(224, 242, 254, 0.95)');
          pg.addColorStop(0.4, 'rgba(56, 189, 248, 0.55)');
          pg.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.arc(px, py, 10, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        const lockPulse = 0.26 + 0.14 * Math.sin(this.clock * 2.4 + i);
        ctx.setLineDash([5, 7]);
        ctx.strokeStyle = `rgba(248, 113, 113, ${lockPulse.toFixed(2)})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.restore();
    }

    this.hitRegions = [];
    const compact = h < 340 || w < 380;
    const cardW = Math.round(Math.min(188, Math.max(compact ? 132 : 150, w * (compact ? 0.44 : 0.42))));
    const cardH = compact ? 44 : 56;
    const cardGap = 6;
    const topBound = 46;
    const bottomBound = Math.max(topBound + cardH, h - 56);
    const cardYByIdx = new Map<number, number>();
    const placed = nodes
      .map((n) => ({
        idx: n.idx,
        y: Math.max(topBound, Math.min(bottomBound - cardH, n.y - cardH * 0.5))
      }))
      .sort((a, b) => a.y - b.y);
    for (let i = 1; i < placed.length; i++) {
      if (placed[i].y < placed[i - 1].y + cardH + cardGap) {
        placed[i].y = placed[i - 1].y + cardH + cardGap;
      }
    }
    const overflow = placed.length > 0 ? placed[placed.length - 1].y + cardH - bottomBound : 0;
    if (overflow > 0) {
      for (const p of placed) p.y = Math.max(topBound, p.y - overflow);
      for (let i = placed.length - 2; i >= 0; i--) {
        if (placed[i].y > placed[i + 1].y - (cardH + cardGap)) {
          placed[i].y = Math.max(topBound, placed[i + 1].y - (cardH + cardGap));
        }
      }
    }
    for (const p of placed) cardYByIdx.set(p.idx, p.y);
    const pulse = 1 + Math.sin(this.clock * 3.8) * 0.05;

    for (const n of nodes) {
      const unlocked = this.isNodeUnlocked(n.idx);
      const owned = isPlanetConquered(n.planet, this.conqueredCities, this.defendedZones);
      const destroyed = n.planet.id === 'nexo' && owned;
      const isCurrent = n.idx === this.activePlanetIdx;
      const isSelected = n.idx === this.targetPlanetIdx;
      const zonesDone = getPlanetConqueredZonesCount(n.planet, this.conqueredCities);
      const atmoHex = '#' + n.planet.biome.globeAtmosphere.toString(16).padStart(6, '0');
      const accentHex = destroyed ? '#f97316' : '#' + n.planet.biome.accentColor.toString(16).padStart(6, '0');

      if (destroyed) {
        this.drawDestroyedNexo(n.x, n.y, n.r);
      } else {
        // Soft outer atmospheric aura
        const haloR = n.r * 1.95;
        const halo = ctx.createRadialGradient(n.x, n.y, n.r * 0.45, n.x, n.y, haloR);
        halo.addColorStop(0, unlocked ? `${atmoHex}55` : 'rgba(127, 29, 29, 0.22)');
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(n.x, n.y, haloR, 0, Math.PI * 2);
        ctx.fill();

        // Back half of 3D rings / moons
        if (n.planet.id === 'nexo') {
          this.drawNexoRingHalf(n.x, n.y, n.r, false, unlocked);
        } else if (n.planet.id === 'valkar') {
          this.drawOrbitingMoon(n.x, n.y, n.r, n.r * 1.48, 0.55, 0.6, false, '#cbd5e1');
        } else if (n.planet.id === 'kryos') {
          this.drawOrbitingMoon(n.x, n.y, n.r, n.r * 1.42, -0.62, 2.2, false, '#bae6fd');
        }

        // Draw pre-rendered 3D-shaded planet sphere sprite
        const spr = this.getPlanetSprite(n.planet);
        const drawSize = n.r * 2.27; // sprite sphere radius is 0.44 of canvas width
        ctx.save();
        if (!unlocked) ctx.globalAlpha = 0.46;
        ctx.drawImage(spr, n.x - drawSize * 0.5, n.y - drawSize * 0.5, drawSize, drawSize);
        ctx.restore();

        // Locked crimson occupation shroud + faint holo scanlines
        if (!unlocked) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
          ctx.clip();
          ctx.fillStyle = 'rgba(24, 14, 24, 0.48)';
          ctx.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
          ctx.fillStyle = 'rgba(248, 113, 113, 0.14)';
          for (let sy = n.y - n.r; sy < n.y + n.r; sy += 5) {
            ctx.fillRect(n.x - n.r, sy, n.r * 2, 1.5);
          }
          ctx.restore();
          ctx.strokeStyle = 'rgba(248, 113, 113, 0.45)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Front half of 3D rings / moons
        if (n.planet.id === 'nexo') {
          this.drawNexoRingHalf(n.x, n.y, n.r, true, unlocked);
        } else if (n.planet.id === 'valkar') {
          this.drawOrbitingMoon(n.x, n.y, n.r, n.r * 1.48, 0.55, 0.6, true, '#e2e8f0');
        } else if (n.planet.id === 'kryos') {
          this.drawOrbitingMoon(n.x, n.y, n.r, n.r * 1.42, -0.62, 2.2, true, '#e0f2fe');
        }

        // Animated orbiting command dropship around current planet
        if (isCurrent) {
          this.drawDropshipOrbit(n.x, n.y, n.r);
        }
      }

      // Selected planet rotating segmented target-lock reticle
      if (isSelected) {
        ctx.save();
        ctx.translate(n.x, n.y);
        ctx.rotate(this.clock * (destroyed ? 0.16 : 0.48));
        const rr = (n.r + (destroyed ? 15 : 11)) * pulse;
        ctx.strokeStyle = destroyed ? 'rgba(251, 146, 60, 0.72)' : '#facc15';
        ctx.lineWidth = destroyed ? 1.4 : 2.2;
        if (destroyed) ctx.setLineDash([6, 8]);
        for (let q = 0; q < 4; q++) {
          const base = q * (Math.PI / 2);
          ctx.beginPath();
          ctx.arc(0, 0, rr, base + 0.2, base + Math.PI / 2 - 0.2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Tactical callout card anchored with crisp leader line
      const gap = Math.round(n.r + 22);
      let cardX = n.cardSide === 1 ? n.x + gap : n.x - gap - cardW;
      cardX = Math.max(10, Math.min(w - cardW - 10, cardX));
      const cardY = cardYByIdx.get(n.idx) ?? Math.max(topBound, Math.min(bottomBound - cardH, n.y - cardH * 0.5));

      const anchorFromX = n.x + n.cardSide * (n.r + 6);
      const anchorToX = n.cardSide === 1 ? cardX : cardX + cardW;
      ctx.save();
      ctx.strokeStyle = isSelected
        ? 'rgba(250, 204, 21, 0.85)'
        : unlocked
          ? `${accentHex}99`
          : 'rgba(100, 116, 139, 0.48)';
      ctx.lineWidth = isSelected ? 1.6 : 1.1;
      ctx.beginPath();
      ctx.moveTo(anchorFromX, n.y);
      ctx.lineTo(anchorToX, cardY + cardH * 0.5);
      ctx.stroke();
      ctx.fillStyle = isSelected ? '#facc15' : unlocked ? accentHex : '#64748b';
      ctx.beginPath();
      ctx.arc(anchorFromX, n.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Dark-glass bevelled card body
      ctx.save();
      ctx.fillStyle = isSelected ? 'rgba(13, 21, 40, 0.96)' : 'rgba(9, 14, 28, 0.86)';
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, cardH, 10);
      ctx.fill();
      ctx.lineWidth = isSelected ? 1.8 : 1.1;
      ctx.strokeStyle = isSelected
        ? '#facc15'
        : owned
          ? '#38bdf8'
          : unlocked
            ? 'rgba(148, 163, 184, 0.34)'
            : 'rgba(148, 163, 184, 0.16)';
      ctx.stroke();

      // Left/right accent stripe
      ctx.fillStyle = isSelected ? '#facc15' : unlocked ? accentHex : '#475569';
      ctx.fillRect(n.cardSide === 1 ? cardX + 1 : cardX + cardW - 4, cardY + 10, 3, cardH - 20);

      // Top row: planet title + status badge
      const statusText = destroyed
        ? t('planet_destroyed_short')
        : owned
          ? t('planet_liberated_short')
          : isCurrent
            ? '●'
            : unlocked
              ? '✓'
              : '🔒';
      const statusBg = destroyed
        ? 'rgba(124, 45, 18, 0.48)'
        : owned
          ? 'rgba(56, 189, 248, 0.2)'
          : isCurrent
            ? 'rgba(56, 189, 248, 0.24)'
            : unlocked
              ? 'rgba(34, 197, 94, 0.2)'
              : 'rgba(239, 68, 68, 0.18)';
      const statusColor = destroyed
        ? '#fb923c'
        : owned
          ? '#fde047'
          : isCurrent
            ? '#7dd3fc'
            : unlocked
              ? '#86efac'
              : '#fca5a5';

      ctx.font = '700 8px "Chakra Petch", system-ui, sans-serif';
      const pillW = ctx.measureText(statusText).width + 9;
      const pillX = cardX + cardW - pillW - 8;
      ctx.fillStyle = statusBg;
      ctx.beginPath();
      ctx.roundRect(pillX, cardY + 8, pillW, 14, 4);
      ctx.fill();
      ctx.fillStyle = statusColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(statusText, pillX + pillW * 0.5, cardY + 15.2);

      ctx.textAlign = 'left';
      ctx.font = '700 11.5px "Chakra Petch", system-ui, sans-serif';
      ctx.fillStyle = unlocked ? '#f8fafc' : '#94a3b8';
      const titleMaxW = Math.max(48, pillX - (cardX + 10) - 6);
      ctx.fillText(`0${n.idx + 1} · ${tPlace(n.planet.name).toUpperCase()}`, cardX + 10, cardY + 15.5, titleMaxW);

      // Middle row: biome subtitle
      ctx.font = '500 9.5px "Inter", system-ui, sans-serif';
      ctx.fillStyle = destroyed ? '#fdba74' : unlocked ? '#94a3b8' : '#64748b';
      ctx.fillText(
        destroyed ? t('planet_core_annihilated') : t(`planet_${n.planet.id}_sub`),
        cardX + 10,
        cardY + (compact ? 24 : 30.5),
        cardW - 20
      );

      // Bottom row: progress bar + X/12 tabular count
      const barX = cardX + 10;
      const barY = compact ? cardY + cardH - 9 : cardY + 42.5;
      const barW = cardW - 48;
      const frac = Math.max(0, Math.min(1, zonesDone / 12));
      ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, 5, 3);
      ctx.fill();
      if (frac > 0) {
        ctx.fillStyle = destroyed ? '#f97316' : owned ? '#facc15' : accentHex;
        ctx.beginPath();
        ctx.roundRect(barX, barY, Math.max(5, barW * frac), 5, 3);
        ctx.fill();
      }

      ctx.textAlign = 'right';
      ctx.font = '700 9.5px "Chakra Petch", system-ui, sans-serif';
      ctx.fillStyle = destroyed ? '#fb923c' : owned ? '#fde047' : unlocked ? '#cbd5e1' : '#64748b';
      ctx.fillText(`${zonesDone}/12`, cardX + cardW - 8, barY + 3);
      ctx.restore();

      // Tribute vault badge floating cleanly above planet when coins are ready
      const pending = this.planetPendingCoins[n.idx] ?? 0;
      if (!destroyed && unlocked && pending > 0) {
        const badgeText = `+$${pending}`;
        ctx.font = '700 10px "Chakra Petch", system-ui, sans-serif';
        const bw = ctx.measureText(badgeText).width + 14;
        const bh = 18;
        const by = Math.max(48, n.y - n.r - 18);
        ctx.save();
        ctx.fillStyle = 'rgba(113, 63, 18, 0.94)';
        ctx.beginPath();
        ctx.roundRect(n.x - bw * 0.5, by - bh * 0.5, bw, bh, 9);
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = '#facc15';
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fef08a';
        ctx.fillText(badgeText, n.x, by + 0.5);
        ctx.restore();
      }

      this.hitRegions.push({
        idx: n.idx,
        cx: n.x,
        cy: n.y,
        cr: n.r,
        rx: cardX,
        ry: cardY,
        rw: cardW,
        rh: cardH
      });
    }
  }

  public dispose(): void {
    cancelAnimationFrame(this.animRaf);
    this.planetSprites.clear();
    this.bgCache = null;
  }
}
