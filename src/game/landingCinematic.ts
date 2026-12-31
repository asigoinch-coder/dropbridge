import * as THREE from 'three';
import { instantiateAnimatedRig, type AnimatedRig, type LoadedAssets } from './assets';
import { unregisterRigSkinAccessories } from './comicModels';
import { SoundController } from './audio';
import type { PlanetDef, PlanetId } from './campaign';
import { createContactShadow } from './meshes';
import {
  createIonContrailRig,
  createSpaceBackdropRig,
  createSpacePlanetGroup,
  createVanguardDropship,
  type DropshipRig,
  type IonContrailRig,
  type SpaceBackdropRig
} from './spaceTravel';
import {
  getBunkerConcreteTextures,
  getCityFacadeTextures,
  getGlowSpriteTexture,
  getLavaPitTexture,
  getSandTextures,
  getSciFiArmorTextures,
  getShadowBlobTexture,
  getTechFrameTextures
} from './textures';
import type { LandingPhase, LandingStage } from './types';
import { VfxManager } from './vfx';

export interface LandingCallbacks {
  onPhaseChange: (phase: LandingPhase) => void;
  onComplete: () => void;
  onPunch?: (chromaAmount: number) => void;
}

const CAMP_CENTER_Z = -10;
const WILDERNESS_LZ_Z = 5.4;
const APPROACH_END_SEC = 1.28;
const TOUCHDOWN_SEC = 2.68;
const HOLD_END_SEC = 3.55;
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

// ---------------------------------------------------------------------------
// Custom GLSL Volumetric Shaft, Sleek Re-Entry Wedge & Thruster Downwash Shaders
// ---------------------------------------------------------------------------
const SHAFT_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SHAFT_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uSeed;
  varying vec2 vUv;
  void main() {
    float sideFade = pow(max(sin(vUv.x * 3.14159265), 0.0001), 2.2);
    float lenFade = smoothstep(0.0, 0.24, vUv.y) * smoothstep(1.0, 0.14, vUv.y);
    float shimmer = 0.78 + 0.22 * sin(vUv.y * 12.0 - uTime * 1.1 + uSeed);
    float alpha = sideFade * lenFade * shimmer * uOpacity;
    gl_FragColor = vec4(uColor * (1.2 + lenFade * 0.45), alpha);
  }
`;

// Tapered chevron plasma sheath hugging wing/nose leading edges (zero round bubble!)
const REENTRY_WEDGE_FRAG = /* glsl */ `
  uniform float uIntensity;
  uniform float uTime;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    float tip = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.75, vUv.y);
    float trail = pow(max(1.0 - vUv.y, 0.0), 1.4);
    float across = pow(max(sin(vUv.x * 3.14159265), 0.0001), 2.6);
    float flicker = 0.78 + 0.22 * sin(vUv.y * 22.0 - uTime * 34.0 + vUv.x * 8.0);
    vec3 col = mix(uColor, vec3(1.0, 0.95, 0.78), trail * 0.7) * (1.25 + trail * 0.55);
    gl_FragColor = vec4(col, across * tip * flicker * uIntensity);
  }
`;

const DOWNWASH_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float ring = smoothstep(0.28, 0.55, r) * smoothstep(1.0, 0.72, r);
    float core = smoothstep(0.45, 0.0, r) * 0.28;
    gl_FragColor = vec4(uColor * 1.45, (ring * 0.85 + core) * uOpacity);
  }
`;

function createVanguardBannerTexture(): THREE.CanvasTexture {
  const can = document.createElement('canvas');
  can.width = 256;
  can.height = 160;
  const ctx = can.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 160);
  grad.addColorStop(0, '#1d4ed8');
  grad.addColorStop(0.5, '#2563eb');
  grad.addColorStop(1, '#1e3a8a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 244, 148);

  // Stylized white winged-star emblem matching the comic liberation banners (zero text)
  ctx.fillStyle = '#f8fafc';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(128 + s * 22, 74);
    ctx.lineTo(128 + s * 86, 56);
    ctx.lineTo(128 + s * 74, 72);
    ctx.lineTo(128 + s * 26, 86);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(128 + s * 24, 92);
    ctx.lineTo(128 + s * 70, 82);
    ctx.lineTo(128 + s * 58, 96);
    ctx.lineTo(128 + s * 20, 102);
    ctx.closePath();
    ctx.fill();
  }
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? 30 : 12;
    const px = 128 + Math.cos(ang) * rad;
    const py = 80 + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(can);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface WingmanEntry {
  rig: DropshipRig;
  contrails: IonContrailRig;
  offset: THREE.Vector3;
}

interface ColonyShuttle {
  group: THREE.Group;
  speed: number;
  dir: number;
  baseX: number;
  rangeX: number;
}

export class PlanetLandingController {
  private readonly scene: THREE.Scene;
  private readonly vfx: VfxManager;
  private readonly sound: SoundController;
  private readonly callbacks: LandingCallbacks;

  private root: THREE.Group | null = null;
  private approachGroup: THREE.Group | null = null;
  private surfaceGroup: THREE.Group | null = null;
  private backdropRig: SpaceBackdropRig | null = null;
  private approachContrails: IonContrailRig | null = null;
  private approachShip: DropshipRig | null = null;
  private wingmen: WingmanEntry[] = [];
  private approachPlanet: THREE.Group | null = null;
  private reentryMats: THREE.ShaderMaterial[] = [];
  private reentryPunched = false;
  private descentSfxPlayed = false;

  private shipRig: DropshipRig | null = null;
  private downwashMesh: THREE.Mesh | null = null;
  private downwashMat: THREE.ShaderMaterial | null = null;
  private radarDish: THREE.Object3D | null = null;
  private cranePayloadPivot: THREE.Group | null = null;
  private colonyShuttles: ColonyShuttle[] = [];
  private flagPivot: THREE.Group | null = null;
  private bannerTex: THREE.CanvasTexture | null = null;
  private rampPivot: THREE.Group | null = null;
  private bayGlow: THREE.Mesh | null = null;
  private marinesGroup: THREE.Group | null = null;
  private marineRigs: AnimatedRig[] = [];
  private sentryRigs: AnimatedRig[] = [];
  private marineTargetXs: number[] = [];
  private beaconMeshes: THREE.Mesh[] = [];
  private shaftMats: THREE.ShaderMaterial[] = [];
  private holoRings: THREE.Mesh[] = [];
  private lavaFissureTex: THREE.CanvasTexture[] = [];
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
    this.reentryPunched = false;
    this.descentSfxPlayed = false;
    this.shakeTimer = 0;
    this.dustTimer = 0;
    this.lzZ = stage === 'wilderness' ? WILDERNESS_LZ_Z : CAMP_CENTER_Z;
    this.shipRestY = stage === 'capital' ? 0.88 : stage === 'camp' ? 0.72 : 0.68;

    const root = new THREE.Group();
    this.root = root;
    this.sound.playOrbitalApproach();

    // Phase 1: 3-Ship Vanguard Orbital Dive (matches Sector Comic Panel 2 & Intro Panel 8)
    const approachGroup = new THREE.Group();
    this.buildOrbitalApproach(approachGroup, planet);
    root.add(approachGroup);
    this.approachGroup = approachGroup;

    // Phase 2 & 3: Comic-matched surface environment + descent
    const surfaceGroup = new THREE.Group();
    surfaceGroup.visible = false;
    this.buildWildernessOutskirts(surfaceGroup, planet.id, stage === 'wilderness');
    if (stage === 'camp') {
      this.buildMilitaryCamp(surfaceGroup, planet.id, assets);
    } else if (stage === 'capital') {
      this.buildCapitalStarport(surfaceGroup, planet.id, assets);
    }

    const shipRig = createVanguardDropship(true);
    shipRig.group.scale.setScalar(this.shipBaseScale);
    if (stage === 'wilderness') {
      shipRig.group.position.set(0, 14.2, this.lzZ + 8);
      shipRig.group.rotation.set(0.32, 0, 0);
    } else {
      shipRig.group.position.set(-7.2, 13.5, this.lzZ - 12);
      shipRig.group.rotation.set(0.28, HERO_SHIP_YAW + 0.35, -0.2);
    }
    surfaceGroup.add(shipRig.group);
    this.shipRig = shipRig;

    // Soft radial contact shadow
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 5.6),
      new THREE.MeshBasicMaterial({
        map: getShadowBlobTexture(),
        color: 0x050811,
        transparent: true,
        opacity: 0.62,
        depthWrite: false
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(
      0,
      stage === 'capital' ? 0.22 : stage === 'camp' ? 0.1 : 0.03,
      this.lzZ
    );
    shadow.name = 'landingShadow';
    surfaceGroup.add(shadow);

    // Additive GLSL thruster downwash ring
    this.downwashMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(BIOME_RING_COLORS[planet.id]) },
        uOpacity: { value: 0 }
      },
      vertexShader: SHAFT_VERT,
      fragmentShader: DOWNWASH_FRAG
    });
    this.downwashMesh = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 6.8), this.downwashMat);
    this.downwashMesh.rotation.x = -Math.PI / 2;
    this.downwashMesh.position.set(0, shadow.position.y + 0.02, this.lzZ);
    surfaceGroup.add(this.downwashMesh);

    if (stage === 'wilderness') {
      this.buildDisembarkProps(surfaceGroup, assets, startSquadCount);
    }

    root.add(surfaceGroup);
    this.surfaceGroup = surfaceGroup;
    this.scene.add(root);
    this.callbacks.onPhaseChange('approach');
  }

  private getSharedBannerTexture(): THREE.CanvasTexture {
    if (!this.bannerTex) {
      this.bannerTex = createVanguardBannerTexture();
    }
    return this.bannerTex;
  }

  private attachReentrySheath(shipGroup: THREE.Group, colorHex: number): THREE.ShaderMaterial {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
      uniforms: {
        uIntensity: { value: 0 },
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(colorHex) }
      },
      vertexShader: SHAFT_VERT,
      fragmentShader: REENTRY_WEDGE_FRAG
    });
    // Sleek wing-edge & nose plasma streaks (no spherical bubble!)
    const wingStreakGeo = new THREE.PlaneGeometry(0.55, 2.35);
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(wingStreakGeo, mat);
      m.position.set(s * 0.96, -0.02, 0.25);
      m.rotation.order = 'YXZ';
      m.rotation.x = -Math.PI / 2;
      m.rotation.y = s * 0.34;
      shipGroup.add(m);
    }
    const noseStreak = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 2.0), mat);
    noseStreak.position.set(0, -0.06, -0.65);
    noseStreak.rotation.x = -Math.PI / 2 + 0.14;
    shipGroup.add(noseStreak);
    return mat;
  }

  private buildOrbitalApproach(group: THREE.Group, planet: PlanetDef): void {
    this.backdropRig = createSpaceBackdropRig(planet.id, false, 95);
    group.add(this.backdropRig.group);

    const pGroup = createSpacePlanetGroup(planet, 7.2);
    pGroup.position.set(0.3, 1.4, -38);
    pGroup.scale.setScalar(0.84);
    group.add(pGroup);
    this.approachPlanet = pGroup;

    const heatCol = planet.id === 'kryos' ? 0x7dd3fc : 0xf97316;

    // Lead Vanguard Dropship
    const ship = createVanguardDropship(false);
    ship.group.scale.setScalar(0.88);
    ship.group.position.set(-3.4, -1.2, 4.0);
    this.reentryMats.push(this.attachReentrySheath(ship.group, heatCol));
    group.add(ship.group);
    this.approachShip = ship;
    this.approachContrails = createIonContrailRig(ship.group.position);
    group.add(this.approachContrails.group);

    // 2 flanking wingman Vanguard Dropships in V-formation (matches Sector Comic Panel 2!)
    const offsets = [
      new THREE.Vector3(-2.05, 0.72, 2.0),
      new THREE.Vector3(2.1, 0.65, 2.25)
    ];
    for (const off of offsets) {
      const wm = createVanguardDropship(false);
      wm.group.scale.setScalar(0.68);
      wm.group.position.copy(ship.group.position).add(off);
      this.reentryMats.push(this.attachReentrySheath(wm.group, heatCol));
      group.add(wm.group);
      const wc = createIonContrailRig(wm.group.position);
      group.add(wc.group);
      this.wingmen.push({ rig: wm, contrails: wc, offset: off });
    }
  }

  private addVolumetricShaft(
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    width: number,
    length: number,
    rotX: number,
    rotZ: number,
    colorHex: number,
    opacity: number,
    seed: number
  ): void {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uTime: { value: 0 },
        uOpacity: { value: opacity },
        uSeed: { value: seed }
      },
      vertexShader: SHAFT_VERT,
      fragmentShader: SHAFT_FRAG
    });
    this.shaftMats.push(mat);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rotX, 0, rotZ);
    parent.add(mesh);
  }

  private spawnSentryMarines(
    root: THREE.Group,
    assets: LoadedAssets | null,
    coords: Array<[number, number, number]>
  ): void {
    if (!assets) return;
    const sentryGroup = new THREE.Group();
    sentryGroup.userData.skipDispose = true;
    for (const [mx, mz, yaw] of coords) {
      const rig = instantiateAnimatedRig(assets.marine, assets.guns, 'player');
      rig.setWeapon('rifle');
      rig.setMode('idle');
      rig.root.add(createContactShadow(0.38));
      rig.modelWrapper.rotation.y = yaw;
      rig.root.position.set(mx, 0, mz);
      sentryGroup.add(rig.root);
      this.sentryRigs.push(rig);
    }
    root.add(sentryGroup);
  }

  private buildStylizedTree(x: number, y: number, z: number, scale = 1): THREE.Group {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08 * scale, 0.13 * scale, 0.72 * scale, 6),
      new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.92 })
    );
    trunk.position.y = 0.36 * scale;
    const crownA = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.5 * scale, 1),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.78 })
    );
    crownA.position.y = 0.88 * scale;
    const crownB = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.36 * scale, 1),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.8 })
    );
    crownB.position.set(0.24 * scale, 0.72 * scale, 0.12 * scale);
    tree.add(trunk, crownA, crownB);
    tree.position.set(x, y, z);
    return tree;
  }

  private buildDisembarkProps(
    root: THREE.Group,
    assets: LoadedAssets | null,
    startSquadCount: number
  ): void {
    const frameTex = getTechFrameTextures();
    const rampPivot = new THREE.Group();
    rampPivot.position.set(0, 0.38, this.lzZ - 1.15);
    rampPivot.rotation.x = Math.PI * 0.48;
    const ramp = new THREE.Mesh(
      new THREE.BoxGeometry(1.22, 0.08, 1.45),
      new THREE.MeshStandardMaterial({
        map: frameTex.map,
        bumpMap: frameTex.bumpMap,
        bumpScale: 0.03,
        color: 0x64748b,
        metalness: 0.78,
        roughness: 0.34
      })
    );
    ramp.position.set(0, 0, -0.7);
    rampPivot.add(ramp);
    rampPivot.visible = false;
    root.add(rampPivot);
    this.rampPivot = rampPivot;

    const bayGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 3.2),
      new THREE.MeshBasicMaterial({
        map: getGlowSpriteTexture(),
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    bayGlow.rotation.x = -Math.PI / 2;
    bayGlow.position.set(0, 0.05, this.lzZ - 1.35);
    root.add(bayGlow);
    this.bayGlow = bayGlow;

    if (!assets) return;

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
          [-9.6, -12.6, 3.8],
          [9.6, -12.2, 3.6],
          [-11.2, -6.4, 2.6],
          [11.0, -5.8, 2.4]
        ];

    if (pid === 'valkar') {
      const sandTex = getSandTextures();
      const rockMat = new THREE.MeshStandardMaterial({
        map: sandTex.map,
        bumpMap: sandTex.bumpMap,
        bumpScale: 0.16,
        color: 0xc27b4b,
        roughness: 0.9,
        metalness: 0.05
      });
      const capMat = new THREE.MeshStandardMaterial({
        map: sandTex.map,
        bumpMap: sandTex.bumpMap,
        bumpScale: 0.1,
        color: 0xe2ad7d,
        roughness: 0.92,
        metalness: 0.04
      });
      spots.forEach(([x, dz, h], i) => {
        const z = this.lzZ + dz;
        const mesa = new THREE.Mesh(
          new THREE.CylinderGeometry(0.95 + (i % 2) * 0.5, 1.85 + (i % 3) * 0.35, h, 7),
          rockMat
        );
        mesa.position.set(x, h * 0.5 - 0.05, z);
        mesa.rotation.y = i * 0.85;
        mesa.castShadow = true;
        mesa.receiveShadow = true;
        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.8 + (i % 2) * 0.45, 1.02 + (i % 2) * 0.45, 0.25, 7),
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
          const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), rockMat);
          rock.position.set(bx, r * 0.45, this.lzZ + bdz);
          rock.scale.set(1.25, 0.65, 1.05);
          root.add(rock);
        }
      }
      return;
    }

    if (pid === 'kryos') {
      const iceMat = new THREE.MeshPhysicalMaterial({
        color: 0x7dd3fc,
        emissive: 0x0284c7,
        emissiveIntensity: 0.28,
        roughness: 0.14,
        metalness: 0.18,
        clearcoat: 1.0,
        clearcoatRoughness: 0.1,
        transparent: true,
        opacity: 0.86
      });
      const snowMat = new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        roughness: 0.82,
        metalness: 0.04
      });
      spots.forEach(([x, dz, h], i) => {
        const z = this.lzZ + dz;
        const mound = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.8, 0.45, 8), snowMat);
        mound.position.set(x, 0.18, z);
        root.add(mound);
        for (let sh = 0; sh < 3; sh++) {
          const sScale = sh === 0 ? 1 : sh === 1 ? 0.68 : 0.52;
          const spire = new THREE.Mesh(
            new THREE.ConeGeometry((0.68 + (i % 2) * 0.22) * sScale, h * 1.15 * sScale, 5),
            iceMat
          );
          spire.position.set(
            x + (sh === 0 ? 0 : sh === 1 ? 0.55 : -0.48),
            h * 0.48 * sScale,
            z + (sh === 2 ? 0.35 : -0.2)
          );
          spire.rotation.set(
            (sh % 2 === 0 ? 1 : -1) * 0.12,
            i * 0.9 + sh * 1.1,
            (sh - 1) * 0.2
          );
          spire.castShadow = true;
          root.add(spire);
        }
      });
      return;
    }

    if (pid === 'pyros') {
      const armorTex = getSciFiArmorTextures();
      const basaltMat = new THREE.MeshStandardMaterial({
        bumpMap: armorTex.bumpMap,
        bumpScale: 0.08,
        color: 0x241816,
        roughness: 0.84,
        metalness: 0.24
      });
      const lavaTex = getLavaPitTexture().clone();
      lavaTex.needsUpdate = true;
      lavaTex.wrapS = THREE.RepeatWrapping;
      lavaTex.wrapT = THREE.RepeatWrapping;
      this.lavaFissureTex.push(lavaTex);
      const lavaMat = new THREE.MeshBasicMaterial({
        map: lavaTex,
        color: 0xff944d,
        transparent: true,
        opacity: 0.95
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
        const ember = new THREE.Mesh(
          new THREE.RingGeometry(0.95, 1.35, 16),
          new THREE.MeshBasicMaterial({
            color: 0xf97316,
            transparent: true,
            opacity: 0.32,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            depthWrite: false
          })
        );
        ember.rotation.x = -Math.PI / 2;
        ember.position.set(x, 0.03, z);
        root.add(crag, ember);
      });
      if (isRawOnly) {
        const fissures: Array<[number, number, number, number]> = [
          [-4.2, -5.6, 4.8, 0.6],
          [4.3, -6.1, 4.4, -0.55]
        ];
        for (const [fx, fdz, len, rot] of fissures) {
          const crack = new THREE.Mesh(new THREE.PlaneGeometry(0.5, len), lavaMat);
          crack.rotation.x = -Math.PI / 2;
          crack.rotation.z = rot;
          crack.position.set(fx, 0.028, this.lzZ + fdz);
          root.add(crack);
        }
      }
      return;
    }

    const frameTex = getTechFrameTextures();
    const obsidianMat = new THREE.MeshStandardMaterial({
      map: frameTex.map,
      bumpMap: frameTex.bumpMap,
      bumpScale: 0.04,
      color: 0x1e293b,
      roughness: 0.28,
      metalness: 0.85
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
      const holo = new THREE.Mesh(
        new THREE.TorusGeometry(0.92, 0.04, 6, 24),
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0x22d3ee : 0xc084fc,
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending
        })
      );
      holo.rotation.x = Math.PI / 2;
      holo.position.set(x, h * 1.02, z);
      this.holoRings.push(holo);
      root.add(obelisk, strip, holo);
    });
  }

  // Matches Sector Comic Panel 3 (valkar_p3.jpg, kryos_p3.jpg, pyros_p3.jpg)
  private buildMilitaryCamp(root: THREE.Group, pid: PlanetId, assets: LoadedAssets | null): void {
    const concreteTex = getBunkerConcreteTextures();
    const armorTex = getSciFiArmorTextures();
    const frameTex = getTechFrameTextures();
    const glowTex = getGlowSpriteTexture();

    const padMat = new THREE.MeshStandardMaterial({
      map: armorTex.map,
      bumpMap: armorTex.bumpMap,
      bumpScale: 0.04,
      roughnessMap: armorTex.roughnessMap,
      color: 0x64748b,
      metalness: 0.72,
      roughness: 0.36
    });
    const steelDarkMat = new THREE.MeshStandardMaterial({
      map: frameTex.map,
      bumpMap: frameTex.bumpMap,
      bumpScale: 0.04,
      color: 0x334155,
      metalness: 0.78,
      roughness: 0.38
    });
    const concreteMat = new THREE.MeshStandardMaterial({
      map: concreteTex.map,
      bumpMap: concreteTex.bumpMap,
      bumpScale: 0.08,
      color: 0x94a3b8,
      roughness: 0.84,
      metalness: 0.14
    });
    const craneYellowMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      metalness: 0.45,
      roughness: 0.38
    });
    const crateMat = new THREE.MeshStandardMaterial({
      map: frameTex.map,
      bumpMap: frameTex.bumpMap,
      bumpScale: 0.03,
      color: 0x5c6642,
      roughness: 0.72,
      metalness: 0.2
    });
    const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const accentGlow = new THREE.MeshBasicMaterial({ color: BIOME_RING_COLORS[pid] });

    // Circular elevated sci-fi landing pad with glowing cyan concentric rings
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.85, 0.18, 32), padMat);
    pad.position.set(0, 0.04, this.lzZ);
    pad.receiveShadow = true;
    root.add(pad);

    const outerRing = new THREE.Mesh(new THREE.RingGeometry(2.82, 3.04, 48), cyanGlow);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.set(0, 0.135, this.lzZ);
    const innerRing = new THREE.Mesh(new THREE.RingGeometry(1.9, 2.04, 48), cyanGlow);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.set(0, 0.136, this.lzZ);
    root.add(outerRing, innerRing);

    // Glowing runway perimeter beacons + halos
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const px = Math.cos(a) * 3.55;
      const pz = this.lzZ + Math.sin(a) * 3.55;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.36, 6), steelDarkMat);
      post.position.set(px, 0.18, pz);
      const col = i % 2 === 0 ? 0x38bdf8 : 0xfacc15;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 8, 6),
        new THREE.MeshBasicMaterial({ color: col })
      );
      bulb.position.set(px, 0.4, pz);
      const halo = new THREE.Mesh(
        new THREE.PlaneGeometry(0.95, 0.95),
        new THREE.MeshBasicMaterial({
          map: glowTex,
          color: col,
          transparent: true,
          opacity: 0.46,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.set(px, 0.145, pz);
      this.beaconMeshes.push(bulb);
      root.add(post, bulb, halo);
    }

    // Sloped futuristic armored command bunker (matches valkar_p3 / kryos_p3)
    const bunker = new THREE.Group();
    const bCore = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.2, 2.9), concreteMat);
    bCore.position.y = 1.1;
    bCore.castShadow = true;
    bCore.receiveShadow = true;
    const bCap = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 2.8, 0.65, 4), steelDarkMat);
    bCap.rotation.y = Math.PI / 4;
    bCap.scale.set(1.25, 1, 0.8);
    bCap.position.y = 2.52;
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.45, 0.32), steelDarkMat);
    doorFrame.position.set(0, 0.72, 1.45);
    const doorGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.05), cyanGlow);
    doorGlow.position.set(0, 0.68, 1.62);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 0.14), accentGlow);
    slit.position.set(0, 1.85, 1.48);
    bunker.add(bCore, bCap, doorFrame, doorGlow, slit);
    bunker.position.set(-1.3, 0, this.lzZ - 6.8);
    root.add(bunker);

    // Modular angled perimeter bastion walls (under construction)
    for (const [wx, wz, ry] of [
      [-4.9, this.lzZ - 5.1, 0.38],
      [-5.6, this.lzZ - 2.4, 0.12],
      [3.9, this.lzZ - 5.4, -0.45]
    ] as Array<[number, number, number]>) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.1, 0.52), steelDarkMat);
      slab.position.set(wx, 1.02, wz);
      slab.rotation.set(-0.12, ry, 0);
      slab.castShadow = true;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 0.58), cyanGlow);
      trim.position.set(wx, 1.88, wz);
      trim.rotation.set(-0.12, ry, 0);
      root.add(slab, trim);
    }

    // Iconic yellow construction crane suspending an armored wall slab (mirrors p3!)
    const crane = new THREE.Group();
    const mast = new THREE.Mesh(new THREE.BoxGeometry(0.42, 6.2, 0.42), craneYellowMat);
    mast.position.y = 3.1;
    mast.castShadow = true;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.78, 0.9), craneYellowMat);
    cab.position.set(0, 6.2, 0);
    const jib = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.3, 0.34), craneYellowMat);
    jib.position.set(1.5, 6.55, 0);
    const counterW = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.58, 0.65), concreteMat);
    counterW.position.set(-1.35, 6.32, 0);
    const payloadPivot = new THREE.Group();
    payloadPivot.position.set(3.2, 6.4, 0);
    const cable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 2.6, 6),
      steelDarkMat
    );
    cable.position.y = -1.3;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.25, 0.28), padMat);
    panel.position.y = -2.8;
    const panelGlow = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.12, 0.32), cyanGlow);
    panelGlow.position.y = -2.8;
    payloadPivot.add(cable, panel, panelGlow);
    this.cranePayloadPivot = payloadPivot;
    crane.add(mast, cab, jib, counterW, payloadPivot);
    crane.position.set(-5.8, 0, this.lzZ - 7.8);
    crane.rotation.y = 0.28;
    root.add(crane);

    // Comms lattice tower + rotating radar dish
    const tower = new THREE.Group();
    const legGeo = new THREE.CylinderGeometry(0.08, 0.1, 3.6, 6);
    for (const lx of [-0.62, 0.62]) {
      for (const lz of [-0.62, 0.62]) {
        const leg = new THREE.Mesh(legGeo, steelDarkMat);
        leg.position.set(lx, 1.8, lz);
        tower.add(leg);
      }
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.18, 1.75), steelDarkMat);
    deck.position.y = 3.55;
    const mastPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.5, 6), steelDarkMat);
    mastPole.position.y = 4.35;
    const dishPivot = new THREE.Group();
    dishPivot.position.set(0, 5.15, 0);
    const dish = new THREE.Mesh(
      new THREE.ConeGeometry(0.75, 0.36, 12),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.72, roughness: 0.26 })
    );
    dish.rotation.x = Math.PI * 0.35;
    dishPivot.add(dish);
    this.radarDish = dishPivot;
    tower.add(deck, mastPole, dishPivot);
    tower.position.set(3.2, 0, this.lzZ - 7.2);
    root.add(tower);

    // 2 soft GLSL Volumetric Floodlight Shafts angled toward landing pad
    this.addVolumetricShaft(root, 2.0, 2.5, this.lzZ - 3.6, 2.6, 8.2, 0.52, -0.45, 0xbae6fd, 0.16, 0.7);
    this.addVolumetricShaft(root, -0.8, 2.4, this.lzZ - 3.4, 2.4, 7.6, 0.56, 0.18, 0xfde68a, 0.14, 2.1);

    // Supply crates
    for (const [cx, cdz, ry] of [
      [-3.5, 3.0, 0.25],
      [-2.7, 3.45, -0.18],
      [4.2, -0.8, 0.35],
      [4.8, -0.2, -0.1]
    ] as Array<[number, number, number]>) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.56, 0.65), crateMat);
      crate.position.set(cx, 0.28, this.lzZ + cdz);
      crate.rotation.y = ry;
      root.add(crate);
    }

    // Vanguard winged-star banner
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 4.2, 6), steelDarkMat);
    pole.position.set(2.4, 2.1, this.lzZ - 4.4);
    const flagPivot = new THREE.Group();
    flagPivot.position.set(2.4, 3.72, this.lzZ - 4.4);
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.92),
      new THREE.MeshBasicMaterial({ map: this.getSharedBannerTexture(), side: THREE.DoubleSide })
    );
    flag.position.set(0.75, 0, 0);
    flagPivot.add(flag);
    this.flagPivot = flagPivot;
    root.add(pole, flagPivot);

    // 2 Allied Marine sentries guarding the outpost
    this.spawnSentryMarines(root, assets, [
      [-2.5, this.lzZ - 4.2, 0.35],
      [2.8, this.lzZ - 2.6, -0.45]
    ]);
  }

  // Matches Liberation Comic Panels 1, 2 & 3 (valkar_lib_p3.jpg, kryos_lib_p3.jpg, pyros_lib_p3.jpg)
  private buildCapitalStarport(root: THREE.Group, pid: PlanetId, assets: LoadedAssets | null): void {
    const cityTex = getCityFacadeTextures();
    const armorTex = getSciFiArmorTextures();
    const frameTex = getTechFrameTextures();
    const glowTex = getGlowSpriteTexture();

    const isNexo = pid === 'nexo';
    const deckMat = new THREE.MeshStandardMaterial({
      map: armorTex.map,
      bumpMap: armorTex.bumpMap,
      bumpScale: 0.035,
      color: isNexo ? 0x1e293b : 0xcbd5e1,
      metalness: 0.72,
      roughness: 0.28
    });
    // Clean futuristic pearl-white & slate-silver towers (matches liberation comics!)
    const towerMat = new THREE.MeshStandardMaterial({
      map: cityTex.map,
      bumpMap: cityTex.bumpMap,
      bumpScale: 0.05,
      emissive: isNexo ? 0x22d3ee : 0x7dd3fc,
      emissiveMap: cityTex.emissiveMap ?? null,
      emissiveIntensity: isNexo ? 0.65 : 0.32,
      color: isNexo ? 0x334155 : 0xe2e8f0,
      metalness: 0.45,
      roughness: 0.32
    });
    const steelMat = new THREE.MeshStandardMaterial({
      map: frameTex.map,
      bumpMap: frameTex.bumpMap,
      bumpScale: 0.03,
      color: 0x64748b,
      metalness: 0.72,
      roughness: 0.28
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      metalness: 0.85,
      roughness: 0.22
    });
    const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const glassDomeMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      emissive: 0x0284c7,
      emissiveIntensity: 0.14,
      roughness: 0.1,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    const geodesicWireMat = new THREE.MeshBasicMaterial({
      color: 0xf1f5f9,
      wireframe: true,
      transparent: true,
      opacity: 0.72
    });

    // Circular elevated starport plaza
    const base = new THREE.Mesh(new THREE.CylinderGeometry(4.15, 4.75, 0.28, 36), deckMat);
    base.position.set(0, 0.06, this.lzZ);
    base.receiveShadow = true;
    root.add(base);

    const goldRim = new THREE.Mesh(new THREE.TorusGeometry(4.02, 0.1, 8, 48), goldMat);
    goldRim.rotation.x = Math.PI / 2;
    goldRim.position.set(0, 0.2, this.lzZ);
    const cyanRing = new THREE.Mesh(new THREE.RingGeometry(2.35, 2.6, 48), cyanGlow);
    cyanRing.rotation.x = -Math.PI / 2;
    cyanRing.position.set(0, 0.21, this.lzZ);
    root.add(goldRim, cyanRing);

    // Luminous arched walkway leading from pad toward the biodomes
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 5.2), deckMat);
    bridge.position.set(0, 0.18, this.lzZ - 5.2);
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 5.2), cyanGlow);
    railL.position.set(-1.12, 0.28, this.lzZ - 5.2);
    const railR = railL.clone();
    railR.position.x = 1.12;
    root.add(bridge, railL, railR);

    // Pyros-Prime volcanic magma channel beneath the biodome bridge
    if (pid === 'pyros') {
      const lavaTex = getLavaPitTexture().clone();
      lavaTex.needsUpdate = true;
      lavaTex.wrapS = THREE.RepeatWrapping;
      lavaTex.wrapT = THREE.RepeatWrapping;
      this.lavaFissureTex.push(lavaTex);
      const lavaStream = new THREE.Mesh(
        new THREE.PlaneGeometry(24, 3.2),
        new THREE.MeshBasicMaterial({ map: lavaTex, color: 0xff8c33 })
      );
      lavaStream.rotation.x = -Math.PI / 2;
      lavaStream.position.set(0, 0.02, this.lzZ - 5.2);
      root.add(lavaStream);
    }

    // 2 SIGNATURE GEODESIC GLASS BIODOMES with lush green gardens inside!
    const domeSpecs: Array<[number, number, number]> = [
      [-3.7, this.lzZ - 7.8, 2.35],
      [3.9, this.lzZ - 8.2, 2.05]
    ];
    for (const [dx, dz, rad] of domeSpecs) {
      const domeGroup = new THREE.Group();
      const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(rad + 0.2, rad + 0.45, 0.42, 24), steelMat);
      domeBase.position.y = 0.2;
      const glass = new THREE.Mesh(
        new THREE.SphereGeometry(rad, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
        glassDomeMat
      );
      glass.position.y = 0.3;
      const wire = new THREE.Mesh(new THREE.IcosahedronGeometry(rad * 1.01, 2), geodesicWireMat);
      wire.position.y = 0.3;
      // Clip wireframe lower half via scale/position inside base ground
      const groundPad = new THREE.Mesh(
        new THREE.CircleGeometry(rad * 0.94, 24),
        new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.9 })
      );
      groundPad.rotation.x = -Math.PI / 2;
      groundPad.position.y = 0.42;
      const portal = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.5), steelMat);
      portal.position.set(0, 0.5, rad + 0.05);
      const portalGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.56), cyanGlow);
      portalGlow.position.set(0, 0.46, rad + 0.32);

      domeGroup.add(domeBase, groundPad, portal, portalGlow);
      // Lush interior garden trees
      domeGroup.add(
        this.buildStylizedTree(-rad * 0.32, 0.42, -rad * 0.12, 0.72),
        this.buildStylizedTree(rad * 0.28, 0.42, -rad * 0.2, 0.62),
        this.buildStylizedTree(0.05, 0.42, rad * 0.25, 0.56)
      );
      domeGroup.add(wire, glass);
      domeGroup.position.set(dx, 0, dz);
      root.add(domeGroup);
    }

    // Valkar-IV lush park trees flanking the liberated plaza
    if (pid === 'valkar') {
      root.add(
        this.buildStylizedTree(-4.8, 0, this.lzZ - 3.6, 0.95),
        this.buildStylizedTree(4.7, 0, this.lzZ - 3.8, 0.9),
        this.buildStylizedTree(-2.2, 0, this.lzZ - 4.6, 0.72)
      );
    }

    // Sleek light futuristic tapered towers + skybridge behind the biodomes
    const spireSpecs: Array<[number, number, number, number]> = [
      [-6.8, this.lzZ - 11.4, 1.9, 6.2],
      [-1.8, this.lzZ - 12.6, 2.1, 8.2],
      [0.4, this.lzZ - 13.0, 2.5, 9.6],
      [6.4, this.lzZ - 11.8, 1.85, 6.8]
    ];
    for (const [sx, sz, sw, sh] of spireSpecs) {
      const tower = new THREE.Mesh(
        new THREE.CylinderGeometry(sw * 0.42, sw * 0.62, sh, 8),
        towerMat
      );
      tower.position.set(sx, sh * 0.5, sz);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, sh * 0.92, sw * 1.1), cyanGlow);
      fin.position.set(sx, sh * 0.5, sz);
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.14, 2.4, 6), steelMat);
      spire.position.set(sx, sh + 1.2, sz);
      root.add(tower, fin, spire);
      if (isNexo) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(sw * 0.72, 0.06, 6, 24),
          new THREE.MeshBasicMaterial({ color: 0xfacc15 })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.set(sx, sh * 0.72, sz);
        root.add(ring);
      }
    }

    // Curved-look sleek skybridge linking central towers
    const skyBridge = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.42, 0.85), towerMat);
    skyBridge.position.set(-0.7, 4.4, this.lzZ - 12.2);
    const bridgeGlow = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.12, 0.92), cyanGlow);
    bridgeGlow.position.set(-0.7, 4.25, this.lzZ - 12.2);
    root.add(skyBridge, bridgeGlow);

    // Vanguard Winged-Star Victory Banner atop the central spire (framed cleanly below top bar)
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.4, 6), goldMat);
    pole.position.set(0.4, 10.1, this.lzZ - 13.0);
    const flagPivot = new THREE.Group();
    flagPivot.position.set(0.4, 10.85, this.lzZ - 13.0);
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 1.28),
      new THREE.MeshBasicMaterial({ map: this.getSharedBannerTexture(), side: THREE.DoubleSide })
    );
    flag.position.set(1.05, 0, 0);
    flagPivot.add(flag);
    this.flagPivot = flagPivot;
    root.add(pole, flagPivot);

    // 4 volumetric beacon pylons flanking starport with soft golden-cyan sky shafts
    for (const side of [-1, 1]) {
      for (const zOff of [1.4, -2.6]) {
        const px = side * 4.5;
        const pz = this.lzZ + zOff;
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.8, 0.32), steelMat);
        pylon.position.set(px, 0.9, pz);
        const cap = new THREE.Mesh(
          new THREE.SphereGeometry(0.15, 8, 6),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
        );
        cap.position.set(px, 1.92, pz);
        const halo = new THREE.Mesh(
          new THREE.PlaneGeometry(1.3, 1.3),
          new THREE.MeshBasicMaterial({
            map: glowTex,
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.52,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          })
        );
        halo.position.set(px, 1.95, pz);
        this.addVolumetricShaft(
          root,
          px - side * 0.3,
          5.6,
          pz,
          1.7,
          7.2,
          0,
          side * 0.1,
          zOff > 0 ? 0xfde047 : 0x38bdf8,
          0.14,
          pz
        );
        this.beaconMeshes.push(cap);
        root.add(pylon, cap, halo);
      }
    }

    // 3 Distant civilian colony shuttles gliding across the sky (matches Liberation Panel 2!)
    const shuttleBodyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.55, roughness: 0.25 });
    const shuttleTrimMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, metalness: 0.65, roughness: 0.3 });
    for (let i = 0; i < 3; i++) {
      const sh = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.25, 8), shuttleBodyMat);
      body.rotation.z = Math.PI / 2;
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.92), shuttleTrimMat);
      const glow = new THREE.Mesh(
        new THREE.PlaneGeometry(0.65, 0.22),
        new THREE.MeshBasicMaterial({
          map: glowTex,
          color: 0x7dd3fc,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      const dir = i % 2 === 0 ? 1 : -1;
      glow.position.x = -dir * 0.85;
      sh.add(body, wing, glow);
      const sx = -5.5 + i * 5.2;
      sh.position.set(sx, 6.2 + i * 1.45, this.lzZ - 11.0 - i * 1.4);
      root.add(sh);
      this.colonyShuttles.push({ group: sh, speed: 1.55 + i * 0.4, dir, baseX: sx, rangeX: 11 });
    }

    // 2 Allied Marine honor guards flanking the starport walkway
    this.spawnSentryMarines(root, assets, [
      [-1.75, this.lzZ - 3.6, 0.2],
      [1.75, this.lzZ - 3.6, -0.2]
    ]);
  }

  public skip(): void {
    if (!this.active || this.elapsed < SKIP_LOCKOUT_SEC) return;
    this.finish();
  }

  public update(dt: number, camera: THREE.PerspectiveCamera): void {
    if (!this.active || !this.root) return;
    this.elapsed += dt;

    // PHASE 1: 3-Ship Vanguard Orbital Dive
    if (this.elapsed < APPROACH_END_SEC) {
      const t = Math.min(1, this.elapsed / APPROACH_END_SEC);
      const ease = 1 - Math.pow(1 - t, 2.0);
      this.veilOpacity = smoothstep(0.84, APPROACH_END_SEC, this.elapsed);

      this.backdropRig?.update(dt, this.elapsed, 0.4 + t * 0.6);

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
          THREE.MathUtils.lerp(-3.4, 0, ease),
          THREE.MathUtils.lerp(-1.2, 0.4, ease),
          THREE.MathUtils.lerp(4.0, -26, ease)
        );
        sg.rotation.set(
          THREE.MathUtils.lerp(-0.14, 0.1, ease),
          THREE.MathUtils.lerp(0.32, 0, ease),
          THREE.MathUtils.lerp(-0.36, 0, ease)
        );
        this.approachShip.updateFx?.(this.elapsed, 1.3 + t * 0.6);
        const fScale = 1.2 + Math.sin(this.elapsed * 34) * 0.28;
        for (const flame of this.approachShip.thrusterFlames) {
          flame.scale.set(1, fScale, 1);
        }
        this.approachContrails?.update(dt, sg, 18);

        // Wingmen track lead ship in tight V-formation
        for (const w of this.wingmen) {
          w.rig.group.position.copy(sg.position).add(w.offset);
          w.rig.group.rotation.copy(sg.rotation);
          w.rig.updateFx?.(this.elapsed + 0.7, 1.2 + t * 0.5);
          for (const flame of w.rig.thrusterFlames) {
            flame.scale.set(1, fScale * 0.92, 1);
          }
          w.contrails.update(dt, w.rig.group, 18);
        }
      }

      const entryAmt = smoothstep(0.38, 0.88, t);
      for (const rm of this.reentryMats) {
        rm.uniforms.uIntensity.value = entryAmt * 0.88;
        rm.uniforms.uTime.value = this.elapsed;
      }
      if (entryAmt > 0.5 && !this.reentryPunched) {
        this.reentryPunched = true;
        this.descentSfxPlayed = true;
        this.sound.playAtmosphericReentry();
        this.callbacks.onPunch?.(0.0028);
      }

      const targetFov = THREE.MathUtils.lerp(40, 45.5, ease);
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }

      camera.position.set(
        THREE.MathUtils.lerp(0.5, 0.15, ease),
        THREE.MathUtils.lerp(1.2, 0.75, ease),
        THREE.MathUtils.lerp(11.5, -5.0, ease)
      );
      camera.lookAt(0.2, 0.6, -28);
      return;
    }

    if (!this.descentStarted) {
      this.descentStarted = true;
      this.phase = 'descent';
      if (!this.descentSfxPlayed) {
        this.descentSfxPlayed = true;
        this.sound.playAtmosphericReentry();
      }
      if (this.approachGroup) this.approachGroup.visible = false;
      if (this.surfaceGroup) this.surfaceGroup.visible = true;
      camera.fov = 40;
      camera.updateProjectionMatrix();
      if (this.stage === 'wilderness') {
        this.camPos.set(1.6, 9.6, 17.6);
        this.camLook.set(0, 1.8, this.lzZ - 4.0);
      } else {
        this.camPos.set(7.4, 4.4, 12.2);
        this.camLook.set(0, this.stage === 'capital' ? 2.8 : 1.75, this.lzZ - 1.6);
      }
      camera.position.copy(this.camPos);
      camera.lookAt(this.camLook);
      this.callbacks.onPhaseChange('descent');
    }

    if (!this.shipRig) return;

    if (this.elapsed < APPROACH_END_SEC + 0.46) {
      this.veilOpacity = 1 - smoothstep(APPROACH_END_SEC, APPROACH_END_SEC + 0.46, this.elapsed);
    } else if (this.stage === 'wilderness' && this.elapsed >= DISEMBARK_END_SEC - 0.35) {
      this.veilOpacity = smoothstep(DISEMBARK_END_SEC - 0.35, DISEMBARK_END_SEC, this.elapsed) * 0.85;
    } else if (this.stage !== 'wilderness' && this.elapsed >= HOLD_END_SEC - 0.28) {
      this.veilOpacity = smoothstep(HOLD_END_SEC - 0.28, HOLD_END_SEC, this.elapsed) * 0.55;
    } else {
      this.veilOpacity = 0;
    }

    // Animate comic-matched set details
    for (const mat of this.shaftMats) mat.uniforms.uTime.value = this.elapsed;
    for (let i = 0; i < this.holoRings.length; i++) {
      this.holoRings[i].rotation.z += dt * 1.4;
      this.holoRings[i].rotation.x = Math.PI / 2 + Math.sin(this.elapsed * 2 + i) * 0.16;
    }
    for (const tex of this.lavaFissureTex) tex.offset.y -= dt * 0.14;
    if (this.cranePayloadPivot) {
      this.cranePayloadPivot.rotation.z = Math.sin(this.elapsed * 1.9) * 0.08;
    }
    for (const sh of this.colonyShuttles) {
      sh.group.position.x += sh.dir * sh.speed * dt;
      if (Math.abs(sh.group.position.x) > sh.rangeX) {
        sh.group.position.x = -sh.dir * sh.rangeX;
      }
    }
    for (const rig of this.sentryRigs) {
      rig.update(dt);
    }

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

    if (this.downwashMat && this.downwashMesh) {
      if (descentT < 1) {
        this.downwashMat.uniforms.uOpacity.value = Math.max(0, (descentT - 0.45) / 0.55) * 0.65;
        this.downwashMesh.scale.setScalar(0.75 + descentT * 0.45);
      } else {
        const postT = this.elapsed - TOUCHDOWN_SEC;
        this.downwashMat.uniforms.uOpacity.value = Math.max(0, 0.72 * (1 - postT * 1.65));
        this.downwashMesh.scale.setScalar(1.2 + postT * 1.4);
      }
    }

    if (descentT >= 1) {
      if (!this.touchdownTriggered) {
        this.touchdownTriggered = true;
        this.shakeTimer = 0.2;
        this.callbacks.onPunch?.(0.0032);
        const ringCol =
          this.stage === 'capital'
            ? 0x38bdf8
            : this.stage === 'camp'
              ? 0x4ade80
              : BIOME_RING_COLORS[this.planetId];
        this.vfx.spawnImpactRing(0, 0.3, this.lzZ, ringCol, 4.6);
        this.vfx.spawnBurst(0, 0.55, this.lzZ, BIOME_DUST_COLORS[this.planetId], 24);
        this.sound.playLandingTouchdown();

        if (this.stage === 'wilderness') {
          this.phase = 'disembark';
          if (this.rampPivot) this.rampPivot.visible = true;
          if (this.marinesGroup) this.marinesGroup.visible = true;
          this.sound.playRampDeploy();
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
    if (shadow) shadow.scale.setScalar(THREE.MathUtils.lerp(0.45, 1.05, ease));

    if (this.radarDish) this.radarDish.rotation.y += dt * 1.5;
    if (this.flagPivot) this.flagPivot.rotation.y = Math.sin(this.elapsed * 4.2) * 0.18;
    for (let i = 0; i < this.beaconMeshes.length; i++) {
      const mat = this.beaconMeshes[i].material as THREE.MeshBasicMaterial;
      mat.opacity = 0.65 + 0.35 * Math.sin(this.elapsed * 6.5 + i);
      mat.transparent = true;
    }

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
          (this.bayGlow.material as THREE.MeshBasicMaterial).opacity = Math.min(0.75, postT * 2.4);
        }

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
          THREE.MathUtils.lerp(7.4, 5.2, ease),
          THREE.MathUtils.lerp(4.4, 5.3, ease),
          THREE.MathUtils.lerp(12.2, 9.6, ease)
        );
      } else {
        const p2 = Math.min(1, (this.elapsed - TOUCHDOWN_SEC) / (HOLD_END_SEC - TOUCHDOWN_SEC));
        this.desiredCamPos.set(
          THREE.MathUtils.lerp(5.2, 3.8, p2),
          THREE.MathUtils.lerp(5.3, 4.7, p2),
          THREE.MathUtils.lerp(9.6, 8.2, p2)
        );
      }
      this.desiredCamLook.set(0, this.stage === 'capital' ? 2.9 : 2.1, this.lzZ - 2.6);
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
      const seenGeos = new Set<THREE.BufferGeometry>();
      const seenMats = new Set<THREE.Material>();
      const disposeRecursive = (obj: THREE.Object3D): void => {
        if (obj.userData?.skipDispose) return;
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          if (obj.geometry && !seenGeos.has(obj.geometry)) {
            seenGeos.add(obj.geometry);
            obj.geometry.dispose();
          }
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m && !seenMats.has(m)) {
              seenMats.add(m);
              m.dispose();
            }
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
    if (this.bannerTex) {
      this.bannerTex.dispose();
      this.bannerTex = null;
    }
    for (const tex of this.lavaFissureTex) tex.dispose();
    this.lavaFissureTex = [];
    this.approachGroup = null;
    this.surfaceGroup = null;
    this.backdropRig = null;
    this.approachContrails = null;
    this.approachShip = null;
    this.wingmen = [];
    this.approachPlanet = null;
    this.reentryMats = [];
    this.shipRig = null;
    this.downwashMesh = null;
    this.downwashMat = null;
    this.radarDish = null;
    this.cranePayloadPivot = null;
    this.colonyShuttles = [];
    this.flagPivot = null;
    this.rampPivot = null;
    this.bayGlow = null;
    this.marinesGroup = null;
    for (const rig of this.marineRigs) unregisterRigSkinAccessories(rig.root);
    for (const rig of this.sentryRigs) unregisterRigSkinAccessories(rig.root);
    this.marineRigs = [];
    this.sentryRigs = [];
    this.marineTargetXs = [];
    this.beaconMeshes = [];
    this.shaftMats = [];
    this.holoRings = [];
  }
}
