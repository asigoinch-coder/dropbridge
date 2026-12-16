import * as THREE from 'three';
import { instantiateAnimatedRig, type AnimatedRig, type LoadedAssets } from './assets';
import { type PlanetDef, type PlanetId } from './campaign';
import { createContactShadow, createDefenseFortressMesh, type DefenseFortressVisual } from './meshes';
import { SoundController } from './audio';
import { getBiomeFloorTextures, getBiomeRoadTextures } from './textures';
import {
  getEffectiveDamageMult,
  getEffectiveFireRateMult,
  TD_BUILD_CONFIGS,
  type MetaUpgrades,
  type TdBuildKind
} from './types';
import { VfxManager } from './vfx';

type RoadIndex = 0 | 1 | 2;

const TD_ROADS: Array<Array<[number, number]>> = [
  // Road 0 (Left curving in)
  [
    [-5.6, -16.5],
    [-5.0, -8.5],
    [-4.0, -1.5],
    [-2.7, 4.2],
    [-1.2, 10.2]
  ],
  // Road 1 (Center straight highway)
  [
    [0, -16.5],
    [0, -8.5],
    [0, -1.5],
    [0, 4.2],
    [0, 10.2]
  ],
  // Road 2 (Right curving in)
  [
    [5.6, -16.5],
    [5.0, -8.5],
    [4.0, -1.5],
    [2.7, 4.2],
    [1.2, 10.2]
  ]
];

interface PadDef {
  id: number;
  slotType: 'turret' | 'barricade';
  roadIndex?: RoadIndex;
  x: number;
  z: number;
  rotY: number;
}

const TD_PADS: PadDef[] = [
  // 8 Flanking Turret Pads fitted cleanly inside 9:16 portrait frustum
  { id: 0, slotType: 'turret', x: -7.2, z: -7.2, rotY: 0 },
  { id: 1, slotType: 'turret', x: -2.5, z: -7.2, rotY: 0 },
  { id: 2, slotType: 'turret', x: 2.5, z: -7.2, rotY: 0 },
  { id: 3, slotType: 'turret', x: 7.2, z: -7.2, rotY: 0 },
  { id: 4, slotType: 'turret', x: -5.9, z: 0.6, rotY: 0 },
  { id: 5, slotType: 'turret', x: -1.9, z: 0.6, rotY: 0 },
  { id: 6, slotType: 'turret', x: 1.9, z: 0.6, rotY: 0 },
  { id: 7, slotType: 'turret', x: 5.9, z: 0.6, rotY: 0 },
  // 6 Road Barricade Slots (2 per road)
  { id: 8, slotType: 'barricade', roadIndex: 0, x: -4.55, z: -5.4, rotY: -0.15 },
  { id: 9, slotType: 'barricade', roadIndex: 0, x: -2.85, z: 3.6, rotY: -0.24 },
  { id: 10, slotType: 'barricade', roadIndex: 1, x: 0, z: -5.4, rotY: 0 },
  { id: 11, slotType: 'barricade', roadIndex: 1, x: 0, z: 3.6, rotY: 0 },
  { id: 12, slotType: 'barricade', roadIndex: 2, x: 4.55, z: -5.4, rotY: 0.15 },
  { id: 13, slotType: 'barricade', roadIndex: 2, x: 2.85, z: 3.6, rotY: 0.24 }
];

interface BuiltStructure {
  kind: TdBuildKind;
  level: number;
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
  roadIndex: RoadIndex;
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
  roadIndex: RoadIndex;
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
  private crownPivot: THREE.Group | null = null;
  private fortressVisual: DefenseFortressVisual | null = null;
  private pads: PadSlotState[] = [];
  private enemies: TdEnemy[] = [];
  private projectiles: TdProjectile[] = [];
  private raycaster = new THREE.Raycaster();
  private clock = 0;

  private planetId: PlanetId = 'valkar';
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
  public prepTimer = 4.0;
  public scoreEarned = 0;
  public kills = 0;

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
    assets: LoadedAssets
  ): void {
    this.stop();
    this.assets = assets;
    this.planetId = planet.id;
    this.metaSnapshot = { ...meta };
    this.planetScale = 1 + (planet.order - 1) * 0.42 + Math.max(0, zoneLevel - 5) * 0.15;
    this.active = true;
    this.selectedBuild = 'gatling';
    this.scrap = 155 + (planet.order - 1) * 18;
    this.coreMaxHp = 950 + meta.startSquadLevel * 32 + (planet.order - 1) * 160;
    this.coreHp = this.coreMaxHp;
    this.wave = 1;
    this.prepTimer = 4.0;
    this.scoreEarned = 0;
    this.kills = 0;
    this.clock = 0;
    this.autoplayCooldown = 0.25;

    this.buildArena(planet);
    this.queueWave(1);
    this.callbacks.onToast(`👑 ¡DEFIENDE LA CAPITAL DE ${planet.name.toUpperCase()}!`);
    this.callbacks.onHudDirty();
  }

  private buildArena(planet: PlanetDef): void {
    const group = new THREE.Group();
    const floorTex = getBiomeFloorTextures(planet.id);
    const roadTex = getBiomeRoadTextures(planet.id);

    // Wide battlefield ground
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex.map,
      bumpMap: floorTex.bumpMap,
      bumpScale: 0.16,
      roughness: 0.9,
      metalness: 0.08
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(54, 56), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    // 3 Converging roads rendered as angled highway segments
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex.map,
      bumpMap: roadTex.bumpMap,
      bumpScale: 0.05,
      emissiveMap: roadTex.emissiveMap ?? undefined,
      emissive: roadTex.emissiveMap ? new THREE.Color(planet.biome.accentColor) : new THREE.Color(0x000000),
      emissiveIntensity: roadTex.emissiveMap ? 0.5 : 0,
      roughness: 0.72,
      metalness: 0.2
    });
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: planet.biome.accentColor,
      emissiveIntensity: 0.22,
      roughness: 0.6,
      metalness: 0.55
    });

    for (const pts of TD_ROADS) {
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, z1] = pts[i];
        const [x2, z2] = pts[i + 1];
        const len = Math.hypot(x2 - x1, z2 - z1);
        const mx = (x1 + x2) * 0.5;
        const mz = (z1 + z2) * 0.5;
        const ang = Math.atan2(x2 - x1, z2 - z1);

        const seg = new THREE.Group();
        seg.position.set(mx, 0.025, mz);
        seg.rotation.y = ang;

        const deck = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.05, len + 0.5), roadMat);
        deck.receiveShadow = true;
        seg.add(deck);

        const curbL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, len + 0.5), curbMat);
        curbL.position.set(-1.02, 0.05, 0);
        const curbR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, len + 0.5), curbMat);
        curbR.position.set(1.02, 0.05, 0);
        seg.add(curbL, curbR);
        group.add(seg);
      }

      // Glowing enemy invasion portal at road start
      const [sx, sz] = pts[0];
      const portalGroup = new THREE.Group();
      portalGroup.position.set(sx, 0, sz);
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(1.45, 0.18, 8, 20, Math.PI),
        new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          emissive: 0xef4444,
          emissiveIntensity: 0.6,
          metalness: 0.7,
          roughness: 0.35
        })
      );
      arch.position.y = 0.2;
      const core = new THREE.Mesh(
        new THREE.CircleGeometry(1.3, 18),
        new THREE.MeshBasicMaterial({
          color: 0xef4444,
          transparent: true,
          opacity: 0.42,
          side: THREE.DoubleSide
        })
      );
      core.position.y = 0.95;
      portalGroup.add(arch, core);
      group.add(portalGroup);
    }

    // Capital Core Fortress at southern convergence + 3D Golden Crown
    const fortress = createDefenseFortressMesh(planet.id);
    fortress.group.position.set(0, 0, 11.4);
    group.add(fortress.group);
    this.fortressVisual = fortress;

    const crownPivot = new THREE.Group();
    crownPivot.position.set(0, 4.9, 11.4);
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.55,
      metalness: 0.85,
      roughness: 0.22
    });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.95, 0.42, 8), goldMat);
    crownPivot.add(band);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.78, 5), goldMat);
      spike.position.set(Math.cos(a) * 0.96, 0.54, Math.sin(a) * 0.96);
      crownPivot.add(spike);
    }
    group.add(crownPivot);
    this.crownPivot = crownPivot;

    // 14 Interactive Build Pads (8 Turrets + 6 Barricades)
    this.pads = [];
    for (const def of TD_PADS) {
      const isBarricade = def.slotType === 'barricade';
      const padGroup = new THREE.Group();
      padGroup.position.set(def.x, 0.06, def.z);
      padGroup.rotation.y = def.rotY;

      const baseMat = new THREE.MeshStandardMaterial({
        color: isBarricade ? 0x1e293b : 0x0f172a,
        metalness: 0.65,
        roughness: 0.45
      });
      const baseGeo = isBarricade
        ? new THREE.BoxGeometry(2.05, 0.08, 1.0)
        : new THREE.CylinderGeometry(1.02, 1.16, 0.14, 12);
      const baseMesh = new THREE.Mesh(baseGeo, baseMat);
      baseMesh.receiveShadow = true;
      padGroup.add(baseMesh);

      const ringGeo = isBarricade
        ? new THREE.RingGeometry(0.95, 1.18, 4)
        : new THREE.RingGeometry(0.92, 1.16, 20);
      const ringMat = new THREE.MeshBasicMaterial({
        color: isBarricade ? 0xfacc15 : 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      if (isBarricade) ringMesh.rotation.z = Math.PI / 4;
      ringMesh.position.y = 0.08;
      padGroup.add(ringMesh);

      // Generous invisible collider cylinder so clicks/taps hit reliably
      const hitMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.65, 1.65, 1.4, 10),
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

  private queueWave(w: number): void {
    this.waveQueue = [];
    const droidCount = 6 + w * 3;
    const mechCount = w === 1 ? 0 : w === 2 ? 2 : w === 3 ? 4 : 6;
    let timeAcc = 0;

    for (let i = 0; i < droidCount; i++) {
      this.waveQueue.push({
        delay: i === 0 ? 0.1 : Math.max(0.55, 1.35 - w * 0.16),
        kind: 'droid',
        roadIndex: (i % 3) as RoadIndex
      });
    }
    for (let m = 0; m < mechCount; m++) {
      const insertIdx = Math.min(
        this.waveQueue.length,
        Math.floor(((m + 1) / (mechCount + 1)) * this.waveQueue.length)
      );
      this.waveQueue.splice(insertIdx, 0, {
        delay: 1.4,
        kind: 'mech',
        roadIndex: ((m + w) % 3) as RoadIndex
      });
    }
    void timeAcc;
    this.spawnTimer = 0.25;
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
        pad.ringMat.color.setHex(
          matches ? (this.scrap >= cfg.cost ? 0x22c55e : 0xfbbf24) : 0x475569
        );
        pad.ringMat.opacity = matches ? 0.85 : 0.25;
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
      pad.built = this.createStructureMesh(pad.def, buildKind);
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
    st.level += 1;
    if (st.kind === 'barricade') {
      st.maxHp += 260;
      st.hp = st.maxHp;
      this.updateBarricadeVisual(st);
    } else {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.78 - st.level * 0.08, 0.08, 6, 16),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.45 + st.level * 0.34;
      st.root.add(band);
    }
    this.vfx.spawnBurst(pad.def.x, 1.1, pad.def.z, 0xfacc15, 14);
    this.sound.playUpgrade();
    this.callbacks.onToast(`⬆️ ${cfg.label.toUpperCase()} NV.${st.level}`);
    this.syncPadHighlights();
    this.callbacks.onHudDirty();
    return true;
  }

  private createStructureMesh(pad: PadDef, kind: TdBuildKind): BuiltStructure {
    const group = new THREE.Group();
    group.position.set(pad.x, 0.12, pad.z);
    group.rotation.y = pad.rotY;

    if (kind === 'barricade') {
      const metalMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        metalness: 0.72,
        roughness: 0.35
      });
      const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.35, 0.75), metalMat);
      pillarL.position.set(-1.15, 0.68, 0);
      const pillarR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.35, 0.75), metalMat);
      pillarR.position.set(1.15, 0.68, 0);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.45, 0.55), metalMat);
      beam.position.set(0, 0.32, 0);
      const shieldMesh = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 0.95, 0.16),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.52 })
      );
      shieldMesh.position.set(0, 0.85, 0);

      // Tiny overhead HP bar
      const hpBg = new THREE.Mesh(
        new THREE.PlaneGeometry(1.7, 0.18),
        new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
      );
      hpBg.position.set(0, 1.78, 0);
      const hpFill = new THREE.Mesh(
        new THREE.PlaneGeometry(1.6, 0.12),
        new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide })
      );
      hpFill.position.set(0, 1.78, 0.02);

      group.add(pillarL, pillarR, beam, shieldMesh, hpBg, hpFill);
      const maxHp = Math.round(420 + this.metaSnapshot.startSquadLevel * 18);
      return {
        kind,
        level: 1,
        hp: maxHp,
        maxHp,
        cooldown: 0,
        root: group,
        shieldMesh,
        hpFill
      };
    }

    // Turret base pedestal
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.86, 0.75, 10),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.38 })
    );
    ped.position.y = 0.38;
    ped.castShadow = true;
    group.add(ped);

    const head = new THREE.Group();
    head.position.y = 0.92;
    const accent = kind === 'gatling' ? 0x38bdf8 : kind === 'cryo' ? 0x7dd3fc : 0xf97316;
    const headMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.76,
      roughness: 0.3
    });
    const glowMat = new THREE.MeshBasicMaterial({ color: accent });

    if (kind === 'gatling') {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.56, 1.0), headMat);
      const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.15, 8), headMat);
      b1.rotation.x = Math.PI / 2;
      b1.position.set(-0.22, 0.02, -0.75);
      const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.15, 8), headMat);
      b2.rotation.x = Math.PI / 2;
      b2.position.set(0.22, 0.02, -0.75);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), glowMat);
      tip.position.set(0, 0.32, 0);
      head.add(pod, b1, b2, tip);
    } else if (kind === 'cryo') {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.56, 0.6, 8), headMat);
      const spire = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), glowMat);
      spire.position.set(0, 0.55, 0);
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.95, 8), glowMat);
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.set(0, 0.1, -0.68);
      head.add(pod, spire, nozzle);
    } else {
      // Mortar artillery tube
      const pod = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.62, 1.1), headMat);
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 1.25, 10), headMat);
      tube.rotation.x = Math.PI / 4;
      tube.position.set(0, 0.48, -0.35);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.07, 6, 14), glowMat);
      ring.rotation.x = Math.PI / 4;
      ring.position.set(0, 0.92, -0.78);
      head.add(pod, tube, ring);
    }

    group.add(head);
    return { kind, level: 1, hp: 100, maxHp: 100, cooldown: 0.15, root: group, head };
  }

  private updateBarricadeVisual(st: BuiltStructure): void {
    const ratio = Math.max(0, Math.min(1, st.hp / Math.max(1, st.maxHp)));
    if (st.hpFill) {
      st.hpFill.scale.x = Math.max(0.01, ratio);
      st.hpFill.position.x = -(1 - ratio) * 0.8;
      (st.hpFill.material as THREE.MeshBasicMaterial).color.setHex(
        ratio > 0.5 ? 0x22c55e : ratio > 0.25 ? 0xfacc15 : 0xef4444
      );
    }
    if (st.shieldMesh) {
      (st.shieldMesh.material as THREE.MeshBasicMaterial).opacity = 0.2 + ratio * 0.45;
    }
  }

  private spawnEnemy(kind: 'droid' | 'mech', roadIndex: RoadIndex): void {
    if (!this.assets || !this.root) return;
    const rig = instantiateAnimatedRig(
      kind === 'mech' ? this.assets.boss : this.assets.droid,
      null,
      kind === 'mech' ? 'boss' : 'enemy',
      this.planetId
    );
    rig.root.add(createContactShadow(kind === 'mech' ? 1.3 : 0.44));
    if (kind === 'mech') rig.root.scale.setScalar(0.58);
    const [sx, sz] = TD_ROADS[roadIndex][0];
    rig.root.position.set(sx, 0, sz);
    rig.setMode('run');
    this.root.add(rig.root);

    const waveMult = 1 + (this.wave - 1) * 0.26;
    const hp = Math.round((kind === 'mech' ? 320 : 72) * this.planetScale * waveMult);
    this.enemies.push({
      id: this.nextEnemyId++,
      kind,
      roadIndex,
      waypointIdx: 1,
      x: sx,
      z: sz,
      hp,
      maxHp: hp,
      speed: kind === 'mech' ? 2.15 : 3.2,
      damage: Math.round((kind === 'mech' ? 36 : 16) * this.planetScale),
      attackTimer: 0.35,
      slowTimer: 0,
      hitFlash: 0,
      rig
    });
  }

  public update(dt: number, isAutoplay: boolean): void {
    if (!this.active || !this.root) return;
    this.clock += dt;

    if (this.crownPivot) {
      this.crownPivot.rotation.y += dt * 1.4;
      this.crownPivot.position.y = 4.9 + Math.sin(this.clock * 2.5) * 0.2;
    }
    this.fortressVisual?.update(dt);

    // Passive scrap trickle
    const prevScrap = Math.floor(this.scrap);
    this.scrap += dt * 3.8;
    if (Math.floor(this.scrap) !== prevScrap) {
      this.syncPadHighlights();
    }

    if (isAutoplay) {
      this.runAutoplay(dt);
    }

    // Wave countdown / spawning
    if (this.prepTimer > 0) {
      this.prepTimer = Math.max(0, this.prepTimer - dt);
    } else if (this.waveQueue.length > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const next = this.waveQueue.shift()!;
        this.spawnEnemy(next.kind, next.roadIndex);
        this.spawnTimer = this.waveQueue[0]?.delay ?? 0.8;
      }
    } else if (this.enemies.length === 0) {
      if (this.wave < this.maxWaves) {
        this.wave += 1;
        this.prepTimer = 2.6;
        this.scrap += 45;
        this.queueWave(this.wave);
        this.callbacks.onToast(`🌊 ¡OLEADA ${this.wave}/${this.maxWaves} EN CAMINO! (+45 ⚙️)`);
        this.syncPadHighlights();
      } else {
        const bonus = 140 + Math.round(this.coreHp * 0.12);
        this.active = false;
        this.callbacks.onVictory(bonus, this.scoreEarned + 1200);
        return;
      }
    }

    // Move / fight enemies along road waypoints & against road barricades
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const en = this.enemies[i];
      en.rig.update(dt);
      if (en.slowTimer > 0) en.slowTimer -= dt;
      if (en.hitFlash > 0) en.hitFlash -= dt;

      // Check blocking intact barricade on this road ahead of enemy
      let blockingPad: PadSlotState | null = null;
      for (const pad of this.pads) {
        if (
          pad.def.slotType === 'barricade' &&
          pad.def.roadIndex === en.roadIndex &&
          pad.built &&
          en.z < pad.def.z + 0.5 &&
          Math.hypot(pad.def.x - en.x, pad.def.z - en.z) < 1.65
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

      const pts = TD_ROADS[en.roadIndex];
      const target = pts[en.waypointIdx];
      if (!target) {
        // Reached Capital Fortress Core!
        this.coreHp = Math.max(0, this.coreHp - en.damage * 3.2);
        this.fortressVisual?.flash();
        this.vfx.spawnBurst(en.x, 1.2, 10.6, 0xef4444, 12);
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

    // Update Turrets
    const dmgMult = getEffectiveDamageMult(this.metaSnapshot);
    const rateMult = getEffectiveFireRateMult(this.metaSnapshot);
    for (const pad of this.pads) {
      const st = pad.built;
      if (!st || st.kind === 'barricade') continue;
      st.cooldown -= dt;
      const range =
        (st.kind === 'mortar' ? 14.5 : st.kind === 'gatling' ? 10.0 : 9.2) +
        (st.level - 1) * 1.1;

      let bestEnemy: TdEnemy | null = null;
      let bestProgressZ = -999;
      for (const en of this.enemies) {
        const d = Math.hypot(en.x - pad.def.x, en.z - pad.def.z);
        if (d <= range && en.z > bestProgressZ) {
          bestProgressZ = en.z;
          bestEnemy = en;
        }
      }

      if (bestEnemy && st.head) {
        st.head.rotation.y = Math.atan2(pad.def.x - bestEnemy.x, pad.def.z - bestEnemy.z);
        if (st.cooldown <= 0) {
          const lvlScale = 1 + (st.level - 1) * 0.52;
          if (st.kind === 'gatling') {
            st.cooldown = 0.24 / rateMult;
            this.spawnProjectile(
              pad.def.x,
              1.35,
              pad.def.z,
              bestEnemy,
              18 * dmgMult * lvlScale,
              0x38bdf8,
              false,
              false,
              0
            );
          } else if (st.kind === 'cryo') {
            st.cooldown = 0.44 / rateMult;
            this.spawnProjectile(
              pad.def.x,
              1.45,
              pad.def.z,
              bestEnemy,
              13 * dmgMult * lvlScale,
              0x7dd3fc,
              false,
              true,
              0
            );
          } else {
            st.cooldown = 1.42 / rateMult;
            this.spawnProjectile(
              pad.def.x,
              1.65,
              pad.def.z,
              bestEnemy,
              64 * dmgMult * lvlScale,
              0xf97316,
              true,
              false,
              3.5
            );
          }
        }
      }
    }

    // Move projectiles & resolve hits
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
      this.vfx.spawnTumble(en.rig.root, en.kind === 'mech' ? 0.6 : 1);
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
      const flight = Math.max(0.45, Math.min(0.95, dist / 15));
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
    this.autoplayCooldown = 0.25;

    // 1. Place center/flank turrets first, then front barricades, then upgrades
    const priorityTurrets: Array<{ id: number; kind: TdBuildKind }> = [
      { id: 1, kind: 'gatling' },
      { id: 2, kind: 'cryo' },
      { id: 5, kind: 'mortar' },
      { id: 6, kind: 'gatling' },
      { id: 0, kind: 'gatling' },
      { id: 3, kind: 'cryo' }
    ];
    for (const step of priorityTurrets) {
      const pad = this.pads.find((p) => p.def.id === step.id);
      if (pad && !pad.built) {
        if (this.scrap >= TD_BUILD_CONFIGS[step.kind].cost) {
          this.selectedBuild = step.kind;
          this.interactWithPad(pad);
        }
        return;
      }
    }
    // Road barricades (front row 8, 10, 12)
    for (const id of [10, 8, 12, 11]) {
      const pad = this.pads.find((p) => p.def.id === id);
      if (pad && !pad.built) {
        if (this.scrap >= TD_BUILD_CONFIGS.barricade.cost) {
          this.selectedBuild = 'barricade';
          this.interactWithPad(pad);
        }
        return;
      }
      if (pad?.built && pad.built.hp < pad.built.maxHp * 0.6) {
        this.interactWithPad(pad);
        return;
      }
    }
    // Upgrade existing turrets
    for (const pad of this.pads) {
      if (pad.built && pad.built.kind !== 'barricade' && pad.built.level < 3) {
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
    this.fortressVisual = null;
    this.crownPivot = null;
    this.pads = [];
    this.enemies = [];
    this.projectiles = [];
    this.waveQueue = [];
  }
}
