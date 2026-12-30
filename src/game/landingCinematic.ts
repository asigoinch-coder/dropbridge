import * as THREE from 'three';
import { instantiateAnimatedRig, type AnimatedRig, type LoadedAssets } from './assets';
import { unregisterRigSkinAccessories } from './comicModels';
import { SoundController } from './audio';
import type { PlanetDef, PlanetId } from './campaign';
import { createContactShadow } from './meshes';
import { createSpacePlanetGroup, createVanguardDropship, type DropshipRig } from './spaceTravel';
import type { LandingPhase, LandingStage } from './types';
import { VfxManager } from './vfx';

export interface LandingCallbacks {
  onPhaseChange: (phase: LandingPhase) => void;
  onComplete: () => void;
}

const CAMP_CENTER_Z = -10;
const WILDERNESS_LZ_Z = 5.4;
const APPROACH_END_SEC = 1.28;
const TOUCHDOWN_SEC = 2.68;
const HOLD_END_SEC = 3.45;
const DISEMBARK_END_SEC = 3.9;
const SKIP_LOCKOUT_SEC = 0.35;
const HERO_SHIP_YAW = -Math.PI * 0.24;

// Exact match to RUNNER_CAM_POS / RUNNER_CAM_LOOK in engine.ts for seamless handoff
const RUNNER_CAM_POS = new THREE.Vector3(0, 8.6, 11.4);
const RUNNER_CAM_LOOK = new THREE.Vector3(0, 1.15, -6.0);

const BIOME_RING_COLORS: Record<PlanetId, number> = {
  valkar: 0xf59e0b,
  kryos: 0x38bdf8,
  pyros: 0xf97316,
  nexo: 0xc084fc
};

const BIOME_DUST_COLORS: Record<PlanetId, number> = {
  valkar: 0xd9a066,
  kryos: 0xe0f2fe,
  pyros: 0xfb923c,
  nexo: 0xa78bfa
};

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

interface ApproachStreak {
  mesh: THREE.Mesh;
  z: number;
  speed: number;
}

export class PlanetLandingController {
  private readonly scene: THREE.Scene;
  private readonly vfx: VfxManager;
  private readonly sound: SoundController;
  private readonly callbacks: LandingCallbacks;

  private root: THREE.Group | null = null;
  private approachGroup: THREE.Group | null = null;
  private surfaceGroup: THREE.Group | null = null;
  private approachShip: DropshipRig | null = null;
  private approachPlanet: THREE.Group | null = null;
  private approachStreaks: ApproachStreak[] = [];

  private shipRig: DropshipRig | null = null;
  private radarDish: THREE.Object3D | null = null;
  private crownMesh: THREE.Object3D | null = null;
  private flagPivot: THREE.Group | null = null;
  private rampPivot: THREE.Group | null = null;
  private bayGlow: THREE.Mesh | null = null;
  private marinesGroup: THREE.Group | null = null;
  private marineRigs: AnimatedRig[] = [];
  private marineTargetXs: number[] = [];
  private beaconMeshes: THREE.Mesh[] = [];
  private dustTimer = 0;

  public active = false;
  public stage: LandingStage = 'wilderness';
  public phase: LandingPhase = 'approach';
  public planetId: PlanetId = 'valkar';
  public veilOpacity = 0;

  private elapsed = 0;
  private descentStarted = false;
  private touchdownTriggered = false;
  private shakeTimer = 0;
  private lzZ = CAMP_CENTER_Z;
  private shipRestY = 0.68;
  private shipBaseScale = 1.05;
  private readonly desiredCamPos = new THREE.Vector3();
  private readonly desiredCamLook = new THREE.Vector3();
  private readonly camPos = new THREE.Vector3();
  private readonly camLook = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    vfx: VfxManager,
    sound: SoundController,
    callbacks: LandingCallbacks
  ) {
    this.scene = scene;
    this.vfx = vfx;
    this.sound = sound;
    this.callbacks = callbacks;
  }

  public start(
    planet: PlanetDef,
    stage: LandingStage,
    assets: LoadedAssets | null = null,
    startSquadCount = 3
  ): void {
    this.stop();
    this.active = true;
    this.stage = stage;
    this.phase = 'approach';
    this.planetId = planet.id;
    this.veilOpacity = 0;
    this.elapsed = 0;
    this.descentStarted = false;
    this.touchdownTriggered = false;
    this.shakeTimer = 0;
    this.dustTimer = 0;
    this.lzZ = stage === 'wilderness' ? WILDERNESS_LZ_Z : CAMP_CENTER_Z;
    this.shipRestY = stage === 'capital' ? 0.86 : stage === 'camp' ? 0.72 : 0.68;

    const root = new THREE.Group();
    this.root = root;

    // Phase 1: Orbital Dive into planetary atmosphere
    const approachGroup = new THREE.Group();
    this.buildOrbitalApproach(approachGroup, planet);
    root.add(approachGroup);
    this.approachGroup = approachGroup;

    // Phase 2 & 3: Surface descent breaking out of clouds (+ forward disembark on wilderness)
    const surfaceGroup = new THREE.Group();
    surfaceGroup.visible = false;
    this.buildWildernessOutskirts(surfaceGroup, planet.id, stage === 'wilderness');
    if (stage === 'camp') {
      this.buildMilitaryCamp(surfaceGroup, planet.id);
    } else if (stage === 'capital') {
      this.buildCapitalStarport(surfaceGroup, planet.id);
    }

    const shipRig = createVanguardDropship(true);
    shipRig.group.scale.setScalar(this.shipBaseScale);
    if (stage === 'wilderness') {
      // Faces straight downrange (-Z) matching live runner direction
      shipRig.group.position.set(0, 14.2, this.lzZ + 8);
      shipRig.group.rotation.set(0.32, 0, 0);
    } else {
      shipRig.group.position.set(-7.2, 13.5, this.lzZ - 12);
      shipRig.group.rotation.set(0.28, HERO_SHIP_YAW + 0.35, -0.2);
    }
    surfaceGroup.add(shipRig.group);
    this.shipRig = shipRig;

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(2.1, 24),
      new THREE.MeshBasicMaterial({
        color: 0x050811,
        transparent: true,
        opacity: 0.44,
        depthWrite: false
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(
      0,
      stage === 'capital' ? 0.21 : stage === 'camp' ? 0.08 : 0.03,
      this.lzZ
    );
    shadow.name = 'landingShadow';
    surfaceGroup.add(shadow);

    if (stage === 'wilderness') {
      this.buildDisembarkProps(surfaceGroup, assets, startSquadCount);
    }

    root.add(surfaceGroup);
    this.surfaceGroup = surfaceGroup;
    this.scene.add(root);
    this.callbacks.onPhaseChange('approach');
  }

  private buildOrbitalApproach(group: THREE.Group, planet: PlanetDef): void {
    const streakGeo = new THREE.BoxGeometry(0.055, 0.055, 2.0);
    const streakMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.72
    });
    for (let i = 0; i < 110; i++) {
      const sx = (Math.random() - 0.5) * 32;
      const sy = -14 + Math.random() * 28;
      const sz = -46 + Math.random() * 64;
      const m = new THREE.Mesh(streakGeo, streakMat);
      m.position.set(sx, sy, sz);
      group.add(m);
      this.approachStreaks.push({ mesh: m, z: sz, speed: 24 + (i % 5) * 6 });
    }

    const starPos = new Float32Array(70 * 3);
    for (let i = 0; i < 70; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 72;
      starPos[i * 3 + 1] = -28 + Math.random() * 58;
      starPos[i * 3 + 2] = -68 - Math.random() * 14;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    group.add(
      new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({ color: 0xe2e8f0, size: 0.42, transparent: true, opacity: 0.85 })
      )
    );

    const pGroup = createSpacePlanetGroup(planet, 7.2);
    pGroup.position.set(0.3, 1.4, -38);
    pGroup.scale.setScalar(0.84);
    group.add(pGroup);
    this.approachPlanet = pGroup;

    const ship = createVanguardDropship(false);
    ship.group.scale.setScalar(0.92);
    ship.group.position.set(-3.8, -1.6, 4.0);
    group.add(ship.group);
    this.approachShip = ship;
  }

  private buildDisembarkProps(
    root: THREE.Group,
    assets: LoadedAssets | null,
    startSquadCount: number
  ): void {
    // Drop-ramp extending straight forward (-Z) downrange toward the road
    const rampPivot = new THREE.Group();
    rampPivot.position.set(0, 0.38, this.lzZ - 1.15);
    rampPivot.rotation.x = Math.PI * 0.48;
    const ramp = new THREE.Mesh(
      new THREE.BoxGeometry(1.22, 0.08, 1.45),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.76, roughness: 0.34 })
    );
    ramp.position.set(0, 0, -0.7);
    rampPivot.add(ramp);
    rampPivot.visible = false;
    root.add(rampPivot);
    this.rampPivot = rampPivot;

    const bayGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.3, 1.6),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    bayGlow.rotation.x = -Math.PI / 2;
    bayGlow.position.set(0, 0.04, this.lzZ - 1.35);
    root.add(bayGlow);
    this.bayGlow = bayGlow;

    if (!assets) return;

    // Dedicated group flagged skipDispose so shared GLTF marine/gun geometries stay intact for the live runner
    const marinesGroup = new THREE.Group();
    marinesGroup.userData.skipDispose = true;
    marinesGroup.visible = false;

    const count = Math.min(5, Math.max(2, startSquadCount));
    const spreadStep = count >= 5 ? 0.85 : 0.98;
    for (let i = 0; i < count; i++) {
      const rig = instantiateAnimatedRig(assets.marine, assets.guns, 'player');
      rig.setWeapon('rifle');
      rig.setMode('run');
      rig.root.add(createContactShadow(0.42));
      // Same facing direction as live runner (-Z downrange)
      rig.modelWrapper.rotation.y = 0;
      rig.root.position.set(0, 0, this.lzZ - 0.8);
      rig.root.scale.setScalar(0.05);
      marinesGroup.add(rig.root);
      this.marineRigs.push(rig);
      const offset = (i - (count - 1) / 2) * spreadStep;
      this.marineTargetXs.push(offset);
    }

    root.add(marinesGroup);
    this.marinesGroup = marinesGroup;
  }

  private buildWildernessOutskirts(root: THREE.Group, pid: PlanetId, isRawOnly: boolean): void {
    const spots: Array<[number, number, number]> = isRawOnly
      ? [
          [-8.2, -11.5, 3.0],
          [-5.6, -16.8, 4.1],
          [-1.8, -22.2, 4.6],
          [3.2, -21.0, 3.8],
          [6.8, -16.0, 3.5],
          [8.6, -10.5, 2.4],
          [-9.4, -6.5, 2.0],
          [9.2, -5.8, 1.9]
        ]
      : [
          [-8.8, -11.6, 3.6],
          [0.0, -14.8, 4.2],
          [8.6, -11.4, 3.4],
          [-9.6, -5.8, 2.2],
          [9.4, -5.2, 2.1]
        ];

    if (pid === 'valkar') {
      const rockMat = new THREE.MeshStandardMaterial({
        color: 0xb46f43,
        roughness: 0.9,
        metalness: 0.05
      });
      const capMat = new THREE.MeshStandardMaterial({
        color: 0xd49a6a,
        roughness: 0.92,
        metalness: 0.04
      });
      spots.forEach(([x, dz, h], i) => {
        const z = this.lzZ + dz;
        const mesa = new THREE.Mesh(
          new THREE.CylinderGeometry(0.95 + (i % 2) * 0.5, 1.85 + (i % 3) * 0.35, h, 6),
          rockMat
        );
        mesa.position.set(x, h * 0.5 - 0.05, z);
        mesa.rotation.y = i * 0.85;
        mesa.castShadow = true;
        mesa.receiveShadow = true;
        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.8 + (i % 2) * 0.45, 1.02 + (i % 2) * 0.45, 0.25, 6),
          capMat
        );
        cap.position.set(x, h + 0.02, z);
        cap.rotation.y = mesa.rotation.y;
        root.add(mesa, cap);
      });
      if (isRawOnly) {
        const boulderCoords: Array<[number, number, number]> = [
          [-4.2, -3.4, 0.48],
          [-5.0, -7.2, 0.62],
          [4.0, -3.8, 0.42],
          [5.2, -8.2, 0.58]
        ];
        for (const [bx, bdz, r] of boulderCoords) {
          const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rockMat);
          rock.position.set(bx, r * 0.45, this.lzZ + bdz);
          rock.scale.set(1.25, 0.65, 1.05);
          root.add(rock);
        }
      }
      return;
    }

    if (pid === 'kryos') {
      const iceMat = new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        emissive: 0x0284c7,
        emissiveIntensity: 0.26,
        roughness: 0.18,
        metalness: 0.25,
        transparent: true,
        opacity: 0.88
      });
      const snowMat = new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        roughness: 0.82,
        metalness: 0.04
      });
      spots.forEach(([x, dz, h], i) => {
        const z = this.lzZ + dz;
        const spire = new THREE.Mesh(
          new THREE.ConeGeometry(0.75 + (i % 2) * 0.32, h * 1.15, 5),
          iceMat
        );
        spire.position.set(x, h * 0.5, z);
        spire.rotation.set((i % 2 === 0 ? 1 : -1) * 0.1, i * 0.9, ((i % 3) - 1) * 0.12);
        spire.castShadow = true;
        const mound = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.8, 0.45, 7), snowMat);
        mound.position.set(x, 0.18, z);
        root.add(mound, spire);
      });
      return;
    }

    if (pid === 'pyros') {
      const basaltMat = new THREE.MeshStandardMaterial({
        color: 0x261a18,
        roughness: 0.86,
        metalness: 0.2
      });
      const lavaMat = new THREE.MeshBasicMaterial({
        color: 0xff6b1a,
        transparent: true,
        opacity: 0.9
      });
      spots.forEach(([x, dz, h], i) => {
        const z = this.lzZ + dz;
        const crag = new THREE.Mesh(
          new THREE.ConeGeometry(1.05 + (i % 2) * 0.38, h * 1.05, 6),
          basaltMat
        );
        crag.position.set(x, h * 0.48, z);
        crag.rotation.y = i * 0.7;
        crag.castShadow = true;
        root.add(crag);
      });
      if (isRawOnly) {
        const fissures: Array<[number, number, number, number]> = [
          [-4.2, -5.6, 4.4, 0.6],
          [4.3, -6.1, 4.0, -0.55]
        ];
        for (const [fx, fdz, len, rot] of fissures) {
          const crack = new THREE.Mesh(new THREE.PlaneGeometry(0.32, len), lavaMat);
          crack.rotation.x = -Math.PI / 2;
          crack.rotation.z = rot;
          crack.position.set(fx, 0.025, this.lzZ + fdz);
          root.add(crack);
        }
      }
      return;
    }

    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.3,
      metalness: 0.82
    });
    const bandMat = new THREE.MeshBasicMaterial({ color: 0xe879f9 });
    const cyanBandMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    spots.forEach(([x, dz, h], i) => {
      const z = this.lzZ + dz;
      const obelisk = new THREE.Mesh(new THREE.BoxGeometry(0.95, h * 1.15, 0.95), obsidianMat);
      obelisk.position.set(x, h * 0.56, z);
      obelisk.rotation.y = i * 0.65;
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(1.02, 0.16, 1.02),
        i % 2 === 0 ? bandMat : cyanBandMat
      );
      strip.position.set(x, h * 0.82, z);
      strip.rotation.y = obelisk.rotation.y;
      root.add(obelisk, strip);
    });
  }

  private buildMilitaryCamp(root: THREE.Group, pid: PlanetId): void {
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x3f4752,
      metalness: 0.64,
      roughness: 0.45
    });
    const oliveMat = new THREE.MeshStandardMaterial({
      color: 0x4b5838,
      roughness: 0.82,
      metalness: 0.08
    });
    const oliveDarkMat = new THREE.MeshStandardMaterial({
      color: 0x323b26,
      roughness: 0.86,
      metalness: 0.1
    });
    const sandbagMat = new THREE.MeshStandardMaterial({
      color: 0xb7a078,
      roughness: 0.95,
      metalness: 0.02
    });
    const concreteMat = new THREE.MeshStandardMaterial({
      color: 0x6b7280,
      roughness: 0.88,
      metalness: 0.12
    });
    const crateMat = new THREE.MeshStandardMaterial({
      color: 0x5c6642,
      roughness: 0.72,
      metalness: 0.18
    });
    const hazardMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const warmTentGlow = new THREE.MeshBasicMaterial({ color: 0xfde68a });
    const accentGlow = new THREE.MeshBasicMaterial({ color: BIOME_RING_COLORS[pid] });

    const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.25, 3.65, 0.12, 8), steelMat);
    pad.position.set(0, 0.02, this.lzZ);
    pad.receiveShadow = true;
    root.add(pad);

    const ring = new THREE.Mesh(new THREE.RingGeometry(2.35, 2.6, 28), hazardMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.088, this.lzZ);
    root.add(ring);

    const hL = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 1.95), hazardMat);
    const hR = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 1.95), hazardMat);
    const hM = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.24), hazardMat);
    hL.rotation.x = hR.rotation.x = hM.rotation.x = -Math.PI / 2;
    hL.position.set(-0.58, 0.092, this.lzZ);
    hR.position.set(0.58, 0.092, this.lzZ);
    hM.position.set(0, 0.092, this.lzZ);
    root.add(hL, hR, hM);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.45, 6), oliveDarkMat);
      post.position.set(Math.cos(a) * 3.15, 0.22, this.lzZ + Math.sin(a) * 3.15);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 8, 6),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0x4ade80 : 0xfacc15 })
      );
      bulb.position.set(post.position.x, 0.5, post.position.z);
      this.beaconMeshes.push(bulb);
      root.add(post, bulb);
    }

    const tentSpecs: Array<[number, number, number, number]> = [
      [-4.6, -4.6, 0.42, 1.0],
      [-5.1, 0.4, 0.12, 0.88],
      [4.7, -4.8, -0.45, 0.94]
    ];
    for (const [tx, tdz, ry, sc] of tentSpecs) {
      const tent = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(1.15, 1.15, 2.9, 10, 1, false, 0, Math.PI),
        oliveMat
      );
      body.rotation.z = Math.PI / 2;
      body.rotation.y = Math.PI / 2;
      body.position.y = 0.05;
      body.castShadow = true;
      body.receiveShadow = true;
      tent.add(body);

      for (const rz of [-0.95, 0, 0.95]) {
        const rib = new THREE.Mesh(
          new THREE.TorusGeometry(1.17, 0.055, 6, 12, Math.PI),
          oliveDarkMat
        );
        rib.position.set(0, 0.05, rz);
        tent.add(rib);
      }

      const door = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.95), warmTentGlow);
      door.position.set(0, 0.52, 1.46);
      tent.add(door);

      tent.position.set(tx, 0, this.lzZ + tdz);
      tent.rotation.y = ry;
      tent.scale.setScalar(sc);
      root.add(tent);
    }

    const bunker = new THREE.Group();
    const bBody = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.9, 2.4), concreteMat);
    bBody.position.y = 0.95;
    bBody.castShadow = true;
    bBody.receiveShadow = true;
    const bRoof = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.28, 2.7), oliveDarkMat);
    bRoof.position.y = 1.98;
    const bSlit = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.24, 0.14), cyanGlow);
    bSlit.position.set(0, 1.35, 1.21);
    const bAccent = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.18, 0.14), accentGlow);
    bAccent.position.set(-1.35, 0.65, 1.21);
    bunker.add(bBody, bRoof, bSlit, bAccent);
    bunker.position.set(-0.2, 0, this.lzZ - 6.8);
    root.add(bunker);

    const tower = new THREE.Group();
    const legGeo = new THREE.CylinderGeometry(0.08, 0.1, 3.6, 6);
    for (const lx of [-0.62, 0.62]) {
      for (const lz of [-0.62, 0.62]) {
        const leg = new THREE.Mesh(legGeo, steelMat);
        leg.position.set(lx, 1.8, lz);
        tower.add(leg);
      }
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.18, 1.75), oliveDarkMat);
    deck.position.y = 3.55;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.05, 1.35), oliveMat);
    cabin.position.y = 4.16;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.16, 1.65), steelMat);
    roof.position.y = 4.76;
    const slit = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.24, 1.4), cyanGlow);
    slit.position.y = 4.28;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.25, 6), steelMat);
    mast.position.set(0, 5.4, 0);
    const dishPivot = new THREE.Group();
    dishPivot.position.set(0, 6.08, 0);
    const dish = new THREE.Mesh(
      new THREE.ConeGeometry(0.68, 0.34, 10),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.72, roughness: 0.28 })
    );
    dish.rotation.x = Math.PI * 0.35;
    dishPivot.add(dish);
    this.radarDish = dishPivot;
    tower.add(deck, cabin, roof, slit, mast, dishPivot);
    tower.position.set(3.8, 0, this.lzZ - 7.0);
    root.add(tower);

    const sandbagSpecs: Array<[number, number, number]> = [
      [-3.5, -2.0, 0.85],
      [-3.7, 2.3, -0.55],
      [3.5, -2.2, -0.82],
      [3.9, 1.7, 0.45]
    ];
    for (const [sx, sdz, ry] of sandbagSpecs) {
      const wall = new THREE.Group();
      for (let row = 0; row < 2; row++) {
        for (let col = -1; col <= 1; col++) {
          const bag = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.28, 0.42), sandbagMat);
          bag.position.set(col * 0.64 + (row === 1 ? 0.14 : 0), 0.14 + row * 0.26, 0);
          bag.castShadow = true;
          wall.add(bag);
        }
      }
      wall.position.set(sx, 0, this.lzZ + sdz);
      wall.rotation.y = ry;
      root.add(wall);
    }

    const fuelMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.48, metalness: 0.45 });
    for (const [cx, cdz, ry] of [
      [-3.2, 3.2, 0.25],
      [-2.4, 3.55, -0.18],
      [4.2, -0.8, 0.35]
    ] as Array<[number, number, number]>) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.56, 0.65), crateMat);
      crate.position.set(cx, 0.28, this.lzZ + cdz);
      crate.rotation.y = ry;
      root.add(crate);
    }
    for (const [dx, ddz] of [
      [4.8, 0.3],
      [5.35, 0.5],
      [5.05, 0.95]
    ] as Array<[number, number]>) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.72, 10), fuelMat);
      drum.position.set(dx, 0.36, this.lzZ + ddz);
      root.add(drum);
    }

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 4.2, 6), steelMat);
    pole.position.set(-2.9, 2.1, this.lzZ - 5.2);
    const flagPivot = new THREE.Group();
    flagPivot.position.set(-2.9, 3.72, this.lzZ - 5.2);
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45, 0.85),
      new THREE.MeshBasicMaterial({ color: 0x2563eb, side: THREE.DoubleSide })
    );
    flag.position.set(0.725, 0, 0);
    flagPivot.add(flag);
    this.flagPivot = flagPivot;
    root.add(pole, flagPivot);
  }

  private buildCapitalStarport(root: THREE.Group, pid: PlanetId): void {
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.82,
      roughness: 0.26
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.72,
      roughness: 0.3
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.52,
      metalness: 0.88,
      roughness: 0.2
    });
    const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const accentGlow = new THREE.MeshBasicMaterial({ color: BIOME_RING_COLORS[pid] });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.75, 0.26, 8), obsidianMat);
    base.position.set(0, 0.06, this.lzZ);
    base.receiveShadow = true;
    root.add(base);

    const goldRim = new THREE.Mesh(new THREE.TorusGeometry(4.08, 0.12, 8, 8), goldMat);
    goldRim.rotation.x = Math.PI / 2;
    goldRim.position.set(0, 0.19, this.lzZ);
    root.add(goldRim);

    const innerRing = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.55, 32), cyanGlow);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.set(0, 0.2, this.lzZ);
    root.add(innerRing);

    for (const rx of [-1.2, 1.2]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 4.8), accentGlow);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(rx, 0.205, this.lzZ + 2.4);
      root.add(strip);
    }

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const px = side * (4.4 + i * 0.45);
        const pz = this.lzZ + 2.0 - i * 2.5;
        const ph = 1.9 + i * 0.5;
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.38, ph, 0.38), steelMat);
        pylon.position.set(px, ph * 0.5, pz);
        const cap = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 8, 6),
          new THREE.MeshBasicMaterial({ color: 0xfde047 })
        );
        cap.position.set(px, ph + 0.14, pz);
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.22, 5.2, 8, 1, true), beamMat);
        beam.position.set(px, ph + 2.7, pz);
        this.beaconMeshes.push(cap);
        root.add(pylon, cap, beam);
      }
    }

    const spireSpecs: Array<[number, number, number, number]> = [
      [-5.6, this.lzZ - 6.8, 1.9, 5.8],
      [-2.8, this.lzZ - 8.4, 2.05, 7.6],
      [0, this.lzZ - 9.2, 2.9, 9.2],
      [2.8, this.lzZ - 8.4, 2.05, 7.4],
      [5.6, this.lzZ - 6.8, 1.9, 5.6]
    ];
    for (const [sx, sz, sw, sh] of spireSpecs) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sw * 0.85), obsidianMat);
      tower.position.set(sx, sh * 0.5, sz);
      const needle = new THREE.Mesh(new THREE.ConeGeometry(sw * 0.32, 2.2, 4), goldMat);
      needle.position.set(sx, sh + 1.1, sz);
      needle.rotation.y = Math.PI / 4;
      root.add(tower, needle);
      for (let wy = 1.2; wy < sh - 0.8; wy += 1.35) {
        const win = new THREE.Mesh(
          new THREE.BoxGeometry(sw * 0.72, 0.2, sw * 0.9),
          wy % 2.7 < 1.35 ? cyanGlow : goldMat
        );
        win.position.set(sx, wy, sz);
        root.add(win);
      }
    }

    const skyBridge = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.65, 1.15), steelMat);
    skyBridge.position.set(0, 4.1, this.lzZ - 8.2);
    const bridgeGlow = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.16, 1.25), goldMat);
    bridgeGlow.position.set(0, 4.1, this.lzZ - 8.2);
    root.add(skyBridge, bridgeGlow);

    const crown = new THREE.Group();
    crown.position.set(0, 6.6, this.lzZ - 7.4);
    const band = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.13, 8, 16), goldMat);
    band.rotation.x = Math.PI / 2;
    crown.add(band);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.85, 5), goldMat);
      spike.position.set(Math.cos(a) * 1.05, 0.45, Math.sin(a) * 1.05);
      crown.add(spike);
    }
    this.crownMesh = crown;
    root.add(crown);
  }

  public skip(): void {
    if (!this.active || this.elapsed < SKIP_LOCKOUT_SEC) return;
    this.finish();
  }

  public update(dt: number, camera: THREE.PerspectiveCamera): void {
    if (!this.active || !this.root) return;
    this.elapsed += dt;

    // PHASE 1: Orbital Dive straight into the planet's biome cloud deck
    if (this.elapsed < APPROACH_END_SEC) {
      const t = Math.min(1, this.elapsed / APPROACH_END_SEC);
      const ease = 1 - Math.pow(1 - t, 2.0);
      this.veilOpacity = smoothstep(0.84, APPROACH_END_SEC, this.elapsed);

      for (const s of this.approachStreaks) {
        s.z += s.speed * dt;
        if (s.z > 18) s.z = -46;
        s.mesh.position.z = s.z;
      }

      if (this.approachPlanet) {
        const surface = this.approachPlanet.userData.surfaceMesh as THREE.Mesh | undefined;
        if (surface) surface.rotation.y += dt * 0.24;
        const cloud = this.approachPlanet.userData.cloudMesh as THREE.Mesh | undefined;
        if (cloud) cloud.rotation.y += dt * 0.18;
        const ringMat = this.approachPlanet.userData.ringMat as THREE.ShaderMaterial | undefined;
        if (ringMat) ringMat.uniforms.uTime.value = this.elapsed;
        this.approachPlanet.scale.setScalar(0.84 + ease * 0.52);
      }

      if (this.approachShip) {
        const sg = this.approachShip.group;
        sg.position.set(
          THREE.MathUtils.lerp(-3.8, 0, ease),
          THREE.MathUtils.lerp(-1.6, 0.4, ease),
          THREE.MathUtils.lerp(4.0, -26, ease)
        );
        sg.rotation.set(
          THREE.MathUtils.lerp(-0.14, 0.1, ease),
          THREE.MathUtils.lerp(0.36, 0, ease),
          THREE.MathUtils.lerp(-0.42, 0, ease)
        );
        this.approachShip.updateFx?.(this.elapsed, 1.3);
        const fScale = 1.2 + Math.sin(this.elapsed * 34) * 0.28;
        for (const flame of this.approachShip.thrusterFlames) {
          flame.scale.set(1, fScale, 1);
        }
      }

      camera.position.set(
        THREE.MathUtils.lerp(0.5, 0.15, ease),
        THREE.MathUtils.lerp(1.2, 0.75, ease),
        THREE.MathUtils.lerp(11.5, -5.0, ease)
      );
      camera.lookAt(0.2, 0.6, -28);
      return;
    }

    // Hidden seamless swap behind full biome cloud veil
    if (!this.descentStarted) {
      this.descentStarted = true;
      this.phase = 'descent';
      if (this.approachGroup) this.approachGroup.visible = false;
      if (this.surfaceGroup) this.surfaceGroup.visible = true;
      if (this.stage === 'wilderness') {
        this.camPos.set(1.6, 9.6, 17.6);
        this.camLook.set(0, 1.8, this.lzZ - 4.0);
      } else {
        this.camPos.set(7.4, 4.4, 12.2);
        this.camLook.set(0, this.stage === 'capital' ? 2.8 : 1.75, this.lzZ - 1.0);
      }
      camera.position.copy(this.camPos);
      camera.lookAt(this.camLook);
      this.callbacks.onPhaseChange('descent');
    }

    if (!this.shipRig) return;

    // Cloud exit fade-out -> end-of-sequence gentle mist swell for seamless handoff
    if (this.elapsed < APPROACH_END_SEC + 0.46) {
      this.veilOpacity = 1 - smoothstep(APPROACH_END_SEC, APPROACH_END_SEC + 0.46, this.elapsed);
    } else if (this.stage === 'wilderness' && this.elapsed >= DISEMBARK_END_SEC - 0.35) {
      this.veilOpacity = smoothstep(DISEMBARK_END_SEC - 0.35, DISEMBARK_END_SEC, this.elapsed) * 0.85;
    } else if (this.stage !== 'wilderness' && this.elapsed >= HOLD_END_SEC - 0.28) {
      this.veilOpacity = smoothstep(HOLD_END_SEC - 0.28, HOLD_END_SEC, this.elapsed) * 0.55;
    } else {
      this.veilOpacity = 0;
    }

    // PHASE 2: Atmospheric descent breaking out of the clouds
    const descentElapsed = this.elapsed - APPROACH_END_SEC;
    const descentDuration = TOUCHDOWN_SEC - APPROACH_END_SEC;
    const descentT = Math.min(1, descentElapsed / descentDuration);
    const ease = 1 - Math.pow(1 - descentT, 3);

    const sx = this.stage === 'wilderness' ? 0 : THREE.MathUtils.lerp(-7.2, 0, ease);
    const sz =
      this.stage === 'wilderness'
        ? THREE.MathUtils.lerp(this.lzZ + 8, this.lzZ, ease)
        : THREE.MathUtils.lerp(this.lzZ - 12, this.lzZ, ease);
    let sy = THREE.MathUtils.lerp(13.8, this.shipRestY, ease);

    if (descentT >= 1) {
      if (!this.touchdownTriggered) {
        this.touchdownTriggered = true;
        this.shakeTimer = 0.2;
        const ringCol =
          this.stage === 'capital'
            ? 0xfacc15
            : this.stage === 'camp'
              ? 0x4ade80
              : BIOME_RING_COLORS[this.planetId];
        this.vfx.spawnImpactRing(0, 0.3, this.lzZ, ringCol, 4.6);
        this.vfx.spawnBurst(0, 0.55, this.lzZ, BIOME_DUST_COLORS[this.planetId], 24);
        this.sound.playBarrelBreak();

        if (this.stage === 'wilderness') {
          this.phase = 'disembark';
          if (this.rampPivot) this.rampPivot.visible = true;
          if (this.marinesGroup) this.marinesGroup.visible = true;
          this.sound.playUpgrade();
          this.callbacks.onPhaseChange('disembark');
        }
      }
      const postT = this.elapsed - TOUCHDOWN_SEC;
      sy -= Math.sin(postT * 14) * Math.exp(-postT * 6.5) * 0.12;
    } else if (descentT > 0.52) {
      this.dustTimer -= dt;
      if (this.dustTimer <= 0) {
        this.dustTimer = 0.11;
        this.vfx.spawnBurst(sx, 0.35, sz, BIOME_DUST_COLORS[this.planetId], 7);
      }
    }

    const ship = this.shipRig.group;
    ship.position.set(sx, sy, sz);
    if (this.stage === 'wilderness') {
      ship.rotation.set(THREE.MathUtils.lerp(0.32, 0, ease), 0, 0);
    } else {
      ship.rotation.set(
        THREE.MathUtils.lerp(0.28, 0, ease),
        THREE.MathUtils.lerp(HERO_SHIP_YAW + 0.35, HERO_SHIP_YAW, ease),
        THREE.MathUtils.lerp(-0.2, 0, ease)
      );
    }

    const flameScale =
      descentT < 1
        ? 1.15 + Math.sin(this.elapsed * 32) * 0.25
        : Math.max(0.18, 0.9 - (this.elapsed - TOUCHDOWN_SEC) * 1.1);
    this.shipRig.updateFx?.(this.elapsed, descentT < 1 ? 1.15 : 0.35);
    for (const flame of this.shipRig.thrusterFlames) {
      flame.scale.set(1, flameScale, 1);
    }

    const shadow = this.surfaceGroup?.getObjectByName('landingShadow');
    if (shadow) {
      shadow.scale.setScalar(THREE.MathUtils.lerp(0.45, 1.05, ease));
    }

    if (this.radarDish) this.radarDish.rotation.y += dt * 1.5;
    if (this.flagPivot) this.flagPivot.rotation.y = Math.sin(this.elapsed * 4.2) * 0.18;
    if (this.crownMesh) {
      this.crownMesh.rotation.y += dt * 1.25;
      this.crownMesh.position.y = 6.6 + Math.sin(this.elapsed * 3.0) * 0.22;
    }
    for (let i = 0; i < this.beaconMeshes.length; i++) {
      const mat = this.beaconMeshes[i].material as THREE.MeshBasicMaterial;
      mat.opacity = 0.65 + 0.35 * Math.sin(this.elapsed * 6.5 + i);
      mat.transparent = true;
    }

    // Continuous damped camera sweep (zero velocity kinks between descent, touchdown, and disembark)
    if (this.stage === 'wilderness') {
      if (descentT < 1) {
        this.desiredCamPos.set(
          THREE.MathUtils.lerp(2.0, 1.3, ease),
          THREE.MathUtils.lerp(8.4, 6.0, ease),
          THREE.MathUtils.lerp(20.5, 13.8, ease)
        );
        this.desiredCamLook.set(0, THREE.MathUtils.lerp(3.4, 1.3, ease), this.lzZ - 2.2);
      } else {
        const postT = this.elapsed - TOUCHDOWN_SEC;
        const disembarkDur = DISEMBARK_END_SEC - TOUCHDOWN_SEC;
        const p3 = Math.min(1, postT / disembarkDur);

        if (this.rampPivot) {
          const rampT = Math.min(1, postT / 0.24);
          this.rampPivot.rotation.x = THREE.MathUtils.lerp(Math.PI * 0.48, -0.26, rampT);
        }
        if (this.bayGlow) {
          (this.bayGlow.material as THREE.MeshBasicMaterial).opacity = Math.min(0.6, postT * 2.2);
        }

        // Marines smoothly emerge from the bay and sprint FORWARD (-Z) to PLAYER_Z (2.6)
        for (let i = 0; i < this.marineRigs.length; i++) {
          const rig = this.marineRigs[i];
          const localT = postT - i * 0.06;
          rig.root.visible = localT > 0.02;
          if (!rig.root.visible) continue;
          const mT = Math.max(0, Math.min(1, localT / 0.85));
          const mEase = 1 - Math.pow(1 - mT, 2.0);
          const mx = THREE.MathUtils.lerp(this.marineTargetXs[i] * 0.15, this.marineTargetXs[i], mEase);
          const mz = THREE.MathUtils.lerp(4.6, 2.6, mEase);
          const sc = Math.max(0.05, Math.min(1, localT / 0.15));
          rig.root.position.set(mx, 0, mz);
          rig.root.scale.setScalar(sc);
          rig.update(dt);
        }
        if (p3 > 0.12 && p3 < 0.85) {
          this.dustTimer -= dt;
          if (this.dustTimer <= 0) {
            this.dustTimer = 0.14;
            this.vfx.spawnBurst(0, 0.22, 4.1 - p3 * 1.4, BIOME_DUST_COLORS[this.planetId], 5);
          }
        }

        // Glide smoothly into exact RUNNER_CAM_POS / RUNNER_CAM_LOOK for invisible handoff
        this.desiredCamPos.set(
          THREE.MathUtils.lerp(1.3, RUNNER_CAM_POS.x, p3),
          THREE.MathUtils.lerp(6.0, RUNNER_CAM_POS.y, p3),
          THREE.MathUtils.lerp(13.8, RUNNER_CAM_POS.z, p3)
        );
        this.desiredCamLook.set(
          THREE.MathUtils.lerp(0, RUNNER_CAM_LOOK.x, p3),
          THREE.MathUtils.lerp(1.3, RUNNER_CAM_LOOK.y, p3),
          THREE.MathUtils.lerp(this.lzZ - 2.2, RUNNER_CAM_LOOK.z, p3)
        );
      }
    } else {
      if (descentT < 1) {
        this.desiredCamPos.set(
          THREE.MathUtils.lerp(7.4, 5.0, ease),
          THREE.MathUtils.lerp(4.4, 5.2, ease),
          THREE.MathUtils.lerp(12.2, 9.2, ease)
        );
      } else {
        const p2 = Math.min(1, (this.elapsed - TOUCHDOWN_SEC) / (HOLD_END_SEC - TOUCHDOWN_SEC));
        this.desiredCamPos.set(
          THREE.MathUtils.lerp(5.0, 3.9, p2),
          THREE.MathUtils.lerp(5.2, 4.6, p2),
          THREE.MathUtils.lerp(9.2, 7.6, p2)
        );
      }
      this.desiredCamLook.set(0, this.stage === 'capital' ? 2.8 : 1.75, this.lzZ - 1.0);
    }

    const alpha = 1 - Math.exp(-dt * 7.5);
    if (this.stage === 'wilderness' && descentT >= 1) {
      const p3 = Math.min(1, (this.elapsed - TOUCHDOWN_SEC) / (DISEMBARK_END_SEC - TOUCHDOWN_SEC));
      const snapBlend = Math.min(1, alpha + p3 * p3 * 0.65);
      this.camPos.lerp(this.desiredCamPos, snapBlend);
      this.camLook.lerp(this.desiredCamLook, snapBlend);
    } else {
      this.camPos.lerp(this.desiredCamPos, alpha);
      this.camLook.lerp(this.desiredCamLook, alpha);
    }

    let cx = this.camPos.x;
    let cy = this.camPos.y;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      cx += (Math.random() - 0.5) * 0.28;
      cy += (Math.random() - 0.5) * 0.18;
    }

    camera.position.set(cx, cy, this.camPos.z);
    camera.lookAt(this.camLook);

    const endSec = this.stage === 'wilderness' ? DISEMBARK_END_SEC : HOLD_END_SEC;
    if (this.elapsed >= endSec) {
      this.finish();
    }
  }

  private finish(): void {
    if (!this.active) return;
    this.active = false;
    this.callbacks.onComplete();
  }

  public stop(): void {
    this.active = false;
    this.veilOpacity = 0;
    if (this.root) {
      const disposeRecursive = (obj: THREE.Object3D): void => {
        if (obj.userData?.skipDispose) return;
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
        for (const child of obj.children) {
          disposeRecursive(child);
        }
      };
      disposeRecursive(this.root);
      this.scene.remove(this.root);
      this.root = null;
    }
    this.approachGroup = null;
    this.surfaceGroup = null;
    this.approachShip = null;
    this.approachPlanet = null;
    this.approachStreaks = [];
    this.shipRig = null;
    this.radarDish = null;
    this.crownMesh = null;
    this.flagPivot = null;
    this.rampPivot = null;
    this.bayGlow = null;
    this.marinesGroup = null;
    for (const rig of this.marineRigs) {
      unregisterRigSkinAccessories(rig.root);
    }
    this.marineRigs = [];
    this.marineTargetXs = [];
    this.beaconMeshes = [];
  }
}
