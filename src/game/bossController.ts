import * as THREE from 'three';
import { instantiateAnimatedRig, type AnimatedRig, type LoadedAssets } from './assets';
import { SoundController } from './audio';
import type { PlanetId } from './campaign';
import { localizeCityName, t, tPlace } from './i18n';
import { createContactShadow } from './meshes';
import type { BossArchetype } from './types';
import { VfxManager } from './vfx';

export interface BossCallbacks {
  onHitArea: (worldX: number, worldZ: number, radius: number, effectColor: number, toastPrefix?: string) => number;
  onHitLane: (laneX: number, halfWidth: number, zMin: number, zMax: number, effectColor: number, toastPrefix?: string) => void;
  onBossDefeated: () => void;
  onToast: (msg: string) => void;
  onTelemetryHit: () => void;
}

interface BiomeBossPalette {
  primary: number;
  glow: number;
  hazard: number;
  armor: number;
  titleSuffix: string;
}

const BOSS_BIOME_PALETTE: Record<PlanetId, BiomeBossPalette> = {
  valkar: {
    primary: 0xef4444,
    glow: 0xfacc15,
    hazard: 0xff3b30,
    armor: 0x27272a,
    titleSuffix: 'ESCARLATA'
  },
  kryos: {
    primary: 0x38bdf8,
    glow: 0xe0f2fe,
    hazard: 0x0ea5e9,
    armor: 0x16324f,
    titleSuffix: 'GLACIAL'
  },
  pyros: {
    primary: 0xf97316,
    glow: 0xfde047,
    hazard: 0xff5500,
    armor: 0x1c1412,
    titleSuffix: 'ÍGNEO'
  },
  nexo: {
    primary: 0xc026d3,
    glow: 0x22d3ee,
    hazard: 0xe879f9,
    armor: 0x1e1b4b,
    titleSuffix: 'CUÁNTICO'
  }
};

export function getPlanetFinalBossConfig(planetId: PlanetId): {
  archetype: BossArchetype;
  name: string;
  subtitle: string;
} {
  switch (planetId) {
    case 'valkar':
      return {
        archetype: 'mortar',
        name: t('boss_name_valkar_final'),
        subtitle: t('boss_sub_valkar_final')
      };
    case 'kryos':
      return {
        archetype: 'shielder',
        name: t('boss_name_kryos_final'),
        subtitle: t('boss_sub_kryos_final')
      };
    case 'pyros':
      return {
        archetype: 'brawler',
        name: t('boss_name_pyros_final'),
        subtitle: t('boss_sub_pyros_final')
      };
    default:
      return {
        archetype: 'sweeper',
        name: t('boss_name_nexo_final'),
        subtitle: t('boss_sub_nexo_final')
      };
  }
}

export function getBossArchetypeIntro(
  archetype: BossArchetype,
  planetId: PlanetId,
  cityName: string,
  zoneLevel: number
): { name: string; subtitle: string } {
  const suffix = tPlace(BOSS_BIOME_PALETTE[planetId].titleSuffix);
  switch (archetype) {
    case 'mortar':
      return {
        name: `${t('boss_arch_mortar')} ${suffix}`,
        subtitle: t('boss_sub_mortar')
      };
    case 'brawler':
      return {
        name: `${t('boss_arch_brawler')} ${suffix}`,
        subtitle: t('boss_sub_brawler')
      };
    case 'shielder':
      return {
        name: `${t('boss_arch_shielder')} ${suffix}`,
        subtitle: t('boss_sub_shielder')
      };
    case 'sweeper':
      return {
        name: `${t('boss_arch_sweeper')} ${suffix}`,
        subtitle: t('boss_sub_sweeper')
      };
    default:
      return {
        name: `${t('boss_arch_striker')} ${suffix}`,
        subtitle: t('boss_sub_default', { city: localizeCityName(cityName).toUpperCase(), lvl: zoneLevel })
      };
  }
}

interface BossOrb {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  life: number;
}

interface MortarStrike {
  rocket: THREE.Group;
  reticle: THREE.Group;
  fillDisc: THREE.Mesh;
  beacon: THREE.Mesh;
  startX: number;
  startY: number;
  startZ: number;
  targetX: number;
  targetZ: number;
  elapsed: number;
  duration: number;
}

interface BrawlerArm {
  side: -1 | 1;
  group: THREE.Group;
  hpBarFill: THREE.Mesh;
  laneWarn: THREE.Mesh;
  hp: number;
  maxHp: number;
  alive: boolean;
  hitFlash: number;
  baseOffsetX: number;
  worldX: number;
  state: 'idle' | 'windup' | 'punch' | 'recover';
  stateTimer: number;
  punchX: number;
  punchZ: number;
  didHit: boolean;
}

interface ShieldPanel {
  mesh: THREE.Mesh;
  angleOffset: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  hitFlash: number;
  worldX: number;
  worldZ: number;
}

export class BossEncounterController {
  private readonly scene: THREE.Scene;
  private readonly vfx: VfxManager;
  private readonly sound: SoundController;
  private readonly callbacks: BossCallbacks;

  private worldGroup: THREE.Group | null = null;
  private rig: AnimatedRig | null = null;
  private torsoArmorRing: THREE.Mesh | null = null;
  private emitterOrb: THREE.Mesh | null = null;
  private laserBeam: THREE.Mesh | null = null;
  private laserWarn: THREE.Mesh | null = null;

  private orbs: BossOrb[] = [];
  private mortars: MortarStrike[] = [];
  private arms: BrawlerArm[] = [];
  private shields: ShieldPanel[] = [];

  private archetype: BossArchetype = 'striker';
  private palette: BiomeBossPalette = BOSS_BIOME_PALETTE.valkar;
  private zoneLevel = 1;
  private cityName = '';
  private baseScale = 0.9;
  private isPlanetFinal = false;

  public bossX = 0;
  public bossZ = -16.2;
  public hp = 0;
  public maxHp = 0;

  private hitFlash = 0;
  private attackTimer = 0.7;
  private secondaryTimer = 1.6;
  private staggerTimer = 0;
  private deflectHintShown = false;
  private shieldRechargeUsed = false;

  // Sweeper laser state
  private sweepState: 'idle' | 'charge' | 'sweep' = 'idle';
  private sweepTimer = 0;
  private sweepStartX = -3.4;
  private sweepEndX = 2.0;
  private sweepCurrentX = 0;
  private sweepTickCd = 0;

  constructor(
    scene: THREE.Scene,
    vfx: VfxManager,
    sound: SoundController,
    callbacks: BossCallbacks
  ) {
    this.scene = scene;
    this.vfx = vfx;
    this.sound = sound;
    this.callbacks = callbacks;
  }

  public start(
    planetId: PlanetId,
    archetype: BossArchetype,
    zoneLevel: number,
    globalCity: number,
    planetIdx: number,
    cityName: string,
    assets: LoadedAssets,
    isPlanetFinal = false
  ): void {
    this.stop();

    this.archetype = archetype;
    this.palette = BOSS_BIOME_PALETTE[planetId];
    this.zoneLevel = zoneLevel;
    this.cityName = cityName;
    this.isPlanetFinal = isPlanetFinal;
    this.baseScale = (0.85 + zoneLevel * 0.05) * (isPlanetFinal ? 1.32 : 1);
    this.bossX = 0;
    this.bossZ = -16.2;
    this.hitFlash = 0;
    this.attackTimer = archetype === 'mortar' ? 0.5 : 0.75;
    this.secondaryTimer = 1.45;
    this.staggerTimer = 0;
    this.deflectHintShown = false;
    this.shieldRechargeUsed = false;
    this.sweepState = 'idle';
    this.sweepTimer = 0;
    this.sweepTickCd = 0;

    // Smooth progressive HP curve: firmer Z1 opener, gentler per-zoneLevel spike for Lv3+
    const rawHp = 1550 + zoneLevel * 820 + globalCity * 580 + planetIdx * 1550;
    const hpMult =
      (archetype === 'brawler' ? 0.78 : archetype === 'shielder' ? 0.86 : 1.0) *
      (isPlanetFinal ? 1.15 : 1.0);
    this.maxHp = Math.round(rawHp * hpMult);
    this.hp = this.maxHp;

    const worldGroup = new THREE.Group();
    this.worldGroup = worldGroup;

    const rig = instantiateAnimatedRig(assets.boss, null, 'boss', planetId);
    rig.root.userData.skipDispose = true;
    rig.root.add(createContactShadow(isPlanetFinal ? 2.25 : 1.65));
    rig.root.scale.setScalar(this.baseScale);
    rig.root.rotation.y = Math.PI;
    rig.root.position.set(this.bossX, 0, this.bossZ);
    worldGroup.add(rig.root);
    this.rig = rig;

    if (isPlanetFinal) {
      this.buildImperialCrown(rig.modelWrapper);
    }
    if (archetype === 'mortar') {
      this.buildMortarPods(rig.modelWrapper);
    } else if (archetype === 'brawler') {
      this.buildBrawlerArms(worldGroup, rig.modelWrapper);
    } else if (archetype === 'shielder') {
      this.buildShieldPanels(worldGroup);
    } else if (archetype === 'sweeper') {
      this.buildSweeperCannon(worldGroup, rig.modelWrapper);
    }

    this.scene.add(worldGroup);
  }

  private buildImperialCrown(attachTo: THREE.Group): void {
    const crownGroup = new THREE.Group();
    crownGroup.userData.disposableBossProp = true;
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.75,
      metalness: 0.9,
      roughness: 0.2
    });
    const haloMat = new THREE.MeshBasicMaterial({
      color: this.palette.glow,
      transparent: true,
      opacity: 0.82
    });
    const outerHalo = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.08, 8, 32), goldMat);
    outerHalo.position.set(0, 3.25, 0.48);
    const innerHalo = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.06, 8, 28), haloMat);
    innerHalo.position.set(0, 3.25, 0.5);
    crownGroup.add(outerHalo, innerHalo);
    for (let i = 0; i < 5; i++) {
      const a = -0.85 + (i / 4) * 1.7;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.16, i === 2 ? 0.86 : 0.58, 4), goldMat);
      spike.position.set(Math.sin(a) * 1.72, 3.25 + Math.cos(a) * 1.78, 0.48);
      spike.rotation.z = -a;
      crownGroup.add(spike);
    }
    attachTo.add(crownGroup);
  }

  private buildMortarPods(attachTo: THREE.Group): void {
    const podGroup = new THREE.Group();
    podGroup.userData.disposableBossProp = true;
    const armorMat = new THREE.MeshStandardMaterial({
      color: this.palette.armor,
      metalness: 0.72,
      roughness: 0.34
    });
    const boreMat = new THREE.MeshStandardMaterial({
      color: 0x0b0f18,
      metalness: 0.5,
      roughness: 0.75
    });
    const tubeMat = new THREE.MeshBasicMaterial({ color: this.palette.hazard });
    for (const side of [-1, 1]) {
      // Compact shoulder-back launcher tilted upward into the sky (modelWrapper -Z faces camera)
      const pod = new THREE.Group();
      pod.position.set(side * 1.18, 3.55, 0.34);
      pod.rotation.x = 0.36;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.82, 0.78), armorMat);
      pod.add(box);
      for (const tx of [-0.16, 0.16]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.028, 6, 12), tubeMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(tx, 0.42, 0);
        const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 8), boreMat);
        bore.position.set(tx, 0.39, 0);
        pod.add(ring, bore);
      }
      podGroup.add(pod);
    }
    attachTo.add(podGroup);
  }

  private buildBrawlerArms(worldGroup: THREE.Group, attachTo: THREE.Group): void {
    const armorMat = new THREE.MeshStandardMaterial({
      color: this.palette.armor,
      metalness: 0.78,
      roughness: 0.3
    });
    const plateMat = new THREE.MeshStandardMaterial({
      color: this.palette.primary,
      emissive: this.palette.primary,
      emissiveIntensity: 0.32,
      metalness: 0.55,
      roughness: 0.28
    });
    const glowMat = new THREE.MeshBasicMaterial({ color: this.palette.glow });

    // Torso invulnerability ring while arms remain intact
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.15, 0.12, 8, 28),
      new THREE.MeshBasicMaterial({ color: this.palette.glow, transparent: true, opacity: 0.72 })
    );
    ring.userData.disposableBossProp = true;
    ring.position.set(0, 2.0, 0.2);
    attachTo.add(ring);
    this.torsoArmorRing = ring;

    const armScale = this.isPlanetFinal ? 1.25 : 1;
    const armY = 1.45 * (this.isPlanetFinal ? 1.2 : 1);
    const armMaxHp = Math.round(this.maxHp * 0.44);
    for (const side of [-1, 1] as Array<-1 | 1>) {
      const armGroup = new THREE.Group();
      const fist = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.4, 2.05), armorMat);
      fist.position.set(0, 1.45, 0.35);
      fist.castShadow = true;
      const knuckle = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.72, 0.45), plateMat);
      knuckle.position.set(0, 1.42, 1.32);
      const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 2.0, 8), armorMat);
      piston.rotation.x = Math.PI / 2;
      piston.position.set(0, 1.45, -1.25);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), glowMat);
      core.position.set(0, 2.25, 0.35);

      // Overhead mini HP bar
      const barBg = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, 0.22),
        new THREE.MeshBasicMaterial({ color: 0x090d16, side: THREE.DoubleSide })
      );
      barBg.position.set(0, 2.95, 0.5);
      const barFill = new THREE.Mesh(
        new THREE.PlaneGeometry(1.42, 0.14),
        new THREE.MeshBasicMaterial({ color: this.palette.glow, side: THREE.DoubleSide })
      );
      barFill.position.set(0, 2.95, 0.52);

      armGroup.add(fist, knuckle, piston, core, barBg, barFill);
      armGroup.scale.setScalar(armScale);
      const offsetX = side * (this.isPlanetFinal ? 2.48 : 2.55);
      armGroup.position.set(this.bossX + offsetX, armY - 1.45, this.bossZ + 1.0);
      worldGroup.add(armGroup);

      // Straight-lane punch danger corridor on the road
      const laneWarn = new THREE.Mesh(
        new THREE.PlaneGeometry(2.05, 22),
        new THREE.MeshBasicMaterial({
          color: this.palette.hazard,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      laneWarn.rotation.x = -Math.PI / 2;
      laneWarn.position.set(this.bossX + offsetX, 0.08, this.bossZ + 11.2);
      worldGroup.add(laneWarn);

      this.arms.push({
        side,
        group: armGroup,
        hpBarFill: barFill,
        laneWarn,
        hp: armMaxHp,
        maxHp: armMaxHp,
        alive: true,
        hitFlash: 0,
        baseOffsetX: offsetX,
        worldX: this.bossX + offsetX,
        state: 'idle',
        stateTimer: 0,
        punchX: this.bossX + offsetX,
        punchZ: this.bossZ + 1.0,
        didHit: false
      });
    }
  }

  private buildShieldPanels(worldGroup: THREE.Group): void {
    const count = this.zoneLevel >= 4 ? 4 : 3;
    const panelHp = Math.round(this.maxHp * 0.24);
    const frameMat = new THREE.MeshBasicMaterial({
      color: this.palette.glow,
      transparent: true,
      opacity: 0.9
    });
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: this.palette.primary,
        emissive: this.palette.primary,
        emissiveIntensity: 0.36,
        transparent: true,
        opacity: 0.42,
        roughness: 0.12,
        metalness: 0.35,
        side: THREE.DoubleSide
      });
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.92, 2.48, 0.14), mat);
      // Crisp glowing holographic Aegis border frame so the Mech reads cleanly through the barrier
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.1, 0.18), frameMat);
      topBar.position.y = 1.24;
      const botBar = topBar.clone();
      botBar.position.y = -1.24;
      const sideBarL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.54, 0.18), frameMat);
      sideBarL.position.x = -0.96;
      const sideBarR = sideBarL.clone();
      sideBarR.position.x = 0.96;
      panel.add(topBar, botBar, sideBarL, sideBarR);
      const angle = ((i - (count - 1) / 2) * Math.PI) / (count + 0.6);
      worldGroup.add(panel);
      this.shields.push({
        mesh: panel,
        angleOffset: angle,
        hp: panelHp,
        maxHp: panelHp,
        alive: true,
        hitFlash: 0,
        worldX: 0,
        worldZ: this.bossZ + 2.8
      });
    }
  }

  private buildSweeperCannon(worldGroup: THREE.Group, attachTo: THREE.Group): void {
    const emitterGroup = new THREE.Group();
    emitterGroup.userData.disposableBossProp = true;
    const mount = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.46, 0.85, 8),
      new THREE.MeshStandardMaterial({ color: this.palette.armor, metalness: 0.82, roughness: 0.28 })
    );
    mount.position.set(0, 4.18, -0.25);
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 14, 12),
      new THREE.MeshBasicMaterial({ color: this.palette.glow })
    );
    orb.position.set(0, 4.68, -0.36);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.4, 0.045, 8, 24),
      new THREE.MeshBasicMaterial({ color: this.palette.primary })
    );
    ring.position.set(0, 4.68, -0.36);
    emitterGroup.add(mount, orb, ring);
    attachTo.add(emitterGroup);
    this.emitterOrb = orb;

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.58, 25, 10),
      new THREE.MeshBasicMaterial({
        color: this.palette.primary,
        transparent: true,
        opacity: 0.88
      })
    );
    beam.rotation.x = Math.PI / 2;
    beam.visible = false;
    worldGroup.add(beam);
    this.laserBeam = beam;

    const warn = new THREE.Mesh(
      new THREE.PlaneGeometry(0.48, 25),
      new THREE.MeshBasicMaterial({
        color: this.palette.hazard,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    warn.rotation.order = 'YXZ';
    warn.rotation.x = -Math.PI / 2;
    warn.visible = false;
    worldGroup.add(warn);
    this.laserWarn = warn;
  }

  private spawnOrbFan(playerX: number, playerZ: number, count: number): void {
    if (!this.worldGroup) return;
    const isMortar = this.archetype === 'mortar';
    const speed = isMortar ? 12.6 + this.zoneLevel * 0.65 : 15.0 + this.zoneLevel * 1.05;
    const spreadStep = count >= 4 ? 0.22 : 0.24;
    for (let i = 0; i < count; i++) {
      const spread = (i - (count - 1) / 2) * spreadStep;
      const aimDx = playerX - this.bossX;
      const aimDz = playerZ - this.bossZ;
      const baseAngle = Math.atan2(aimDx, Math.max(2, aimDz)) + spread;
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.35, 12, 10),
        new THREE.MeshBasicMaterial({ color: this.palette.primary })
      );
      mesh.position.set(this.bossX, 1.4, this.bossZ + 1.5);
      this.worldGroup.add(mesh);
      this.orbs.push({
        mesh,
        x: this.bossX,
        z: this.bossZ + 1.5,
        vx: Math.sin(baseAngle) * speed,
        vz: Math.cos(baseAngle) * speed,
        radius: isMortar ? 0.85 : 1.08,
        life: 2.3
      });
    }
    this.vfx.spawnMuzzleFlash(this.bossX, 1.6, this.bossZ + 1.5, this.palette.primary);
    this.sound.playBossHit();
  }

  private launchMortarBarrage(playerX: number, playerZ: number): void {
    if (!this.worldGroup) return;
    // Always fire exactly 2 well-spaced missiles so at least one clear safe lane (>=2.6 wide) remains
    const firstX = Math.max(-3.0, Math.min(3.0, playerX));
    const safeCandidates = [-3.0, 0, 3.0].filter((x) => Math.abs(x - firstX) >= 2.4);
    const secondX =
      safeCandidates.length > 0
        ? safeCandidates[Math.floor(Math.random() * safeCandidates.length)]
        : firstX > 0
          ? firstX - 2.6
          : firstX + 2.6;
    const targets: number[] = [firstX, secondX];

    targets.forEach((tx, idx) => {
      const targetX = Math.max(-3.45, Math.min(3.45, tx));
      const targetZ = playerZ + (idx % 2 === 0 ? 0.05 : -0.35);

      const armorMat = new THREE.MeshStandardMaterial({
        color: this.palette.armor,
        metalness: 0.72,
        roughness: 0.34
      });
      const tipMat = new THREE.MeshBasicMaterial({ color: this.palette.hazard });
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });

      const rocket = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.82, 8), armorMat);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.32, 8), tipMat);
      cone.position.y = 0.56;
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.44, 6), flameMat);
      flame.rotation.x = Math.PI;
      flame.position.y = -0.62;
      rocket.add(body, cone, flame);
      for (let f = 0; f < 4; f++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.18), tipMat);
        const ang = (f * Math.PI) / 2;
        fin.position.set(Math.sin(ang) * 0.16, -0.3, Math.cos(ang) * 0.16);
        fin.rotation.y = ang;
        rocket.add(fin);
      }
      const startX = this.bossX + (idx % 2 === 0 ? -1.18 : 1.18) * this.baseScale;
      const startY = 3.85 * this.baseScale;
      const startZ = this.bossZ - 0.34 * this.baseScale;
      rocket.position.set(startX, startY, startZ);
      this.worldGroup!.add(rocket);

      // Ground impact reticle telegraph with growing fill disc, crosshair & vertical beacon
      const reticle = new THREE.Group();
      const outer = new THREE.Mesh(
        new THREE.RingGeometry(0.94, 1.16, 28),
        new THREE.MeshBasicMaterial({
          color: this.palette.hazard,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.94,
          depthWrite: false
        })
      );
      outer.rotation.x = -Math.PI / 2;
      const fillDisc = new THREE.Mesh(
        new THREE.CircleGeometry(0.96, 24),
        new THREE.MeshBasicMaterial({
          color: this.palette.hazard,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.42,
          depthWrite: false
        })
      );
      fillDisc.rotation.x = -Math.PI / 2;
      fillDisc.scale.setScalar(0.08);
      const crossMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.78,
        depthWrite: false
      });
      const crossA = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 0.08), crossMat);
      crossA.rotation.x = -Math.PI / 2;
      crossA.position.y = 0.02;
      const crossB = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 1.85), crossMat);
      crossB.rotation.x = -Math.PI / 2;
      crossB.position.y = 0.02;
      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.98, 0.98, 3.0, 20, 1, true),
        new THREE.MeshBasicMaterial({
          color: this.palette.hazard,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.14,
          depthWrite: false
        })
      );
      beacon.position.y = 1.5;
      reticle.add(outer, fillDisc, crossA, crossB, beacon);
      reticle.position.set(targetX, 0.08, targetZ);
      this.worldGroup!.add(reticle);

      this.mortars.push({
        rocket,
        reticle,
        fillDisc,
        beacon,
        startX,
        startY,
        startZ,
        targetX,
        targetZ,
        elapsed: -idx * 0.14,
        duration: 1.78
      });
    });

    this.vfx.spawnBurst(this.bossX, 3.9, this.bossZ, this.palette.glow, 14);
    this.sound.playBarrelBreak();
  }

  public update(
    dt: number,
    playerX: number,
    playerZ: number,
    animClock: number,
    isIntro: boolean
  ): void {
    if (!this.rig || !this.worldGroup) return;

    this.rig.setMode(isIntro ? 'idle' : 'run');
    this.rig.update(isIntro ? dt * 0.65 : dt);

    if (this.hitFlash > 0) {
      this.hitFlash -= dt;
      this.rig.root.scale.setScalar(this.baseScale * 1.06);
    } else {
      this.rig.root.scale.setScalar(this.baseScale);
    }

    if (isIntro) {
      this.updateShieldOrbit(dt, animClock);
      this.updateBrawlerArms(dt, true, animClock);
      if (this.emitterOrb) {
        this.emitterOrb.scale.setScalar(1 + Math.sin(animClock * 10) * 0.28);
      }
      return;
    }

    this.updateOrbs(dt, playerZ);
    this.updateMortars(dt);

    if (this.staggerTimer > 0) {
      this.staggerTimer -= dt;
      this.rig.root.rotation.z = Math.sin(animClock * 26) * 0.12;
      return;
    }
    this.rig.root.rotation.z = 0;

    // Lateral strafing (slower for heavy Mortar / Brawler)
    const moveSpeed =
      this.archetype === 'mortar'
        ? 0.72 + this.zoneLevel * 0.08
        : this.archetype === 'brawler'
          ? 0.6 + this.zoneLevel * 0.08
          : 1.15 + this.zoneLevel * 0.14;
    const moveAmp =
      this.archetype === 'brawler' ? (this.isPlanetFinal ? 0.85 : 1.15) : 2.05;
    this.bossX = Math.sin(animClock * moveSpeed) * moveAmp;
    this.rig.root.position.set(this.bossX, 0, this.bossZ);

    // Archetype attack loops
    if (this.archetype === 'striker') {
      this.attackTimer -= dt;
      if (this.attackTimer <= 0) {
        this.attackTimer = Math.max(0.88, 1.32 - this.zoneLevel * 0.085);
        this.spawnOrbFan(playerX, playerZ, this.zoneLevel >= 5 ? 4 : this.zoneLevel >= 3 ? 3 : 2);
      }
    } else if (this.archetype === 'mortar') {
      this.attackTimer -= dt;
      if (this.attackTimer <= 0) {
        this.attackTimer = Math.max(2.35, 2.95 - this.zoneLevel * 0.1);
        this.launchMortarBarrage(playerX, playerZ);
      }
      this.secondaryTimer -= dt;
      const mortarLandingSoon = this.mortars.some((m) => m.elapsed / m.duration > 0.45);
      if (this.secondaryTimer <= 0 && !mortarLandingSoon) {
        this.secondaryTimer = 2.95;
        this.spawnOrbFan(playerX, playerZ, 1);
      }
    } else if (this.archetype === 'brawler') {
      this.updateBrawlerArms(dt, false, animClock);
      const aliveArms = this.arms.filter((a) => a.alive);
      if (this.torsoArmorRing) {
        this.torsoArmorRing.visible = aliveArms.length > 0;
        this.torsoArmorRing.rotation.z += dt * 1.4;
      }
      if (aliveArms.length > 0) {
        const busy = aliveArms.some((a) => a.state !== 'idle');
        if (!busy) {
          this.attackTimer -= dt;
          if (this.attackTimer <= 0) {
            // Prefer the arm closer to playerX
            aliveArms.sort((a, b) => Math.abs(a.worldX - playerX) - Math.abs(b.worldX - playerX));
            const chosen = aliveArms[0];
            chosen.state = 'windup';
            chosen.stateTimer = 0.92;
            chosen.punchX = Math.max(-3.3, Math.min(3.3, chosen.worldX));
            chosen.punchZ = this.bossZ + 1.0;
            chosen.didHit = false;
            this.attackTimer = Math.max(0.85, 1.35 - this.zoneLevel * 0.08);
            this.sound.playBossHit();
          }
        }
      } else {
        // Core exposed desperation fire
        this.secondaryTimer -= dt;
        if (this.secondaryTimer <= 0) {
          this.secondaryTimer = Math.max(0.82, 1.15 - this.zoneLevel * 0.06);
          this.spawnOrbFan(playerX, playerZ, 2);
        }
      }
    } else if (this.archetype === 'shielder') {
      this.updateShieldOrbit(dt, animClock);
      this.attackTimer -= dt;
      if (this.attackTimer <= 0) {
        this.attackTimer = Math.max(0.95, 1.42 - this.zoneLevel * 0.08);
        this.spawnOrbFan(playerX, playerZ, this.zoneLevel >= 3 ? 3 : 2);
      }
    } else if (this.archetype === 'sweeper') {
      this.updateSweeperLaser(dt, playerZ, animClock);
      if (this.sweepState === 'idle') {
        this.secondaryTimer -= dt;
        if (this.secondaryTimer <= 0) {
          this.secondaryTimer = 1.65;
          this.spawnOrbFan(playerX, playerZ, 2);
        }
      }
    }

    // Note: updateOrbs/updateMortars moved above stagger return so projectiles don't freeze mid-air.
  }

  private updateBrawlerArms(dt: number, isIntro: boolean, animClock: number): void {
    for (const arm of this.arms) {
      if (!arm.alive) continue;
      const ratio = Math.max(0, arm.hp / Math.max(1, arm.maxHp));
      arm.hpBarFill.scale.x = Math.max(0.01, ratio);
      arm.hpBarFill.position.x = -(1 - ratio) * 0.71;

      if (arm.hitFlash > 0) {
        arm.hitFlash -= dt;
        arm.group.scale.setScalar((this.isPlanetFinal ? 1.25 : 1) * 1.08);
      } else {
        arm.group.scale.setScalar(this.isPlanetFinal ? 1.25 : 1);
      }
      const armBaseY = this.isPlanetFinal ? 0.29 : 0;

      if (isIntro || arm.state === 'idle') {
        arm.worldX = this.bossX + arm.baseOffsetX;
        arm.punchZ = this.bossZ + 1.0 + Math.sin(animClock * 6 + arm.side) * 0.25;
        arm.group.position.set(arm.worldX, armBaseY, arm.punchZ);
        (arm.laneWarn.material as THREE.MeshBasicMaterial).opacity = 0;
        continue;
      }

      arm.stateTimer -= dt;
      if (arm.state === 'windup') {
        arm.worldX = arm.punchX;
        arm.punchZ += (this.bossZ - 0.8 - arm.punchZ) * Math.min(1, dt * 8);
        arm.group.position.set(arm.worldX, armBaseY + 0.12, arm.punchZ);
        arm.laneWarn.position.set(arm.punchX, 0.08, this.bossZ + 11.2);
        const pulse = 0.22 + Math.abs(Math.sin(arm.stateTimer * 18)) * 0.34;
        (arm.laneWarn.material as THREE.MeshBasicMaterial).opacity = pulse;
        if (arm.stateTimer <= 0) {
          arm.state = 'punch';
          arm.stateTimer = 0.36;
          this.sound.playBarrelBreak();
        }
      } else if (arm.state === 'punch') {
        arm.punchZ = Math.min(5.2, arm.punchZ + dt * 58);
        arm.group.position.set(arm.punchX, armBaseY, arm.punchZ);
        (arm.laneWarn.material as THREE.MeshBasicMaterial).opacity = 0.52;
        if (!arm.didHit && arm.punchZ >= 1.2) {
          arm.didHit = true;
          this.vfx.spawnImpactRing(arm.punchX, 1.0, 2.6, this.palette.hazard, 2.6);
          this.callbacks.onHitLane(arm.punchX, 1.05, 1.4, 4.0, this.palette.hazard, t('boss_toast_punch'));
        }
        if (arm.stateTimer <= 0) {
          arm.state = 'recover';
          arm.stateTimer = 0.52;
        }
      } else {
        // 'recover': retract smoothly in BOTH X and Z back to the boss's shoulder
        const targetX = this.bossX + arm.baseOffsetX;
        const targetZ = this.bossZ + 1.0;
        arm.punchX += (targetX - arm.punchX) * Math.min(1, dt * 7);
        arm.punchZ += (targetZ - arm.punchZ) * Math.min(1, dt * 7);
        arm.worldX = arm.punchX;
        arm.group.position.set(arm.punchX, armBaseY, arm.punchZ);
        (arm.laneWarn.material as THREE.MeshBasicMaterial).opacity = 0;
        if (arm.stateTimer <= 0) {
          arm.state = 'idle';
        }
      }
    }
  }

  private updateShieldOrbit(dt: number, animClock: number): void {
    for (const s of this.shields) {
      if (!s.alive) continue;
      const sway = Math.sin(animClock * 1.15) * 0.24;
      const a = s.angleOffset + sway;
      const rad = 2.95 * (this.isPlanetFinal ? 1.22 : 1);
      s.worldX = this.bossX + Math.sin(a) * rad;
      s.worldZ = this.bossZ + Math.cos(a) * rad;
      s.mesh.position.set(s.worldX, 1.65 * (this.isPlanetFinal ? 1.2 : 1), s.worldZ);
      s.mesh.rotation.y = a;
      if (s.hitFlash > 0) {
        s.hitFlash -= dt;
        s.mesh.scale.setScalar(1.06);
      } else {
        const hpRatio = Math.max(0.35, s.hp / Math.max(1, s.maxHp));
        s.mesh.scale.set(1, hpRatio * 0.6 + 0.4, 1);
        (s.mesh.material as THREE.MeshStandardMaterial).opacity = 0.22 + hpRatio * 0.28;
      }
    }
  }

  private updateSweeperLaser(dt: number, playerZ: number, animClock: number): void {
    if (!this.laserBeam || !this.laserWarn || !this.emitterOrb) return;
    const muzzleZ = this.bossZ + 0.4;

    if (this.sweepState === 'idle') {
      this.laserBeam.visible = false;
      this.laserWarn.visible = false;
      this.emitterOrb.scale.setScalar(0.85 + Math.sin(animClock * 6) * 0.1);
      this.attackTimer -= dt;
      if (this.attackTimer <= 0) {
        this.sweepState = 'charge';
        this.sweepTimer = 0.95;
        const fromLeft = Math.random() < 0.5;
        // Sweeps ~65% of the road so the far opposite edge is always a clear safe zone
        this.sweepStartX = fromLeft ? -3.65 : 3.65;
        this.sweepEndX = fromLeft ? 1.55 : -1.55;
        this.sweepCurrentX = this.sweepStartX;
        this.sound.playBossHit();
      }
      return;
    }

    if (this.sweepState === 'charge') {
      this.sweepTimer -= dt;
      this.emitterOrb.scale.setScalar(0.9 + (1 - Math.max(0, this.sweepTimer) / 0.95) * 0.55);
      this.laserBeam.visible = false;
      this.laserWarn.visible = true;
      const warnTargetZ = playerZ + 3.5;
      const warnMidX = (this.bossX + this.sweepStartX) * 0.5;
      const warnMidZ = (muzzleZ + warnTargetZ) * 0.5;
      const warnLen = Math.hypot(this.sweepStartX - this.bossX, warnTargetZ - muzzleZ);
      this.laserWarn.position.set(warnMidX, 0.1, warnMidZ);
      this.laserWarn.rotation.y = Math.atan2(this.sweepStartX - this.bossX, warnTargetZ - muzzleZ);
      this.laserWarn.scale.set(1, warnLen / 25, 1);
      (this.laserWarn.material as THREE.MeshBasicMaterial).opacity =
        0.35 + Math.abs(Math.sin(animClock * 24)) * 0.55;
      if (this.sweepTimer <= 0) {
        this.sweepState = 'sweep';
        this.sweepTimer = 1.35;
        this.sweepTickCd = 0;
        this.sound.playBarrelBreak();
      }
      return;
    }

    // Active sweeping beam
    this.sweepTimer -= dt;
    const p = 1 - Math.max(0, this.sweepTimer) / 1.35;
    this.sweepCurrentX = THREE.MathUtils.lerp(this.sweepStartX, this.sweepEndX, p);
    this.emitterOrb.scale.setScalar(1.08 + Math.sin(animClock * 28) * 0.1);
    this.laserWarn.visible = false;
    this.laserBeam.visible = true;
    const targetZ = playerZ + 3.5;
    const beamMuzzleY = 4.68 * this.baseScale;
    const beamMuzzleZ = this.bossZ + 0.36 * this.baseScale;
    const midX = (this.bossX + this.sweepCurrentX) * 0.5;
    const midY = (beamMuzzleY + 0.95) * 0.5;
    const midZ = (beamMuzzleZ + targetZ) * 0.5;
    const beamDist = Math.hypot(this.sweepCurrentX - this.bossX, 0.95 - beamMuzzleY, targetZ - beamMuzzleZ);
    this.laserBeam.position.set(midX, midY, midZ);
    this.laserBeam.scale.set(1, beamDist / 25, 1);
    this.laserBeam.lookAt(this.sweepCurrentX, 0.95, targetZ);
    this.laserBeam.rotateX(Math.PI / 2);

    this.sweepTickCd -= dt;
    const beamT = (playerZ - muzzleZ) / Math.max(0.5, targetZ - muzzleZ);
    const beamHitX = THREE.MathUtils.lerp(this.bossX, this.sweepCurrentX, beamT);
    if (this.sweepTickCd <= 0) {
      this.sweepTickCd = 0.2;
      this.callbacks.onHitLane(beamHitX, 0.85, playerZ - 1.1, playerZ + 1.1, this.palette.primary, t('boss_toast_laser'));
    }
    this.vfx.spawnImpactRing(beamHitX, 0.45, playerZ, this.palette.glow, 1.3);

    if (this.sweepTimer <= 0) {
      this.sweepState = 'idle';
      this.laserBeam.visible = false;
      this.attackTimer = Math.max(1.45, 2.05 - this.zoneLevel * 0.1);
    }
  }

  private updateOrbs(dt: number, playerZ: number): void {
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const orb = this.orbs[i];
      orb.life -= dt;
      orb.x += orb.vx * dt;
      orb.z += orb.vz * dt;
      orb.mesh.position.set(orb.x, 1.15, orb.z);
      let remove = orb.life <= 0 || orb.z > playerZ + 6;
      if (!remove && Math.abs(orb.z - playerZ) <= orb.radius + 0.35) {
        const hits = this.callbacks.onHitArea(orb.x, orb.z, orb.radius, this.palette.primary);
        if (hits > 0) {
          this.callbacks.onTelemetryHit();
          remove = true;
        }
      }
      if (remove) {
        this.worldGroup?.remove(orb.mesh);
        orb.mesh.geometry.dispose();
        (orb.mesh.material as THREE.Material).dispose();
        this.orbs.splice(i, 1);
      }
    }
  }

  private updateMortars(dt: number): void {
    for (let i = this.mortars.length - 1; i >= 0; i--) {
      const m = this.mortars[i];
      m.elapsed += dt;
      const mt = m.elapsed / m.duration;
      if (mt < 0) {
        m.rocket.visible = false;
        m.reticle.visible = true;
        continue;
      }
      m.rocket.visible = true;
      const ct = Math.min(1, mt);
      const x = THREE.MathUtils.lerp(m.startX, m.targetX, ct);
      const z = THREE.MathUtils.lerp(m.startZ, m.targetZ, ct);
      // Controlled ballistic arc kept well below the camera lens so missiles never clip the foreground
      const y = m.startY * (1 - ct) + Math.sin(ct * Math.PI) * 9.2;
      m.rocket.position.set(x, y, z);
      const dx = m.targetX - m.startX;
      const dz = m.targetZ - m.startZ;
      const dy = -m.startY + Math.cos(ct * Math.PI) * Math.PI * 9.2;
      m.rocket.lookAt(x + dx * 0.05, y + dy * 0.05, z + dz * 0.05);
      m.rocket.rotateX(Math.PI / 2);
      m.fillDisc.scale.setScalar(0.08 + ct * 0.92);
      (m.beacon.material as THREE.MeshBasicMaterial).opacity = 0.1 + ct * 0.22;

      if (mt >= 1) {
        this.vfx.spawnImpactRing(m.targetX, 0.45, m.targetZ, this.palette.hazard, 3.0);
        this.vfx.spawnBurst(m.targetX, 0.8, m.targetZ, this.palette.glow, 18);
        this.sound.playBarrelBreak();
        const hits = this.callbacks.onHitArea(m.targetX, m.targetZ, 1.15, this.palette.hazard, t('boss_toast_missile'));
        if (hits > 0) {
          this.callbacks.onTelemetryHit();
        }
        this.worldGroup?.remove(m.rocket, m.reticle);
        this.disposeObjectTree(m.rocket);
        this.disposeObjectTree(m.reticle);
        this.mortars.splice(i, 1);
      }
    }
  }

  public handleBulletHit(
    bx: number,
    bz: number,
    damage: number,
    hitIds: Set<number>
  ): 'miss' | 'hit' | 'absorb' {
    if (!this.rig || this.hp <= 0) return 'miss';

    // 1. Shielder orbiting holographic barriers intercept bullets first
    if (this.archetype === 'shielder') {
      for (let i = 0; i < this.shields.length; i++) {
        const s = this.shields[i];
        if (!s.alive || hitIds.has(-200 - i)) continue;
        if (Math.abs(bz - s.worldZ) < 0.95 && Math.abs(bx - s.worldX) < 1.12) {
          hitIds.add(-200 - i);
          s.hp -= damage;
          s.hitFlash = 0.08;
          this.vfx.spawnImpactRing(bx, 1.5, s.worldZ + 0.2, this.palette.glow, 1.25);
          this.sound.playBarrelHit();
          if (s.hp <= 0) {
            s.alive = false;
            s.mesh.visible = false;
            this.vfx.spawnBurst(s.worldX, 1.6, s.worldZ, this.palette.glow, 18);
            this.vfx.spawnImpactRing(s.worldX, 1.5, s.worldZ, this.palette.primary, 2.5);
            this.callbacks.onToast(t('boss_toast_shield_broken'));
            this.sound.playBarrelBreak();
          }
          return 'absorb';
        }
      }
    }

    // 2. Brawler destructible arms must be broken before core takes damage
    if (this.archetype === 'brawler') {
      for (let i = 0; i < this.arms.length; i++) {
        const arm = this.arms[i];
        if (!arm.alive || hitIds.has(-300 - i)) continue;
        if (Math.abs(bx - arm.worldX) < 1.28 && Math.abs(bz - arm.punchZ) < 1.95) {
          hitIds.add(-300 - i);
          arm.hp -= damage;
          arm.hitFlash = 0.08;
          this.vfx.spawnImpactRing(bx, 1.45, arm.punchZ + 0.6, this.palette.glow, 1.35);
          this.sound.playBossHit();
          if (arm.hp <= 0) {
            arm.alive = false;
            arm.group.visible = false;
            (arm.laneWarn.material as THREE.MeshBasicMaterial).opacity = 0;
            this.vfx.spawnBurst(arm.worldX, 1.4, arm.punchZ, this.palette.hazard, 22);
            this.vfx.spawnImpactRing(arm.worldX, 1.4, arm.punchZ, this.palette.glow, 3.0);
            this.sound.playBarrelBreak();
            if (this.arms.every((a) => !a.alive)) {
              if (this.torsoArmorRing) this.torsoArmorRing.visible = false;
              this.staggerTimer = 0.75;
              this.callbacks.onToast(t('boss_toast_core_exposed'));
            } else {
              this.callbacks.onToast(t('boss_toast_arm_broken'));
            }
          }
          return 'hit';
        }
      }

      if (this.arms.some((a) => a.alive) && !hitIds.has(-999)) {
        if (Math.abs(bx - this.bossX) < 1.7 && Math.abs(bz - this.bossZ) < 2.1) {
          hitIds.add(-999);
          this.vfx.spawnImpactRing(bx, 1.5, this.bossZ + 1.0, 0x94a3b8, 1.15);
          this.sound.playBarrelHit();
          if (!this.deflectHintShown) {
            this.deflectHintShown = true;
            this.callbacks.onToast(t('boss_toast_break_arms'));
          }
          return 'absorb';
        }
      }
    }

    // 3. Core boss hit
    if (!hitIds.has(-999) && Math.abs(bx - this.bossX) < 2.15 && Math.abs(bz - this.bossZ) < 2.2) {
      hitIds.add(-999);
      this.hp = Math.max(0, this.hp - damage);
      this.hitFlash = 0.08;
      this.vfx.spawnImpactRing(bx, 1.4, this.bossZ + 0.8, 0xfacc15, 1.5);
      this.sound.playBossHit();

      // One-time Lv3+ Shielder recharge below 50% HP
      if (
        this.archetype === 'shielder' &&
        this.zoneLevel >= 3 &&
        !this.shieldRechargeUsed &&
        this.hp > 0 &&
        this.hp <= this.maxHp * 0.5 &&
        this.shields.some((s) => !s.alive)
      ) {
        this.shieldRechargeUsed = true;
        let restored = 0;
        for (const s of this.shields) {
          if (s.alive || restored >= 2) continue;
          s.alive = true;
          s.hp = Math.round(s.maxHp * 0.6);
          s.mesh.visible = true;
          restored++;
        }
        this.callbacks.onToast(t('boss_toast_shields_recharge'));
        this.sound.playUpgrade();
      }

      if (this.hp <= 0) {
        if (this.isPlanetFinal) {
          this.callbacks.onBossDefeated();
        } else {
          this.clearHazards();
          const deadBoss = this.rig;
          this.rig = null;
          this.vfx.spawnBurst(this.bossX, 1.8, this.bossZ, 0xfacc15, 28);
          this.vfx.spawnTumble(deadBoss.root, this.baseScale);
          this.callbacks.onBossDefeated();
        }
      }
      return 'hit';
    }

    return 'miss';
  }

  public computeAutoplayTargetX(playerX: number, playerZ: number): number {
    // Prefer aiming at an alive Brawler arm or exposed boss X
    let aimX = this.bossX;
    if (this.archetype === 'brawler') {
      const aliveArm = this.arms.find((a) => a.alive);
      if (aliveArm) aimX = aliveArm.worldX;
    }
    let bestX = playerX;
    let bestScore = -1e9;
    for (let cx = -3.6; cx <= 3.601; cx += 0.4) {
      let score = 120 - Math.abs(cx - aimX) * 20 - Math.abs(cx - playerX) * 4;
      for (const orb of this.orbs) {
        if (orb.z > playerZ + 1.2 || orb.vz <= 0.1) continue;
        const tHit = Math.max(0, (playerZ - orb.z) / orb.vz);
        if (tHit > 1.25) continue;
        const predX = orb.x + orb.vx * tHit;
        if (Math.abs(cx - predX) < orb.radius + 0.9) {
          score -= 1000 * Math.max(0.2, 1 - tHit / 1.25);
        }
      }
      for (const m of this.mortars) {
        if (Math.abs(cx - m.targetX) < 1.85) {
          score -= 1400;
        }
      }
      for (const arm of this.arms) {
        if (arm.alive && arm.state !== 'idle' && Math.abs(cx - arm.punchX) < 1.6) {
          score -= 1500;
        }
      }
      if (this.sweepState !== 'idle') {
        const threatX = this.sweepState === 'charge' ? this.sweepStartX : this.sweepCurrentX;
        if (Math.abs(cx - threatX) < 1.55) {
          score -= 1600;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestX = cx;
      }
    }
    return bestX;
  }

  public getHudState(): {
    hp: number;
    maxHp: number;
    label: string;
    bossX: number;
    bossZ: number;
  } {
    let suffix = '';
    if (this.archetype === 'brawler') {
      const left = this.arms.filter((a) => a.alive).length;
      suffix = left > 0 ? t('boss_arms_hud', { left, total: this.arms.length }) : t('boss_exposed_hud');
    } else if (this.archetype === 'shielder') {
      const left = this.shields.filter((s) => s.alive).length;
      suffix = t('boss_shields_hud', { left, total: this.shields.length });
    } else if (this.archetype === 'mortar') {
      suffix = t('boss_mortar_hud');
    } else if (this.archetype === 'sweeper') {
      suffix = t('boss_laser_hud');
    }
    return {
      hp: Math.max(0, Math.ceil(this.hp)),
      maxHp: Math.ceil(this.maxHp),
      label: `🤖 ${this.cityName.toUpperCase()}${suffix}`,
      bossX: this.bossX,
      bossZ: this.bossZ
    };
  }

  private disposeObjectTree(root: THREE.Object3D): void {
    const disposedMats = new Set<THREE.Material>();
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const walk = (obj: THREE.Object3D): void => {
      if (obj.userData?.skipDispose && !obj.userData?.disposableBossProp) {
        for (const child of obj.children) {
          if (child.userData?.disposableBossProp) walk(child);
        }
        return;
      }
      if (obj instanceof THREE.Mesh) {
        if (!disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      }
      for (const child of obj.children) walk(child);
    };
    walk(root);
  }

  public clearHazards(): void {
    const wg = this.worldGroup;
    if (wg) {
      for (const orb of this.orbs) {
        wg.remove(orb.mesh);
        this.disposeObjectTree(orb.mesh);
      }
      for (const m of this.mortars) {
        wg.remove(m.rocket, m.reticle);
        this.disposeObjectTree(m.rocket);
        this.disposeObjectTree(m.reticle);
      }
      for (const s of this.shields) {
        wg.remove(s.mesh);
        this.disposeObjectTree(s.mesh);
      }
      for (const arm of this.arms) {
        wg.remove(arm.group, arm.laneWarn);
        this.disposeObjectTree(arm.group);
        this.disposeObjectTree(arm.laneWarn);
      }
    }
    this.orbs = [];
    this.mortars = [];
    this.shields = [];
    this.arms = [];
    this.sweepState = 'idle';
    if (this.laserBeam) this.laserBeam.visible = false;
    if (this.laserWarn) this.laserWarn.visible = false;
  }

  public beginDeathSequence(): void {
    this.clearHazards();
    if (this.rig) {
      this.rig.root.rotation.set(0, Math.PI, 0);
      this.rig.root.position.set(this.bossX, 0, this.bossZ);
      this.rig.root.scale.setScalar(this.baseScale);
      this.rig.root.visible = true;
    }
  }

  public updateDeathSequence(dt: number, progress: number, animClock: number): void {
    if (!this.rig) return;
    const p = Math.max(0, Math.min(1, progress));
    if (p < 0.44) {
      const ramp = p / 0.44;
      const amp = 0.08 + ramp * 0.28;
      this.rig.update(dt * (0.4 + ramp * 1.4));
      this.rig.root.position.set(
        this.bossX + Math.sin(animClock * 46) * amp,
        Math.abs(Math.cos(animClock * 32)) * amp * 0.35,
        this.bossZ + Math.cos(animClock * 51) * amp * 0.6
      );
      this.rig.root.rotation.set(
        Math.sin(animClock * 24) * 0.08 * ramp,
        Math.PI + Math.sin(animClock * 30) * 0.14 * ramp,
        Math.cos(animClock * 27) * 0.12 * ramp
      );
      const pulse = 1 + Math.sin(animClock * 38) * 0.05 * ramp;
      this.rig.root.scale.setScalar(this.baseScale * pulse);
    } else if (p < 0.64) {
      const fall = (p - 0.44) / 0.2;
      const ease = fall * fall;
      this.rig.root.position.set(
        this.bossX + Math.sin(animClock * 55) * 0.18 * (1 - fall),
        -ease * 0.85,
        this.bossZ - ease * 1.1
      );
      this.rig.root.rotation.set(-ease * 1.25, Math.PI + ease * 0.18, ease * 0.22);
      this.rig.root.scale.setScalar(this.baseScale * (1 - ease * 0.12));
    } else {
      this.rig.root.visible = false;
    }
  }

  public stop(): void {
    if (this.worldGroup) {
      this.disposeObjectTree(this.worldGroup);
      this.scene.remove(this.worldGroup);
      this.worldGroup = null;
    }
    this.rig = null;
    this.hp = 0;
    this.maxHp = 0;
    this.torsoArmorRing = null;
    this.emitterOrb = null;
    this.laserBeam = null;
    this.laserWarn = null;
    this.orbs = [];
    this.mortars = [];
    this.arms = [];
    this.shields = [];
  }
}
