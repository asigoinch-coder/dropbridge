import * as THREE from 'three';
import { instantiateAnimatedRig, type AnimatedRig, type LoadedAssets } from './assets';
import { SoundController } from './audio';
import type { PlanetDef, PlanetId } from './campaign';
import { createContactShadow } from './meshes';
import { createVanguardDropship, type DropshipRig } from './spaceTravel';
import type { LandingPhase, LandingStage } from './types';
import { VfxManager } from './vfx';

export interface LandingCallbacks {
  onPhaseChange: (phase: LandingPhase) => void;
  onComplete: () => void;
}

const LANDING_CENTER_Z = -10;
const APPROACH_END_SEC = 1.25;
const TOUCHDOWN_SEC = 2.65;
const HOLD_END_SEC = 3.35;
const DISEMBARK_END_SEC = 3.85;
const SKIP_LOCKOUT_SEC = 0.35;
const HERO_SHIP_YAW = -Math.PI * 0.24;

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
  private flagMesh: THREE.Mesh | null = null;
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

  private elapsed = 0;
  private descentStarted = false;
  private touchdownTriggered = false;
  private shakeTimer = 0;
  private shipRestY = 0.68;
  private shipBaseScale = 1.05;
  private readonly camTarget = new THREE.Vector3(0, 1.75, LANDING_CENTER_Z - 1.0);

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
    this.elapsed = 0;
    this.descentStarted = false;
    this.touchdownTriggered = false;
    this.shakeTimer = 0;
    this.dustTimer = 0;
    this.shipRestY = stage === 'capital' ? 0.86 : stage === 'camp' ? 0.72 : 0.68;

    const root = new THREE.Group();
    this.root = root;

    // Phase 1: Orbital Approach scene in space
    const approachGroup = new THREE.Group();
    this.buildOrbitalApproach(approachGroup, planet);
    root.add(approachGroup);
    this.approachGroup = approachGroup;

    // Phase 2 & 3: Surface descent + environment (+ troop disembarkation on wilderness)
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
    shipRig.group.position.set(-7.2, 13.5, LANDING_CENTER_Z - 12);
    shipRig.group.rotation.set(0.28, HERO_SHIP_YAW + 0.35, -0.2);
    surfaceGroup.add(shipRig.group);
    this.shipRig = shipRig;

    // Ground contact shadow beneath landing zone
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
      LANDING_CENTER_Z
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

    // Destination planet framed cleanly in deep space with visible starfield around it
    const pGroup = new THREE.Group();
    pGroup.position.set(0.3, 1.6, -40);
    pGroup.scale.setScalar(0.84);
    const pMesh = new THREE.Mesh(
      new THREE.SphereGeometry(7.2, 32, 24),
      new THREE.MeshStandardMaterial({
        color: planet.biome.globePrimary,
        emissive: planet.biome.globeSecondary,
        emissiveIntensity: 0.36,
        roughness: 0.65,
        metalness: 0.14
      })
    );
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(7.95, 28, 20),
      new THREE.MeshBasicMaterial({
        color: planet.biome.globeAtmosphere,
        transparent: true,
        opacity: 0.3,
        side: THREE.BackSide
      })
    );
    pGroup.add(pMesh, halo);
    if (planet.id === 'nexo') {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(10.6, 0.38, 8, 40),
        new THREE.MeshBasicMaterial({
          color: 0xc084fc,
          transparent: true,
          opacity: 0.72
        })
      );
      ring.rotation.x = Math.PI * 0.42;
      ring.rotation.y = 0.28;
      pGroup.add(ring);
    }
    group.add(pGroup);
    this.approachPlanet = pGroup;

    // Dropship streaking forward toward the planet
    const ship = createVanguardDropship(false);
    ship.group.scale.setScalar(0.88);
    ship.group.position.set(-4.8, -1.8, 3.5);
    group.add(ship.group);
    this.approachShip = ship;
  }

  private buildDisembarkProps(
    root: THREE.Group,
    assets: LoadedAssets | null,
    startSquadCount: number
  ): void {
    // Metallic drop-ramp anchored cleanly at front edge facing camera
    const rampPivot = new THREE.Group();
    rampPivot.position.set(0, 0.38, LANDING_CENTER_Z + 1.35);
    rampPivot.rotation.x = -Math.PI * 0.48;
    const ramp = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.08, 1.45),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.76, roughness: 0.34 })
    );
    ramp.position.set(0, 0, 0.7);
    rampPivot.add(ramp);
    rampPivot.visible = false;
    root.add(rampPivot);
    this.rampPivot = rampPivot;

    // Illuminated cyan drop-bay plate under ramp exit
    const bayGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.25, 1.4),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    bayGlow.rotation.x = -Math.PI / 2;
    bayGlow.position.set(0, 0.05, LANDING_CENTER_Z + 1.65);
    root.add(bayGlow);
    this.bayGlow = bayGlow;

    if (!assets) return;

    // Dedicated group flagged skipDispose so shared GLTF marine/gun geometries stay intact for the live runner
    const marinesGroup = new THREE.Group();
    marinesGroup.userData.skipDispose = true;
    marinesGroup.visible = false;

    const count = Math.min(5, Math.max(3, startSquadCount));
    const spreadStep = count >= 5 ? 0.92 : 1.08;
    for (let i = 0; i < count; i++) {
      const rig = instantiateAnimatedRig(assets.marine, assets.guns, 'player');
      rig.setWeapon('rifle');
      rig.setMode('run');
      rig.root.add(createContactShadow(0.42));
      // Quaternius glTF characters face +Z natively (toward camera as they charge out)
      rig.modelWrapper.rotation.y = Math.PI;
      rig.root.position.set(0, 0, LANDING_CENTER_Z + 1.75);
      marinesGroup.add(rig.root);
      this.marineRigs.push(rig);
      const offset = (i - (count - 1) / 2) * spreadStep;
      this.marineTargetXs.push(offset);
    }

    root.add(marinesGroup);
    this.marinesGroup = marinesGroup;
  }

  /** Open horseshoe framing behind & flanking the clearing so foreground stays crystal clear in 9:16. */
  private buildWildernessOutskirts(root: THREE.Group, pid: PlanetId, isRawOnly: boolean): void {
    const spots: Array<[number, number, number]> = isRawOnly
      ? [
          [-7.6, -5.6, 2.8],
          [-5.2, -9.8, 3.8],
          [-1.6, -12.6, 4.4],
          [2.8, -12.0, 3.5],
          [6.4, -9.0, 3.2],
          [8.2, -4.8, 2.2],
          [-8.6, -1.8, 1.8],
          [8.4, -0.8, 1.5]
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
        const z = LANDING_CENTER_Z + dz;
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
          [-3.8, 1.8, 0.45],
          [-4.5, -1.6, 0.62],
          [3.6, 1.2, 0.38],
          [4.8, -2.4, 0.58],
          [-2.2, -4.4, 0.42]
        ];
        for (const [bx, bdz, r] of boulderCoords) {
          const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rockMat);
          rock.position.set(bx, r * 0.45, LANDING_CENTER_Z + bdz);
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
        const z = LANDING_CENTER_Z + dz;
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
        const z = LANDING_CENTER_Z + dz;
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
          [-3.8, -1.6, 4.2, 0.6],
          [3.9, -2.1, 3.8, -0.55],
          [0.4, -5.2, 4.6, 1.28]
        ];
        for (const [fx, fdz, len, rot] of fissures) {
          const crack = new THREE.Mesh(new THREE.PlaneGeometry(0.32, len), lavaMat);
          crack.rotation.x = -Math.PI / 2;
          crack.rotation.z = rot;
          crack.position.set(fx, 0.025, LANDING_CENTER_Z + fdz);
          root.add(crack);
        }
      }
      return;
    }

    // Nexo Zero: dark obsidian monoliths with glowing violet/cyan energy bands
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.3,
      metalness: 0.82
    });
    const bandMat = new THREE.MeshBasicMaterial({ color: 0xe879f9 });
    const cyanBandMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    spots.forEach(([x, dz, h], i) => {
      const z = LANDING_CENTER_Z + dz;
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
    pad.position.set(0, 0.02, LANDING_CENTER_Z);
    pad.receiveShadow = true;
    root.add(pad);

    const ring = new THREE.Mesh(new THREE.RingGeometry(2.35, 2.6, 28), hazardMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.088, LANDING_CENTER_Z);
    root.add(ring);

    const hL = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 1.95), hazardMat);
    const hR = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 1.95), hazardMat);
    const hM = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.24), hazardMat);
    hL.rotation.x = hR.rotation.x = hM.rotation.x = -Math.PI / 2;
    hL.position.set(-0.58, 0.092, LANDING_CENTER_Z);
    hR.position.set(0.58, 0.092, LANDING_CENTER_Z);
    hM.position.set(0, 0.092, LANDING_CENTER_Z);
    root.add(hL, hR, hM);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.45, 6), oliveDarkMat);
      post.position.set(Math.cos(a) * 3.15, 0.22, LANDING_CENTER_Z + Math.sin(a) * 3.15);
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

      tent.position.set(tx, 0, LANDING_CENTER_Z + tdz);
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
    bunker.position.set(-0.2, 0, LANDING_CENTER_Z - 6.8);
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
    const dish = new THREE.Mesh(
      new THREE.ConeGeometry(0.68, 0.34, 10),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.72, roughness: 0.28 })
    );
    dish.position.set(0, 6.08, 0);
    dish.rotation.x = Math.PI * 0.35;
    this.radarDish = dish;
    tower.add(deck, cabin, roof, slit, mast, dish);
    tower.position.set(3.8, 0, LANDING_CENTER_Z - 7.0);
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
      wall.position.set(sx, 0, LANDING_CENTER_Z + sdz);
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
      crate.position.set(cx, 0.28, LANDING_CENTER_Z + cdz);
      crate.rotation.y = ry;
      root.add(crate);
    }
    for (const [dx, ddz] of [
      [4.8, 0.3],
      [5.35, 0.5],
      [5.05, 0.95]
    ] as Array<[number, number]>) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.72, 10), fuelMat);
      drum.position.set(dx, 0.36, LANDING_CENTER_Z + ddz);
      root.add(drum);
    }

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 4.2, 6), steelMat);
    pole.position.set(-2.9, 2.1, LANDING_CENTER_Z - 5.2);
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45, 0.85),
      new THREE.MeshBasicMaterial({ color: 0x2563eb, side: THREE.DoubleSide })
    );
    flag.position.set(-2.15, 3.72, LANDING_CENTER_Z - 5.2);
    this.flagMesh = flag;
    root.add(pole, flag);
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
    base.position.set(0, 0.06, LANDING_CENTER_Z);
    base.receiveShadow = true;
    root.add(base);

    const goldRim = new THREE.Mesh(new THREE.TorusGeometry(4.08, 0.12, 8, 8), goldMat);
    goldRim.rotation.x = Math.PI / 2;
    goldRim.position.set(0, 0.19, LANDING_CENTER_Z);
    root.add(goldRim);

    const innerRing = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.55, 32), cyanGlow);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.set(0, 0.2, LANDING_CENTER_Z);
    root.add(innerRing);

    for (const rx of [-1.2, 1.2]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 4.8), accentGlow);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(rx, 0.205, LANDING_CENTER_Z + 2.4);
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
        const pz = LANDING_CENTER_Z + 2.0 - i * 2.5;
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
      [-5.6, LANDING_CENTER_Z - 6.8, 1.9, 5.8],
      [-2.8, LANDING_CENTER_Z - 8.4, 2.05, 7.6],
      [0, LANDING_CENTER_Z - 9.2, 2.9, 9.2],
      [2.8, LANDING_CENTER_Z - 8.4, 2.05, 7.4],
      [5.6, LANDING_CENTER_Z - 6.8, 1.9, 5.6]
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
    skyBridge.position.set(0, 4.1, LANDING_CENTER_Z - 8.2);
    const bridgeGlow = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.16, 1.25), goldMat);
    bridgeGlow.position.set(0, 4.1, LANDING_CENTER_Z - 8.2);
    root.add(skyBridge, bridgeGlow);

    const crown = new THREE.Group();
    crown.position.set(0, 6.6, LANDING_CENTER_Z - 7.4);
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

    // PHASE 1: Orbital Approach in space
    if (this.elapsed < APPROACH_END_SEC) {
      const t = Math.min(1, this.elapsed / APPROACH_END_SEC);
      const ease = 1 - Math.pow(1 - t, 2.2);

      for (const s of this.approachStreaks) {
        s.z += s.speed * dt;
        if (s.z > 18) s.z = -46;
        s.mesh.position.z = s.z;
      }

      if (this.approachPlanet) {
        this.approachPlanet.rotation.y += dt * 0.24;
        this.approachPlanet.scale.setScalar(0.84 + ease * 0.22);
      }

      if (this.approachShip) {
        const sg = this.approachShip.group;
        sg.position.set(
          THREE.MathUtils.lerp(-4.8, 0.2, ease),
          THREE.MathUtils.lerp(-1.8, 0.6, ease),
          THREE.MathUtils.lerp(3.5, -15.5, ease)
        );
        sg.rotation.set(
          THREE.MathUtils.lerp(-0.14, 0.08, ease),
          THREE.MathUtils.lerp(0.42, -0.05, ease),
          THREE.MathUtils.lerp(-0.48, 0.04, ease)
        );
        const fScale = 1.2 + Math.sin(this.elapsed * 34) * 0.28;
        for (const flame of this.approachShip.thrusterFlames) {
          flame.scale.set(1, fScale, 1);
        }
      }

      camera.position.set(
        THREE.MathUtils.lerp(0.6, 0.1, ease),
        THREE.MathUtils.lerp(1.4, 0.8, ease),
        THREE.MathUtils.lerp(12.2, 6.2, ease)
      );
      camera.lookAt(0.2, 0.6, -24);
      return;
    }

    // Switch from space approach to surface descent once
    if (!this.descentStarted) {
      this.descentStarted = true;
      this.phase = 'descent';
      if (this.approachGroup) this.approachGroup.visible = false;
      if (this.surfaceGroup) this.surfaceGroup.visible = true;
      this.callbacks.onPhaseChange('descent');
      this.vfx.spawnImpactRing(0, 6.5, LANDING_CENTER_Z - 6, BIOME_RING_COLORS[this.planetId], 7.0);
    }

    if (!this.shipRig) return;

    // PHASE 2: Atmospheric descent & touchdown
    const descentElapsed = this.elapsed - APPROACH_END_SEC;
    const descentDuration = TOUCHDOWN_SEC - APPROACH_END_SEC;
    const descentT = Math.min(1, descentElapsed / descentDuration);
    const ease = 1 - Math.pow(1 - descentT, 3);

    const sx = THREE.MathUtils.lerp(-7.2, 0, ease);
    const sz = THREE.MathUtils.lerp(LANDING_CENTER_Z - 12, LANDING_CENTER_Z, ease);
    let sy = THREE.MathUtils.lerp(13.5, this.shipRestY, ease);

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
        this.vfx.spawnImpactRing(0, 0.3, LANDING_CENTER_Z, ringCol, 4.6);
        this.vfx.spawnBurst(0, 0.55, LANDING_CENTER_Z, BIOME_DUST_COLORS[this.planetId], 24);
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
    ship.rotation.set(
      THREE.MathUtils.lerp(0.28, 0, ease),
      THREE.MathUtils.lerp(HERO_SHIP_YAW + 0.35, HERO_SHIP_YAW, ease),
      THREE.MathUtils.lerp(-0.2, 0, ease)
    );

    const flameScale =
      descentT < 1
        ? 1.15 + Math.sin(this.elapsed * 32) * 0.25
        : Math.max(0.18, 0.9 - (this.elapsed - TOUCHDOWN_SEC) * 1.1);
    for (const flame of this.shipRig.thrusterFlames) {
      flame.scale.set(1, flameScale, 1);
    }

    const shadow = this.surfaceGroup?.getObjectByName('landingShadow');
    if (shadow) {
      shadow.scale.setScalar(THREE.MathUtils.lerp(0.45, 1.05, ease));
    }

    if (this.radarDish) this.radarDish.rotation.y += dt * 1.5;
    if (this.flagMesh) this.flagMesh.rotation.y = Math.sin(this.elapsed * 4.2) * 0.18;
    if (this.crownMesh) {
      this.crownMesh.rotation.y += dt * 1.25;
      this.crownMesh.position.y = 6.6 + Math.sin(this.elapsed * 3.0) * 0.22;
    }
    for (let i = 0; i < this.beaconMeshes.length; i++) {
      const mat = this.beaconMeshes[i].material as THREE.MeshBasicMaterial;
      mat.opacity = 0.65 + 0.35 * Math.sin(this.elapsed * 6.5 + i);
      mat.transparent = true;
    }

    // PHASE 3: Troop disembarkation (wilderness) OR scenic showcase hold (camp/capital)
    let cx: number;
    let cy: number;
    let cz: number;
    if (descentT < 1) {
      cx = THREE.MathUtils.lerp(7.4, 5.0, ease);
      cy = THREE.MathUtils.lerp(4.4, 5.2, ease);
      cz = THREE.MathUtils.lerp(12.2, 9.2, ease);
      this.camTarget.set(
        THREE.MathUtils.lerp(sx * 0.25, 0, ease),
        this.stage === 'capital' ? 2.8 : 1.75,
        LANDING_CENTER_Z - 1.0
      );
    } else if (this.stage === 'wilderness') {
      const postT = this.elapsed - TOUCHDOWN_SEC;
      const disembarkDur = DISEMBARK_END_SEC - TOUCHDOWN_SEC;
      const p3 = Math.min(1, postT / disembarkDur);

      if (this.rampPivot) {
        const rampT = Math.min(1, postT / 0.25);
        this.rampPivot.rotation.x = THREE.MathUtils.lerp(-Math.PI * 0.48, 0.28, rampT);
      }
      if (this.bayGlow) {
        (this.bayGlow.material as THREE.MeshBasicMaterial).opacity = Math.min(0.6, postT * 2.2);
      }

      for (let i = 0; i < this.marineRigs.length; i++) {
        const rig = this.marineRigs[i];
        const mT = Math.max(0, Math.min(1, (postT - i * 0.07) / 0.72));
        const mEase = 1 - Math.pow(1 - mT, 2.0);
        const mx = THREE.MathUtils.lerp(this.marineTargetXs[i] * 0.2, this.marineTargetXs[i], mEase);
        const mz = THREE.MathUtils.lerp(LANDING_CENTER_Z + 1.85, LANDING_CENTER_Z + 6.5, mEase);
        rig.root.position.set(mx, 0, mz);
        rig.update(dt);
      }
      if (p3 > 0.12 && p3 < 0.85) {
        this.dustTimer -= dt;
        if (this.dustTimer <= 0) {
          this.dustTimer = 0.14;
          this.vfx.spawnBurst(0, 0.22, LANDING_CENTER_Z + 1.8 + p3 * 3.0, BIOME_DUST_COLORS[this.planetId], 5);
        }
      }

      cx = THREE.MathUtils.lerp(5.0, 0.9, p3);
      cy = THREE.MathUtils.lerp(5.2, 4.2, p3);
      cz = THREE.MathUtils.lerp(9.2, 4.8, p3);
      this.camTarget.set(0, THREE.MathUtils.lerp(1.75, 1.15, p3), LANDING_CENTER_Z + p3 * 2.4);
    } else {
      const p2 = Math.min(1, (this.elapsed - TOUCHDOWN_SEC) / (HOLD_END_SEC - TOUCHDOWN_SEC));
      cx = THREE.MathUtils.lerp(5.0, 3.9, p2);
      cy = THREE.MathUtils.lerp(5.2, 4.6, p2);
      cz = THREE.MathUtils.lerp(9.2, 7.6, p2);
      this.camTarget.set(0, this.stage === 'capital' ? 2.8 : 1.75, LANDING_CENTER_Z - 1.0);
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      cx += (Math.random() - 0.5) * 0.3;
      cy += (Math.random() - 0.5) * 0.2;
    }

    camera.position.set(cx, cy, cz);
    camera.lookAt(this.camTarget);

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
    this.flagMesh = null;
    this.rampPivot = null;
    this.bayGlow = null;
    this.marinesGroup = null;
    this.marineRigs = [];
    this.marineTargetXs = [];
    this.beaconMeshes = [];
  }
}
