import * as THREE from 'three';
import { instantiateAnimatedRig, type AnimatedRig, type LoadedAssets } from './assets';
import { type PlanetDef, type PlanetId } from './campaign';
import { createContactShadow } from './meshes';
import { SoundController } from './audio';
import { type HapticKind } from './haptics';
import { t, tPlace } from './i18n';
import {
  getBiomeFloorTextures,
  getBunkerConcreteTextures,
  getSciFiArmorTextures,
  getTechFrameTextures
} from './textures';
import {
  getEffectiveFireRateMult,
  getSkinDamageMult,
  TD_BUILD_CONFIGS,
  type MetaUpgrades,
  type TdBuildKind
} from './types';
import { VfxManager } from './vfx';

interface PadDef {
  id: number;
  slotType: 'turret' | 'barricade';
  roadIndex?: number; // undefined = blocks all converging roads
  x: number;
  z: number;
  rotY: number;
}

interface EntranceLayout {
  name: string;
  roads: Array<Array<[number, number]>>;
  pads: PadDef[];
}

const CITY_ENTRANCES: EntranceLayout[] = [
  // 0: Puerta Norte — classic horizontal 90° serpentine switchbacks
  {
    name: 'Puerta Norte',
    roads: [
      [
        [5.0, -21.5],
        [5.0, -7.8],
        [-5.0, -7.8],
        [-5.0, -3.2],
        [4.6, -3.2],
        [4.6, 1.4],
        [-4.6, 1.4],
        [-4.6, 5.4],
        [0.0, 5.4],
        [0.0, 8.2]
      ]
    ],
    pads: [
      { id: 0, slotType: 'turret', x: -2.5, z: -5.5, rotY: 0 },
      { id: 1, slotType: 'turret', x: 0.4, z: -5.5, rotY: 0 },
      { id: 2, slotType: 'turret', x: 3.1, z: -5.5, rotY: 0 },
      { id: 3, slotType: 'turret', x: -2.2, z: -0.9, rotY: 0 },
      { id: 4, slotType: 'turret', x: 0.3, z: -0.9, rotY: 0 },
      { id: 5, slotType: 'turret', x: 2.6, z: -0.9, rotY: 0 },
      { id: 6, slotType: 'turret', x: -2.3, z: 3.4, rotY: 0 },
      { id: 7, slotType: 'turret', x: 2.3, z: 3.4, rotY: 0 },
      { id: 8, slotType: 'barricade', roadIndex: 0, x: -0.5, z: -7.8, rotY: Math.PI / 2 },
      { id: 9, slotType: 'barricade', roadIndex: 0, x: 0.0, z: -3.2, rotY: Math.PI / 2 },
      { id: 10, slotType: 'barricade', roadIndex: 0, x: -0.5, z: 1.4, rotY: Math.PI / 2 },
      { id: 11, slotType: 'barricade', x: 0.0, z: 6.8, rotY: 0 }
    ]
  },
  // 1: Puerta Este — non-crossing outer-to-inner fortified spiral
  {
    name: 'Puerta Este',
    roads: [
      [
        [-5.4, -21.5],
        [-5.4, -9.0],
        [5.4, -9.0],
        [5.4, 3.4],
        [1.8, 3.4],
        [1.8, -4.8],
        [-1.8, -4.8],
        [-1.8, 1.4],
        [-5.4, 1.4],
        [-5.4, 5.8],
        [0.0, 5.8],
        [0.0, 8.2]
      ]
    ],
    pads: [
      { id: 0, slotType: 'turret', x: -2.6, z: -6.9, rotY: 0 },
      { id: 1, slotType: 'turret', x: 0.4, z: -6.9, rotY: 0 },
      { id: 2, slotType: 'turret', x: 3.4, z: -6.9, rotY: 0 },
      { id: 3, slotType: 'turret', x: 3.6, z: -2.0, rotY: 0 },
      { id: 4, slotType: 'turret', x: 3.6, z: 1.1, rotY: 0 },
      { id: 5, slotType: 'turret', x: 0.0, z: -1.7, rotY: 0 },
      { id: 6, slotType: 'turret', x: 0.0, z: 1.7, rotY: 0 },
      { id: 7, slotType: 'turret', x: -3.6, z: 3.6, rotY: 0 },
      { id: 8, slotType: 'barricade', roadIndex: 0, x: 0.0, z: -9.0, rotY: Math.PI / 2 },
      { id: 9, slotType: 'barricade', roadIndex: 0, x: 5.4, z: -2.8, rotY: 0 },
      { id: 10, slotType: 'barricade', roadIndex: 0, x: 1.8, z: -0.7, rotY: 0 },
      { id: 11, slotType: 'barricade', roadIndex: 0, x: 0.0, z: 7.0, rotY: 0 }
    ]
  },
  // 2: Puerta Oeste — dual converging S-roads around a central crossfire spine
  {
    name: 'Puerta Oeste',
    roads: [
      [
        [-5.0, -21.5],
        [-5.0, -6.4],
        [-2.0, -6.4],
        [-2.0, -1.6],
        [-5.0, -1.6],
        [-5.0, 4.0],
        [0.0, 4.0],
        [0.0, 8.2]
      ],
      [
        [5.0, -21.5],
        [5.0, -6.4],
        [2.0, -6.4],
        [2.0, -1.6],
        [5.0, -1.6],
        [5.0, 4.0],
        [0.0, 4.0],
        [0.0, 8.2]
      ]
    ],
    pads: [
      { id: 0, slotType: 'turret', x: 0.0, z: -8.8, rotY: 0 },
      { id: 1, slotType: 'turret', x: 0.0, z: -4.0, rotY: 0 },
      { id: 2, slotType: 'turret', x: 0.0, z: 0.9, rotY: 0 },
      { id: 3, slotType: 'turret', x: -3.4, z: -9.0, rotY: 0 },
      { id: 4, slotType: 'turret', x: 3.4, z: -9.0, rotY: 0 },
      { id: 5, slotType: 'turret', x: -3.4, z: 1.2, rotY: 0 },
      { id: 6, slotType: 'turret', x: 3.4, z: 1.2, rotY: 0 },
      { id: 7, slotType: 'turret', x: -3.2, z: 6.2, rotY: 0 },
      { id: 8, slotType: 'turret', x: 3.2, z: 6.2, rotY: 0 },
      { id: 9, slotType: 'barricade', roadIndex: 0, x: -2.0, z: -4.0, rotY: 0 },
      { id: 10, slotType: 'barricade', roadIndex: 1, x: 2.0, z: -4.0, rotY: 0 },
      { id: 11, slotType: 'barricade', roadIndex: 0, x: -5.0, z: 1.2, rotY: 0 },
      { id: 12, slotType: 'barricade', x: 0.0, z: 6.3, rotY: 0 }
    ]
  },
  // 3: Puerta Sur — vertical-tooth switchback labyrinth (Bloons-style classic TD)
  {
    name: 'Puerta Sur',
    roads: [
      [
        [5.2, -21.5],
        [5.2, -6.6],
        [1.9, -6.6],
        [1.9, -9.8],
        [-5.2, -9.8],
        [-5.2, 4.8],
        [-1.8, 4.8],
        [-1.8, -4.0],
        [1.6, -4.0],
        [1.6, 5.0],
        [0.0, 5.0],
        [0.0, 8.2]
      ]
    ],
    pads: [
      { id: 0, slotType: 'turret', x: -3.5, z: -6.6, rotY: 0 },
      { id: 1, slotType: 'turret', x: -3.5, z: -1.8, rotY: 0 },
      { id: 2, slotType: 'turret', x: -3.5, z: 2.4, rotY: 0 },
      { id: 3, slotType: 'turret', x: -0.1, z: -6.8, rotY: 0 },
      { id: 4, slotType: 'turret', x: -0.1, z: -1.0, rotY: 0 },
      { id: 5, slotType: 'turret', x: -0.1, z: 2.3, rotY: 0 },
      { id: 6, slotType: 'turret', x: 3.6, z: -3.2, rotY: 0 },
      { id: 7, slotType: 'turret', x: 3.6, z: 1.8, rotY: 0 },
      { id: 8, slotType: 'turret', x: 3.6, z: 5.4, rotY: 0 },
      { id: 9, slotType: 'barricade', roadIndex: 0, x: -1.6, z: -9.8, rotY: Math.PI / 2 },
      { id: 10, slotType: 'barricade', roadIndex: 0, x: -5.2, z: -2.4, rotY: 0 },
      { id: 11, slotType: 'barricade', roadIndex: 0, x: -1.8, z: 0.4, rotY: 0 },
      { id: 12, slotType: 'barricade', x: 0.0, z: 6.8, rotY: 0 }
    ]
  }
];

interface BuiltStructure {
  kind: TdBuildKind;
  level: number;
  investedScrap: number;
  hp: number;
  maxHp: number;
  cooldown: number;
  root: THREE.Group;
  head?: THREE.Group;
  shieldMesh?: THREE.Mesh;
  hpFill?: THREE.Mesh;
}

interface PadSlotState {
  def: PadDef;
  hitMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  built: BuiltStructure | null;
}

interface TdEnemy {
  id: number;
  kind: 'droid' | 'mech';
  roadIndex: number;
  waypointIdx: number;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  attackTimer: number;
  slowTimer: number;
  hitFlash: number;
  rig: AnimatedRig;
}

interface TdProjectile {
  group: THREE.Group;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  isMortar: boolean;
  isCryo: boolean;
  splashRadius: number;
  damage: number;
  color: number;
  life: number;
}

interface WaveQueueItem {
  delay: number;
  kind: 'droid' | 'mech';
  roadIndex: number;
}

const TD_ROAD_WORLD_W = 18;
const TD_ROAD_WORLD_H = 58;
const TD_ROAD_CENTER_Z = -18.0;

const tdEntranceTexCache = new Map<string, THREE.CanvasTexture>();
let tdBarricadeFrameTex: THREE.CanvasTexture | null = null;

function getTdBarricadeFrameTexture(): THREE.CanvasTexture {
  if (tdBarricadeFrameTex) return tdBarricadeFrameTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);

  // Faint translucent tint inside so yellow road dashes remain crisp beneath
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.roundRect(12, 12, 232, 104, 16);
  ctx.fill();

  // Crisp hollow rectangular slot frame (white so ringMat tint reads clearly)
  ctx.strokeStyle = 'rgba(255, 255, 255, 1.0)';
  ctx.lineWidth = 15;
  ctx.beginPath();
  ctx.roundRect(12, 12, 232, 104, 16);
  ctx.stroke();

  // Crisp inner corner L-ticks near corners without blocking center dashes
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.beginPath();
  ctx.moveTo(28, 42);
  ctx.lineTo(28, 26);
  ctx.lineTo(48, 26);
  ctx.moveTo(208, 26);
  ctx.lineTo(228, 26);
  ctx.lineTo(228, 42);
  ctx.moveTo(28, 86);
  ctx.lineTo(28, 102);
  ctx.lineTo(48, 102);
  ctx.moveTo(208, 102);
  ctx.lineTo(228, 102);
  ctx.lineTo(228, 86);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  tdBarricadeFrameTex = tex;
  return tex;
}

function getTdEntranceRoadTexture(
  planetId: PlanetId,
  entranceIdx: number,
  layout: EntranceLayout
): THREE.CanvasTexture {
  const key = `${planetId}_${entranceIdx}`;
  const existing = tdEntranceTexCache.get(key);
  if (existing) return existing;

  const asphaltHex =
    planetId === 'kryos'
      ? '#334155'
      : planetId === 'pyros'
        ? '#292524'
        : planetId === 'nexo'
          ? '#1e1b4b'
          : '#3f4451';
  const curbHex =
    planetId === 'kryos'
      ? '#bae6fd'
      : planetId === 'pyros'
        ? '#fdba74'
        : planetId === 'nexo'
          ? '#c4b5fd'
          : '#d6d3d1';
  const dashHex =
    planetId === 'kryos'
      ? '#38bdf8'
      : planetId === 'pyros'
        ? '#fb923c'
        : planetId === 'nexo'
          ? '#e879f9'
          : '#facc15';

  // Uniform 40 px/m across 18m x 58m (z in [-47, +11]) so roads run seamlessly from the horizon
  const ppm = 40;
  const W = TD_ROAD_WORLD_W * ppm;
  const H = TD_ROAD_WORLD_H * ppm;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  const toPxX = (wx: number) => (wx + TD_ROAD_WORLD_W / 2) * ppm;
  const toPxY = (wz: number) => (wz - (TD_ROAD_CENTER_Z - TD_ROAD_WORLD_H / 2)) * ppm;

  const traceRoads = () => {
    for (const pts of layout.roads) {
      if (pts.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(toPxX(pts[0][0]), toPxY(-47));
      ctx.lineTo(toPxX(pts[0][0]), toPxY(pts[0][1]));
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(toPxX(pts[i][0]), toPxY(pts[i][1]));
      }
      ctx.stroke();
    }
  };

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const roadPx = 1.62 * ppm;

  // 1. Soft terrain drop shadow around the entire continuous road network
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = roadPx + 20;
  traceRoads();
  ctx.restore();

  // 2. Seamless rounded outer curb (merges T-junctions & corners cleanly without triangles)
  ctx.strokeStyle = curbHex;
  ctx.lineWidth = roadPx + 18;
  traceRoads();

  // Subtle top curb highlight bevel
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = roadPx + 11;
  traceRoads();

  // 3. Inner curb shadow bevel
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.lineWidth = roadPx + 4;
  traceRoads();

  // 4. Seamless continuous asphalt surface
  ctx.strokeStyle = asphaltHex;
  ctx.lineWidth = roadPx;
  traceRoads();

  // Subtle asphalt micro-speckle grit clipped strictly to painted road surface
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  let seed = (entranceIdx + 1) * 9137 + planetId.charCodeAt(0) * 131;
  const rand = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 4200; i++) {
    const sx = rand() * W;
    const sy = rand() * H;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(sx, sy, 2.2, 2.2);
  }
  ctx.restore();

  // 5. Continuous rounded center dashes
  ctx.save();
  ctx.strokeStyle = dashHex;
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.setLineDash([16, 15]);
  traceRoads();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  tdEntranceTexCache.set(key, tex);
  return tex;
}

interface CityGateVisual {
  group: THREE.Group;
  crownPivot: THREE.Group;
  flash: () => void;
  update: (dt: number) => void;
}

function createCityGateVisual(planetId: PlanetId, accentHex: number): CityGateVisual {
  const group = new THREE.Group();
  const wallHex =
    planetId === 'kryos'
      ? 0x334155
      : planetId === 'pyros'
        ? 0x292524
        : planetId === 'nexo'
          ? 0x1e1b4b
          : 0x3f4756;
  const trimHex =
    planetId === 'kryos'
      ? 0x7dd3fc
      : planetId === 'pyros'
        ? 0xf97316
        : planetId === 'nexo'
          ? 0xc084fc
          : 0xfacc15;

  const concreteTex = getBunkerConcreteTextures();
  const frameTex = getTechFrameTextures();
  const armorTex = getSciFiArmorTextures();

  const wallMat = new THREE.MeshStandardMaterial({
    color: wallHex,
    map: concreteTex.map,
    bumpMap: concreteTex.bumpMap,
    bumpScale: 0.08,
    roughnessMap: concreteTex.roughnessMap,
    metalness: 0.45,
    roughness: 0.68
  });
  const doorMat = new THREE.MeshStandardMaterial({
    color: 0x1b2436,
    map: frameTex.map,
    bumpMap: frameTex.bumpMap,
    bumpScale: 0.06,
    roughnessMap: frameTex.roughnessMap,
    emissive: accentHex,
    emissiveIntensity: 0.42,
    metalness: 0.82,
    roughness: 0.3
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimHex,
    bumpMap: armorTex.bumpMap,
    bumpScale: 0.03,
    emissive: trimHex,
    emissiveIntensity: 0.35,
    metalness: 0.72,
    roughness: 0.28
  });

  // Flanking city perimeter walls
  const wallL = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.2, 1.3), wallMat);
  wallL.position.set(-4.6, 1.1, 0);
  wallL.castShadow = true;
  wallL.receiveShadow = true;
  const wallR = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.2, 1.3), wallMat);
  wallR.position.set(4.6, 1.1, 0);
  wallR.castShadow = true;
  wallR.receiveShadow = true;

  // Battlements on walls
  for (const x of [-6.8, -5.6, -4.4, -3.2, 3.2, 4.4, 5.6, 6.8]) {
    const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.5, 0.65), wallMat);
    merlon.position.set(x, 2.45, -0.2);
    group.add(merlon);
  }

  // Twin armored gatehouse towers flanking the 2.2m archway
  const visorMat = new THREE.MeshBasicMaterial({ color: trimHex });
  for (const sx of [-1.85, 1.85]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.5, 1.8), wallMat);
    tower.position.set(sx, 1.75, 0);
    tower.castShadow = true;
    const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.5, 2.25), wallMat);
    buttress.position.set(sx + Math.sign(sx) * 0.56, 1.25, 0.08);
    buttress.castShadow = true;
    // Sloped upper armor cowl + glowing vertical visor slit
    const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 1.08, 0.72, 4), wallMat);
    cowl.rotation.y = Math.PI / 4;
    cowl.position.set(sx, 3.82, 0);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.45, 0.14), visorMat);
    visor.position.set(sx, 2.05, 0.92);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.28, 1.98), trimMat);
    cap.position.set(sx, 3.52, 0);
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), visorMat);
    beacon.position.set(sx, 4.38, 0);
    group.add(tower, buttress, cowl, visor, cap, beacon);
  }

  // Gate overhead lintel bridge & armored blast doors + translucent energy barrier
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.85, 1.65), wallMat);
  lintel.position.set(0, 3.05, 0);
  const doorL = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.45, 0.42), doorMat);
  doorL.position.set(-0.58, 1.24, 0.05);
  const doorR = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.45, 0.42), doorMat);
  doorR.position.set(0.58, 1.24, 0.05);
  const shieldBarrier = new THREE.Mesh(
    new THREE.PlaneGeometry(2.38, 2.48),
    new THREE.MeshBasicMaterial({
      color: trimHex,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  );
  shieldBarrier.position.set(0, 1.26, 0.3);
  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 0.48), visorMat);
  seam.position.set(0, 1.24, 0.06);

  // Rotating sculpted 3D dual-ring Golden Crown with glowing core crystal over the City Gate
  const crownPivot = new THREE.Group();
  crownPivot.position.set(0, 4.52, 0);
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.58,
    metalness: 0.9,
    roughness: 0.16
  });
  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.11, 8, 18), goldMat);
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = -0.14;
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.96, 0.78, 0.34, 8, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.58,
      metalness: 0.9,
      roughness: 0.16,
      side: THREE.DoubleSide
    })
  );
  const topRing = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.075, 8, 18), goldMat);
  topRing.rotation.x = Math.PI / 2;
  topRing.position.y = 0.18;
  const coreCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 0),
    new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 1.25,
      metalness: 0.3,
      roughness: 0.1
    })
  );
  coreCrystal.position.y = 0.24;
  crownPivot.add(baseRing, band, topRing, coreCrystal);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.62, 4), goldMat);
    spike.position.set(Math.cos(a) * 0.84, 0.48, Math.sin(a) * 0.84);
    crownPivot.add(spike);
  }

  group.add(wallL, wallR, lintel, doorL, doorR, shieldBarrier, seam, crownPivot);

  let flashTimer = 0;
  let clock = 0;
  return {
    group,
    crownPivot,
    flash() {
      flashTimer = 0.2;
      doorMat.emissive.setHex(0xef4444);
      doorMat.emissiveIntensity = 1.2;
    },
    update(dt: number) {
      clock += dt;
      crownPivot.rotation.y += dt * 1.45;
      crownPivot.position.y = 4.52 + Math.sin(clock * 2.6) * 0.16;
      if (flashTimer > 0) {
        flashTimer -= dt;
        if (flashTimer <= 0) {
          doorMat.emissive.setHex(accentHex);
          doorMat.emissiveIntensity = 0.38;
        }
      }
    }
  };
}

interface AnimatedDecorItem {
  obj: THREE.Object3D;
  mode: 'spin' | 'pulse';
  phase: number;
  baseY: number;
}

function distPointToSegment(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

function createBiomeDecorPrng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildTdBiomeDecorations(
  planetId: PlanetId,
  planetOrder: number,
  entranceIdx: number,
  layout: EntranceLayout
): { group: THREE.Group; animated: AnimatedDecorItem[] } {
  const group = new THREE.Group();
  const animated: AnimatedDecorItem[] = [];
  const rand = createBiomeDecorPrng(planetOrder * 137 + entranceIdx * 43 + 19);

  // Build shuffled candidate grid safely inside visible bounds [-7.1..7.1] x [-10.8..6.4]
  const candidates: Array<[number, number]> = [];
  for (let gx = -6.8; gx <= 6.81; gx += 0.85) {
    for (let gz = -10.6; gz <= 6.21; gz += 0.85) {
      candidates.push([
        gx + (rand() - 0.5) * 0.42,
        gz + (rand() - 0.5) * 0.42
      ]);
    }
  }
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = candidates[i];
    candidates[i] = candidates[j];
    candidates[j] = tmp;
  }

  const portals = layout.roads.map((pts) => pts[0]);

  const minRoadDist = (x: number, z: number): number => {
    let minD = Infinity;
    for (const pts of layout.roads) {
      for (let i = 0; i < pts.length - 1; i++) {
        const d = distPointToSegment(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
        if (d < minD) minD = d;
      }
    }
    return minD;
  };

  const minPadDist = (x: number, z: number): number => {
    let minD = Infinity;
    for (const p of layout.pads) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < minD) minD = d;
    }
    return minD;
  };

  const minPortalDist = (x: number, z: number): number => {
    let minD = Infinity;
    for (const [sx, sz] of portals) {
      const d = Math.hypot(x - sx, z - sz);
      if (d < minD) minD = d;
    }
    return minD;
  };

  const heroPositions: Array<[number, number]> = [];
  const groundPositions: Array<[number, number]> = [];

  for (const [cx, cz] of candidates) {
    if (heroPositions.length >= 13) break;
    if (Math.abs(cx) > 7.15 || cz < -10.8 || cz > 6.35) continue;
    if (minRoadDist(cx, cz) < 1.75) continue;
    if (minPadDist(cx, cz) < 1.96) continue;
    if (minPortalDist(cx, cz) < 2.25) continue;
    if (heroPositions.some(([hx, hz]) => Math.hypot(cx - hx, cz - hz) < 2.2)) continue;
    heroPositions.push([cx, cz]);
  }

  for (const [cx, cz] of candidates) {
    if (groundPositions.length >= 9) break;
    if (Math.abs(cx) > 7.25 || cz < -11.0 || cz > 6.45) continue;
    if (minRoadDist(cx, cz) < 1.48) continue;
    if (minPadDist(cx, cz) < 1.62) continue;
    if (minPortalDist(cx, cz) < 1.9) continue;
    if (
      heroPositions.some(([hx, hz]) => Math.hypot(cx - hx, cz - hz) < 1.45) ||
      groundPositions.some(([gx, gz]) => Math.hypot(cx - gx, cz - gz) < 1.6)
    ) {
      continue;
    }
    groundPositions.push([cx, cz]);
  }

  if (planetId === 'valkar') {
    const mesaMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.9, flatShading: true });
    const mesaDarkMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.92, flatShading: true });
    const shrubMat = new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.88, flatShading: true });
    const cactusMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.72 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.4 });
    const crateMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.55, metalness: 0.2 });
    const dishMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.8, roughness: 0.25 });
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const patchMat = new THREE.MeshBasicMaterial({
      color: 0xa16207,
      transparent: true,
      opacity: 0.36,
      depthWrite: false
    });

    const rockGeo = new THREE.DodecahedronGeometry(0.5, 0);
    heroPositions.forEach(([x, z], idx) => {
      const prop = new THREE.Group();
      const variant = idx % 3;
      if (variant === 0) {
        // Sandstone mesa boulder cluster + scrub bush
        const b1 = new THREE.Mesh(rockGeo, mesaMat);
        b1.scale.set(1.15, 0.72, 1.05);
        b1.position.y = 0.3;
        b1.rotation.set(rand() * 0.4, rand() * Math.PI, rand() * 0.4);
        b1.castShadow = true;
        b1.receiveShadow = true;
        const b2 = new THREE.Mesh(rockGeo, mesaDarkMat);
        b2.scale.set(0.68, 0.55, 0.72);
        b2.position.set(0.42, 0.22, 0.22);
        b2.castShadow = true;
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), shrubMat);
        bush.position.set(-0.4, 0.16, 0.32);
        prop.add(b1, b2, bush);
      } else if (variant === 1) {
        // Stylized desert saguaro cactus + low boulder
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 1.25, 8), cactusMat);
        trunk.position.y = 0.62;
        trunk.castShadow = true;
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), cactusMat);
        cap.position.y = 1.25;
        const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.48, 7), cactusMat);
        armL.position.set(-0.24, 0.78, 0);
        armL.rotation.z = Math.PI / 3;
        const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.42, 7), cactusMat);
        armR.position.set(0.22, 0.65, 0.08);
        armR.rotation.z = -Math.PI / 3;
        const rock = new THREE.Mesh(rockGeo, mesaDarkMat);
        rock.scale.set(0.65, 0.45, 0.6);
        rock.position.set(0.32, 0.18, -0.24);
        rock.castShadow = true;
        prop.add(trunk, cap, armL, armR, rock);
      } else {
        // Outpost crates & mini desert radar beacon
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.44, 0.66), crateMat);
        crate.position.set(-0.18, 0.22, 0.1);
        crate.rotation.y = 0.35;
        crate.castShadow = true;
        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.65, 8), metalMat);
        plinth.position.set(0.28, 0.32, -0.14);
        plinth.castShadow = true;
        const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.08, 0.18, 10), dishMat);
        dish.position.set(0.28, 0.8, -0.14);
        dish.rotation.x = Math.PI / 4;
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), beaconMat);
        beacon.position.set(0.28, 1.04, -0.14);
        animated.push({ obj: beacon, mode: 'pulse', phase: idx * 0.9, baseY: 1.04 });
        prop.add(crate, plinth, dish, beacon);
      }
      prop.position.set(x, 0, z);
      prop.rotation.y = rand() * Math.PI * 2;
      group.add(prop);
    });

    groundPositions.forEach(([x, z]) => {
      const patch = new THREE.Mesh(new THREE.CircleGeometry(0.45 + rand() * 0.28, 8), patchMat);
      patch.rotation.x = -Math.PI / 2;
      patch.position.set(x, 0.015, z);
      patch.renderOrder = 0;
      const pebble = new THREE.Mesh(rockGeo, rand() > 0.5 ? mesaMat : shrubMat);
      pebble.scale.set(0.38, 0.24, 0.34);
      pebble.position.set(x + 0.12, 0.1, z - 0.08);
      group.add(patch, pebble);
    });
  } else if (planetId === 'kryos') {
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0369a1,
      emissiveIntensity: 0.75,
      roughness: 0.18,
      metalness: 0.25,
      flatShading: true
    });
    const crystalBrightMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.95,
      roughness: 0.14,
      metalness: 0.3,
      flatShading: true
    });
    const darkStoneMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82, flatShading: true });
    const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.72, flatShading: true });
    const poolMat = new THREE.MeshBasicMaterial({
      color: 0x0284c7,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    const poolRimMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.55,
      depthWrite: false
    });

    const spireGeo = new THREE.ConeGeometry(0.28, 1.35, 5);
    const rockGeo = new THREE.DodecahedronGeometry(0.48, 0);
    heroPositions.forEach(([x, z], idx) => {
      const prop = new THREE.Group();
      const variant = idx % 3;
      if (variant === 0) {
        // Faceted ice crystal spire cluster anchored in frosted rock
        const rock = new THREE.Mesh(rockGeo, darkStoneMat);
        rock.scale.set(1.15, 0.55, 1.05);
        rock.position.y = 0.22;
        rock.receiveShadow = true;
        const c1 = new THREE.Mesh(spireGeo, crystalMat);
        c1.position.set(0, 0.72, 0);
        c1.rotation.z = 0.12;
        c1.castShadow = true;
        const c2 = new THREE.Mesh(spireGeo, crystalBrightMat);
        c2.scale.set(0.75, 0.68, 0.75);
        c2.position.set(-0.34, 0.52, 0.18);
        c2.rotation.z = 0.35;
        const c3 = new THREE.Mesh(spireGeo, crystalMat);
        c3.scale.set(0.65, 0.56, 0.65);
        c3.position.set(0.32, 0.45, -0.15);
        c3.rotation.z = -0.32;
        prop.add(rock, c1, c2, c3);
      } else if (variant === 1) {
        // Snow-capped glacier crag with protruding frost shard
        const rock = new THREE.Mesh(rockGeo, darkStoneMat);
        rock.scale.set(1.2, 0.85, 1.05);
        rock.position.y = 0.34;
        rock.castShadow = true;
        const cap = new THREE.Mesh(rockGeo, snowCapMat);
        cap.scale.set(0.92, 0.42, 0.85);
        cap.position.set(0, 0.62, 0);
        const shard = new THREE.Mesh(spireGeo, crystalBrightMat);
        shard.scale.set(0.65, 0.65, 0.65);
        shard.position.set(0.34, 0.46, 0.24);
        shard.rotation.z = -0.4;
        prop.add(rock, cap, shard);
      } else {
        // Cryo relay plinth + hovering spinning crystal octahedron
        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.54, 0.45, 6), darkStoneMat);
        plinth.position.y = 0.22;
        plinth.castShadow = true;
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.1, 6), snowCapMat);
        collar.position.y = 0.48;
        const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), crystalBrightMat);
        prism.position.y = 1.05;
        animated.push({ obj: prism, mode: 'spin', phase: idx * 1.1, baseY: 1.05 });
        prop.add(plinth, collar, prism);
      }
      prop.position.set(x, 0, z);
      prop.rotation.y = rand() * Math.PI * 2;
      group.add(prop);
    });

    groundPositions.forEach(([x, z]) => {
      const r = 0.42 + rand() * 0.24;
      const pool = new THREE.Mesh(new THREE.CircleGeometry(r, 12), poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(x, 0.015, z);
      pool.renderOrder = 0;
      const rim = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.12, 12), poolRimMat);
      rim.rotation.x = -Math.PI / 2;
      rim.position.set(x, 0.026, z);
      rim.renderOrder = 0;
      group.add(pool, rim);
    });
  } else if (planetId === 'pyros') {
    const basaltMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.9, metalness: 0.15, flatShading: true });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x44403c, roughness: 0.85, flatShading: true });
    const stackMetalMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.72, roughness: 0.38 });
    const magmaMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.45,
      roughness: 0.2
    });
    const hotCoreMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    const emberPatchMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.58,
      depthWrite: false
    });

    const emberCrystalMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.25,
      roughness: 0.2,
      flatShading: true
    });

    const cragGeo = new THREE.ConeGeometry(0.45, 1.45, 6);
    const rockGeo = new THREE.DodecahedronGeometry(0.32, 0);
    heroPositions.forEach(([x, z], idx) => {
      const prop = new THREE.Group();
      const variant = idx % 3;
      if (variant === 0) {
        // Grounded obsidian spire cluster with nestled molten crystal shard (no floating ring)
        const crag = new THREE.Mesh(cragGeo, basaltMat);
        crag.position.y = 0.72;
        crag.rotation.z = (rand() - 0.5) * 0.22;
        crag.castShadow = true;
        const sideCrag = new THREE.Mesh(cragGeo, rimMat);
        sideCrag.scale.set(0.68, 0.62, 0.68);
        sideCrag.position.set(0.34, 0.42, 0.18);
        sideCrag.rotation.z = -0.35;
        const boulder = new THREE.Mesh(rockGeo, rimMat);
        boulder.scale.set(1.25, 0.65, 1.15);
        boulder.position.set(-0.28, 0.18, 0.2);
        const ember = new THREE.Mesh(cragGeo, emberCrystalMat);
        ember.scale.set(0.36, 0.48, 0.36);
        ember.position.set(-0.18, 0.28, -0.24);
        ember.rotation.z = 0.28;
        prop.add(crag, sideCrag, boulder, ember);
      } else if (variant === 1) {
        // Volcanic lava vent crater with clear vertical separation (zero flicker)
        const crater = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.16, 6, 12), basaltMat);
        crater.rotation.x = Math.PI / 2;
        crater.position.y = 0.14;
        const pool = new THREE.Mesh(new THREE.CircleGeometry(0.46, 12), magmaMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.y = 0.08;
        pool.renderOrder = 0;
        const core = new THREE.Mesh(new THREE.CircleGeometry(0.24, 10), hotCoreMat);
        core.rotation.x = -Math.PI / 2;
        core.position.y = 0.11;
        core.renderOrder = 1;
        animated.push({ obj: core, mode: 'pulse', phase: idx * 1.3, baseY: 0.11 });
        prop.add(crater, pool, core);
      } else {
        // Thermal foundry exhaust stack with glowing magma collar
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.36, 0.84), rimMat);
        base.position.y = 0.18;
        base.castShadow = true;
        const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.95, 8), stackMetalMat);
        chimney.position.y = 0.8;
        chimney.castShadow = true;
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 8), magmaMat);
        collar.position.y = 1.2;
        const capGlow = new THREE.Mesh(new THREE.CircleGeometry(0.2, 8), hotCoreMat);
        capGlow.rotation.x = -Math.PI / 2;
        capGlow.position.y = 1.31;
        prop.add(base, chimney, collar, capGlow);
      }
      prop.position.set(x, 0, z);
      prop.rotation.y = rand() * Math.PI * 2;
      group.add(prop);
    });

    groundPositions.forEach(([x, z], idx) => {
      // Faceted volcanic rock cluster (replaces flat orange Pac-Man discs)
      const cluster = new THREE.Group();
      const s1 = new THREE.Mesh(rockGeo, basaltMat);
      s1.scale.set(1.05, 0.45, 0.92);
      s1.position.set(0, 0.11, 0);
      s1.rotation.set(rand() * 0.3, rand() * Math.PI, rand() * 0.3);
      const s2 = new THREE.Mesh(rockGeo, rimMat);
      s2.scale.set(0.66, 0.38, 0.62);
      s2.position.set(0.28, 0.08, 0.16);
      s2.rotation.set(rand() * 0.3, rand() * Math.PI, 0);
      cluster.add(s1, s2);
      if (idx % 3 === 0) {
        const shard = new THREE.Mesh(rockGeo, emberPatchMat);
        shard.scale.set(0.34, 0.28, 0.34);
        shard.position.set(-0.22, 0.06, -0.14);
        cluster.add(shard);
      }
      cluster.position.set(x, 0, z);
      group.add(cluster);
    });
  } else {
    // Nexo Zero — Cybernetic monoliths, conduit pylons, holo nodes & neon floor rings
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.28 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.82, roughness: 0.22 });
    const cyanMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const violetMat = new THREE.MeshBasicMaterial({ color: 0xc084fc });
    const padRingMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.62,
      depthWrite: false
    });

    heroPositions.forEach(([x, z], idx) => {
      const prop = new THREE.Group();
      const variant = idx % 3;
      if (variant === 0) {
        // Holographic data monolith with cyan/violet trim + spinning prism
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.1, 0.68), darkMat);
        body.position.y = 0.55;
        body.castShadow = true;
        const ring1 = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.1, 0.78), cyanMat);
        ring1.position.y = 0.42;
        const ring2 = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.1, 0.78), violetMat);
        ring2.position.y = 0.92;
        const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), cyanMat);
        prism.position.y = 1.45;
        animated.push({ obj: prism, mode: 'spin', phase: idx * 0.85, baseY: 1.45 });
        prop.add(body, ring1, ring2, prism);
      } else if (variant === 1) {
        // Cyber energy conduit node with glowing vertical fins
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.34, 6), frameMat);
        base.position.y = 0.17;
        base.castShadow = true;
        const core = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.95, 6), darkMat);
        core.position.y = 0.65;
        const fin1 = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.7, 0.1), cyanMat);
        fin1.position.y = 0.72;
        const fin2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.7, 0.74), violetMat);
        fin2.position.y = 0.72;
        prop.add(base, core, fin1, fin2);
      } else {
        // Orbital server crate array with neon status bars
        const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.48, 0.58), frameMat);
        c1.position.y = 0.24;
        c1.castShadow = true;
        const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.62), cyanMat);
        bar1.position.y = 0.36;
        const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.36, 0.44), darkMat);
        c2.position.set(0.12, 0.64, 0);
        const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.48), violetMat);
        bar2.position.set(0.12, 0.7, 0);
        prop.add(c1, bar1, c2, bar2);
      }
      prop.position.set(x, 0, z);
      prop.rotation.y = rand() * Math.PI * 2;
      group.add(prop);
    });

    groundPositions.forEach(([x, z], idx) => {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.34, 0.48, 6),
        idx % 2 === 0 ? padRingMat : violetMat
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, 0.015, z);
      ring.renderOrder = 0;
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.14, 6), idx % 2 === 0 ? violetMat : cyanMat);
      dot.rotation.x = -Math.PI / 2;
      dot.position.set(x, 0.026, z);
      dot.renderOrder = 0;
      group.add(ring, dot);
    });
  }

  return { group, animated };
}

export interface TdCallbacks {
  onVictory: (bonusCoins: number, scoreEarned: number) => void;
  onDefeat: (scoreEarned: number) => void;
  onToast: (msg: string) => void;
  onHudDirty: () => void;
  onIntroDrum?: () => void;
  onHaptic?: (kind: HapticKind) => void;
}

export class CapitalTowerDefenseController {
  private readonly scene: THREE.Scene;
  private readonly vfx: VfxManager;
  private readonly sound: SoundController;
  private readonly callbacks: TdCallbacks;

  private root: THREE.Group | null = null;
  private gateVisual: CityGateVisual | null = null;
  private pads: PadSlotState[] = [];
  private enemies: TdEnemy[] = [];
  private projectiles: TdProjectile[] = [];
  private raycaster = new THREE.Raycaster();

  private planet: PlanetDef | null = null;
  private metaSnapshot: MetaUpgrades = {
    coins: 0,
    startSquadLevel: 0,
    damageLevel: 0,
    fireRateLevel: 0,
    ownedSkins: ['vanguard'],
    equippedSkin: 'vanguard'
  };
  private planetScale = 1;
  private assets: LoadedAssets | null = null;

  public active = false;
  public selectedBuild: TdBuildKind = 'gatling';
  public scrap = 155;
  public coreHp = 1000;
  public coreMaxHp = 1000;
  public wave = 1;
  public readonly maxWaves = 4;
  public prepTimer = 4.5;
  public scoreEarned = 0;
  public kills = 0;
  public entranceIndex = 0;
  public entranceName = CITY_ENTRANCES[0].name;
  public introActive = false;

  private introElapsed = 0;
  private readonly introDuration = 3.2;
  private introHordeGroup: THREE.Group | null = null;
  private introHorizonGlow: THREE.Mesh | null = null;
  private introHorizonMat: THREE.ShaderMaterial | null = null;
  private introDropPods: Array<{ group: THREE.Group; speedY: number; speedX: number; baseY: number; baseX: number }> = [];
  private introUnits: Array<{ rig: AnimatedRig; speed: number }> = [];
  private introDrumPlayed = false;
  private podWhistlePlayed = false;
  private projectileMats = new Map<number, THREE.MeshBasicMaterial>();
  private bulletGeo = new THREE.SphereGeometry(0.14, 6, 6);
  private mortarGeo = new THREE.SphereGeometry(0.28, 8, 8);

  private waveQueue: WaveQueueItem[] = [];
  private spawnTimer = 0;
  private nextEnemyId = 1;
  private autoplayCooldown = 0;
  private decorTime = 0;
  private animatedDecor: AnimatedDecorItem[] = [];

  constructor(scene: THREE.Scene, vfx: VfxManager, sound: SoundController, callbacks: TdCallbacks) {
    this.scene = scene;
    this.vfx = vfx;
    this.sound = sound;
    this.callbacks = callbacks;
  }

  public start(
    planet: PlanetDef,
    zoneLevel: number,
    meta: MetaUpgrades,
    assets: LoadedAssets,
    startEntranceIdx?: number,
    playWarIntro = false
  ): void {
    this.stop();
    this.planet = planet;
    this.assets = assets;
    this.metaSnapshot = { ...meta };
    this.planetScale = 1 + (planet.order - 1) * 0.5 + Math.max(0, zoneLevel - 5) * 0.15;
    this.active = true;
    this.selectedBuild = 'gatling';
    this.scrap = 125 + (planet.order - 1) * 15;
    this.coreMaxHp = 750 + meta.startSquadLevel * 18 + (planet.order - 1) * 120;
    this.coreHp = this.coreMaxHp;
    this.wave = 1;
    this.prepTimer = 4.5;
    this.scoreEarned = 0;
    this.kills = 0;
    this.autoplayCooldown = 0.2;
    this.entranceIndex =
      typeof startEntranceIdx === 'number' && startEntranceIdx >= 0 && startEntranceIdx < CITY_ENTRANCES.length
        ? startEntranceIdx
        : (planet.order - 1) % CITY_ENTRANCES.length;
    this.entranceName = t(
      this.entranceIndex === 0
        ? 'entrance_north'
        : this.entranceIndex === 1
          ? 'entrance_east'
          : this.entranceIndex === 2
            ? 'entrance_west'
            : 'entrance_south'
    );

    this.buildArena(planet, CITY_ENTRANCES[this.entranceIndex]);
    this.queueWave(1, CITY_ENTRANCES[this.entranceIndex]);

    if (playWarIntro) {
      this.buildWarIntroHorde(planet);
      this.introActive = true;
      this.introElapsed = 0;
      this.introDrumPlayed = false;
      this.podWhistlePlayed = false;
      this.sound.playWarTrumpet(true);
    }

    this.callbacks.onToast(
      t('toast_td_defend', { entrance: this.entranceName.toUpperCase(), planet: tPlace(planet.name).toUpperCase() })
    );
    this.callbacks.onHudDirty();
  }

  private buildWarIntroHorde(planet: PlanetDef): void {
    const assets = this.assets;
    if (!this.root || !assets) return;
    const layout = CITY_ENTRANCES[this.entranceIndex];
    const horde = new THREE.Group();
    horde.userData.skipDispose = true;
    this.introUnits = [];

    // Hero marching column focused tightly along road[0] so the portrait camera frames it cleanly
    layout.roads.forEach((pts, rIdx) => {
      const sx = pts[0][0];
      const isHero = rIdx === 0;
      const zStart = isHero ? -18.5 : -24.5;
      const mechPositions: Array<[number, number]> = isHero
        ? [
            [sx - 0.44, zStart - 0.8],
            [sx + 0.44, zStart - 4.4]
          ]
        : [[sx, zStart - 1.5]];
      for (const [mx, mz] of mechPositions) {
        const rig = instantiateAnimatedRig(assets.boss, null, 'boss', planet.id);
        rig.root.traverse((o) => {
          if (o instanceof THREE.Mesh) o.castShadow = false;
        });
        const sh = createContactShadow(1.15);
        sh.position.y = 0.042;
        sh.renderOrder = 2;
        rig.root.add(sh);
        rig.root.scale.setScalar(0.62);
        rig.root.rotation.y = Math.PI;
        rig.root.position.set(mx, 0, mz);
        rig.setMode('run');
        horde.add(rig.root);
        this.introUnits.push({ rig, speed: 2.1 + Math.random() * 0.12 });
      }
      const dCount = isHero ? 10 : 6;
      for (let i = 0; i < dCount; i++) {
        const row = Math.floor(i / 2);
        const col = i % 2;
        const dx = sx + (col === 0 ? -0.46 : 0.46);
        const dz = zStart - row * 2.45;
        const rig = instantiateAnimatedRig(assets.droid, null, 'enemy', planet.id);
        rig.root.traverse((o) => {
          if (o instanceof THREE.Mesh) o.castShadow = false;
        });
        const sh = createContactShadow(0.42);
        sh.position.y = 0.042;
        sh.renderOrder = 2;
        rig.root.add(sh);
        rig.root.scale.setScalar(1.04);
        rig.root.rotation.y = Math.PI;
        rig.root.position.set(dx, 0, dz);
        rig.setMode('run');
        horde.add(rig.root);
        this.introUnits.push({ rig, speed: 2.15 + Math.random() * 0.18 });
      }
    });

    this.root.add(horde);
    this.introHordeGroup = horde;

    // Crimson-tinted backlit horizon + 6 plunging enemy drop-pods (matches Alert Comic Panel 2!)
    const glowHex =
      planet.id === 'kryos'
        ? 0xef4444
        : planet.id === 'nexo'
          ? 0xd946ef
          : 0xdc2626;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      uniforms: {
        uColor: { value: new THREE.Color(glowHex) },
        uOpacity: { value: 0.58 }
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float d = length(vec2(p.x * 0.85, p.y * 1.15));
          float glow = pow(max(1.0 - d, 0.0), 2.2);
          float band = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.45, vUv.y);
          gl_FragColor = vec4(mix(uColor, vec3(1.0, 0.94, 0.82), glow * 0.35), glow * band * uOpacity);
        }
      `
    });
    const bgGlow = new THREE.Mesh(new THREE.PlaneGeometry(60, 24), mat);
    bgGlow.position.set(layout.roads[0][0][0], 5.6, -46);
    bgGlow.renderOrder = -1;
    this.root.add(bgGlow);
    this.introHorizonGlow = bgGlow;
    this.introHorizonMat = mat;

    // 6 plunging fiery enemy dropships/drop-pods streaking across the visible red sky band
    this.introDropPods = [];
    const podMat = new THREE.MeshBasicMaterial({ color: 0x0f172a, fog: false });
    const trailMat = new THREE.MeshBasicMaterial({
      color: 0xff7a1a,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false
    });
    const focusX = layout.roads[0][0][0];
    for (let i = 0; i < 6; i++) {
      const pod = new THREE.Group();
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.15, 5), podMat);
      body.rotation.x = Math.PI;
      const trail = new THREE.Mesh(new THREE.ConeGeometry(0.56, 7.6, 6), trailMat);
      trail.position.y = 3.6;
      pod.add(body, trail);
      pod.rotation.z = 0.28;
      const bx = focusX - 6.8 + i * 2.72;
      const by = 4.6 + (i % 3) * 1.9;
      pod.position.set(bx, by, -39 + (i % 2) * 3);
      this.introDropPods.push({ group: pod, speedY: 2.2 + (i % 3) * 0.65, speedX: -0.6, baseY: by + 3.2, baseX: bx + 0.8 });
    }
    this.root.add(...this.introDropPods.map((p) => p.group));
  }

  public skipIntro(camera?: THREE.PerspectiveCamera): void {
    if (!this.introActive) return;
    this.finishIntro(camera);
  }

  private finishIntro(camera?: THREE.PerspectiveCamera): void {
    this.introActive = false;
    if (this.introHordeGroup && this.root) {
      this.root.remove(this.introHordeGroup);
    }
    this.introHordeGroup = null;
    if (this.introHorizonGlow && this.root) {
      this.root.remove(this.introHorizonGlow);
      this.introHorizonGlow.geometry.dispose();
    }
    this.introHorizonMat?.dispose();
    this.introHorizonGlow = null;
    this.introHorizonMat = null;
    for (const pod of this.introDropPods) {
      if (this.root) this.root.remove(pod.group);
      this.disposeArenaTree(pod.group);
    }
    this.introDropPods = [];
    this.introUnits = [];
    if (camera) {
      camera.fov = 40;
      camera.updateProjectionMatrix();
      camera.position.set(0, 35.5, 11.5);
      camera.lookAt(0, 0, -0.5);
    }
    this.callbacks.onHudDirty();
  }

  private disposeArenaTree(obj: THREE.Object3D): void {
    if (obj.userData?.skipDispose) return;
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry !== this.bulletGeo && obj.geometry !== this.mortarGeo) {
        obj.geometry.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (![...this.projectileMats.values()].includes(m as THREE.MeshBasicMaterial)) {
          m.dispose();
        }
      }
    }
    for (const child of obj.children) this.disposeArenaTree(child);
  }

  private buildArena(planet: PlanetDef, layout: EntranceLayout): void {
    if (this.root) {
      this.disposeArenaTree(this.root);
      this.scene.remove(this.root);
      this.root = null;
    }
    this.animatedDecor = [];
    this.decorTime = 0;

    const group = new THREE.Group();
    const floorTex = getBiomeFloorTextures(planet.id);
    const roadTex = getTdEntranceRoadTexture(planet.id, this.entranceIndex, layout);

    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex.map,
      bumpMap: floorTex.bumpMap,
      bumpScale: 0.16,
      roughness: 0.9,
      metalness: 0.08
    });
    if (floorTex.emissiveMap) {
      floorMat.emissive = new THREE.Color(0xffffff);
      floorMat.emissiveMap = floorTex.emissiveMap;
      floorMat.emissiveIntensity = 0.35;
    }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 130), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -22);
    floor.receiveShadow = true;
    group.add(floor);

    // Planet-specific 3D biome decorations safely spaced outside roads, pads & gates
    const biomeDecor = buildTdBiomeDecorations(planet.id, planet.order, this.entranceIndex, layout);
    group.add(biomeDecor.group);
    this.animatedDecor = biomeDecor.animated;

    // Single seamless high-res rounded-corner road overlay plane
    const roadOverlay = new THREE.Mesh(
      new THREE.PlaneGeometry(TD_ROAD_WORLD_W, TD_ROAD_WORLD_H),
      new THREE.MeshStandardMaterial({
        map: roadTex,
        transparent: true,
        roughness: 0.78,
        metalness: 0.14,
        depthWrite: false
      })
    );
    roadOverlay.rotation.x = -Math.PI / 2;
    roadOverlay.position.set(0, 0.032, TD_ROAD_CENTER_Z);
    roadOverlay.renderOrder = 1;
    roadOverlay.receiveShadow = true;
    group.add(roadOverlay);

    // Armored City Gate with Golden Crown at z = 8.4
    const gate = createCityGateVisual(planet.id, planet.biome.accentColor);
    gate.group.position.set(0, 0, 8.4);
    group.add(gate.group);
    this.gateVisual = gate;

    // Build Pads (turrets + sleek transparent barricade frames)
    const barricadeFrameTex = getTdBarricadeFrameTexture();
    this.pads = [];
    for (const def of layout.pads) {
      const isBarricade = def.slotType === 'barricade';
      const padGroup = new THREE.Group();
      padGroup.position.set(def.x, 0.055, def.z);
      padGroup.rotation.y = def.rotY;

      if (!isBarricade) {
        const baseMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.95, 1.08, 0.14, 12),
          new THREE.MeshStandardMaterial({
            color: 0x334155,
            metalness: 0.62,
            roughness: 0.42
          })
        );
        baseMesh.receiveShadow = true;
        const innerCap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.76, 0.78, 0.04, 12),
          new THREE.MeshStandardMaterial({
            color: 0x1e293b,
            metalness: 0.55,
            roughness: 0.52
          })
        );
        innerCap.position.y = 0.075;
        padGroup.add(baseMesh, innerCap);
      }

      const ringGeo = isBarricade
        ? new THREE.PlaneGeometry(1.74, 0.84)
        : new THREE.RingGeometry(0.84, 1.05, 20);
      const ringMat = isBarricade
        ? new THREE.MeshBasicMaterial({
            color: 0xfde047,
            map: barricadeFrameTex,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.72,
            depthWrite: false
          })
        : new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.82
          });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.y = isBarricade ? 0.035 : 0.08;
      ringMesh.renderOrder = 10;
      padGroup.add(ringMesh);

      const hitMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.42, 1.42, 1.4, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.y = 0.6;
      hitMesh.userData.padId = def.id;
      padGroup.add(hitMesh);

      group.add(padGroup);
      this.pads.push({ def, hitMesh, ringMesh, ringMat, built: null });
    }

    this.scene.add(group);
    this.root = group;
    this.syncPadHighlights();
  }

  private queueWave(w: number, layout: EntranceLayout): void {
    this.waveQueue = [];
    const roadCount = layout.roads.length;
    const droidCount = 11 + w * 5 + (this.planet ? (this.planet.order - 1) * 2 : 0);
    const mechCount = w === 1 ? 1 : w === 2 ? 3 : w === 3 ? 5 : 8;

    for (let i = 0; i < droidCount; i++) {
      this.waveQueue.push({
        delay: i === 0 ? 0.1 : Math.max(0.28, 0.86 - w * 0.12),
        kind: 'droid',
        roadIndex: i % roadCount
      });
    }
    for (let m = 0; m < mechCount; m++) {
      const insertIdx = Math.min(
        this.waveQueue.length,
        Math.floor(((m + 1) / (mechCount + 1)) * this.waveQueue.length)
      );
      this.waveQueue.splice(insertIdx, 0, {
        delay: 1.25,
        kind: 'mech',
        roadIndex: (m + w) % roadCount
      });
    }
    this.spawnTimer = 0.25;
  }

  public skipPrep(): void {
    if (!this.active || this.introActive || this.prepTimer <= 0) return;
    this.prepTimer = 0;
    this.scrap += 10;
    this.callbacks.onToast(t('toast_td_wave_go'));
    this.syncPadHighlights();
    this.callbacks.onHudDirty();
  }

  public selectBuild(kind: TdBuildKind): void {
    this.selectedBuild = kind;
    this.syncPadHighlights();
    this.callbacks.onHudDirty();
  }

  private syncPadHighlights(): void {
    const cfg = TD_BUILD_CONFIGS[this.selectedBuild];
    const wantBarricade = this.selectedBuild === 'barricade';
    for (const pad of this.pads) {
      if (!pad.built) {
        const matches =
          (wantBarricade && pad.def.slotType === 'barricade') ||
          (!wantBarricade && pad.def.slotType === 'turret');
        if (matches) {
          pad.ringMat.color.setHex(this.scrap >= cfg.cost ? 0x22c55e : 0xfbbf24);
          pad.ringMat.opacity = 0.95;
        } else if (pad.def.slotType === 'barricade') {
          pad.ringMat.color.setHex(0xfde047);
          pad.ringMat.opacity = 0.72;
        } else {
          pad.ringMat.color.setHex(0x64748b);
          pad.ringMat.opacity = 0.42;
        }
      } else {
        const st = pad.built;
        const canAct =
          st.kind === 'barricade' && st.hp < st.maxHp * 0.9
            ? this.scrap >= (TD_BUILD_CONFIGS.barricade.repairCost ?? 20)
            : st.level < 3 && this.scrap >= TD_BUILD_CONFIGS[st.kind].upgradeCost * st.level;
        pad.ringMat.color.setHex(canAct ? 0xfacc15 : 0x38bdf8);
        pad.ringMat.opacity = 0.72;
      }
    }
  }

  public handlePointerClick(ndcX: number, ndcY: number, camera: THREE.Camera): boolean {
    if (!this.active || this.introActive || !this.root) return false;
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
    const hits = this.raycaster.intersectObjects(
      this.pads.map((p) => p.hitMesh),
      false
    );
    if (hits.length === 0) return false;
    const padId = hits[0].object.userData.padId as number;
    const pad = this.pads.find((p) => p.def.id === padId);
    if (!pad) return false;
    return this.interactWithPad(pad);
  }

  private interactWithPad(pad: PadSlotState): boolean {
    if (!this.root) return false;
    if (!pad.built) {
      const wantBarricade = pad.def.slotType === 'barricade';
      const buildKind: TdBuildKind = wantBarricade
        ? 'barricade'
        : this.selectedBuild === 'barricade'
          ? 'gatling'
          : this.selectedBuild;
      const cfg = TD_BUILD_CONFIGS[buildKind];
      if (this.scrap < cfg.cost) {
        this.callbacks.onToast(t('toast_td_need_scrap', { cost: cfg.cost }));
        this.callbacks.onHaptic?.('error');
        return false;
      }
      this.scrap -= cfg.cost;
      pad.built = this.createStructureMesh(pad.def, buildKind, cfg.cost);
      this.root.add(pad.built.root);
      this.vfx.spawnBurst(pad.def.x, 0.7, pad.def.z, 0x38bdf8, 12);
      this.sound.playTdBuild();
      this.callbacks.onHaptic?.('confirm');
      this.syncPadHighlights();
      this.callbacks.onHudDirty();
      return true;
    }

    const st = pad.built;
    const cfg = TD_BUILD_CONFIGS[st.kind];
    if (st.kind === 'barricade' && st.hp < st.maxHp * 0.9) {
      const repCost = cfg.repairCost ?? 20;
      if (this.scrap < repCost) {
        this.callbacks.onToast(t('toast_td_need_repair', { cost: repCost }));
        this.callbacks.onHaptic?.('error');
        return false;
      }
      this.scrap -= repCost;
      st.hp = st.maxHp;
      this.updateBarricadeVisual(st);
      this.vfx.spawnBurst(pad.def.x, 0.9, pad.def.z, 0x22c55e, 10);
      this.sound.playTdBuild();
      this.callbacks.onHaptic?.('confirm');
      this.syncPadHighlights();
      this.callbacks.onHudDirty();
      return true;
    }

    if (st.level >= 3) {
      this.callbacks.onToast(t('toast_td_max', { label: t(`td_${st.kind}`).toUpperCase() }));
      this.callbacks.onHaptic?.('error');
      return false;
    }
    const upCost = cfg.upgradeCost * st.level;
    if (this.scrap < upCost) {
      this.callbacks.onToast(t('toast_td_need_upgrade', { cost: upCost }));
      this.callbacks.onHaptic?.('error');
      return false;
    }
    this.scrap -= upCost;
    st.investedScrap += upCost;
    st.level += 1;
    if (st.kind === 'barricade') {
      st.maxHp += 220;
      st.hp = st.maxHp;
      this.updateBarricadeVisual(st);
    } else {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.72 - st.level * 0.08, 0.08, 6, 16),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.42 + st.level * 0.32;
      st.root.add(band);
    }
    this.vfx.spawnBurst(pad.def.x, 1.1, pad.def.z, 0xfacc15, 14);
    this.sound.playTdBuild();
    this.callbacks.onHaptic?.('confirm');
    this.callbacks.onToast(t('toast_td_upgraded', { label: t(`td_${st.kind}`).toUpperCase(), lvl: st.level }));
    this.syncPadHighlights();
    this.callbacks.onHudDirty();
    return true;
  }

  private createStructureMesh(pad: PadDef, kind: TdBuildKind, cost: number): BuiltStructure {
    const group = new THREE.Group();
    group.position.set(pad.x, 0.12, pad.z);
    group.rotation.y = pad.rotY;

    if (kind === 'barricade') {
      const frameTex = getTechFrameTextures();
      const metalMat = new THREE.MeshStandardMaterial({
        color: 0x455469,
        map: frameTex.map,
        bumpMap: frameTex.bumpMap,
        bumpScale: 0.04,
        roughnessMap: frameTex.roughnessMap,
        metalness: 0.76,
        roughness: 0.42
      });
      const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.25, 0.62), metalMat);
      pillarL.position.set(-0.82, 0.62, 0);
      const pillarR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.25, 0.62), metalMat);
      pillarR.position.set(0.82, 0.62, 0);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.4, 0.48), metalMat);
      beam.position.set(0, 0.28, 0);
      const shieldMesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.62, 0.9, 0.14),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.56 })
      );
      shieldMesh.position.set(0, 0.8, 0);

      const hpBarGroup = new THREE.Group();
      hpBarGroup.position.set(0, 1.65, 0);
      hpBarGroup.rotation.order = 'YXZ';
      hpBarGroup.rotation.y = -pad.rotY;
      hpBarGroup.rotation.x = -0.65;
      const hpBg = new THREE.Mesh(
        new THREE.PlaneGeometry(1.45, 0.18),
        new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
      );
      const hpFill = new THREE.Mesh(
        new THREE.PlaneGeometry(1.36, 0.12),
        new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide })
      );
      hpFill.position.z = 0.02;
      hpBarGroup.add(hpBg, hpFill);

      group.add(pillarL, pillarR, beam, shieldMesh, hpBarGroup);
      const maxHp = Math.round(390 + this.metaSnapshot.startSquadLevel * 12);
      return {
        kind,
        level: 1,
        investedScrap: cost,
        hp: maxHp,
        maxHp,
        cooldown: 0,
        root: group,
        shieldMesh,
        hpFill
      };
    }

    const frameTex = getTechFrameTextures();
    const armorTex = getSciFiArmorTextures();
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.8, 0.72, 10),
      new THREE.MeshStandardMaterial({
        color: 0x2c394d,
        map: frameTex.map,
        bumpMap: frameTex.bumpMap,
        bumpScale: 0.04,
        roughnessMap: frameTex.roughnessMap,
        metalness: 0.76,
        roughness: 0.44
      })
    );
    ped.position.y = 0.36;
    ped.castShadow = true;
    group.add(ped);

    const head = new THREE.Group();
    head.position.y = 0.88;
    const accent = kind === 'gatling' ? 0x38bdf8 : kind === 'cryo' ? 0x7dd3fc : 0xf97316;
    const headMat = new THREE.MeshStandardMaterial({
      color: 0x5c6b80,
      map: armorTex.map,
      bumpMap: armorTex.bumpMap,
      bumpScale: 0.036,
      roughnessMap: armorTex.roughnessMap,
      metalness: 0.78,
      roughness: 0.36
    });
    const glowMat = new THREE.MeshBasicMaterial({ color: accent });

    if (kind === 'gatling') {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.52, 0.94), headMat);
      const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.05, 8), headMat);
      b1.rotation.x = Math.PI / 2;
      b1.position.set(-0.2, 0.02, -0.7);
      const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.05, 8), headMat);
      b2.rotation.x = Math.PI / 2;
      b2.position.set(0.2, 0.02, -0.7);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), glowMat);
      tip.position.set(0, 0.3, 0);
      head.add(pod, b1, b2, tip);
    } else if (kind === 'cryo') {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 0.56, 8), headMat);
      const spire = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), glowMat);
      spire.position.set(0, 0.52, 0);
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.22, 0.88, 8), glowMat);
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.set(0, 0.1, -0.64);
      head.add(pod, spire, nozzle);
    } else {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.58, 1.02), headMat);
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 1.18, 10), headMat);
      tube.rotation.x = -Math.PI / 4;
      tube.position.set(0, 0.45, -0.32);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.07, 6, 14), glowMat);
      ring.rotation.x = Math.PI / 4;
      ring.position.set(0, 0.86, -0.74);
      head.add(pod, tube, ring);
    }

    group.add(head);
    return { kind, level: 1, investedScrap: cost, hp: 100, maxHp: 100, cooldown: 0.15, root: group, head };
  }

  private updateBarricadeVisual(st: BuiltStructure): void {
    const ratio = Math.max(0, Math.min(1, st.hp / Math.max(1, st.maxHp)));
    if (st.hpFill) {
      st.hpFill.scale.x = Math.max(0.01, ratio);
      st.hpFill.position.x = -(1 - ratio) * 0.68;
      (st.hpFill.material as THREE.MeshBasicMaterial).color.setHex(
        ratio > 0.5 ? 0x22c55e : ratio > 0.25 ? 0xfacc15 : 0xef4444
      );
    }
    if (st.shieldMesh) {
      (st.shieldMesh.material as THREE.MeshBasicMaterial).opacity = 0.2 + ratio * 0.45;
    }
  }

  private spawnEnemy(kind: 'droid' | 'mech', roadIndex: number): void {
    if (!this.assets || !this.root || !this.planet) return;
    const layout = CITY_ENTRANCES[this.entranceIndex];
    const pts = layout.roads[roadIndex % layout.roads.length];
    const rig = instantiateAnimatedRig(
      kind === 'mech' ? this.assets.boss : this.assets.droid,
      null,
      kind === 'mech' ? 'boss' : 'enemy',
      this.planet.id
    );
    rig.root.userData.skipDispose = true;
    // Use one clean contact shadow on overhead TD roads (avoids doubled offset leg shadows)
    rig.root.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = false;
    });
    const shadow = createContactShadow(kind === 'mech' ? 1.2 : 0.42);
    shadow.position.y = 0.042;
    shadow.renderOrder = 2;
    rig.root.add(shadow);
    if (kind === 'mech') rig.root.scale.setScalar(0.54);
    const [sx, sz] = pts[0];
    const [nx, nz] = pts[1] ?? [sx, sz + 1];
    rig.root.position.set(sx, 0, sz);
    rig.root.rotation.y = Math.atan2(-(nx - sx), -(nz - sz));
    rig.setMode('run');
    this.root.add(rig.root);

    const waveMult = 1 + (this.wave - 1) * 0.38;
    const hp = Math.round((kind === 'mech' ? 450 : 95) * this.planetScale * waveMult);
    this.enemies.push({
      id: this.nextEnemyId++,
      kind,
      roadIndex: roadIndex % layout.roads.length,
      waypointIdx: 1,
      x: sx,
      z: sz,
      hp,
      maxHp: hp,
      speed: kind === 'mech' ? 2.75 : 4.25,
      damage: Math.round((kind === 'mech' ? 38 : 18) * this.planetScale),
      attackTimer: 0.35,
      slowTimer: 0,
      hitFlash: 0,
      rig
    });
  }

  private transitionToNextEntrance(): void {
    if (!this.planet) return;
    let refunded = 0;
    for (const pad of this.pads) {
      if (pad.built) {
        refunded += pad.built.investedScrap;
      }
    }
    this.projectiles = [];
    this.enemies = [];
    this.wave += 1;
    this.entranceIndex = (this.entranceIndex + 1) % CITY_ENTRANCES.length;
    this.entranceName = t(
      this.entranceIndex === 0
        ? 'entrance_north'
        : this.entranceIndex === 1
          ? 'entrance_east'
          : this.entranceIndex === 2
            ? 'entrance_west'
            : 'entrance_south'
    );
    const transitionRefund = Math.round(refunded * 0.85) + 35;
    this.scrap += transitionRefund;
    this.prepTimer = 5.5;
    this.autoplayCooldown = 0.2;

    this.buildArena(this.planet, CITY_ENTRANCES[this.entranceIndex]);
    this.queueWave(this.wave, CITY_ENTRANCES[this.entranceIndex]);
    this.callbacks.onToast(
      t('toast_td_new_front', { entrance: this.entranceName.toUpperCase(), refund: transitionRefund })
    );
    this.sound.playTdBuild();
    this.callbacks.onHudDirty();
  }

  public update(dt: number, isAutoplay: boolean, camera?: THREE.PerspectiveCamera): void {
    if (!this.active || !this.root) return;
    this.gateVisual?.update(dt);
    this.decorTime += dt;
    for (const item of this.animatedDecor) {
      if (item.mode === 'spin') {
        item.obj.rotation.y += dt * 1.15;
        item.obj.position.y = item.baseY + Math.sin(this.decorTime * 2.4 + item.phase) * 0.08;
      } else {
        const s = 0.9 + Math.sin(this.decorTime * 3.1 + item.phase) * 0.12;
        item.obj.scale.set(s, 1, s);
      }
    }

    if (this.introActive) {
      this.introElapsed += dt;
      const layout = CITY_ENTRANCES[this.entranceIndex];
      const fadeOutStart = this.introDuration - 0.65;
      const hordeScale =
        this.introElapsed > fadeOutStart
          ? Math.max(0, 1 - (this.introElapsed - fadeOutStart) / 0.65)
          : 1;
      for (const u of this.introUnits) {
        u.rig.update(dt * 1.15);
        u.rig.root.position.z += u.speed * dt;
        if (this.introElapsed > fadeOutStart) {
          const baseS = u.rig.root.userData.introBaseScale as number | undefined;
          const s0 = baseS ?? u.rig.root.scale.x;
          if (baseS === undefined) u.rig.root.userData.introBaseScale = s0;
          u.rig.root.scale.setScalar(s0 * hordeScale);
        }
      }
      if (!this.podWhistlePlayed && this.introElapsed >= 0.45 && this.introDropPods.length > 0) {
        this.podWhistlePlayed = true;
        this.sound.playDropPodWhistle();
      }
      if (!this.introDrumPlayed && this.introElapsed >= 1.2) {
        this.introDrumPlayed = true;
        this.sound.playExplosion(true);
        this.callbacks.onIntroDrum?.();
        this.callbacks.onHaptic?.('hit');
      }

      if (this.introHorizonMat) {
        const fadeOut =
          this.introElapsed < 1.35
            ? 0.58
            : Math.max(0, 0.58 * (1 - (this.introElapsed - 1.35) / Math.max(0.1, this.introDuration - 1.85)));
        this.introHorizonMat.uniforms.uOpacity.value = fadeOut;
      }
      const podScale =
        this.introElapsed < 1.35
          ? 1
          : Math.max(0, 1 - (this.introElapsed - 1.35) / Math.max(0.1, this.introDuration - 1.85));
      for (const pod of this.introDropPods) {
        pod.group.position.y -= pod.speedY * dt;
        pod.group.position.x += pod.speedX * dt;
        pod.group.scale.setScalar(podScale);
        if (pod.group.position.y < 1.2) {
          pod.group.position.y = pod.baseY;
          pod.group.position.x = pod.baseX;
        }
      }

      if (camera) {
        // Close single-road shot focusing straight down road[0] -> one smooth quintic crane sweep to aerial TD view
        const focusX = layout.roads[0][0][0];
        const t = this.introElapsed;
        let targetFov = 34;
        if (t < 1.35) {
          const p = Math.min(1, t / 1.35);
          const ease = p * p * (3 - 2 * p);
          camera.position.set(
            focusX,
            THREE.MathUtils.lerp(3.2, 4.2, ease),
            THREE.MathUtils.lerp(-5.8, -4.2, ease)
          );
          camera.lookAt(focusX, 1.15, THREE.MathUtils.lerp(-18.5, -16.0, ease));
        } else {
          const p = Math.min(1, (t - 1.35) / (this.introDuration - 1.35));
          const ease = p * p * p * (p * (p * 6 - 15) + 10);
          targetFov = THREE.MathUtils.lerp(34, 40, ease);
          camera.position.set(
            THREE.MathUtils.lerp(focusX, 0, ease),
            THREE.MathUtils.lerp(4.2, 35.5, ease),
            THREE.MathUtils.lerp(-4.2, 11.5, ease)
          );
          camera.lookAt(
            THREE.MathUtils.lerp(focusX, 0, ease),
            THREE.MathUtils.lerp(1.15, 0, ease),
            THREE.MathUtils.lerp(-16.0, -0.5, ease)
          );
        }
        if (Math.abs(camera.fov - targetFov) > 0.05) {
          camera.fov = targetFov;
          camera.updateProjectionMatrix();
        }
      }

      if (this.introElapsed >= this.introDuration) {
        this.finishIntro(camera);
      }
      return;
    }

    const prevScrap = Math.floor(this.scrap);
    this.scrap += dt * 1.75;
    if (Math.floor(this.scrap) !== prevScrap) {
      this.syncPadHighlights();
    }

    if (isAutoplay) {
      this.runAutoplay(dt);
    }

    if (this.prepTimer > 0) {
      this.prepTimer = Math.max(0, this.prepTimer - dt);
    } else if (this.waveQueue.length > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const next = this.waveQueue.shift()!;
        this.spawnEnemy(next.kind, next.roadIndex);
        this.spawnTimer = this.waveQueue[0]?.delay ?? 0.75;
      }
    } else if (this.enemies.length === 0) {
      if (this.wave < this.maxWaves) {
        this.transitionToNextEntrance();
        return;
      } else {
        const bonus = 65 + Math.round(this.coreHp * 0.05);
        this.active = false;
        this.callbacks.onVictory(bonus, this.scoreEarned + 1200);
        return;
      }
    }

    const layout = CITY_ENTRANCES[this.entranceIndex];
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const en = this.enemies[i];
      if (en.slowTimer > 0) en.slowTimer -= dt;
      if (en.hitFlash > 0) en.hitFlash -= dt;
      const baseScale = en.kind === 'mech' ? 0.54 : 1;
      en.rig.root.scale.setScalar(en.hitFlash > 0 ? baseScale * 1.09 : baseScale);

      let blockingPad: PadSlotState | null = null;
      for (const pad of this.pads) {
        if (
          pad.def.slotType === 'barricade' &&
          (pad.def.roadIndex === undefined || pad.def.roadIndex === en.roadIndex) &&
          pad.built &&
          Math.hypot(pad.def.x - en.x, pad.def.z - en.z) < 1.15
        ) {
          blockingPad = pad;
          break;
        }
      }
      en.rig.setMode(blockingPad ? 'idle' : 'run');
      en.rig.update(dt * (en.slowTimer > 0 ? 0.52 : 1));

      if (blockingPad && blockingPad.built) {
        en.attackTimer -= dt;
        if (en.attackTimer <= 0) {
          en.attackTimer = 0.65;
          blockingPad.built.hp -= en.damage;
          this.updateBarricadeVisual(blockingPad.built);
          this.vfx.spawnImpactRing(blockingPad.def.x, 0.8, blockingPad.def.z, 0xf97316, 1.0);
          if (blockingPad.built.hp <= 0) {
            this.disposeArenaTree(blockingPad.built.root);
            this.root.remove(blockingPad.built.root);
            this.vfx.spawnBurst(blockingPad.def.x, 0.9, blockingPad.def.z, 0x38bdf8, 16);
            blockingPad.built = null;
            this.syncPadHighlights();
            this.callbacks.onToast(t('toast_td_barricade_broken'));
          }
        }
        continue;
      }

      const pts = layout.roads[en.roadIndex];
      const target = pts[en.waypointIdx];
      if (!target) {
        this.coreHp = Math.max(0, this.coreHp - en.damage * 3.0);
        this.gateVisual?.flash();
        this.vfx.spawnBurst(en.x, 1.2, 8.2, 0xef4444, 12);
        this.sound.playDamage();
        this.callbacks.onHaptic?.('hit');
        this.root.remove(en.rig.root);
        this.enemies.splice(i, 1);
        if (this.coreHp <= 0) {
          this.active = false;
          this.callbacks.onDefeat(this.scoreEarned);
          return;
        }
        continue;
      }

      const dx = target[0] - en.x;
      const dz = target[1] - en.z;
      const dist = Math.hypot(dx, dz);
      const curSpeed = en.speed * (en.slowTimer > 0 ? 0.55 : 1);
      if (dist < 0.22) {
        en.waypointIdx += 1;
      } else {
        en.x += (dx / dist) * curSpeed * dt;
        en.z += (dz / dist) * curSpeed * dt;
        en.rig.root.position.set(en.x, 0, en.z);
        en.rig.root.rotation.y = Math.atan2(-dx, -dz);
      }
    }

    // Compress meta scaling inside TD so upgrades help without trivializing late planets
    const upgradeMult = 1 + this.metaSnapshot.damageLevel * 0.085 * 0.55;
    const tdDmgMult =
      upgradeMult * getSkinDamageMult(this.metaSnapshot.equippedSkin, this.planet?.id);
    const tdRateMult = 1 + (getEffectiveFireRateMult(this.metaSnapshot) - 1) * 0.45;
    for (const pad of this.pads) {
      const st = pad.built;
      if (!st || st.kind === 'barricade') continue;
      st.cooldown -= dt;
      const range =
        st.kind === 'mortar'
          ? 7.5 + (st.level - 1) * 0.65
          : (st.kind === 'gatling' ? 6.9 : 6.7) + (st.level - 1) * 0.65;

      let bestEnemy: TdEnemy | null = null;
      let bestProgressScore = -999;
      for (const en of this.enemies) {
        const d = Math.hypot(en.x - pad.def.x, en.z - pad.def.z);
        const wp = layout.roads[en.roadIndex][en.waypointIdx];
        const distToWp = wp ? Math.hypot(wp[0] - en.x, wp[1] - en.z) : 0;
        const progressScore = en.waypointIdx * 100 - distToWp;
        if (d <= range && progressScore > bestProgressScore) {
          bestProgressScore = progressScore;
          bestEnemy = en;
        }
      }

      if (bestEnemy && st.head) {
        const desiredYaw = Math.atan2(pad.def.x - bestEnemy.x, pad.def.z - bestEnemy.z);
        const curYaw = st.head.rotation.y;
        const deltaYaw = Math.atan2(Math.sin(desiredYaw - curYaw), Math.cos(desiredYaw - curYaw));
        st.head.rotation.y = curYaw + deltaYaw * Math.min(1, dt * 14);
        st.head.position.z += (0 - st.head.position.z) * Math.min(1, dt * 14);
        if (st.cooldown <= 0) {
          st.head.position.z = 0.14;
          const lvlScale = 1 + (st.level - 1) * 0.46;
          this.vfx.spawnMuzzleFlash(
            pad.def.x - Math.sin(st.head.rotation.y) * 0.65,
            1.28,
            pad.def.z - Math.cos(st.head.rotation.y) * 0.65,
            st.kind === 'gatling' ? 0x38bdf8 : st.kind === 'cryo' ? 0x7dd3fc : 0xf97316
          );
          if (st.kind === 'gatling' || st.kind === 'cryo' || st.kind === 'mortar') {
            this.sound.playTdShot(st.kind);
          }
          if (st.kind === 'gatling') {
            st.cooldown = 0.24 / tdRateMult;
            this.spawnProjectile(
              pad.def.x,
              1.3,
              pad.def.z,
              bestEnemy,
              15 * tdDmgMult * lvlScale,
              0x38bdf8,
              false,
              false,
              0
            );
          } else if (st.kind === 'cryo') {
            st.cooldown = 0.45 / tdRateMult;
            this.spawnProjectile(
              pad.def.x,
              1.4,
              pad.def.z,
              bestEnemy,
              10 * tdDmgMult * lvlScale,
              0x7dd3fc,
              false,
              true,
              0
            );
          } else {
            st.cooldown = 2.6 / tdRateMult;
            this.spawnProjectile(
              pad.def.x,
              1.6,
              pad.def.z,
              bestEnemy,
              52 * tdDmgMult * lvlScale,
              0xf97316,
              true,
              false,
              2.05
            );
          }
        }
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      if (pr.isMortar) pr.vy -= 18 * dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.z += pr.vz * dt;
      pr.group.position.set(pr.x, Math.max(0.15, pr.y), pr.z);

      let hit = pr.life <= 0 || (pr.isMortar && pr.y <= 0.3);
      let directHitIdx = -1;
      if (!pr.isMortar) {
        for (let j = 0; j < this.enemies.length; j++) {
          const en = this.enemies[j];
          if (Math.hypot(en.x - pr.x, en.z - pr.z) < (en.kind === 'mech' ? 1.1 : 0.72)) {
            directHitIdx = j;
            hit = true;
            break;
          }
        }
      }

      if (hit) {
        if (pr.isMortar && pr.splashRadius > 0) {
          this.sound.playExplosion(false);
          this.vfx.spawnImpactRing(pr.x, 0.35, pr.z, pr.color, pr.splashRadius * 0.85);
          this.vfx.spawnBurst(pr.x, 0.55, pr.z, pr.color, 12);
          for (let j = this.enemies.length - 1; j >= 0; j--) {
            const en = this.enemies[j];
            const splashDist = Math.hypot(en.x - pr.x, en.z - pr.z);
            if (splashDist <= pr.splashRadius) {
              const falloff = Math.max(0.45, 1 - (splashDist / pr.splashRadius) * 0.55);
              this.damageEnemy(j, pr.damage * falloff, false);
            }
          }
        } else if (directHitIdx >= 0) {
          const hitEnemy = this.enemies[directHitIdx];
          if (pr.isCryo && hitEnemy) {
            for (const other of this.enemies) {
              if (Math.hypot(other.x - hitEnemy.x, other.z - hitEnemy.z) <= 1.25) {
                other.slowTimer = Math.max(other.slowTimer, 2.2);
              }
            }
          }
          this.damageEnemy(directHitIdx, pr.damage, pr.isCryo);
        }
        this.root.remove(pr.group);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private damageEnemy(index: number, damage: number, applySlow: boolean): void {
    const en = this.enemies[index];
    if (!en || !this.root) return;
    en.hp -= damage;
    en.hitFlash = 0.08;
    if (applySlow) en.slowTimer = 2.2;
    if (en.hp <= 0) {
      this.scrap += en.kind === 'mech' ? 24 : 7;
      this.scoreEarned += en.kind === 'mech' ? 120 : 30;
      this.kills += 1;
      this.vfx.spawnBurst(en.x, 1.0, en.z, applySlow ? 0x7dd3fc : 0xf97316, 9);
      this.scene.attach(en.rig.root);
      this.vfx.spawnTumble(en.rig.root, en.kind === 'mech' ? 0.56 : 1);
      this.sound.playEnemyPop();
      this.enemies.splice(index, 1);
      this.syncPadHighlights();
    }
  }

  private spawnProjectile(
    sx: number,
    sy: number,
    sz: number,
    target: TdEnemy,
    damage: number,
    color: number,
    isMortar: boolean,
    isCryo: boolean,
    splashRadius: number
  ): void {
    if (!this.root) return;
    const dx = target.x - sx;
    const dz = target.z - sz;
    const dist = Math.max(0.2, Math.hypot(dx, dz));
    let vx: number;
    let vy: number;
    let vz: number;
    let life: number;

    if (isMortar) {
      const flight = Math.max(0.58, Math.min(1.15, dist / 10.5));
      // Lead moving targets along their current road waypoint so shells don't land behind droids
      const layout = CITY_ENTRANCES[this.entranceIndex];
      const wp = layout.roads[target.roadIndex]?.[target.waypointIdx];
      let aimX = target.x;
      let aimZ = target.z;
      if (wp) {
        const wdx = wp[0] - target.x;
        const wdz = wp[1] - target.z;
        const wLen = Math.hypot(wdx, wdz);
        if (wLen > 0.05) {
          const effSpeed = target.speed * (target.slowTimer > 0 ? 0.55 : 1);
          const leadDist = Math.min(wLen, effSpeed * flight * 0.72);
          aimX += (wdx / wLen) * leadDist;
          aimZ += (wdz / wLen) * leadDist;
        }
      }
      vx = (aimX - sx) / flight;
      vz = (aimZ - sz) / flight;
      vy = (0.3 - sy) / flight + 0.5 * 18 * flight;
      life = flight + 0.25;
    } else {
      const speed = 28;
      vx = (dx / dist) * speed;
      vz = (dz / dist) * speed;
      vy = ((1.0 - sy) / dist) * speed;
      life = 1.1;
    }

    let projMat = this.projectileMats.get(color);
    if (!projMat) {
      projMat = new THREE.MeshBasicMaterial({ color });
      this.projectileMats.set(color, projMat);
    }
    const mesh = new THREE.Mesh(isMortar ? this.mortarGeo : this.bulletGeo, projMat);
    const group = new THREE.Group();
    group.add(mesh);
    group.position.set(sx, sy, sz);
    this.root.add(group);
    this.projectiles.push({
      group,
      x: sx,
      y: sy,
      z: sz,
      vx,
      vy,
      vz,
      isMortar,
      isCryo,
      splashRadius,
      damage,
      color,
      life
    });
  }

  private runAutoplay(dt: number): void {
    this.autoplayCooldown -= dt;
    if (this.autoplayCooldown > 0) return;
    this.autoplayCooldown = 0.22;

    if (this.prepTimer > 0.25 && this.scrap < 45) {
      this.skipPrep();
    }

    const turretPads = this.pads.filter((p) => p.def.slotType === 'turret');
    const barPads = this.pads.filter((p) => p.def.slotType === 'barricade');
    const buildOrder: TdBuildKind[] = [
      'gatling',
      'cryo',
      'mortar',
      'gatling',
      'cryo',
      'gatling',
      'mortar',
      'gatling'
    ];

    // Open with Gatling + Cryo, then place 1 barricade, then fill remaining turrets
    const builtTurrets = turretPads.filter((p) => p.built).length;
    const builtBarricades = barPads.filter((p) => p.built).length;
    if (builtTurrets < 2) {
      for (let i = 0; i < turretPads.length; i++) {
        const pad = turretPads[i];
        if (!pad.built) {
          const kind = buildOrder[i % buildOrder.length];
          if (this.scrap >= TD_BUILD_CONFIGS[kind].cost) {
            this.selectedBuild = kind;
            this.interactWithPad(pad);
          }
          return;
        }
      }
    }
    if (builtBarricades < 1 && barPads.length > 0) {
      const firstBar = barPads[barPads.length - 1];
      if (!firstBar.built) {
        if (this.scrap >= TD_BUILD_CONFIGS.barricade.cost) {
          this.selectedBuild = 'barricade';
          this.interactWithPad(firstBar);
        }
        return;
      }
    }

    for (let i = 0; i < turretPads.length; i++) {
      const pad = turretPads[i];
      if (!pad.built) {
        const kind = buildOrder[i % buildOrder.length];
        if (this.scrap >= TD_BUILD_CONFIGS[kind].cost) {
          this.selectedBuild = kind;
          this.interactWithPad(pad);
        }
        return;
      }
    }

    for (const pad of barPads) {
      if (!pad.built) {
        if (this.scrap >= TD_BUILD_CONFIGS.barricade.cost) {
          this.selectedBuild = 'barricade';
          this.interactWithPad(pad);
        }
        return;
      }
      if (pad.built.hp < pad.built.maxHp * 0.55) {
        this.interactWithPad(pad);
        return;
      }
    }

    for (const pad of turretPads) {
      if (pad.built && pad.built.level < 3) {
        const upCost = TD_BUILD_CONFIGS[pad.built.kind].upgradeCost * pad.built.level;
        if (this.scrap >= upCost) {
          this.interactWithPad(pad);
          return;
        }
      }
    }
  }

  public getHudState(): {
    scrap: number;
    wave: number;
    maxWaves: number;
    selectedBuild: TdBuildKind;
    entranceName: string;
    enemiesLeft: number;
    prepSec: number;
    coreHp: number;
    coreMaxHp: number;
    scoreEarned: number;
  } {
    return {
      scrap: Math.floor(this.scrap),
      wave: this.wave,
      maxWaves: this.maxWaves,
      selectedBuild: this.selectedBuild,
      entranceName: this.entranceName,
      enemiesLeft: this.enemies.length + this.waveQueue.length,
      prepSec: Math.ceil(this.prepTimer),
      coreHp: Math.ceil(this.coreHp),
      coreMaxHp: this.coreMaxHp,
      scoreEarned: this.scoreEarned
    };
  }

  public stop(): void {
    this.active = false;
    this.introActive = false;
    this.introHordeGroup = null;
    this.introHorizonGlow = null;
    this.introHorizonMat = null;
    this.introDropPods = [];
    this.introUnits = [];
    if (this.root) {
      this.disposeArenaTree(this.root);
      this.scene.remove(this.root);
      this.root = null;
    }
    this.gateVisual = null;
    this.pads = [];
    this.enemies = [];
    this.projectiles = [];
    this.waveQueue = [];
    this.animatedDecor = [];
  }
}
