import * as THREE from 'three';
import { type PlanetDef, type PlanetId } from './campaign';
import { SoundController } from './audio';
import { t, tPlace } from './i18n';
import { getPlanetSurfaceMaps } from './planetMap';
import { VfxManager } from './vfx';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface SpaceAsteroid {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  radius: number;
  rotSpeedX: number;
  rotSpeedY: number;
  speedZ: number;
  hit: boolean;
  whooshed?: boolean;
}

interface ParallaxRock {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  speedZ: number;
  rotSpeedX: number;
  rotSpeedY: number;
}

interface SpaceEnergyRing {
  group: THREE.Group;
  core: THREE.Mesh;
  shaderMat: THREE.ShaderMaterial;
  portalMat: THREE.ShaderMaterial;
  x: number;
  z: number;
  collected: boolean;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
}

interface WarpStreak {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  speed: number;
  baseLen: number;
}

interface IonRibbon {
  mesh: THREE.Mesh;
  geo: THREE.BufferGeometry;
  positions: Float32Array;
  alphas: Float32Array;
  history: THREE.Vector3[];
  nozzleOffset: THREE.Vector3;
}

export interface SpaceCallbacks {
  onVictory: (bonusCoins: number, scoreEarned: number) => void;
  onDefeat: (scoreEarned: number) => void;
  onToast: (msg: string) => void;
  onImpact?: () => void;
  onRingCollect?: () => void;
}

export interface DropshipRig {
  group: THREE.Group;
  thrusterFlames: THREE.Mesh[];
  landingGear: THREE.Group;
  updateFx?: (elapsed: number, speedFactor?: number) => void;
}

// ---------------------------------------------------------------------------
// Space Palette & Shared Procedural Helpers
// ---------------------------------------------------------------------------
interface SpacePalette {
  deep: number;
  nebulaA: number;
  nebulaB: number;
  streakCore: number;
  streakTail: number;
  tunnelColor: number;
  sunColor: number;
  rockBase: [number, number, number];
  rockDark: [number, number, number];
  rockAccent: [number, number, number];
  fissureGlow: [number, number, number];
  fissureIntensity: number;
  rockRoughness: number;
  rockMetalness: number;
}

const SPACE_PALETTES: Record<PlanetId, SpacePalette> = {
  valkar: {
    deep: 0x04091a,
    nebulaA: 0xb45309,
    nebulaB: 0x0284c7,
    streakCore: 0xfff3d6,
    streakTail: 0x38bdf8,
    tunnelColor: 0x38bdf8,
    sunColor: 0xffd599,
    rockBase: [138, 108, 86],
    rockDark: [68, 50, 40],
    rockAccent: [198, 162, 126],
    fissureGlow: [255, 194, 102],
    fissureIntensity: 0.45,
    rockRoughness: 0.88,
    rockMetalness: 0.14
  },
  kryos: {
    deep: 0x030b1c,
    nebulaA: 0x06b6d4,
    nebulaB: 0x3b82f6,
    streakCore: 0xe0f2fe,
    streakTail: 0x2563eb,
    tunnelColor: 0x38bdf8,
    sunColor: 0xbae6fd,
    rockBase: [112, 138, 168],
    rockDark: [44, 62, 88],
    rockAccent: [212, 240, 255],
    fissureGlow: [92, 224, 255],
    fissureIntensity: 1.05,
    rockRoughness: 0.56,
    rockMetalness: 0.24
  },
  pyros: {
    deep: 0x09040a,
    nebulaA: 0xdc2626,
    nebulaB: 0xea580c,
    streakCore: 0xffedd5,
    streakTail: 0xf97316,
    tunnelColor: 0xf97316,
    sunColor: 0xffb36b,
    rockBase: [86, 66, 64],
    rockDark: [30, 22, 24],
    rockAccent: [132, 92, 78],
    fissureGlow: [255, 122, 24],
    fissureIntensity: 1.85,
    rockRoughness: 0.84,
    rockMetalness: 0.18
  },
  nexo: {
    deep: 0x060414,
    nebulaA: 0x7c3aed,
    nebulaB: 0x06b6d4,
    streakCore: 0xf3e8ff,
    streakTail: 0x7c3aed,
    tunnelColor: 0xa855f7,
    sunColor: 0xd8b4fe,
    rockBase: [82, 86, 124],
    rockDark: [28, 30, 52],
    rockAccent: [152, 166, 214],
    fissureGlow: [192, 110, 255],
    fissureIntensity: 1.55,
    rockRoughness: 0.42,
    rockMetalness: 0.62
  }
};

const SUN_DIR_WORLD = new THREE.Vector3(-15, 24, 14).normalize();

function hash2(x: number, y: number, seed: number): number {
  let n =
    Math.imul(x, 374761393) +
    Math.imul(y, 668265263) +
    Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function periodicNoise2(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const p = ((n: number) => ((n % freq) + freq) % freq);
  const ix0 = p(x0);
  const ix1 = p(x0 + 1);
  const iy0 = p(y0);
  const iy1 = p(y0 + 1);
  const a = hash2(ix0, iy0, seed);
  const b = hash2(ix1, iy0, seed);
  const c = hash2(ix0, iy1, seed);
  const d = hash2(ix1, iy1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbmTile2(u: number, v: number, baseFreq: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * periodicNoise2(u, v, baseFreq * (1 << i), seed + i * 53);
    norm += amp;
    amp *= 0.5;
  }
  return sum / norm;
}

// ---------------------------------------------------------------------------
// Cached Procedural PBR Hull Textures (Starfighter)
// ---------------------------------------------------------------------------
interface HullTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

let cachedHullTextures: HullTextureSet | null = null;

function getHullTextures(): HullTextureSet {
  if (cachedHullTextures) return cachedHullTextures;

  const size = 512;
  const diffCan = document.createElement('canvas');
  diffCan.width = size;
  diffCan.height = size;
  const dCtx = diffCan.getContext('2d')!;

  const bumpCan = document.createElement('canvas');
  bumpCan.width = size;
  bumpCan.height = size;
  const bCtx = bumpCan.getContext('2d')!;

  const roughCan = document.createElement('canvas');
  roughCan.width = size;
  roughCan.height = size;
  const rCtx = roughCan.getContext('2d')!;

  // Base metallic cobalt armor gradient with subtle directional grain
  const bg = dCtx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#2a68dc');
  bg.addColorStop(0.5, '#1d4ed8');
  bg.addColorStop(1, '#1e3a8a');
  dCtx.fillStyle = bg;
  dCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#8a8a8a';
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#525252';
  rCtx.fillRect(0, 0, size, size);

  // Subtle brushed metal micro-grain
  for (let y = 0; y < size; y += 2) {
    const shade = 255 * hash2(y, 7, 991);
    dCtx.fillStyle = `rgba(255,255,255,${0.015 + (shade / 255) * 0.025})`;
    dCtx.fillRect(0, y, size, 1);
    rCtx.fillStyle = `rgba(190,190,190,${0.05 + (shade / 255) * 0.08})`;
    rCtx.fillRect(0, y, size, 1);
  }

  // Armor panel plates & recessed seams
  const rects: Array<[number, number, number, number, string]> = [
    [18, 18, 224, 150, '#2563eb'],
    [256, 18, 238, 150, '#1e4fc9'],
    [18, 184, 148, 148, '#1d4ed8'],
    [182, 184, 156, 148, '#3b82f6'],
    [354, 184, 140, 148, '#1e40af'],
    [18, 348, 232, 146, '#1e3a8a'],
    [266, 348, 228, 146, '#2563eb']
  ];
  for (const [rx, ry, rw, rh, col] of rects) {
    dCtx.fillStyle = col;
    dCtx.fillRect(rx, ry, rw, rh);
    dCtx.strokeStyle = 'rgba(10, 18, 42, 0.72)';
    dCtx.lineWidth = 4;
    dCtx.strokeRect(rx, ry, rw, rh);
    // Bright metallic worn bevel along top/left edges
    dCtx.strokeStyle = 'rgba(186, 230, 253, 0.32)';
    dCtx.lineWidth = 1.5;
    dCtx.strokeRect(rx + 3, ry + 3, rw - 6, rh - 6);

    bCtx.strokeStyle = '#1c1c1c';
    bCtx.lineWidth = 5;
    bCtx.strokeRect(rx, ry, rw, rh);
    bCtx.strokeStyle = '#d4d4d4';
    bCtx.lineWidth = 1.5;
    bCtx.strokeRect(rx + 3, ry + 3, rw - 6, rh - 6);

    rCtx.strokeStyle = '#242424';
    rCtx.lineWidth = 3;
    rCtx.strokeRect(rx + 3, ry + 3, rw - 6, rh - 6);

    // Corner rivets
    const rivets: Array<[number, number]> = [
      [rx + 12, ry + 12],
      [rx + rw - 12, ry + 12],
      [rx + 12, ry + rh - 12],
      [rx + rw - 12, ry + rh - 12]
    ];
    for (const [px, py] of rivets) {
      dCtx.fillStyle = 'rgba(226, 232, 240, 0.55)';
      dCtx.beginPath();
      dCtx.arc(px, py, 2.5, 0, Math.PI * 2);
      dCtx.fill();
      bCtx.fillStyle = '#efefef';
      bCtx.beginPath();
      bCtx.arc(px, py, 2.5, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  // White Vanguard tactical stripes
  dCtx.fillStyle = 'rgba(241, 245, 249, 0.85)';
  dCtx.fillRect(18, 236, 476, 16);
  dCtx.fillStyle = 'rgba(56, 189, 248, 0.78)';
  dCtx.fillRect(18, 256, 476, 6);

  // Dark cooling vent louvers
  for (let i = 0; i < 6; i++) {
    const vy = 374 + i * 16;
    dCtx.fillStyle = '#0f172a';
    dCtx.fillRect(52, vy, 120, 7);
    bCtx.fillStyle = '#181818';
    bCtx.fillRect(52, vy, 120, 7);
    rCtx.fillStyle = '#d4d4d4';
    rCtx.fillRect(52, vy, 120, 7);
  }

  const map = new THREE.CanvasTexture(diffCan);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCan);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCan);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 4;

  cachedHullTextures = { map, bumpMap, roughnessMap };
  return cachedHullTextures;
}

// ---------------------------------------------------------------------------
// Cached Procedural PBR Asteroid Geometries & Biome Textures
// ---------------------------------------------------------------------------
interface AsteroidTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

const cachedAsteroidTextures = new Map<PlanetId, AsteroidTextureSet>();
let cachedAsteroidGeos: THREE.BufferGeometry[] | null = null;

function getAsteroidGeometries(): THREE.BufferGeometry[] {
  if (cachedAsteroidGeos) return cachedAsteroidGeos;
  cachedAsteroidGeos = [0, 1, 2, 3].map((seed) => {
    const g = new THREE.IcosahedronGeometry(1, 3);
    const pos = g.attributes.position as THREE.BufferAttribute;
    // Deterministic crater centers on unit sphere
    const craters: Array<{ dir: THREE.Vector3; r: number; depth: number }> = [];
    for (let c = 0; c < 6; c++) {
      const a = hash2(c, seed, 101) * Math.PI * 2;
      const b = Math.acos(2 * hash2(c, seed, 211) - 1);
      craters.push({
        dir: new THREE.Vector3(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)),
        r: 0.36 + hash2(c, seed, 307) * 0.24,
        depth: 0.14 + hash2(c, seed, 409) * 0.12
      });
    }
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).normalize();
      const s1 = seed * 1.9 + 0.7;
      const ridge1 = Math.abs(
        Math.sin(v.x * 3.1 + s1) * Math.cos(v.y * 2.7 - s1 * 0.6) +
          Math.sin(v.z * 3.4 + v.x * 1.8)
      );
      const ridge2 =
        Math.sin(v.x * 6.8 + v.z * 5.2 + seed) * Math.cos(v.y * 7.1 - v.x * 4.3);
      let rad = 0.88 + ridge1 * 0.11 + ridge2 * 0.045;
      // Subtle non-spherical potato elongation
      const sx = 0.92 + hash2(seed, 1, 701) * 0.24;
      const sy = 0.86 + hash2(seed, 2, 709) * 0.22;
      const sz = 0.9 + hash2(seed, 3, 719) * 0.24;
      // Concave crater indentations with raised rim lip
      for (const cr of craters) {
        const dist = Math.acos(Math.max(-1, Math.min(1, v.dot(cr.dir))));
        if (dist < cr.r) {
          const t = dist / cr.r;
          const bowl = (1 - t * t) * cr.depth;
          const rim = Math.exp(-Math.pow((t - 0.9) / 0.12, 2)) * cr.depth * 0.32;
          rad -= bowl - rim;
        }
      }
      pos.setXYZ(i, v.x * rad * sx, v.y * rad * sy, v.z * rad * sz);
    }
    g.computeVertexNormals();
    return g;
  });
  return cachedAsteroidGeos;
}

function getAsteroidTextures(planetId: PlanetId): AsteroidTextureSet {
  const existing = cachedAsteroidTextures.get(planetId);
  if (existing) return existing;

  const pal = SPACE_PALETTES[planetId];
  const size = 256;
  const seed = planetId === 'valkar' ? 11 : planetId === 'kryos' ? 23 : planetId === 'pyros' ? 37 : 53;

  const diffCan = document.createElement('canvas');
  diffCan.width = size;
  diffCan.height = size;
  const dCtx = diffCan.getContext('2d')!;
  const dImg = dCtx.createImageData(size, size);

  const bumpCan = document.createElement('canvas');
  bumpCan.width = size;
  bumpCan.height = size;
  const bCtx = bumpCan.getContext('2d')!;
  const bImg = bCtx.createImageData(size, size);

  const roughCan = document.createElement('canvas');
  roughCan.width = size;
  roughCan.height = size;
  const rCtx = roughCan.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const emCan = document.createElement('canvas');
  emCan.width = size;
  emCan.height = size;
  const eCtx = emCan.getContext('2d')!;
  const eImg = eCtx.createImageData(size, size);

  const mix = (a: number, b: number, t: number) => Math.round(a + (b - a) * Math.max(0, Math.min(1, t)));

  for (let py = 0; py < size; py++) {
    const v = (py + 0.5) / size;
    for (let px = 0; px < size; px++) {
      const u = (px + 0.5) / size;
      const n1 = fbmTile2(u, v, 4, seed, 4);
      const n2 = fbmTile2(u, v, 8, seed + 131, 3);
      const crackRaw = Math.abs(fbmTile2(u, v, 6, seed + 257, 3) - 0.5) * 2;
      const ridge = Math.pow(1 - Math.abs(n1 * 2 - 1), 1.8);
      const fleck = hash2(px, py, seed + 881) > 0.985 ? 1 : 0;

      let r = mix(pal.rockDark[0], pal.rockBase[0], n1 * 0.8 + n2 * 0.2);
      let g = mix(pal.rockDark[1], pal.rockBase[1], n1 * 0.8 + n2 * 0.2);
      let b = mix(pal.rockDark[2], pal.rockBase[2], n1 * 0.8 + n2 * 0.2);

      // Raised striations & mineral edges
      const rimAmt = Math.max(0, (ridge - 0.52) * 1.65) + fleck * 0.5;
      r = mix(r, pal.rockAccent[0], rimAmt);
      g = mix(g, pal.rockAccent[1], rimAmt);
      b = mix(b, pal.rockAccent[2], rimAmt);

      let er = 0;
      let eg = 0;
      let eb = 0;
      let rough = mix(175, 240, n2);
      let bump = mix(42, 225, n1 * 0.65 + n2 * 0.35);

      const crackThresh = planetId === 'valkar' ? 0.055 : 0.082;
      if (crackRaw < crackThresh) {
        const heat = Math.pow(1 - crackRaw / crackThresh, 1.5);
        er = Math.round(pal.fissureGlow[0] * heat);
        eg = Math.round(pal.fissureGlow[1] * heat);
        eb = Math.round(pal.fissureGlow[2] * heat);
        r = mix(r, pal.fissureGlow[0], heat * 0.72);
        g = mix(g, pal.fissureGlow[1], heat * 0.72);
        b = mix(b, pal.fissureGlow[2], heat * 0.72);
        bump = mix(bump, 18, heat);
        rough = mix(rough, 72, heat);
      }

      if (planetId === 'nexo' && !er) {
        // Metallic hull-scrap panel lines
        const gx = Math.abs(((u * 8) % 1) - 0.5);
        const gy = Math.abs(((v * 8) % 1) - 0.5);
        if (gx < 0.025 || gy < 0.025) {
          r = mix(r, 34, 0.65);
          g = mix(g, 42, 0.65);
          b = mix(b, 68, 0.65);
          bump = 24;
          rough = 92;
        }
      }

      const o = (py * size + px) * 4;
      dImg.data[o] = r;
      dImg.data[o + 1] = g;
      dImg.data[o + 2] = b;
      dImg.data[o + 3] = 255;
      bImg.data[o] = bump;
      bImg.data[o + 1] = bump;
      bImg.data[o + 2] = bump;
      bImg.data[o + 3] = 255;
      rImg.data[o] = rough;
      rImg.data[o + 1] = rough;
      rImg.data[o + 2] = rough;
      rImg.data[o + 3] = 255;
      eImg.data[o] = er;
      eImg.data[o + 1] = eg;
      eImg.data[o + 2] = eb;
      eImg.data[o + 3] = 255;
    }
  }

  dCtx.putImageData(dImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  eCtx.putImageData(eImg, 0, 0);

  const map = new THREE.CanvasTexture(diffCan);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCan);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughCan);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  const emissiveMap = new THREE.CanvasTexture(emCan);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;

  const set: AsteroidTextureSet = { map, bumpMap, roughnessMap, emissiveMap };
  cachedAsteroidTextures.set(planetId, set);
  return set;
}

// ---------------------------------------------------------------------------
// Shared Photorealistic Space Planet (used by SpaceTravel & LandingCinematic)
// ---------------------------------------------------------------------------
export function createSpacePlanetGroup(planet: PlanetDef, radius: number): THREE.Group {
  const group = new THREE.Group();
  const maps = getPlanetSurfaceMaps(planet);

  const surfaceMat = new THREE.MeshStandardMaterial({
    map: maps.map,
    bumpMap: maps.bumpMap,
    bumpScale: radius * 0.022,
    roughnessMap: maps.roughnessMap,
    roughness: 0.92,
    metalness: planet.id === 'nexo' ? 0.32 : 0.08,
    emissive: 0xffffff,
    emissiveMap: maps.emissiveMap,
    emissiveIntensity: planet.id === 'pyros' ? 1.45 : planet.id === 'nexo' ? 1.25 : 0.55,
    fog: false
  });
  const surface = new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 48), surfaceMat);
  group.add(surface);
  group.userData.surfaceMesh = surface;

  // Drifting atmospheric cloud layer
  const cloudMat = new THREE.MeshStandardMaterial({
    map: maps.cloudMap,
    transparent: true,
    opacity: planet.id === 'nexo' ? 0.28 : 0.68,
    roughness: 0.95,
    depthWrite: false,
    fog: false
  });
  const cloudMesh = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.018, 48, 36), cloudMat);
  group.add(cloudMesh);
  group.userData.cloudMesh = cloudMesh;

  // Two-part GLSL Fresnel Rayleigh atmosphere (zero hard edge)
  const atmoColor = new THREE.Color(planet.biome.globeAtmosphere);
  const innerAtmoMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    fog: false,
    uniforms: {
      uColor: { value: atmoColor },
      uSunDir: { value: SUN_DIR_WORLD.clone() },
      uIntensity: { value: planet.id === 'pyros' ? 0.85 : 0.72 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vNormalWorld;
      void main() {
        vNormalView = normalize(normalMatrix * normal);
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uSunDir;
      uniform float uIntensity;
      varying vec3 vNormalView;
      varying vec3 vNormalWorld;
      void main() {
        vec3 n = normalize(vNormalView);
        float fresnel = pow(max(1.0 - max(n.z, 0.0), 0.0001), 2.8);
        float sunTerm = smoothstep(-0.32, 0.78, dot(normalize(vNormalWorld), uSunDir));
        float alpha = fresnel * (0.24 + 0.76 * sunTerm) * uIntensity;
        gl_FragColor = vec4(uColor * (1.1 + sunTerm * 0.45), alpha);
      }
    `
  });
  group.add(new THREE.Mesh(new THREE.SphereGeometry(radius * 1.026, 48, 36), innerAtmoMat));

  const outerAtmoMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    fog: false,
    uniforms: {
      uColor: { value: atmoColor },
      uIntensity: { value: planet.id === 'pyros' ? 0.95 : 0.88 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 viewDir = normalize(vViewPos);
        float depth = max(dot(normalize(vNormalView), -viewDir), 0.0);
        float glow = pow(depth, 3.3) * 1.6;
        gl_FragColor = vec4(uColor * 1.15, clamp(glow * uIntensity, 0.0, 1.0));
      }
    `
  });
  group.add(new THREE.Mesh(new THREE.SphereGeometry(radius * 1.18, 48, 36), outerAtmoMat));

  // Planetary orbital rings (radial GLSL bands; Valkar gets a delicate shattered golden orbital arc)
  if (planet.id === 'nexo' || planet.id === 'kryos' || planet.id === 'pyros' || planet.id === 'valkar') {
    const innerR =
      planet.id === 'nexo'
        ? radius * 1.25
        : planet.id === 'kryos'
          ? radius * 1.26
          : planet.id === 'valkar'
            ? radius * 1.28
            : radius * 1.22;
    const outerR =
      planet.id === 'nexo'
        ? radius * 1.72
        : planet.id === 'kryos'
          ? radius * 1.56
          : planet.id === 'valkar'
            ? radius * 1.48
            : radius * 1.48;
    const ringColA =
      planet.id === 'nexo'
        ? 0x38bdf8
        : planet.id === 'kryos'
          ? 0xbae6fd
          : planet.id === 'valkar'
            ? 0xfcd34d
            : 0xf97316;
    const ringColB =
      planet.id === 'nexo'
        ? 0xc084fc
        : planet.id === 'kryos'
          ? 0x38bdf8
          : planet.id === 'valkar'
            ? 0xd97706
            : 0xdc2626;
    const ringOpacity =
      planet.id === 'nexo' ? 0.62 : planet.id === 'kryos' ? 0.34 : planet.id === 'valkar' ? 0.32 : 0.28;

    const ringMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
      uniforms: {
        uInner: { value: innerR },
        uOuter: { value: outerR },
        uColorA: { value: new THREE.Color(ringColA) },
        uColorB: { value: new THREE.Color(ringColB) },
        uOpacity: { value: ringOpacity },
        uTime: { value: 0 },
        uPulse: { value: planet.id === 'nexo' ? 1.0 : 0.2 }
      },
      vertexShader: /* glsl */ `
        varying vec2 vLocalPos;
        void main() {
          vLocalPos = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uInner;
        uniform float uOuter;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uOpacity;
        uniform float uTime;
        uniform float uPulse;
        varying vec2 vLocalPos;
        void main() {
          float r = (length(vLocalPos) - uInner) / max(uOuter - uInner, 0.001);
          float ang = atan(vLocalPos.y, vLocalPos.x);
          float edge = smoothstep(0.0, 0.14, r) * smoothstep(1.0, 0.82, r);
          float bands = 0.55 + 0.45 * sin(r * 34.0 + uPulse * uTime * 1.4);
          float fine = 0.72 + 0.28 * sin(r * 78.0 - ang * 2.0 + uTime * 0.6);
          float gap = smoothstep(0.04, 0.12, abs(r - 0.58));
          vec3 col = mix(uColorA, uColorB, smoothstep(0.18, 0.85, r) * 0.8 + 0.2 * sin(ang * 3.0 + uTime * 0.5));
          float alpha = edge * bands * fine * gap * uOpacity;
          gl_FragColor = vec4(col * 1.25, alpha);
        }
      `
    });
    const ringMesh = new THREE.Mesh(new THREE.RingGeometry(innerR, outerR, 72), ringMat);
    ringMesh.rotation.x = Math.PI * 0.42;
    ringMesh.rotation.y = 0.28;
    group.add(ringMesh);
    group.userData.ringMat = ringMat;
  }

  return group;
}

// ---------------------------------------------------------------------------
// GLSL Exhaust Plume & Hero Vanguard Starfighter
// ---------------------------------------------------------------------------
const EXHAUST_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const EXHAUST_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uBoost;
  varying vec2 vUv;
  void main() {
    // Cone uv.y: 1.0 at nozzle base, 0.0 at sharp tip (flipped below via cone rotation)
    float along = clamp(vUv.y, 0.0, 1.0);
    float flicker = 0.78 + 0.22 * sin(along * 18.0 - uTime * 42.0 + vUv.x * 12.566);
    float edge = smoothstep(0.0, 0.22, along) * smoothstep(1.0, 0.76, along);
    float core = pow(along, 1.35);
    vec3 outerCol = vec3(0.08, 0.55, 1.0);
    vec3 midCol = vec3(0.28, 0.88, 1.0);
    vec3 coreCol = vec3(0.92, 0.99, 1.0);
    vec3 col = mix(outerCol, midCol, smoothstep(0.1, 0.55, along));
    col = mix(col, coreCol, smoothstep(0.55, 0.95, along));
    float alpha = clamp((edge * 0.75 + core * 0.55) * flicker * uBoost, 0.0, 1.0);
    gl_FragColor = vec4(col * (1.2 + uBoost * 0.45), alpha);
  }
`;

export function createVanguardDropship(withLandingGear = false): DropshipRig {
  const ship = new THREE.Group();
  const hullTex = getHullTextures();

  const hullMat = new THREE.MeshStandardMaterial({
    map: hullTex.map,
    bumpMap: hullTex.bumpMap,
    bumpScale: 0.025,
    roughnessMap: hullTex.roughnessMap,
    metalness: 0.74,
    roughness: 0.34
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    bumpMap: hullTex.bumpMap,
    bumpScale: 0.012,
    metalness: 0.85,
    roughness: 0.24
  });
  const darkArmorMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.82,
    roughness: 0.32
  });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c4a6e,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
    metalness: 0.25,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06
  });

  // Sculpted faceted fuselage + nose cone + probe
  const coreHull = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.64, 1.68, 8), hullMat);
  coreHull.rotation.x = Math.PI / 2;
  coreHull.scale.set(1.12, 1.0, 0.68);
  coreHull.position.set(0, 0.0, 0.22);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.38, 8), hullMat);
  nose.rotation.x = -Math.PI / 2;
  nose.scale.set(1.06, 1.0, 0.64);
  nose.position.set(0, -0.02, -1.28);

  const probe = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, 0.45, 6), trimMat);
  probe.rotation.x = Math.PI / 2;
  probe.position.set(0, -0.02, -2.06);

  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 1.62), trimMat);
  spine.position.set(0, 0.31, 0.45);

  const cowling = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.38, 0.72), darkArmorMat);
  cowling.position.set(0, 0.0, 0.88);

  // Twin recessed side intake nacelles
  for (const sx of [-1, 1]) {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 1.15), darkArmorMat);
    intake.position.set(sx * 0.62, 0.02, -0.18);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.26, 0.1), trimMat);
    lip.position.set(sx * 0.62, 0.02, -0.76);
    const glowStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(0.2, 0.06),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    glowStrip.position.set(sx * 0.62, 0.02, -0.82);
    glowStrip.rotation.y = Math.PI;
    ship.add(intake, lip, glowStrip);
  }

  // Sculpted clearcoat cockpit canopy + internal cyan HUD bar
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), canopyMat);
  canopy.scale.set(0.76, 0.6, 1.72);
  canopy.position.set(0, 0.34, -0.26);
  const hudStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.03, 0.04),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc })
  );
  hudStrip.position.set(0, 0.42, -0.45);

  // Swept layered delta wings, titanium leading edges & wing pulse cannons
  const navLightMats: THREE.MeshBasicMaterial[] = [];
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.1, 0.96), hullMat);
    wing.position.set(side * 1.02, -0.05, 0.34);
    wing.rotation.y = -side * 0.34;
    wing.rotation.z = -side * 0.04;

    const leadingEdge = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.065, 0.18), trimMat);
    leadingEdge.position.set(side * 1.02, -0.04, -0.14);
    leadingEdge.rotation.y = -side * 0.34;

    const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.56), trimMat);
    winglet.position.set(side * 1.72, 0.08, 0.62);
    winglet.rotation.z = -side * 0.28;

    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.88, 6), darkArmorMat);
    cannon.rotation.x = Math.PI / 2;
    cannon.position.set(side * 1.18, -0.12, -0.08);

    const muzzle = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    muzzle.position.set(side * 1.18, -0.12, -0.52);

    const strobeMat = new THREE.MeshBasicMaterial({ color: side < 0 ? 0xf87171 : 0x34d399 });
    navLightMats.push(strobeMat);
    const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), strobeMat);
    strobe.position.set(side * 1.74, 0.24, 0.62);

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.62, 0.78), hullMat);
    fin.position.set(side * 0.58, 0.38, 0.72);
    fin.rotation.z = -side * 0.28;

    const finTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.105, 0.08, 0.62),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    finTrim.position.set(side * 0.62, 0.64, 0.76);
    finTrim.rotation.z = -side * 0.28;

    ship.add(wing, leadingEdge, winglet, cannon, muzzle, strobe, fin, finTrim);
  }

  // Twin engine pods + titanium nozzles + custom GLSL plasma plumes
  const thrusterFlames: THREE.Mesh[] = [];
  const exhaustMats: THREE.ShaderMaterial[] = [];
  const nozzleRingMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
  const coreDiskMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });

  for (const tx of [-0.52, 0.52]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 1.1, 10), darkArmorMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(tx, -0.04, 0.76);

    const podBand = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.265, 0.14, 10), trimMat);
    podBand.rotation.x = Math.PI / 2;
    podBand.position.set(tx, -0.04, 1.12);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.04, 8, 18), nozzleRingMat);
    ring.position.set(tx, -0.04, 1.3);

    const coreDisk = new THREE.Mesh(new THREE.CircleGeometry(0.17, 14), coreDiskMat);
    coreDisk.position.set(tx, -0.04, 1.29);

    const plumeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
      uniforms: {
        uTime: { value: Math.random() * 10 },
        uBoost: { value: 1.0 }
      },
      vertexShader: EXHAUST_VERT,
      fragmentShader: EXHAUST_FRAG
    });
    exhaustMats.push(plumeMat);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.21, 1.45, 12, 1, true), plumeMat);
    flame.rotation.x = Math.PI / 2;
    flame.position.set(tx, -0.04, 1.98);

    ship.add(pod, podBand, ring, coreDisk, flame);
    thrusterFlames.push(flame);
  }

  const landingGear = new THREE.Group();
  landingGear.visible = withLandingGear;
  if (withLandingGear) {
    const strutGeo = new THREE.CylinderGeometry(0.05, 0.065, 0.48, 6);
    const padGeo = new THREE.CylinderGeometry(0.15, 0.19, 0.07, 8);
    const gearCoords: Array<[number, number, number, number]> = [
      [0, -0.72, 0, 0],
      [-0.6, 0.48, 0.16, -0.1],
      [0.6, 0.48, -0.16, -0.1]
    ];
    for (const [gx, gz, rz, rx] of gearCoords) {
      const strut = new THREE.Mesh(strutGeo, darkArmorMat);
      strut.position.set(gx, -0.34, gz);
      strut.rotation.set(rx, 0, rz);
      const pad = new THREE.Mesh(padGeo, trimMat);
      pad.position.set(gx * 1.08, -0.56, gz);
      landingGear.add(strut, pad);
    }
  }

  ship.add(coreHull, nose, probe, spine, cowling, canopy, hudStrip, landingGear);

  const updateFx = (elapsed: number, speedFactor = 1.0) => {
    for (let i = 0; i < exhaustMats.length; i++) {
      exhaustMats[i].uniforms.uTime.value = elapsed + i * 1.7;
      exhaustMats[i].uniforms.uBoost.value = 0.85 + speedFactor * 0.35;
    }
    const pulse = Math.sin(elapsed * 8.5) > 0.72 ? 1.0 : 0.35;
    for (const m of navLightMats) {
      m.opacity = pulse;
      m.transparent = true;
    }
  };

  return { group: ship, thrusterFlames, landingGear, updateFx };
}

// ---------------------------------------------------------------------------
// Volumetric Deep-Space Nebula Sky Dome Shader
// ---------------------------------------------------------------------------
const NEBULA_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const NEBULA_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uDeep;
  uniform vec3 uNebulaA;
  uniform vec3 uNebulaB;
  varying vec3 vDir;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash31(i);
    float n100 = hash31(i + vec3(1, 0, 0));
    float n010 = hash31(i + vec3(0, 1, 0));
    float n110 = hash31(i + vec3(1, 1, 0));
    float n001 = hash31(i + vec3(0, 0, 1));
    float n101 = hash31(i + vec3(1, 0, 1));
    float n011 = hash31(i + vec3(0, 1, 1));
    float n111 = hash31(i + vec3(1, 1, 1));
    return mix(
      mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
      mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
      f.z
    );
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise3(p);
      p = p * 2.06 + vec3(1.7, 2.3, 0.9);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 d = normalize(vDir);
    vec3 drift = vec3(uTime * 0.012, -uTime * 0.006, uTime * 0.008);
    float n1 = fbm(d * 2.8 + drift);
    float n2 = fbm(d * 5.2 - drift * 1.4 + n1 * 1.35);
    // Diagonal galactic dust band behind the play frame
    float band = exp(-pow((d.y * 1.25 - d.x * 0.55) * 2.4, 2.0));
    float gasA = smoothstep(0.42, 0.88, n1) * (0.38 + 0.62 * band);
    float gasB = smoothstep(0.46, 0.9, n2) * (0.3 + 0.7 * band);
    float filament = pow(max(1.0 - abs(n2 - 0.5) * 2.0, 0.0), 4.5) * band;

    vec3 col = uDeep;
    col += uNebulaA * gasA * 0.34;
    col += uNebulaB * gasB * 0.28;
    col += mix(uNebulaA, vec3(1.0), 0.32) * filament * 0.18;

    // Crisp pinpoint circular stars (distance to random jittered center inside cell)
    float scale1 = 78.0;
    vec3 p1 = d * scale1;
    vec3 id1 = floor(p1);
    vec3 f1 = fract(p1) - 0.5;
    float h1 = hash31(id1);
    if (h1 > 0.86) {
      vec3 jit1 = (vec3(fract(h1 * 13.7), fract(h1 * 29.3), fract(h1 * 47.1)) - 0.5) * 0.55;
      float sd1 = length(f1 - jit1);
      float s1 = smoothstep(0.11, 0.012, sd1);
      float tw = 0.65 + 0.35 * sin(uTime * 3.0 + h1 * 900.0);
      vec3 sc1 = mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.92, 0.78), fract(h1 * 37.0));
      col += sc1 * s1 * tw * 1.15;
    }

    float scale2 = 42.0;
    vec3 p2 = d * scale2 + 19.3;
    vec3 id2 = floor(p2);
    vec3 f2 = fract(p2) - 0.5;
    float h2 = hash31(id2 + 7.1);
    if (h2 > 0.92) {
      vec3 jit2 = (vec3(fract(h2 * 17.3), fract(h2 * 31.9), fract(h2 * 53.7)) - 0.5) * 0.5;
      float sd2 = length(f2 - jit2);
      float s2 = exp(-sd2 * sd2 * 160.0) + smoothstep(0.08, 0.01, sd2) * 0.7;
      float tw2 = 0.72 + 0.28 * sin(uTime * 2.2 + h2 * 600.0);
      vec3 sc2 = mix(vec3(0.72, 0.92, 1.0), vec3(1.0, 0.88, 0.72), fract(h2 * 41.0));
      col += sc2 * s2 * tw2 * 1.35;
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

// ---------------------------------------------------------------------------
// Hyperspace Slipstream Tunnel & Tapered Warp Needle Shaders
// ---------------------------------------------------------------------------
const TUNNEL_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    float ang = vUv.x * 6.2831853;
    float s1 = pow(max(0.5 + 0.5 * sin(ang * 14.0 + sin(vUv.y * 5.0 - uTime * 2.2)), 0.0), 8.0);
    float s2 = pow(max(0.5 + 0.5 * sin(ang * 23.0 - 1.4), 0.0), 10.0);
    float scroll1 = 0.45 + 0.55 * sin(vUv.y * 18.0 - uTime * (6.5 + uSpeed * 4.0) + ang * 2.0);
    float scroll2 = 0.45 + 0.55 * sin(vUv.y * 28.0 - uTime * (9.5 + uSpeed * 5.0) - ang * 3.0);
    float endFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.68, vUv.y);
    float alpha = (s1 * scroll1 * 0.085 + s2 * scroll2 * 0.06) * endFade;
    gl_FragColor = vec4(uColor * 1.25, alpha);
  }
`;

const STREAK_FRAG = /* glsl */ `
  uniform vec3 uCore;
  uniform vec3 uTail;
  varying vec2 vUv;
  void main() {
    float along = vUv.y;
    float across = pow(max(sin(vUv.x * 3.14159265), 0.0), 1.8);
    float head = smoothstep(0.0, 0.18, along) * smoothstep(1.0, 0.88, along);
    float taper = pow(along, 1.8);
    vec3 col = mix(uTail, uCore, smoothstep(0.35, 0.96, along));
    gl_FragColor = vec4(col * 1.45, across * head * (0.28 + taper * 0.72));
  }
`;

// ---------------------------------------------------------------------------
// Hex Energy Shield Bubble & Quantum Energy Ring Shaders
// ---------------------------------------------------------------------------
const SHIELD_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uColor;
  varying vec3 vNormalView;
  varying vec3 vPos;
  void main() {
    vec3 n = normalize(vNormalView);
    float fresnel = pow(max(1.0 - abs(n.z), 0.0001), 2.8);
    // Subtle energy ripple hugging the outer rim so the hero ship stays crystal clear
    float ripple = 0.65 + 0.35 * sin(vPos.y * 10.0 - uTime * 9.0 + vPos.z * 4.0);
    float scan = smoothstep(0.92, 1.0, abs(sin(vPos.y * 18.0 - uTime * 7.0))) * 0.25;
    float alpha = (fresnel * (0.72 + ripple * 0.28) + scan * fresnel) * uOpacity;
    gl_FragColor = vec4(uColor * (1.1 + fresnel * 0.55), alpha);
  }
`;

const RING_PLASMA_FRAG = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    float swirl = 0.5 + 0.5 * sin(vUv.x * 37.7 - uTime * 6.0 + vUv.y * 6.283);
    vec3 gold = vec3(0.95, 0.68, 0.08);
    vec3 cyan = vec3(0.25, 0.86, 0.98);
    vec3 col = mix(gold, cyan, smoothstep(0.68, 0.98, swirl) * 0.45);
    gl_FragColor = vec4(col * (1.05 + swirl * 0.22), 0.94);
  }
`;

const RING_PORTAL_FRAG = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float ripple = 0.5 + 0.5 * sin(r * 16.0 - uTime * 5.5);
    float rim = smoothstep(0.45, 0.95, r) * smoothstep(1.0, 0.84, r);
    float alpha = (rim * 0.34 + ripple * 0.1) * (1.0 - smoothstep(0.9, 1.0, r));
    vec3 col = mix(vec3(0.12, 0.72, 0.96), vec3(0.96, 0.68, 0.12), rim);
    gl_FragColor = vec4(col * 1.05, alpha);
  }
`;

const ION_RIBBON_VERT = /* glsl */ `
  attribute float aAlpha;
  varying float vAlpha;
  void main() {
    vAlpha = aAlpha;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ION_RIBBON_FRAG = /* glsl */ `
  uniform vec3 uHeadColor;
  uniform vec3 uTailColor;
  varying float vAlpha;
  void main() {
    vec3 col = mix(uTailColor, uHeadColor, smoothstep(0.15, 0.92, vAlpha));
    gl_FragColor = vec4(col * 1.4, pow(max(vAlpha, 0.0), 1.35) * 0.78);
  }
`;

// ---------------------------------------------------------------------------
// Reusable Space Backdrop & Twin Ion Contrail Rigs
// ---------------------------------------------------------------------------
export interface SpaceBackdropRig {
  group: THREE.Group;
  update: (dt: number, elapsed: number, speedFactor?: number) => void;
}

export function createSpaceBackdropRig(
  planetId: PlanetId,
  includeTunnel = true,
  streakCount = 140
): SpaceBackdropRig {
  const pal = SPACE_PALETTES[planetId];
  const group = new THREE.Group();

  // 1. Volumetric Deep-Space Nebula Sky Dome
  const nebulaMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color(pal.deep) },
      uNebulaA: { value: new THREE.Color(pal.nebulaA) },
      uNebulaB: { value: new THREE.Color(pal.nebulaB) }
    },
    vertexShader: NEBULA_VERT,
    fragmentShader: NEBULA_FRAG
  });
  group.add(new THREE.Mesh(new THREE.SphereGeometry(145, 32, 24), nebulaMat));

  // 2. Lateral Distant Sun + Anamorphic Lens Streak
  const sunPos = new THREE.Vector3(-16, 17.5, -96);
  const sunCol = new THREE.Color(pal.sunColor);
  const coronaMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: { uColor: { value: sunCol } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float d = length(vUv * 2.0 - 1.0);
        float core = smoothstep(0.16, 0.04, d);
        float glow = pow(max(1.0 - d, 0.0001), 2.8);
        gl_FragColor = vec4(mix(uColor, vec3(1.0), core) * (core * 1.9 + glow * 1.05), clamp(core + glow * 0.72, 0.0, 1.0));
      }
    `
  });
  const corona = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), coronaMat);
  corona.position.copy(sunPos);
  group.add(corona);

  const flareMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: { uColor: { value: sunCol } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float fx = smoothstep(0.0, 0.45, vUv.x) * smoothstep(1.0, 0.55, vUv.x);
        float fy = exp(-pow((vUv.y - 0.5) * 14.0, 2.0));
        gl_FragColor = vec4(uColor * 1.35, fx * fy * 0.48);
      }
    `
  });
  const flare = new THREE.Mesh(new THREE.PlaneGeometry(58, 4.8), flareMat);
  flare.position.copy(sunPos);
  group.add(flare);

  // 3. Optional Peripheral Hyperspace Slipstream Tunnel
  let tunnelMat: THREE.ShaderMaterial | null = null;
  if (includeTunnel) {
    tunnelMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uSpeed: { value: 0 },
        uColor: { value: new THREE.Color(pal.tunnelColor) }
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: TUNNEL_FRAG
    });
    const tunnel = new THREE.Mesh(
      new THREE.CylinderGeometry(14.5, 14.5, 86, 28, 1, true),
      tunnelMat
    );
    tunnel.rotation.x = Math.PI / 2;
    tunnel.position.set(0, 0.9, -24);
    group.add(tunnel);
  }

  // 4. Tapered Gradient Warp Needles
  const streakGeo = new THREE.PlaneGeometry(0.11, 2.8);
  const streakMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: {
      uCore: { value: new THREE.Color(pal.streakCore) },
      uTail: { value: new THREE.Color(pal.streakTail) }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: STREAK_FRAG
  });
  const streaks: WarpStreak[] = [];
  for (let i = 0; i < streakCount; i++) {
    const ang = (i / Math.max(1, streakCount)) * Math.PI * 2 + Math.random() * 0.4;
    const dist = 4.6 + Math.random() * 14.5;
    const sx = Math.cos(ang) * dist;
    const sy = 0.8 + Math.sin(ang) * dist * 0.72;
    const sz = -68 + Math.random() * 86;
    const m = new THREE.Mesh(streakGeo, streakMat);
    m.position.set(sx, sy, sz);
    m.rotation.order = 'ZYX';
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = ang + Math.PI / 2;
    const baseLen = 0.75 + Math.random() * 0.85;
    m.scale.set(1, baseLen, 1);
    group.add(m);
    streaks.push({ mesh: m, x: sx, y: sy, z: sz, speed: 36 + (i % 6) * 7, baseLen });
  }

  return {
    group,
    update(dt: number, elapsed: number, speedFactor = 0) {
      nebulaMat.uniforms.uTime.value = elapsed;
      if (tunnelMat) {
        tunnelMat.uniforms.uTime.value = elapsed;
        tunnelMat.uniforms.uSpeed.value = speedFactor;
      }
      const lenMul = 1 + speedFactor * 0.65;
      for (const s of streaks) {
        s.z += s.speed * (1 + speedFactor * 0.35) * dt;
        if (s.z > 16) s.z = -68;
        s.mesh.position.z = s.z;
        s.mesh.scale.y = s.baseLen * lenMul;
      }
    }
  };
}

export interface IonContrailRig {
  group: THREE.Group;
  update: (dt: number, ship: THREE.Object3D, speedZ?: number) => void;
}

export function createIonContrailRig(initPos: THREE.Vector3): IonContrailRig {
  const group = new THREE.Group();
  const ribbonMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: {
      uHeadColor: { value: new THREE.Color(0x7dd3fc) },
      uTailColor: { value: new THREE.Color(0x1d4ed8) }
    },
    vertexShader: ION_RIBBON_VERT,
    fragmentShader: ION_RIBBON_FRAG
  });
  const ribbons: IonRibbon[] = [];
  for (const tx of [-0.52, 0.52]) {
    const positions = new Float32Array(RIBBON_POINTS * 2 * 3);
    const alphas = new Float32Array(RIBBON_POINTS * 2);
    const indices: number[] = [];
    for (let i = 0; i < RIBBON_POINTS - 1; i++) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
    geo.setIndex(indices);
    const mesh = new THREE.Mesh(geo, ribbonMat);
    mesh.frustumCulled = false;
    group.add(mesh);

    const history: THREE.Vector3[] = [];
    for (let i = 0; i < RIBBON_POINTS; i++) {
      history.push(new THREE.Vector3(initPos.x + tx, initPos.y - 0.04, initPos.z + 1.32 + i * 0.36));
    }
    ribbons.push({
      mesh,
      geo,
      positions,
      alphas,
      history,
      nozzleOffset: new THREE.Vector3(tx, -0.04, 1.32)
    });
  }

  const tmp = new THREE.Vector3();
  return {
    group,
    update(dt: number, ship: THREE.Object3D, speedZ = 24) {
      for (const r of ribbons) {
        for (let i = r.history.length - 1; i >= 1; i--) {
          r.history[i].copy(r.history[i - 1]);
          r.history[i].z += dt * speedZ;
        }
        tmp.copy(r.nozzleOffset).multiply(ship.scale).applyQuaternion(ship.quaternion).add(ship.position);
        r.history[0].copy(tmp);

        for (let i = 0; i < r.history.length; i++) {
          const t = i / (r.history.length - 1);
          const halfW = (1 - t) * 0.19 + 0.015;
          const p = r.history[i];
          const idx = i * 6;
          r.positions[idx] = p.x - halfW;
          r.positions[idx + 1] = p.y;
          r.positions[idx + 2] = p.z;
          r.positions[idx + 3] = p.x + halfW;
          r.positions[idx + 4] = p.y;
          r.positions[idx + 5] = p.z;
          const a = 1 - t;
          r.alphas[i * 2] = a;
          r.alphas[i * 2 + 1] = a;
        }
        (r.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
        (r.geo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
      }
    }
  };
}

// ---------------------------------------------------------------------------
// SpaceTravelController
// ---------------------------------------------------------------------------
const SHIP_Z = 5.4;
const SHIP_Y = 0.7;
const RIBBON_POINTS = 22;

export class SpaceTravelController {
  private readonly scene: THREE.Scene;
  private readonly vfx: VfxManager;
  private readonly sound: SoundController;
  private readonly callbacks: SpaceCallbacks;

  private root: THREE.Group | null = null;
  private backdropRig: SpaceBackdropRig | null = null;
  private contrailRig: IonContrailRig | null = null;
  private shipRig: DropshipRig | null = null;
  private shipGroup: THREE.Group | null = null;
  private thrusterFlames: THREE.Mesh[] = [];
  private shieldMat: THREE.ShaderMaterial | null = null;
  private planetMesh: THREE.Group | null = null;
  private asteroids: SpaceAsteroid[] = [];
  private parallaxRocks: ParallaxRock[] = [];
  private rings: SpaceEnergyRing[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private asteroidMat: THREE.MeshStandardMaterial | null = null;
  private parallaxMat: THREE.MeshStandardMaterial | null = null;

  public active = false;
  public targetPlanetIndex = 0;
  public targetPlanetName = '';
  public shipX = 0;
  public shipBank = 0;
  public targetX = 0;
  public hull = 3;
  public readonly maxHull = 3;
  public progress = 0;
  public collectedCoins = 0;
  public scoreEarned = 0;

  private readonly totalDuration = 17.5;
  private elapsed = 0;
  private spawnTimer = 0.5;
  private invulnTimer = 0;
  private hitFlashTimer = 0;
  private stepCount = 0;

  constructor(scene: THREE.Scene, vfx: VfxManager, sound: SoundController, callbacks: SpaceCallbacks) {
    this.scene = scene;
    this.vfx = vfx;
    this.sound = sound;
    this.callbacks = callbacks;
  }

  public start(targetPlanet: PlanetDef): void {
    this.stop();
    this.active = true;
    this.targetPlanetIndex = targetPlanet.order - 1;
    this.targetPlanetName = targetPlanet.name;
    this.shipX = 0;
    this.shipBank = 0;
    this.targetX = 0;
    this.hull = this.maxHull;
    this.progress = 0;
    this.collectedCoins = 0;
    this.scoreEarned = 0;
    this.elapsed = 0;
    this.spawnTimer = 0.45;
    this.invulnTimer = 0;
    this.hitFlashTimer = 0;
    this.stepCount = 0;

    this.buildScene(targetPlanet);
    this.sound.startSpaceEngine();
    this.sound.playSpaceLaunch();
    this.callbacks.onToast(t('toast_space_heading', { planet: tPlace(targetPlanet.name).toUpperCase() }));
  }

  private buildScene(targetPlanet: PlanetDef): void {
    const pal = SPACE_PALETTES[targetPlanet.id];
    const group = new THREE.Group();

    // 1–4. Shared Volumetric Nebula, Lateral Sun + Anamorphic Flare, Tunnel & Warp Needles
    this.backdropRig = createSpaceBackdropRig(targetPlanet.id, true, 140);
    group.add(this.backdropRig.group);

    // 5. Photorealistic PBR Destination Planet with Clouds, Fresnel Atmosphere & Rings
    const pGroup = createSpacePlanetGroup(targetPlanet, 9.6);
    pGroup.position.set(0, 3.8, -80);
    pGroup.scale.setScalar(0.56);
    group.add(pGroup);
    this.planetMesh = pGroup;

    // 6. Cached PBR Asteroid Materials (hazard + softer distant parallax)
    const rockTex = getAsteroidTextures(targetPlanet.id);
    this.asteroidMat = new THREE.MeshStandardMaterial({
      map: rockTex.map,
      bumpMap: rockTex.bumpMap,
      bumpScale: 0.085,
      roughnessMap: rockTex.roughnessMap,
      roughness: pal.rockRoughness,
      metalness: pal.rockMetalness,
      emissive: 0xffffff,
      emissiveMap: rockTex.emissiveMap,
      emissiveIntensity: pal.fissureIntensity,
      fog: false
    });
    this.parallaxMat = new THREE.MeshStandardMaterial({
      map: rockTex.map,
      bumpMap: rockTex.bumpMap,
      bumpScale: 0.06,
      roughness: 0.9,
      metalness: pal.rockMetalness,
      color: 0x94a3b8,
      emissive: 0xffffff,
      emissiveMap: rockTex.emissiveMap,
      emissiveIntensity: pal.fissureIntensity * 0.45,
      fog: false
    });

    // Distant ambient parallax asteroids along outer flanks (never enter playable lane)
    const geos = getAsteroidGeometries();
    for (let i = 0; i < 18; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const rx = side * (5.6 + Math.random() * 8.4);
      const ry = -4.5 + Math.random() * 13.0;
      const rz = -74 + Math.random() * 86;
      const m = new THREE.Mesh(geos[i % geos.length], this.parallaxMat);
      m.scale.setScalar(0.55 + Math.random() * 1.15);
      m.position.set(rx, ry, rz);
      group.add(m);
      this.parallaxRocks.push({
        mesh: m,
        x: rx,
        y: ry,
        z: rz,
        speedZ: 14 + Math.random() * 14,
        rotSpeedX: (Math.random() - 0.5) * 1.1,
        rotSpeedY: (Math.random() - 0.5) * 1.2
      });
    }

    // 7. Hero Vanguard Starfighter + Hex Energy Shield Bubble
    const rig = createVanguardDropship(false);
    rig.group.position.set(0, SHIP_Y, SHIP_Z);
    this.thrusterFlames = rig.thrusterFlames;

    this.shieldMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uColor: { value: new THREE.Color(0x38bdf8) }
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormalView;
        varying vec3 vPos;
        void main() {
          vPos = position;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: SHIELD_FRAG
    });
    const shieldBubble = new THREE.Mesh(new THREE.SphereGeometry(1.78, 24, 18), this.shieldMat);
    rig.group.add(shieldBubble);

    group.add(rig.group);
    this.shipRig = rig;
    this.shipGroup = rig.group;

    // 8. Dynamic Twin Ion Contrail Ribbons
    this.contrailRig = createIonContrailRig(rig.group.position);
    group.add(this.contrailRig.group);

    this.scene.add(group);
    this.root = group;
  }

  public setTargetX(x: number): void {
    this.targetX = Math.max(-3.4, Math.min(3.4, x));
  }

  private createEnergyRing(x: number, z: number): SpaceEnergyRing {
    const group = new THREE.Group();
    group.position.set(x, SHIP_Y, z);

    const shaderMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      uniforms: { uTime: { value: Math.random() * 6 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: RING_PLASMA_FRAG
    });
    const torus = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.11, 12, 32), shaderMat);
    group.add(torus);

    const portalMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
      uniforms: { uTime: { value: Math.random() * 6 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: RING_PORTAL_FRAG
    });
    const portal = new THREE.Mesh(new THREE.CircleGeometry(0.72, 24), portalMat);
    group.add(portal);

    // 4 gunmetal angled chevron brackets framing the quantum gate
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.85,
      roughness: 0.28,
      fog: false
    });
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.18), frameMat);
      bracket.position.set(Math.cos(ang) * 0.9, Math.sin(ang) * 0.9, 0);
      bracket.rotation.z = ang + Math.PI / 2;
      group.add(bracket);
    }

    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshBasicMaterial({ color: 0xfde047, fog: false })
    );
    group.add(core);

    return { group, core, shaderMat, portalMat, x, z, collected: false };
  }

  private spawnShockwave(x: number, y: number, z: number, color: number): void {
    if (!this.root) return;
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false
    });
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.08, 8, 28), mat);
    mesh.position.set(x, y, z);
    this.root.add(mesh);
    this.shockwaves.push({ mesh, mat, age: 0, duration: 0.42 });
  }

  private spawnAsteroidRow(): void {
    if (!this.root || !this.asteroidMat) return;
    this.stepCount += 1;
    const geos = getAsteroidGeometries();

    // Guarantee at least one clear 2.0m wide lane
    const safeLaneX = (Math.random() - 0.5) * 5.2;
    const count = this.progress > 0.5 ? 3 : 2;
    const speed = 26 + this.progress * 11;

    for (let i = 0; i < count; i++) {
      let ax = -3.4 + Math.random() * 6.8;
      if (Math.abs(ax - safeLaneX) < 1.95) {
        ax = ax < safeLaneX ? safeLaneX - 2.1 : safeLaneX + 2.1;
        if (Math.abs(ax) > 3.55) continue;
      }
      const radius = 0.76 + Math.random() * 0.4;
      const geo = geos[(this.stepCount + i) % geos.length];
      const mesh = new THREE.Mesh(geo, this.asteroidMat);
      mesh.scale.setScalar(radius);
      const az = -58 - i * 3.5;
      const ay = 0.65 + (Math.random() - 0.5) * 0.28;
      mesh.position.set(ax, ay, az);
      this.root.add(mesh);
      this.asteroids.push({
        mesh,
        x: ax,
        y: ay,
        z: az,
        radius,
        rotSpeedX: (Math.random() - 0.5) * 3.4,
        rotSpeedY: (Math.random() - 0.5) * 3.4,
        speedZ: speed,
        hit: false
      });
    }

    if (this.stepCount % 2 === 0) {
      const ring = this.createEnergyRing(safeLaneX, -58);
      this.root.add(ring.group);
      this.rings.push(ring);
    }
  }

  public update(dt: number, keyDir: number, isAutoplay: boolean): void {
    if (!this.active || !this.root || !this.shipGroup) return;

    if (isAutoplay) {
      let bestX = this.shipX;
      let bestScore = -1e9;
      for (let cx = -3.35; cx <= 3.36; cx += 0.35) {
        let sc = -Math.abs(cx - this.shipX) * 4;
        for (const a of this.asteroids) {
          if (a.z < -26 || a.z > 6.8) continue;
          const distX = Math.abs(cx - a.x);
          if (distX < a.radius + 1.05) {
            const urgency = 1 - Math.max(0, (SHIP_Z - a.z) / 32);
            sc -= 950 * urgency;
          }
        }
        for (const r of this.rings) {
          if (!r.collected && r.z > -28 && r.z < 5.8) {
            sc += Math.max(0, 1 - Math.abs(cx - r.x) / 1.5) * 180;
          }
        }
        if (sc > bestScore) {
          bestScore = sc;
          bestX = cx;
        }
      }
      this.targetX = bestX;
    } else if (keyDir !== 0) {
      this.setTargetX(this.targetX + keyDir * 11.2 * dt);
    }

    const prevX = this.shipX;
    this.shipX += (this.targetX - this.shipX) * Math.min(1, dt * 13);
    const bank = Math.max(-0.55, Math.min(0.55, -((this.shipX - prevX) / Math.max(dt, 0.008)) * 0.036));
    this.shipBank += (bank - this.shipBank) * Math.min(1, dt * 12);
    this.shipGroup.position.x = this.shipX;
    this.shipGroup.position.y = SHIP_Y + Math.sin(this.elapsed * 3.8) * 0.05;
    this.shipGroup.rotation.z = this.shipBank;
    this.shipGroup.rotation.x = Math.sin(this.elapsed * 2.5) * 0.025;

    this.elapsed += dt;
    this.progress = Math.min(1, this.elapsed / this.totalDuration);
    this.sound.updateSpaceEngine(this.progress, Math.max(-1, Math.min(1, this.shipBank / 0.55)));

    this.shipRig?.updateFx?.(this.elapsed, 1 + this.progress * 0.7);
    for (let i = 0; i < this.thrusterFlames.length; i++) {
      this.thrusterFlames[i].scale.y = 0.9 + this.progress * 0.45 + Math.sin(this.elapsed * 28 + i) * 0.22;
    }
    this.contrailRig?.update(dt, this.shipGroup, 24 + this.progress * 10);
    this.backdropRig?.update(dt, this.elapsed, this.progress);

    if (this.planetMesh) {
      const surface = this.planetMesh.userData.surfaceMesh as THREE.Mesh | undefined;
      if (surface) surface.rotation.y += dt * 0.14;
      const cloud = this.planetMesh.userData.cloudMesh as THREE.Mesh | undefined;
      if (cloud) cloud.rotation.y += dt * 0.2;
      const ringMat = this.planetMesh.userData.ringMat as THREE.ShaderMaterial | undefined;
      if (ringMat) ringMat.uniforms.uTime.value = this.elapsed;
      this.planetMesh.scale.setScalar(0.54 + this.progress * 0.96);
    }

    // Hex energy shield pulse on impact (replaces ugly visibility flickering)
    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      if (this.shieldMat) {
        this.shieldMat.uniforms.uTime.value = this.elapsed;
        const flash = this.hitFlashTimer > 0;
        this.shieldMat.uniforms.uColor.value.setHex(flash ? 0xef4444 : 0x38bdf8);
        this.shieldMat.uniforms.uOpacity.value = flash
          ? 0.68
          : (0.26 + Math.sin(this.elapsed * 20) * 0.12) * Math.min(1, this.invulnTimer * 1.6);
      }
    } else if (this.shieldMat) {
      this.shieldMat.uniforms.uOpacity.value = 0;
    }

    for (const pr of this.parallaxRocks) {
      pr.z += pr.speedZ * dt;
      if (pr.z > 18) pr.z = -74;
      pr.mesh.position.z = pr.z;
      pr.mesh.rotation.x += pr.rotSpeedX * dt;
      pr.mesh.rotation.y += pr.rotSpeedY * dt;
    }

    if (this.elapsed < this.totalDuration - 2.2) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = Math.max(0.58, 0.95 - this.progress * 0.3);
        this.spawnAsteroidRow();
      }
    }

    for (let i = this.asteroids.length - 1; i >= 0; i--) {
      const a = this.asteroids[i];
      a.z += a.speedZ * dt;
      a.mesh.position.z = a.z;
      a.mesh.rotation.x += a.rotSpeedX * dt;
      a.mesh.rotation.y += a.rotSpeedY * dt;

      if (!a.whooshed && a.z > SHIP_Z - 1.2 && a.z < SHIP_Z + 1.8 && Math.abs(a.x - this.shipX) < 3.8) {
        a.whooshed = true;
        const pan = Math.max(-0.85, Math.min(0.85, (a.x - this.shipX) / 3.8));
        this.sound.playAsteroidWhoosh(pan);
      }

      if (!a.hit && this.invulnTimer <= 0 && Math.abs(a.z - SHIP_Z) < a.radius + 0.8) {
        if (Math.abs(a.x - this.shipX) < a.radius + 0.65) {
          a.hit = true;
          this.hull = Math.max(0, this.hull - 1);
          this.invulnTimer = 1.15;
          this.hitFlashTimer = 0.24;
          this.vfx.spawnBurst(this.shipX, 0.8, 5.0, 0xef4444, 22);
          this.spawnShockwave(this.shipX, SHIP_Y, SHIP_Z, 0xef4444);
          this.sound.playSpaceShieldHit();
          this.callbacks.onImpact?.();
          this.callbacks.onToast(t('toast_asteroid_hit', { hull: this.hull, max: this.maxHull }));
          if (this.hull <= 0) {
            this.active = false;
            this.sound.stopSpaceEngine();
            this.callbacks.onDefeat(this.scoreEarned);
            return;
          }
        }
      }

      if (a.z > 15) {
        this.root.remove(a.mesh);
        this.asteroids.splice(i, 1);
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.z += 28 * dt;
      r.group.position.z = r.z;
      r.core.rotation.y += dt * 4.2;
      r.core.rotation.x += dt * 2.1;
      r.shaderMat.uniforms.uTime.value = this.elapsed;
      r.portalMat.uniforms.uTime.value = this.elapsed;

      if (!r.collected && Math.abs(r.z - SHIP_Z) < 1.25 && Math.abs(r.x - this.shipX) < 1.35) {
        r.collected = true;
        this.collectedCoins += 8;
        this.scoreEarned += 150;
        this.vfx.spawnBurst(this.shipX, 0.8, 5.0, 0xfacc15, 16);
        this.spawnShockwave(this.shipX, SHIP_Y, SHIP_Z, 0xfacc15);
        this.sound.playSpaceRingBoost();
        this.callbacks.onRingCollect?.();
        this.root.remove(r.group);
        this.disposeObjectResources(r.group);
        this.rings.splice(i, 1);
        continue;
      }
      if (r.z > 15) {
        this.root.remove(r.group);
        this.disposeObjectResources(r.group);
        this.rings.splice(i, 1);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += dt;
      const t = sw.age / sw.duration;
      if (t >= 1) {
        this.root.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        sw.mat.dispose();
        this.shockwaves.splice(i, 1);
      } else {
        sw.mesh.scale.setScalar(1 + t * 3.8);
        sw.mat.opacity = (1 - t) * 0.9;
      }
    }

    if (this.progress >= 1 && this.asteroids.every((a) => a.z > 8)) {
      const clearBonus = 20 + this.collectedCoins;
      this.active = false;
      this.sound.stopSpaceEngine();
      this.sound.playHyperspaceArrival();
      this.callbacks.onVictory(clearBonus, this.scoreEarned + 500);
    }
  }

  private disposeObjectResources(root: THREE.Object3D): void {
    const sharedGeos = new Set<THREE.BufferGeometry>(cachedAsteroidGeos ?? []);
    const seenGeos = new Set<THREE.BufferGeometry>();
    const seenMats = new Set<THREE.Material>();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const g = obj.geometry;
        if (g && !sharedGeos.has(g) && !seenGeos.has(g)) {
          seenGeos.add(g);
          g.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && !seenMats.has(m)) {
            seenMats.add(m);
            m.dispose();
          }
        }
      }
    });
  }

  public stop(): void {
    this.active = false;
    this.sound.stopSpaceEngine();
    this.backdropRig = null;
    this.contrailRig = null;
    this.shipRig = null;
    this.shipGroup = null;
    this.planetMesh = null;
    this.thrusterFlames = [];
    this.shieldMat = null;
    this.asteroids = [];
    this.parallaxRocks = [];
    this.rings = [];
    this.shockwaves = [];
    this.asteroidMat = null;
    this.parallaxMat = null;
    if (this.root) {
      this.disposeObjectResources(this.root);
      this.scene.remove(this.root);
      this.root = null;
    }
  }
}
