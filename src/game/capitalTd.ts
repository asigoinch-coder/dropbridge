import * as THREE from 'three';
import { instantiateAnimatedRig, type AnimatedRig, type LoadedAssets } from './assets';
import { type PlanetDef, type PlanetId } from './campaign';
import { createContactShadow } from './meshes';
import { SoundController } from './audio';
import { getBiomeFloorTextures } from './textures';
import {
  getEffectiveDamageMult,
  getEffectiveFireRateMult,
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
        [5.0, -11.2],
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
        [-5.4, -11.2],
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
        [-5.0, -11.2],
        [-5.0, -6.4],
        [-2.0, -6.4],
        [-2.0, -1.6],
        [-5.0, -1.6],
        [-5.0, 4.0],
        [0.0, 4.0],
        [0.0, 8.2]
      ],
      [
        [5.0, -11.2],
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
        [5.2, -11.2],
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
const TD_ROAD_WORLD_H = 24;
const TD_ROAD_CENTER_Z = -1.0;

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

  // Uniform 50 px/m across 18m x 24m (z in [-13, +11]) so every 90-degree bend is seamlessly round
  const ppm = 50;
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
      ctx.moveTo(toPxX(pts[0][0]), toPxY(pts[0][1]));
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

  // 3. Inner curb shadow bevel
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.lineWidth = roadPx + 4;
  traceRoads();

  // 4. Seamless continuous asphalt surface
  ctx.strokeStyle = asphaltHex;
  ctx.lineWidth = roadPx;
  traceRoads();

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
  tex.anisotropy = 4;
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

  const wallMat = new THREE.MeshStandardMaterial({
    color: wallHex,
    metalness: 0.65,
    roughness: 0.42
  });
  const doorMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: accentHex,
    emissiveIntensity: 0.38,
    metalness: 0.8,
    roughness: 0.25
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimHex,
    emissive: trimHex,
    emissiveIntensity: 0.35,
    metalness: 0.65,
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
  for (const sx of [-1.85, 1.85]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.5, 1.8), wallMat);
    tower.position.set(sx, 1.75, 0);
    tower.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.35, 1.98), trimMat);
    cap.position.set(sx, 3.6, 0);
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 8),
      new THREE.MeshBasicMaterial({ color: trimHex })
    );
    beacon.position.set(sx, 4.05, 0);
    group.add(tower, cap, beacon);
  }

  // Gate overhead lintel bridge & armored blast doors
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.85, 1.65), wallMat);
  lintel.position.set(0, 3.05, 0);
  const doorL = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.45, 0.42), doorMat);
  doorL.position.set(-0.58, 1.24, 0.05);
  const doorR = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.45, 0.42), doorMat);
  doorR.position.set(0.58, 1.24, 0.05);
  const seam = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 2.4, 0.48),
    new THREE.MeshBasicMaterial({ color: trimHex })
  );
  seam.position.set(0, 1.24, 0.06);

  // Rotating 3D Golden Crown over the City Gate
  const crownPivot = new THREE.Group();
  crownPivot.position.set(0, 4.35, 0);
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.6,
    metalness: 0.85,
    roughness: 0.2
  });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.78, 0.38, 8), goldMat);
  crownPivot.add(band);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.66, 5), goldMat);
    spike.position.set(Math.cos(a) * 0.8, 0.46, Math.sin(a) * 0.8);
    crownPivot.add(spike);
  }

  group.add(wallL, wallR, lintel, doorL, doorR, seam, crownPivot);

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
      crownPivot.position.y = 4.35 + Math.sin(clock * 2.6) * 0.16;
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

export interface TdCallbacks {
  onVictory: (bonusCoins: number, scoreEarned: number) => void;
  onDefeat: (scoreEarned: number) => void;
  onToast: (msg: string) => void;
  onHudDirty: () => void;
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
  private metaSnapshot: MetaUpgrades = { coins: 0, startSquadLevel: 0, damageLevel: 0, fireRateLevel: 0 };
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

  private waveQueue: WaveQueueItem[] = [];
  private spawnTimer = 0;
  private nextEnemyId = 1;
  private autoplayCooldown = 0;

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
    startEntranceIdx?: number
  ): void {
    this.stop();
    this.planet = planet;
    this.assets = assets;
    this.metaSnapshot = { ...meta };
    this.planetScale = 1 + (planet.order - 1) * 0.42 + Math.max(0, zoneLevel - 5) * 0.15;
    this.active = true;
    this.selectedBuild = 'gatling';
    this.scrap = 160 + (planet.order - 1) * 18;
    this.coreMaxHp = 950 + meta.startSquadLevel * 32 + (planet.order - 1) * 160;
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
    this.entranceName = CITY_ENTRANCES[this.entranceIndex].name;

    this.buildArena(planet, CITY_ENTRANCES[this.entranceIndex]);
    this.queueWave(1, CITY_ENTRANCES[this.entranceIndex]);
    this.callbacks.onToast(`🚪 ¡DEFIENDE ${this.entranceName.toUpperCase()} — ${planet.name.toUpperCase()}!`);
    this.callbacks.onHudDirty();
  }

  private buildArena(planet: PlanetDef, layout: EntranceLayout): void {
    if (this.root) {
      this.scene.remove(this.root);
      this.root = null;
    }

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
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(54, 54), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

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

    // Enemy spawn portal arches at each road start
    for (const pts of layout.roads) {
      // Enemy spawn portal arch at road start
      const [sx, sz] = pts[0];
      const portalGroup = new THREE.Group();
      portalGroup.position.set(sx, 0, sz);
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(1.15, 0.14, 8, 18, Math.PI),
        new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          emissive: 0xef4444,
          emissiveIntensity: 0.65,
          metalness: 0.7,
          roughness: 0.35
        })
      );
      arch.position.y = 0.15;
      const core = new THREE.Mesh(
        new THREE.CircleGeometry(1.02, 16),
        new THREE.MeshBasicMaterial({
          color: 0xef4444,
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide
        })
      );
      core.position.y = 0.75;
      portalGroup.add(arch, core);
      group.add(portalGroup);
    }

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
            color: 0x0f172a,
            metalness: 0.65,
            roughness: 0.45
          })
        );
        baseMesh.receiveShadow = true;
        padGroup.add(baseMesh);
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
    const droidCount = 8 + w * 4;
    const mechCount = w === 1 ? 0 : w === 2 ? 2 : w === 3 ? 4 : 6;

    for (let i = 0; i < droidCount; i++) {
      this.waveQueue.push({
        delay: i === 0 ? 0.1 : Math.max(0.45, 1.1 - w * 0.12),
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
    if (!this.active || this.prepTimer <= 0) return;
    this.prepTimer = 0;
    this.scrap += 10;
    this.callbacks.onToast('⚡ ¡OLEADA LANZADA! (+10 ⚙️)');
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
          st.kind === 'barricade' && st.hp < st.maxHp * 0.85
            ? this.scrap >= (TD_BUILD_CONFIGS.barricade.repairCost ?? 20)
            : st.level < 3 && this.scrap >= TD_BUILD_CONFIGS[st.kind].upgradeCost * st.level;
        pad.ringMat.color.setHex(canAct ? 0xfacc15 : 0x38bdf8);
        pad.ringMat.opacity = 0.72;
      }
    }
  }

  public handlePointerClick(ndcX: number, ndcY: number, camera: THREE.Camera): boolean {
    if (!this.active || !this.root) return false;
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
        this.callbacks.onToast(`⚙️ Necesitas ${cfg.cost} de chatarra`);
        return false;
      }
      this.scrap -= cfg.cost;
      pad.built = this.createStructureMesh(pad.def, buildKind, cfg.cost);
      this.root.add(pad.built.root);
      this.vfx.spawnBurst(pad.def.x, 0.7, pad.def.z, 0x38bdf8, 12);
      this.sound.playUpgrade();
      this.syncPadHighlights();
      this.callbacks.onHudDirty();
      return true;
    }

    const st = pad.built;
    const cfg = TD_BUILD_CONFIGS[st.kind];
    if (st.kind === 'barricade' && st.hp < st.maxHp * 0.9) {
      const repCost = cfg.repairCost ?? 20;
      if (this.scrap < repCost) {
        this.callbacks.onToast(`⚙️ Necesitas ${repCost} para reparar`);
        return false;
      }
      this.scrap -= repCost;
      st.hp = st.maxHp;
      this.updateBarricadeVisual(st);
      this.vfx.spawnBurst(pad.def.x, 0.9, pad.def.z, 0x22c55e, 10);
      this.sound.playUpgrade();
      this.syncPadHighlights();
      this.callbacks.onHudDirty();
      return true;
    }

    if (st.level >= 3) {
      this.callbacks.onToast(`⭐ ${cfg.label.toUpperCase()} AL MÁXIMO (NV.3)`);
      return false;
    }
    const upCost = cfg.upgradeCost * st.level;
    if (this.scrap < upCost) {
      this.callbacks.onToast(`⚙️ Necesitas ${upCost} para mejorar`);
      return false;
    }
    this.scrap -= upCost;
    st.investedScrap += upCost;
    st.level += 1;
    if (st.kind === 'barricade') {
      st.maxHp += 260;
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
    this.sound.playUpgrade();
    this.callbacks.onToast(`⬆️ ${cfg.label.toUpperCase()} NV.${st.level}`);
    this.syncPadHighlights();
    this.callbacks.onHudDirty();
    return true;
  }

  private createStructureMesh(pad: PadDef, kind: TdBuildKind, cost: number): BuiltStructure {
    const group = new THREE.Group();
    group.position.set(pad.x, 0.12, pad.z);
    group.rotation.y = pad.rotY;

    if (kind === 'barricade') {
      const metalMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        metalness: 0.72,
        roughness: 0.35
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

      const hpBg = new THREE.Mesh(
        new THREE.PlaneGeometry(1.45, 0.18),
        new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
      );
      hpBg.position.set(0, 1.65, 0);
      const hpFill = new THREE.Mesh(
        new THREE.PlaneGeometry(1.36, 0.12),
        new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide })
      );
      hpFill.position.set(0, 1.65, 0.02);

      group.add(pillarL, pillarR, beam, shieldMesh, hpBg, hpFill);
      const maxHp = Math.round(460 + this.metaSnapshot.startSquadLevel * 18);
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

    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.8, 0.72, 10),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.38 })
    );
    ped.position.y = 0.36;
    ped.castShadow = true;
    group.add(ped);

    const head = new THREE.Group();
    head.position.y = 0.88;
    const accent = kind === 'gatling' ? 0x38bdf8 : kind === 'cryo' ? 0x7dd3fc : 0xf97316;
    const headMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.76,
      roughness: 0.3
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
      tube.rotation.x = Math.PI / 4;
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
    rig.root.add(createContactShadow(kind === 'mech' ? 1.2 : 0.42));
    if (kind === 'mech') rig.root.scale.setScalar(0.54);
    const [sx, sz] = pts[0];
    rig.root.position.set(sx, 0, sz);
    rig.setMode('run');
    this.root.add(rig.root);

    const waveMult = 1 + (this.wave - 1) * 0.24;
    const hp = Math.round((kind === 'mech' ? 290 : 62) * this.planetScale * waveMult);
    this.enemies.push({
      id: this.nextEnemyId++,
      kind,
      roadIndex: roadIndex % layout.roads.length,
      waypointIdx: 1,
      x: sx,
      z: sz,
      hp,
      maxHp: hp,
      speed: kind === 'mech' ? 2.55 : 3.85,
      damage: Math.round((kind === 'mech' ? 32 : 14) * this.planetScale),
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
    this.entranceName = CITY_ENTRANCES[this.entranceIndex].name;
    this.scrap += refunded + 55;
    this.prepTimer = 5.5;
    this.autoplayCooldown = 0.2;

    this.buildArena(this.planet, CITY_ENTRANCES[this.entranceIndex]);
    this.queueWave(this.wave, CITY_ENTRANCES[this.entranceIndex]);
    this.callbacks.onToast(
      `🚪 ¡NUEVO FRENTE: ${this.entranceName.toUpperCase()}! (+${refunded + 55} ⚙️)`
    );
    this.sound.playUpgrade();
    this.callbacks.onHudDirty();
  }

  public update(dt: number, isAutoplay: boolean): void {
    if (!this.active || !this.root) return;
    this.gateVisual?.update(dt);

    const prevScrap = Math.floor(this.scrap);
    this.scrap += dt * 3.8;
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
        const bonus = 140 + Math.round(this.coreHp * 0.12);
        this.active = false;
        this.callbacks.onVictory(bonus, this.scoreEarned + 1200);
        return;
      }
    }

    const layout = CITY_ENTRANCES[this.entranceIndex];
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const en = this.enemies[i];
      en.rig.update(dt);
      if (en.slowTimer > 0) en.slowTimer -= dt;
      if (en.hitFlash > 0) en.hitFlash -= dt;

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

      if (blockingPad && blockingPad.built) {
        en.attackTimer -= dt;
        if (en.attackTimer <= 0) {
          en.attackTimer = 0.65;
          blockingPad.built.hp -= en.damage;
          this.updateBarricadeVisual(blockingPad.built);
          this.vfx.spawnImpactRing(blockingPad.def.x, 0.8, blockingPad.def.z, 0xf97316, 1.0);
          if (blockingPad.built.hp <= 0) {
            this.root.remove(blockingPad.built.root);
            this.vfx.spawnBurst(blockingPad.def.x, 0.9, blockingPad.def.z, 0x38bdf8, 16);
            blockingPad.built = null;
            this.syncPadHighlights();
            this.callbacks.onToast('💥 ¡BARRICADA DESTRUIDA!');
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
      const curSpeed = en.speed * (en.slowTimer > 0 ? 0.58 : 1);
      if (dist < 0.22) {
        en.waypointIdx += 1;
      } else {
        en.x += (dx / dist) * curSpeed * dt;
        en.z += (dz / dist) * curSpeed * dt;
        en.rig.root.position.set(en.x, 0, en.z);
        en.rig.root.rotation.y = Math.atan2(dx, dz);
      }
    }

    const dmgMult = getEffectiveDamageMult(this.metaSnapshot);
    const rateMult = getEffectiveFireRateMult(this.metaSnapshot);
    for (const pad of this.pads) {
      const st = pad.built;
      if (!st || st.kind === 'barricade') continue;
      st.cooldown -= dt;
      const range =
        (st.kind === 'mortar' ? 12.8 : st.kind === 'gatling' ? 8.6 : 8.0) +
        (st.level - 1) * 1.0;

      let bestEnemy: TdEnemy | null = null;
      let bestProgressScore = -999;
      for (const en of this.enemies) {
        const d = Math.hypot(en.x - pad.def.x, en.z - pad.def.z);
        const progressScore = en.waypointIdx * 100 + en.z;
        if (d <= range && progressScore > bestProgressScore) {
          bestProgressScore = progressScore;
          bestEnemy = en;
        }
      }

      if (bestEnemy && st.head) {
        st.head.rotation.y = Math.atan2(pad.def.x - bestEnemy.x, pad.def.z - bestEnemy.z);
        if (st.cooldown <= 0) {
          const lvlScale = 1 + (st.level - 1) * 0.55;
          if (st.kind === 'gatling') {
            st.cooldown = 0.22 / rateMult;
            this.spawnProjectile(
              pad.def.x,
              1.3,
              pad.def.z,
              bestEnemy,
              19 * dmgMult * lvlScale,
              0x38bdf8,
              false,
              false,
              0
            );
          } else if (st.kind === 'cryo') {
            st.cooldown = 0.42 / rateMult;
            this.spawnProjectile(
              pad.def.x,
              1.4,
              pad.def.z,
              bestEnemy,
              14 * dmgMult * lvlScale,
              0x7dd3fc,
              false,
              true,
              0
            );
          } else {
            st.cooldown = 1.38 / rateMult;
            this.spawnProjectile(
              pad.def.x,
              1.6,
              pad.def.z,
              bestEnemy,
              68 * dmgMult * lvlScale,
              0xf97316,
              true,
              false,
              3.4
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
          this.vfx.spawnImpactRing(pr.x, 0.35, pr.z, pr.color, pr.splashRadius * 0.85);
          this.vfx.spawnBurst(pr.x, 0.55, pr.z, pr.color, 12);
          for (let j = this.enemies.length - 1; j >= 0; j--) {
            const en = this.enemies[j];
            if (Math.hypot(en.x - pr.x, en.z - pr.z) <= pr.splashRadius) {
              this.damageEnemy(j, pr.damage, false);
            }
          }
        } else if (directHitIdx >= 0) {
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
    if (applySlow) en.slowTimer = 2.4;
    if (en.hp <= 0) {
      this.scrap += en.kind === 'mech' ? 38 : 13;
      this.scoreEarned += en.kind === 'mech' ? 120 : 30;
      this.kills += 1;
      this.vfx.spawnBurst(en.x, 1.0, en.z, applySlow ? 0x7dd3fc : 0xf97316, 9);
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
      const flight = Math.max(0.42, Math.min(0.92, dist / 15));
      vx = dx / flight;
      vz = dz / flight;
      vy = (0.3 - sy) / flight + 0.5 * 18 * flight;
      life = flight + 0.25;
    } else {
      const speed = 28;
      vx = (dx / dist) * speed;
      vz = (dz / dist) * speed;
      vy = ((1.0 - sy) / dist) * speed;
      life = 1.1;
    }

    const mesh = new THREE.Mesh(
      isMortar ? new THREE.SphereGeometry(0.28, 8, 8) : new THREE.SphereGeometry(0.14, 6, 6),
      new THREE.MeshBasicMaterial({ color })
    );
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

    const turretPads = this.pads.filter((p) => p.def.slotType === 'turret');
    const buildOrder: TdBuildKind[] = ['gatling', 'cryo', 'mortar', 'gatling', 'cryo', 'gatling'];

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

    const barPads = this.pads.filter((p) => p.def.slotType === 'barricade');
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
    if (this.root) {
      this.scene.remove(this.root);
      this.root = null;
    }
    this.gateVisual = null;
    this.pads = [];
    this.enemies = [];
    this.projectiles = [];
    this.waveQueue = [];
  }
}
