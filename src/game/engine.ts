import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  instantiateAnimatedRig,
  loadGameAssets,
  type AnimatedRig,
  type LoadedAssets
} from './assets';
import { SoundController } from './audio';
import {
  CAMPAIGN_PLANETS,
  getBossArchetypeForCity,
  getPlanetLandingStage,
  getPlanetPassiveHourlyRate,
  getZoneCapitalCity,
  isDistrictUnlocked,
  isNexoDestroyed,
  isPlanetCapitalCity,
  isPlanetConquered,
  isPlanetUnlocked as isCampaignPlanetUnlocked,
  isTerritoryConquered,
  isZoneConquered,
  isZoneUnlocked,
  SIEGE_UNITS,
  type CityDef,
  type PlanetDef,
  type PlanetId,
  type RegionDef,
  type SiegeUnitKind,
  type TerritoryDef
} from './campaign';
import {
  BossEncounterController,
  getBossArchetypeIntro,
  getPlanetFinalBossConfig
} from './bossController';
import { CapitalTowerDefenseController } from './capitalTd';
import { createCinematicColorGradingPass, type CinematicGradingRig } from './cinematicFx';
import { applyMarineSkin, unregisterRigSkinAccessories } from './comicModels';
import { getZoneRunnerLevel } from './levels';
import {
  createBarrelMesh,
  createBastionMesh,
  createContactShadow,
  createDefenseFortressMesh,
  createEnvironment,
  createGateMesh,
  createMotorcycleMesh,
  createOutpostBarricadeMesh,
  createTrapMesh,
  isGatePositive,
  type BarrelVisual,
  type BastionVisual,
  type DefenseFortressVisual,
  type EnvironmentRig,
  type GateVisual,
  type MotorcycleRig,
  type TrapVisual
} from './meshes';
import {
  CINEMATIC_REEL_ITEMS,
  computeAdminRecommendedMeta,
  getAdCoinsReward,
  getEffectiveDamageMult,
  getEffectiveFireRateMult,
  getEffectiveStartSquad,
  getUpgradeCost,
  MARINE_SKINS,
  PASSIVE_VAULT_MAX_SEC,
  SHOP_COIN_PACKS,
  STORY_COMIC_CHAPTERS,
  WEAPON_CONFIGS,
  type AdminLaunchRequest,
  type BarrelReward,
  type BossArchetype,
  type CinematicBanner,
  type GameStatus,
  type GateOp,
  type HudSnapshot,
  type LandingPhase,
  type LandingStage,
  type LevelDefinition,
  type MarineSkinId,
  type MetaUpgrades,
  type StoryComicId,
  type TdBuildKind,
  type TrapKind,
  type TutorialStep,
  type UpgradeKey,
  type WeaponKind
} from './types';
import { PlanetLandingController } from './landingCinematic';
import { SpaceTravelController } from './spaceTravel';
import { VfxManager } from './vfx';
import { VoiceController } from './voice';
import { getComicPanelVoice, getTutorialVoice } from './voiceScript';
import { formatNum, localizeCityName, t, tPlace } from './i18n';

const STORAGE_META_KEY = 'lastbridge_meta_v2';
const STORAGE_CAMPAIGN_KEY = 'lastbridge_campaign_v3';
const STORAGE_ADMIN_BACKUP_KEY = 'lastbridge_admin_backup_v1';
const MAX_VISIBLE_SOLDIERS = 24;
const PLAYER_Z = 2.6;
const SPAWN_Z = -105;
const SPAWN_LEAD = 43;
const BULLET_MAX_Z = PLAYER_Z - 48;
const ROAD_LIMIT_X = 3.95;

const RUNNER_CAM_POS = new THREE.Vector3(0, 8.6, 11.4);
const RUNNER_CAM_LOOK = new THREE.Vector3(0, 1.15, -6.0);
const BOSS_CAM_POS = new THREE.Vector3(0, 10.6, 16.4);
const BOSS_CAM_LOOK = new THREE.Vector3(0, 1.8, -7.2);
const SIEGE_CAM_POS = new THREE.Vector3(0, 10.4, 15.0);
const SIEGE_CAM_LOOK = new THREE.Vector3(0, 2.2, -11.0);
const DEFENSE_CAM_POS = new THREE.Vector3(0, 11.2, 18.2);
const DEFENSE_CAM_LOOK = new THREE.Vector3(0, 1.2, -9.0);
const TD_CAM_POS = new THREE.Vector3(0, 35.5, 11.5);
const TD_CAM_LOOK = new THREE.Vector3(0, 0, -0.5);
const BOSS_INTRO_DURATION = 3.0;
const SPACE_CAM_POS = new THREE.Vector3(0, 6.4, 24.5);
const SPACE_CAM_LOOK = new THREE.Vector3(0, 0.8, -14.0);

const BASTION_Z = -17.5;
const OUTPOST_Z = 4.6;
const DEFENSE_WALL_Z = 2.4;
const DEFENSE_SPAWN_Z = -31.5;

interface ActiveBullet {
  group: THREE.Group;
  vx: number;
  vz: number;
  damage: number;
  pierceLeft: number;
  color: number;
  hitIds: Set<number>;
  life: number;
}

interface ActiveBarrel {
  id: number;
  x: number;
  z: number;
  hp: number;
  reward: BarrelReward;
  visual: BarrelVisual;
  squish: number;
}

interface ActiveGate {
  id: number;
  rowId: number;
  x: number;
  z: number;
  op: GateOp;
  value: number;
  shootable: boolean;
  hitAccumulator: number;
  visual: GateVisual;
  consumed: boolean;
}

interface ActiveEnemy {
  id: number;
  rig: AnimatedRig;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  chargeSpeed: number;
  radius: number;
  hitFlash: number;
}

interface SiegeUnitEntity {
  id: number;
  side: 'ally' | 'enemy';
  kind: SiegeUnitKind | 'droid' | 'mech';
  rig: AnimatedRig;
  motoRig: MotorcycleRig | null;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  damage: number;
  range: number;
  speed: number;
  fireInterval: number;
  fireTimer: number;
  color: number;
  hitFlash: number;
}

interface ActiveTrap {
  id: number;
  kind: TrapKind;
  baseX: number;
  x: number;
  z: number;
  width: number;
  speedX: number;
  rangeX: number;
  phase: number;
  damage: number;
  visual: TrapVisual;
  triggered: boolean;
  hitCooldown: number;
}

interface SiegeBolt {
  group: THREE.Group;
  side: 'ally' | 'enemy';
  vx: number;
  vy?: number;
  vz: number;
  damage: number;
  splashRadius?: number;
  color: number;
  life: number;
}

interface CampaignSave {
  conqueredCities: string[];
  defendedZones: string[];
  underAttackZoneId: string | null;
  selectedPlanetIndex: number;
  selectedRegionIndex: number;
  selectedTerritoryIndex: number;
  selectedCityIndex: number;
  planetLastCollectAt: Partial<Record<PlanetId, number>>;
  seenIntroComic?: boolean;
  seenIntroLanding?: boolean;
  seenSectorComics?: PlanetId[];
  unlockedComics?: StoryComicId[];
  visitedPlanets?: PlanetId[];
  seenBossIntros?: BossArchetype[];
  seenTutorials?: TutorialStep[];
}

const ALL_TUTORIAL_STEPS: TutorialStep[] = [
  'runner_controls',
  'postgame_upgrades',
  'siege_basics',
  'exit_to_map',
  'district_unlocked',
  'planet_regions',
  'zone_passive',
  'td_basics',
  'galaxy_travel',
  'galaxy_passive',
  'galaxy_fast_travel'
];

const MAX_UPGRADE_LEVEL = 500;

function sanitizeNonNegFinite(v: unknown, max = Number.MAX_SAFE_INTEGER): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(max, n);
}

function sanitizeIndex(v: unknown, max: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(max, Math.floor(n)));
}

function sanitizePassiveTimestamps(raw: unknown, now = Date.now()): Partial<Record<PlanetId, number>> {
  if (!raw || typeof raw !== 'object') return {};
  const maxValid = now + 60_000;
  const out: Partial<Record<PlanetId, number>> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      out[k as PlanetId] = v > maxValid ? now : v;
    }
  }
  return out;
}

const VALID_SKIN_IDS = new Set<string>(MARINE_SKINS.map((s) => s.id));

function sanitizeOwnedSkins(raw: unknown): MarineSkinId[] {
  const out = new Set<MarineSkinId>(['vanguard']);
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && VALID_SKIN_IDS.has(item)) {
        out.add(item as MarineSkinId);
      }
    }
  }
  return Array.from(out);
}

function sanitizeEquippedSkin(raw: unknown, owned: MarineSkinId[]): MarineSkinId {
  if (typeof raw === 'string' && owned.includes(raw as MarineSkinId)) {
    return raw as MarineSkinId;
  }
  return 'vanguard';
}

function loadMeta(): MetaUpgrades {
  try {
    localStorage.removeItem('lastbridge_meta_v1');
    const raw = localStorage.getItem(STORAGE_META_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MetaUpgrades>;
      const ownedSkins = sanitizeOwnedSkins(parsed.ownedSkins);
      return {
        coins: Math.floor(sanitizeNonNegFinite(parsed.coins)),
        startSquadLevel: Math.floor(sanitizeNonNegFinite(parsed.startSquadLevel, MAX_UPGRADE_LEVEL)),
        damageLevel: Math.floor(sanitizeNonNegFinite(parsed.damageLevel, MAX_UPGRADE_LEVEL)),
        fireRateLevel: Math.floor(sanitizeNonNegFinite(parsed.fireRateLevel, MAX_UPGRADE_LEVEL)),
        ownedSkins,
        equippedSkin: sanitizeEquippedSkin(parsed.equippedSkin, ownedSkins)
      };
    }
  } catch {
    // Ignore storage parse failure
  }
  return {
    coins: 0,
    startSquadLevel: 0,
    damageLevel: 0,
    fireRateLevel: 0,
    ownedSkins: ['vanguard'],
    equippedSkin: 'vanguard'
  };
}

function loadCampaign(): CampaignSave {
  try {
    localStorage.removeItem('lastbridge_campaign_v2');
    const raw = localStorage.getItem(STORAGE_CAMPAIGN_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CampaignSave>;
      return {
        conqueredCities: Array.isArray(parsed.conqueredCities)
          ? parsed.conqueredCities.filter((x): x is string => typeof x === 'string')
          : [],
        defendedZones: Array.isArray(parsed.defendedZones)
          ? parsed.defendedZones.filter((x): x is string => typeof x === 'string')
          : [],
        underAttackZoneId: typeof parsed.underAttackZoneId === 'string' ? parsed.underAttackZoneId : null,
        selectedPlanetIndex: sanitizeIndex(parsed.selectedPlanetIndex, CAMPAIGN_PLANETS.length - 1),
        selectedRegionIndex: sanitizeIndex(parsed.selectedRegionIndex, 11),
        selectedTerritoryIndex: sanitizeIndex(parsed.selectedTerritoryIndex, 5),
        selectedCityIndex: sanitizeIndex(parsed.selectedCityIndex, 2),
        planetLastCollectAt: sanitizePassiveTimestamps(parsed.planetLastCollectAt),
        seenIntroComic: Boolean(parsed.seenIntroComic),
        seenIntroLanding: Boolean(parsed.seenIntroLanding),
        seenSectorComics: Array.isArray(parsed.seenSectorComics)
          ? parsed.seenSectorComics.filter((x): x is PlanetId => typeof x === 'string')
          : [],
        unlockedComics: Array.isArray(parsed.unlockedComics)
          ? parsed.unlockedComics.filter((x): x is StoryComicId =>
              STORY_COMIC_CHAPTERS.some((c) => c.id === x)
            )
          : [],
        visitedPlanets: Array.isArray(parsed.visitedPlanets)
          ? parsed.visitedPlanets.filter((x): x is PlanetId => typeof x === 'string')
          : CAMPAIGN_PLANETS.filter((p) =>
              p.regions.some((r) =>
                r.territories.some((t) =>
                  t.cities.some(
                    (c) =>
                      Array.isArray(parsed.conqueredCities) &&
                      parsed.conqueredCities.includes(c.id)
                  )
                )
              )
            ).map((p) => p.id),
        seenBossIntros: Array.isArray(parsed.seenBossIntros)
          ? parsed.seenBossIntros.filter((x): x is BossArchetype => typeof x === 'string')
          : [],
        seenTutorials: Array.isArray(parsed.seenTutorials)
          ? parsed.seenTutorials.filter((x): x is TutorialStep =>
              ALL_TUTORIAL_STEPS.includes(x as TutorialStep)
            )
          : []
      };
    }
  } catch {
    // Ignore
  }
  return {
    conqueredCities: [],
    defendedZones: [],
    underAttackZoneId: null,
    selectedPlanetIndex: 0,
    selectedRegionIndex: 0,
    selectedTerritoryIndex: 0,
    selectedCityIndex: 0,
    planetLastCollectAt: {},
    seenIntroLanding: false,
    visitedPlanets: [],
    seenBossIntros: [],
    seenTutorials: [],
    seenSectorComics: [],
    unlockedComics: []
  };
}

export class LastBridgeEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly grading: CinematicGradingRig;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly camLookAt = RUNNER_CAM_LOOK.clone();
  private readonly cinScratchA = new THREE.Vector3();
  private readonly cinScratchB = new THREE.Vector3();
  private readonly env: EnvironmentRig;
  private readonly vfx: VfxManager;
  public readonly sound = new SoundController();
  private readonly voice = new VoiceController(() => this.sound.isMuted());
  private lastSpokenTutorial: TutorialStep | null = null;

  private assets: LoadedAssets | null = null;
  private assetsReady = false;

  private status: GameStatus = 'menu';
  private campaign: CampaignSave;
  private previewPlanet: PlanetId | null = null;
  private previewPlanetIdx: number = -1;
  private previewSkin: MarineSkinId | null = null;
  private previewGalaxy: boolean = false;
  private previewTd: PlanetId | null = null;
  private previewTdEntrance: number | undefined = undefined;
  private previewSpace: PlanetId | null = null;
  private previewAutoplay: boolean = false;
  private readonly capitalTd: CapitalTowerDefenseController;
  private readonly spaceTravel: SpaceTravelController;
  private readonly planetLanding: PlanetLandingController;
  private introComicStep = 0;
  private introComicPanelTimer = 0;
  private comicVoiceActive = false;
  private comicVoicePostDelay = 0;
  private introComicMode: 'intro' | 'sector' | 'capital_alert' | 'capital_victory' | 'finale' = 'intro';
  private introComicPlanetId: PlanetId = 'valkar';
  private introComicPanelCount = 8;
  private introComicOrigin: 'boot' | 'admin' | 'library' | 'sector' | 'capital_alert' | 'capital_victory' | 'finale' = 'boot';
  private previewSectorComic: PlanetId | null = null;
  private previewFinale = false;
  private previewGalaxyFinale = false;
  private galaxyRevealNonce = 0;
  private previewCapital: {
    planetId: Exclude<PlanetId, 'nexo'>;
    stage: 'breach' | 'boss' | 'death' | 'alert' | 'victory';
  } | null = null;
  private inCapitalGauntlet = false;
  private lastCityAllowedConquered = false;
  private capitalBossPhase = false;
  private activeTutorial: TutorialStep | null = null;
  private runnerTutorialTimer = 0;
  private previewTutorial: TutorialStep | null = null;
  private previewCinematics = false;
  private cinematicReelIndex: number | null = null;
  private savedReelIndices: { p: number; r: number; t: number; c: number } | null = null;
  private activeLandingStage: LandingStage = 'wilderness';
  private activeLandingPhase: LandingPhase = 'approach';
  private cinematicVeilOpacity = 0;
  private cinematicVeilPlanetId: PlanetId = 'valkar';
  private pendingLandingAutoLaunchRunner = false;
  private pendingLandingOrigin: 'boot' | 'travel' | 'admin' = 'boot';
  private pendingLandingBonusCoins = 0;
  private tdStartedZoneId: string | null = null;
  private pendingSpaceTargetIdx = 0;
  private qaCampaign = false;
  private qaNoAds = false;
  private qaFinished = false;
  private qaMatchGameSec = 0;
  private qaPassiveCarry = 0;
  private qaLastRenderMs = 0;
  private qaTimerId: number | null = null;
  private qaStats = {
    matches: 0,
    wins: 0,
    losses: 0,
    defensesWon: 0,
    defensesLost: 0,
    consecutiveLosses: 0,
    maxConsecutiveLosses: 0,
    adsUsed: 0,
    stalls: 0,
    totalGameSec: 0,
    passiveCoinsCollected: 0,
    walls: [] as Array<{
      planet: string;
      zone: number;
      city: string;
      streak: number;
      upgrades: number[];
    }>,
    planetStats: CAMPAIGN_PLANETS.map((p) => ({
      id: p.id,
      name: p.name,
      matches: 0,
      wins: 0,
      losses: 0,
      defensesWon: 0,
      defensesLost: 0,
      adsUsed: 0,
      gameSec: 0
    }))
  };
  private autoplayThinkTimer = 0;
  private autoplayDesiredX = 0;
  private readonly isDevMode =
    (import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV === true;
  private inputCleanup: (() => void) | null = null;
  private telemetry = {
    active: false,
    mode: 'city' as 'city' | 'defense',
    runStartMs: 0,
    runnerEndMs: 0,
    bossStartMs: 0,
    barrelsBroken: 0,
    weaponsCollected: [] as string[],
    positiveGatesTaken: 0,
    negativeGatesTaken: 0,
    trapsHit: {} as Record<string, number>,
    bossHitsTaken: 0,
    runnerEndSquad: 0,
    siegeDeployedOrder: [] as string[],
    siegeEnergySum: 0,
    siegeEnergySamples: 0,
    siegeEnergyCappedSec: 0,
    sampleTimer: 0,
    trace: [] as Array<{ t: number; s: string; x: number; sq: number; e?: number }>
  };
  private cryoSlowTimer = 0;
  private levelDef: LevelDefinition;
  private nextEventIndex = 0;
  private distanceTraveled = 0;
  private score = 0;
  private combo = 0;
  private comboTimer = 0;
  private runnerCoinKillCounter = 0;
  private meta: MetaUpgrades;

  private squadGroup = new THREE.Group();
  private soldierPool: AnimatedRig[] = [];
  private soldierPosX: number[] = new Array(MAX_VISIBLE_SOLDIERS).fill(0);
  private soldierPosZ: number[] = new Array(MAX_VISIBLE_SOLDIERS).fill(0);
  private soldierVelX: number[] = new Array(MAX_VISIBLE_SOLDIERS).fill(0);
  private soldierInvuln: number[] = new Array(MAX_VISIBLE_SOLDIERS).fill(0);
  private motoMount: MotorcycleRig;
  private squadBadgeSprite: THREE.Sprite;
  private squadBadgeCanvas: HTMLCanvasElement;
  private squadBadgeTex: THREE.CanvasTexture;
  private lastBadgeCount = -1;

  private squadCount = 1;
  private playerX = 0;
  private targetX = 0;
  private weapon: WeaponKind = 'rifle';
  private bonusDamageMult = 1;
  private fireTimer = 0;
  private animClock = 0;
  private shakeTime = 0;
  private camBaseX = 0;
  private toastText: string | null = null;
  private toastTimer = 0;

  private transitionStage: 'exit_horizon' | 'to_siege_cam' | 'capital_breach' | 'boss_death' = 'exit_horizon';
  private transitionTimer = 0;
  private breachBurstStep = 0;
  private siegeTransitionIsCapital = false;
  private siegeTransitionDuration = 2.4;
  private siegeFlareCount = 0;
  private defenseIntroTimer = 0;
  private siegeArrivalQueue: Array<{
    unit: SiegeUnitEntity;
    startZ: number;
    targetZ: number;
  }> = [];

  private bullets: ActiveBullet[] = [];
  private barrels: ActiveBarrel[] = [];
  private gates: ActiveGate[] = [];
  private enemies: ActiveEnemy[] = [];
  private traps: ActiveTrap[] = [];

  private readonly bossController: BossEncounterController;
  private bossIntroTimer = 0;
  private bossIntroDuration = BOSS_INTRO_DURATION;
  private bossIntroIsPlanetFinal = false;
  private bossIntroName = '';
  private bossIntroSubtitle = '';
  private bossIntroPlanetId: PlanetId = 'valkar';

  private siegeUnits: SiegeUnitEntity[] = [];
  private siegeBolts: SiegeBolt[] = [];
  private bastionVisual: BastionVisual | null = null;
  private defenseFortressVisual: DefenseFortressVisual | null = null;
  private outpostVisual: THREE.Group | null = null;
  private fortressTurretTimer = 0;
  private energy = 0;
  private readonly maxEnergy = 10;
  private vanguardHp = 350;
  private vanguardMaxHp = 350;
  private bastionHp = 500;
  private bastionMaxHp = 500;
  private siegeEnemyTimer = 1.2;
  private siegeWaveCounter = 0;
  private citadelCannonTimer = 3.8;
  private defenseZoneId: string | null = null;
  private defenseEnemiesTotal = 0;
  private defenseSpawned = 0;
  private defenseKilled = 0;
  private lastOutcomeKind:
    | 'city'
    | 'citadel'
    | 'defense_win'
    | 'defense_loss'
    | 'runner_loss'
    | 'space_win'
    | 'space_loss' = 'city';

  private nextEntityId = 1;
  private nextGateRowId = 1;

  private bulletCoreGeo = new THREE.CylinderGeometry(0.02, 0.048, 1.35, 8);
  private bulletGlowGeo = new THREE.CylinderGeometry(0.05, 0.13, 1.55, 8);
  private citadelOrbGeo = new THREE.SphereGeometry(0.28, 10, 8);
  private bulletCoreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  private glowMatCache = new Map<number, THREE.MeshBasicMaterial>();

  private pointerActive = false;
  private pointerLastClientX = 0;
  private keys = { left: false, right: false };

  private rafId = 0;
  private lastFrameTime = 0;
  private adminPaused = false;
  private passivePopupNonce = 0;
  private passiveTickTimer = 0;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onDamageFlash: () => void;

  constructor(
    canvas: HTMLCanvasElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onDamageFlash: () => void
  ) {
    this.canvas = canvas;
    this.onHudUpdate = onHudUpdate;
    this.onDamageFlash = () => {
      this.grading?.pulseChroma(0.0045);
      onDamageFlash();
    };

    this.meta = loadMeta();
    this.campaign = loadCampaign();
    const params = new URLSearchParams(window.location.search);
    this.qaCampaign = this.isDevMode && params.get('qaCampaign') === '1';
    this.qaNoAds = this.isDevMode && params.get('qaNoAds') === '1';
    const rawGalaxy = params.get('previewGalaxy');
    this.previewGalaxy = rawGalaxy === '1' || rawGalaxy === 'finale';
    this.previewGalaxyFinale = rawGalaxy === 'finale';
    this.previewFinale = params.get('previewFinale') === '1';
    this.previewCinematics = params.get('previewCinematics') === '1';
    const rawTd = params.get('previewTd');
    const tdPlanet = CAMPAIGN_PLANETS.find((p) => p.id === rawTd);
    if (tdPlanet) this.previewTd = tdPlanet.id;
    const rawTdEntrance = params.get('previewTdEntrance');
    if (rawTdEntrance !== null && rawTdEntrance !== '') {
      const parsed = Number(rawTdEntrance);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 3) {
        this.previewTdEntrance = Math.floor(parsed);
      }
    }
    const rawSpace = params.get('previewSpace');
    const spacePlanet = CAMPAIGN_PLANETS.find((p) => p.id === rawSpace);
    if (spacePlanet) this.previewSpace = spacePlanet.id;
    this.previewAutoplay = this.qaCampaign || params.get('previewAutoplay') === '1';
    const rawTut = params.get('previewTutorial');
    if (this.isDevMode && rawTut && ALL_TUTORIAL_STEPS.includes(rawTut as TutorialStep)) {
      this.previewTutorial = rawTut as TutorialStep;
    }
    const rawSectorComic = params.get('previewSectorComic');
    if (
      this.isDevMode &&
      rawSectorComic &&
      CAMPAIGN_PLANETS.some((p) => p.id === rawSectorComic)
    ) {
      this.previewSectorComic = rawSectorComic as PlanetId;
    }
    const rawPreviewCap = params.get('previewCapital');
    if (this.isDevMode && rawPreviewCap) {
      const m = rawPreviewCap.match(/^(valkar|kryos|pyros)_(breach|boss|death|alert|victory)$/);
      if (m) {
        this.previewCapital = {
          planetId: m[1] as Exclude<PlanetId, 'nexo'>,
          stage: m[2] as 'breach' | 'boss' | 'death' | 'alert' | 'victory'
        };
      }
    }
    if (this.qaCampaign) {
      this.meta = {
        coins: 0,
        startSquadLevel: 0,
        damageLevel: 0,
        fireRateLevel: 0,
        ownedSkins: ['vanguard'],
        equippedSkin: 'vanguard'
      };
      this.campaign = {
        conqueredCities: [],
        defendedZones: [],
        underAttackZoneId: null,
        selectedPlanetIndex: 0,
        selectedRegionIndex: 0,
        selectedTerritoryIndex: 0,
        selectedCityIndex: 0,
        planetLastCollectAt: {},
        seenIntroComic: true,
        seenIntroLanding: true,
        visitedPlanets: ['valkar'],
        seenBossIntros: [],
        seenTutorials: [...ALL_TUTORIAL_STEPS],
        seenSectorComics: CAMPAIGN_PLANETS.map((p) => p.id),
        unlockedComics: STORY_COMIC_CHAPTERS.map((c) => c.id)
      };
    }
    const rawPreviewSkin = params.get('previewSkin');
    if (rawPreviewSkin && VALID_SKIN_IDS.has(rawPreviewSkin)) {
      this.previewSkin = rawPreviewSkin as MarineSkinId;
    }
    const rawPreview = params.get('previewPlanet');
    const previewIdx = CAMPAIGN_PLANETS.findIndex((p) => p.id === rawPreview);
    if (previewIdx >= 0) {
      this.previewPlanet = CAMPAIGN_PLANETS[previewIdx].id;
      this.previewPlanetIdx = previewIdx;
      this.campaign.selectedPlanetIndex = previewIdx;
      const previewZone = Number(params.get('previewZone'));
      this.campaign.selectedRegionIndex =
        Number.isFinite(previewZone) && previewZone >= 0 && previewZone < 12 ? previewZone : 0;
      this.campaign.selectedTerritoryIndex = 0;
      const previewCity = Number(params.get('previewCity'));
      this.campaign.selectedCityIndex =
        Number.isFinite(previewCity) && previewCity >= 0 && previewCity <= 2 ? previewCity : 0;
      const previewUpgrades = Number(params.get('previewUpgrades'));
      if (Number.isFinite(previewUpgrades) && previewUpgrades >= 0) {
        const lvl = Math.min(35, Math.floor(previewUpgrades));
        this.meta.startSquadLevel = lvl;
        this.meta.damageLevel = lvl;
        this.meta.fireRateLevel = lvl;
      }
    }
    if (this.previewGalaxyFinale) {
      this.campaign.conqueredCities = CAMPAIGN_PLANETS.flatMap((p) =>
        p.regions.flatMap((r) => r.territories.flatMap((t) => t.cities.map((c) => c.id)))
      );
      this.campaign.defendedZones = CAMPAIGN_PLANETS.flatMap((p) => p.regions.map((r) => r.id));
      this.campaign.selectedPlanetIndex = 0;
      this.campaign.selectedRegionIndex = 0;
      this.campaign.selectedTerritoryIndex = 0;
      this.campaign.selectedCityIndex = 0;
      this.galaxyRevealNonce = 1;
    } else if (
      this.campaign.selectedPlanetIndex === 3 &&
      isNexoDestroyed(this.campaign.conqueredCities, this.campaign.defendedZones)
    ) {
      this.campaign.selectedPlanetIndex = 0;
      this.campaign.selectedRegionIndex = 0;
      this.campaign.selectedTerritoryIndex = 0;
      this.campaign.selectedCityIndex = 0;
    }
    this.ensureValidSelection();
    this.syncPassiveTimers();
    if (
      !this.isPreviewMode() &&
      !this.qaCampaign &&
      this.getPlanetPassiveState(this.campaign.selectedPlanetIndex).pending > 0
    ) {
      this.passivePopupNonce += 1;
    }
    this.levelDef = getZoneRunnerLevel(
      this.getGlobalCityNumber(),
      this.getCurrentCity(),
      this.getCurrentRegion().level,
      this.getCurrentPlanet().id
    );

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 9 / 16, 0.5, 260);
    this.camera.position.copy(RUNNER_CAM_POS);
    this.camera.lookAt(this.camLookAt);

    this.env = createEnvironment(this.scene, this.renderer);
    this.env.applyBiome(this.getCurrentPlanet().biome);
    this.vfx = new VfxManager(this.scene);
    this.vfx.headless = this.qaCampaign;

    this.capitalTd = new CapitalTowerDefenseController(this.scene, this.vfx, this.sound, {
      onVictory: (bonusCoins, scoreEarned) => {
        this.defenseZoneId = this.tdStartedZoneId;
        this.score += scoreEarned;
        this.addCoins(bonusCoins);
        this.triggerDefenseVictory();
      },
      onDefeat: (scoreEarned) => {
        this.score += scoreEarned;
        this.triggerGameOver();
      },
      onToast: (msg) => this.showToast(msg),
      onHudDirty: () => this.emitHud(),
      onIntroDrum: () => this.grading?.pulseChroma(0.0032)
    });
    this.spaceTravel = new SpaceTravelController(this.scene, this.vfx, this.sound, {
      onVictory: (bonusCoins, scoreEarned) => {
        this.addCoins(bonusCoins);
        this.score += scoreEarned;
        this.lastOutcomeKind = 'space_win';
        this.applyPlanetSelection(this.pendingSpaceTargetIdx);
        if (this.qaCampaign) {
          this.status = 'victory';
          this.sound.playVictory();
          this.emitHud();
        } else {
          this.startPlanetLanding(this.pendingSpaceTargetIdx, 'travel', bonusCoins);
        }
      },
      onDefeat: (scoreEarned) => {
        this.score += scoreEarned;
        this.lastOutcomeKind = 'space_loss';
        this.status = 'gameover';
        this.sound.playGameOver();
        this.emitHud();
      },
      onToast: (msg) => this.showToast(msg),
      onImpact: () => {
        this.shakeTime = Math.max(this.shakeTime, 0.34);
        this.grading?.pulseChroma(0.0052);
      },
      onRingCollect: () => {
        this.grading?.pulseChroma(0.0018);
      }
    });
    this.planetLanding = new PlanetLandingController(this.scene, this.vfx, this.sound, {
      onPhaseChange: (phase) => {
        this.activeLandingPhase = phase;
        this.env.setMode(phase === 'approach' ? 'space' : 'landing', false);
        this.emitHud();
      },
      onComplete: () => this.finishPlanetLanding(),
      onPunch: (amt) => this.grading?.pulseChroma(amt)
    });
    this.bossController = new BossEncounterController(this.scene, this.vfx, this.sound, {
      onHitArea: (worldX, worldZ, radius, effectColor, toastPrefix) => {
        const hit = this.findHitSoldiers(
          (mx, mz) => Math.hypot(mx - worldX, mz - worldZ) < radius
        );
        if (hit.length > 0) {
          this.killSpecificSoldiers(hit, effectColor, toastPrefix);
        }
        return hit.length;
      },
      onHitLane: (laneX, halfWidth, zMin, zMax, effectColor, toastPrefix) => {
        const hit = this.findHitSoldiers(
          (mx, mz) => Math.abs(mx - laneX) < halfWidth && mz >= zMin && mz <= zMax
        );
        if (hit.length > 0) {
          this.killSpecificSoldiers(hit, effectColor, toastPrefix);
        }
      },
      onBossDefeated: () => {
        if (this.capitalBossPhase) {
          this.handlePlanetBossDefeated();
        } else {
          this.triggerVictory();
        }
      },
      onToast: (msg) => this.showToast(msg),
      onTelemetryHit: () => {
        if (this.isDevMode && this.telemetry.active) {
          this.telemetry.bossHitsTaken += 1;
        }
      }
    });

    const initW = Math.max(1, canvas.clientWidth || 450);
    const initH = Math.max(1, canvas.clientHeight || 800);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(initW, initH), 0.22, 0.32, 0.92);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.grading = createCinematicColorGradingPass();
    this.composer.addPass(this.grading.pass);

    this.motoMount = createMotorcycleMesh();
    this.motoMount.group.visible = false;
    this.squadGroup.add(this.motoMount.group);

    this.squadBadgeCanvas = document.createElement('canvas');
    this.squadBadgeCanvas.width = 160;
    this.squadBadgeCanvas.height = 80;
    this.squadBadgeTex = new THREE.CanvasTexture(this.squadBadgeCanvas);
    this.squadBadgeTex.colorSpace = THREE.SRGBColorSpace;
    this.squadBadgeSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.squadBadgeTex, transparent: true, depthTest: false, depthWrite: false })
    );
    this.squadBadgeSprite.position.set(0, 2.7, 0);
    this.squadBadgeSprite.scale.set(1.65, 0.82, 1);
    this.squadBadgeSprite.renderOrder = 50;
    this.squadGroup.add(this.squadBadgeSprite);

    this.squadGroup.position.set(0, 0, PLAYER_Z);
    this.scene.add(this.squadGroup);

    this.bindInput();
    this.resize();
    this.emitHud();

    void loadGameAssets().then((loaded) => {
      this.assets = loaded;
      applyMarineSkin(this.previewSkin ?? this.meta.equippedSkin);
      for (let i = 0; i < MAX_VISIBLE_SOLDIERS; i++) {
        const rig = instantiateAnimatedRig(loaded.marine, loaded.guns, 'player');
        rig.root.add(createContactShadow(0.46));
        rig.root.visible = false;
        this.soldierPool.push(rig);
        this.squadGroup.add(rig.root);
      }
      this.assetsReady = true;
      if (this.previewCapital) {
        this.launchCapitalPreview(this.previewCapital.planetId, this.previewCapital.stage);
      } else if (this.previewSectorComic) {
        this.startSectorComic(this.previewSectorComic, 'admin');
      } else if (this.previewFinale) {
        this.startFinaleComic('admin');
      } else if (this.previewTutorial) {
        this.launchTutorialPreview(this.previewTutorial);
      } else if (this.previewCinematics) {
        this.startCinematicReel(0);
      } else if (this.previewTd) {
        const pIdx = Math.max(0, CAMPAIGN_PLANETS.findIndex((p) => p.id === this.previewTd));
        this.campaign.selectedPlanetIndex = pIdx;
        this.campaign.selectedRegionIndex = 11;
        this.campaign.selectedTerritoryIndex = CAMPAIGN_PLANETS[pIdx].regions[11].territories.length - 1;
        this.campaign.selectedCityIndex = 2;
        this.startCapitalTdForPreview(pIdx);
      } else if (this.previewSpace) {
        const pIdx = Math.max(0, CAMPAIGN_PLANETS.findIndex((p) => p.id === this.previewSpace));
        this.startSpaceTravel(pIdx);
      } else if (
        !this.campaign.seenIntroComic &&
        !this.qaCampaign &&
        !this.previewPlanet &&
        !this.previewGalaxy
      ) {
        this.campaign.seenIntroComic = true;
        this.saveCampaign();
        this.startIntroComic('boot');
      } else if (
        !this.campaign.seenIntroLanding &&
        !this.qaCampaign &&
        !this.previewPlanet &&
        !this.previewGalaxy
      ) {
        this.campaign.seenIntroLanding = true;
        this.saveCampaign();
        this.startPlanetLanding(this.campaign.selectedPlanetIndex, 'boot');
      }
      this.emitHud();
    });

    this.lastFrameTime = performance.now();
    this.loop(this.lastFrameTime);
  }

  private getCurrentPlanet(): PlanetDef {
    return CAMPAIGN_PLANETS[this.campaign.selectedPlanetIndex] ?? CAMPAIGN_PLANETS[0];
  }

  private getCurrentRegion(): RegionDef {
    const p = this.getCurrentPlanet();
    return p.regions[this.campaign.selectedRegionIndex] ?? p.regions[0];
  }

  private getCurrentTerritory(): TerritoryDef {
    const r = this.getCurrentRegion();
    return r.territories[this.campaign.selectedTerritoryIndex] ?? r.territories[0];
  }

  private getCurrentCity(): CityDef {
    const t = this.getCurrentTerritory();
    return t.cities[this.campaign.selectedCityIndex] ?? t.cities[0];
  }

  private getGlobalCityNumber(): number {
    const zone = this.getCurrentRegion();
    return Math.min(
      48,
      Math.max(
        1,
        Math.round(
          this.campaign.selectedPlanetIndex * 11 +
            (zone.level - 1) * 2.2 +
            this.campaign.selectedTerritoryIndex * 0.6 +
            this.campaign.selectedCityIndex +
            1
        )
      )
    );
  }

  private getCityClearBaseCoins(): number {
    return Math.round(16 + this.getGlobalCityNumber() * 7.2 + this.campaign.selectedPlanetIndex * 28);
  }

  private getPlanetEnemyColor(): number {
    const pid = this.getCurrentPlanet().id;
    return pid === 'kryos'
      ? 0x38bdf8
      : pid === 'pyros'
        ? 0xf97316
        : pid === 'nexo'
          ? 0xe879f9
          : 0xef4444;
  }

  private isPlanetUnlocked(planetIdx: number): boolean {
    if (this.previewGalaxy && planetIdx >= 0 && planetIdx < CAMPAIGN_PLANETS.length) return true;
    if (this.previewPlanetIdx >= 0 && planetIdx === this.previewPlanetIdx) return true;
    const pid = CAMPAIGN_PLANETS[planetIdx]?.id;
    if (pid && (this.previewSpace === pid || this.previewTd === pid)) return true;
    return isCampaignPlanetUnlocked(
      planetIdx,
      this.campaign.conqueredCities,
      this.campaign.defendedZones
    );
  }

  private isCityUnlocked(
    planetIdx: number,
    regionIdx: number,
    territoryIdx: number,
    cityIdx: number
  ): boolean {
    if (!this.isPlanetUnlocked(planetIdx)) return false;
    if (this.previewPlanet !== null && planetIdx === this.previewPlanetIdx && territoryIdx === 0) {
      return true;
    }
    const planet = CAMPAIGN_PLANETS[planetIdx];
    if (!planet || !isZoneUnlocked(planet, regionIdx, this.campaign.conqueredCities)) return false;
    const zone = planet.regions[regionIdx];
    if (!zone || !isDistrictUnlocked(zone, territoryIdx, this.campaign.conqueredCities)) return false;
    if (cityIdx <= 0) return true;
    const territory = zone.territories[territoryIdx];
    if (!territory) return false;
    const prevCity = territory.cities[cityIdx - 1];
    return prevCity ? this.campaign.conqueredCities.includes(prevCity.id) : true;
  }

  private ensureValidSelection(): void {
    if (!this.isPlanetUnlocked(this.campaign.selectedPlanetIndex)) {
      this.campaign.selectedPlanetIndex = 0;
      this.campaign.selectedRegionIndex = 0;
      this.campaign.selectedTerritoryIndex = 0;
      this.campaign.selectedCityIndex = 0;
      return;
    }
    const planet = this.getCurrentPlanet();
    const isPreviewPlanet =
      this.previewPlanet !== null && this.campaign.selectedPlanetIndex === this.previewPlanetIdx;
    if (
      this.campaign.selectedRegionIndex >= planet.regions.length ||
      (!isPreviewPlanet &&
        !isZoneUnlocked(planet, this.campaign.selectedRegionIndex, this.campaign.conqueredCities))
    ) {
      this.campaign.selectedRegionIndex = 0;
    }
    const zone = this.getCurrentRegion();
    if (
      this.campaign.selectedTerritoryIndex >= zone.territories.length ||
      !isDistrictUnlocked(zone, this.campaign.selectedTerritoryIndex, this.campaign.conqueredCities)
    ) {
      this.campaign.selectedTerritoryIndex = 0;
    }
    if (
      !this.isCityUnlocked(
        this.campaign.selectedPlanetIndex,
        this.campaign.selectedRegionIndex,
        this.campaign.selectedTerritoryIndex,
        this.campaign.selectedCityIndex
      )
    ) {
      this.campaign.selectedCityIndex = 0;
    }
  }

  private isPreviewMode(): boolean {
    return (
      this.previewPlanet !== null ||
      this.previewAutoplay ||
      this.previewGalaxy ||
      this.previewTd !== null ||
      this.previewSpace !== null ||
      this.previewTutorial !== null ||
      this.previewSectorComic !== null ||
      this.previewCapital !== null ||
      this.previewFinale ||
      this.previewCinematics ||
      this.cinematicReelIndex !== null
    );
  }

  private clearPreviewMode(): void {
    this.previewPlanet = null;
    this.previewPlanetIdx = -1;
    this.previewGalaxy = false;
    this.previewGalaxyFinale = false;
    this.previewTd = null;
    this.previewTdEntrance = undefined;
    this.previewSpace = null;
    this.previewAutoplay = false;
    this.previewTutorial = null;
    this.previewSectorComic = null;
    this.previewCapital = null;
    this.previewFinale = false;
    this.previewCinematics = false;
    this.cinematicReelIndex = null;
    try {
      if (window.location.search) {
        window.history.replaceState(null, '', window.location.pathname);
      }
    } catch {
      // Ignore history errors in restricted contexts
    }
  }

  private hasSeenTutorial(step: TutorialStep): boolean {
    return (this.campaign.seenTutorials ?? []).includes(step);
  }

  private triggerTutorial(step: TutorialStep): void {
    if (this.qaCampaign || this.isPreviewMode() || this.hasSeenTutorial(step)) return;
    this.activeTutorial = step;
    if (step === 'runner_controls') {
      this.runnerTutorialTimer = 0;
    }
  }

  public dismissTutorial(step?: TutorialStep): void {
    const target = step ?? this.activeTutorial;
    if (!target) return;
    if (this.activeTutorial === target) {
      this.activeTutorial = null;
    }
    if (!this.isPreviewMode()) {
      const seen = this.campaign.seenTutorials ?? [];
      if (!seen.includes(target)) {
        this.campaign.seenTutorials = [...seen, target];
        this.saveCampaign();
      }
    }
    if (
      target === 'planet_regions' &&
      this.status === 'menu' &&
      !this.hasSeenTutorial('zone_passive') &&
      this.getPlanetPassiveState(this.campaign.selectedPlanetIndex).hourlyRate > 0
    ) {
      this.triggerTutorial('zone_passive');
    } else if (
      target === 'galaxy_passive' &&
      this.status === 'menu' &&
      !this.hasSeenTutorial('galaxy_fast_travel') &&
      this.hasNonContiguousUnlockedPlanet()
    ) {
      this.triggerTutorial('galaxy_fast_travel');
    }
    this.emitHud();
  }

  private hasNonContiguousUnlockedPlanet(): boolean {
    return CAMPAIGN_PLANETS.some(
      (_, idx) => Math.abs(idx - this.campaign.selectedPlanetIndex) > 1 && this.isPlanetUnlocked(idx)
    );
  }

  private launchTutorialPreview(step: TutorialStep): void {
    this.activeTutorial = step;
    if (step === 'runner_controls') {
      this.startCity();
      this.activeTutorial = step;
      this.runnerTutorialTimer = 0;
      this.emitHud();
      return;
    }
    if (step === 'postgame_upgrades' || step === 'exit_to_map') {
      this.startCity();
      const targetCoins =
        step === 'postgame_upgrades'
          ? Math.min(
              getUpgradeCost('squad', this.meta),
              getUpgradeCost('damage', this.meta),
              getUpgradeCost('fireRate', this.meta)
            )
          : 260;
      this.meta.coins = Math.max(this.meta.coins, targetCoins);
      this.status = 'victory';
      this.lastOutcomeKind = step === 'exit_to_map' ? 'citadel' : 'city';
      this.activeTutorial = step;
      this.emitHud();
      return;
    }
    if (step === 'siege_basics') {
      this.campaign.selectedPlanetIndex = 0;
      this.campaign.selectedRegionIndex = 0;
      this.campaign.selectedTerritoryIndex = 0;
      this.campaign.selectedCityIndex = 2;
      this.startCity();
      this.squadCount = 16;
      this.status = 'transition';
      this.beginSiegeArrivalTransition();
      this.siegeArrivalQueue = [];
      this.status = 'siege';
      this.activeTutorial = step;
      this.emitHud();
      return;
    }
    if (step === 'district_unlocked') {
      const z1 = CAMPAIGN_PLANETS[0].regions[0];
      this.campaign.conqueredCities = z1.territories[0].cities.map((c) => c.id);
      this.campaign.defendedZones = [];
      this.status = 'menu';
      this.activeTutorial = step;
      this.emitHud();
      return;
    }
    if (step === 'planet_regions') {
      const z1 = CAMPAIGN_PLANETS[0].regions[0];
      this.campaign.conqueredCities = z1.territories.flatMap((t) => t.cities.map((c) => c.id));
      this.campaign.defendedZones = [z1.id];
      this.status = 'menu';
      this.activeTutorial = step;
      this.emitHud();
      return;
    }
    if (step === 'zone_passive') {
      const z1 = CAMPAIGN_PLANETS[0].regions[0];
      this.campaign.selectedPlanetIndex = 0;
      this.campaign.conqueredCities = z1.territories.flatMap((t) => t.cities.map((c) => c.id));
      this.campaign.defendedZones = [z1.id];
      this.campaign.planetLastCollectAt.valkar = Date.now() - 25 * 60 * 1000;
      this.status = 'menu';
      this.activeTutorial = step;
      this.emitHud();
      return;
    }
    if (step === 'galaxy_travel') {
      const p0 = CAMPAIGN_PLANETS[0];
      this.campaign.conqueredCities = p0.regions.flatMap((r) =>
        r.territories.flatMap((t) => t.cities.map((c) => c.id))
      );
      this.campaign.defendedZones = p0.regions.map((r) => r.id);
      this.status = 'menu';
      this.activeTutorial = step;
      this.emitHud();
      return;
    }
    if (step === 'galaxy_passive') {
      const p0 = CAMPAIGN_PLANETS[0];
      this.campaign.conqueredCities = p0.regions.flatMap((r) =>
        r.territories.flatMap((t) => t.cities.map((c) => c.id))
      );
      this.campaign.defendedZones = p0.regions.map((r) => r.id);
      this.campaign.selectedPlanetIndex = 1;
      this.campaign.selectedRegionIndex = 0;
      this.campaign.selectedTerritoryIndex = 0;
      this.campaign.selectedCityIndex = 0;
      this.campaign.planetLastCollectAt.valkar = Date.now() - 40 * 60 * 1000;
      this.status = 'menu';
      this.activeTutorial = step;
      this.emitHud();
      return;
    }
    if (step === 'td_basics') {
      this.startCapitalTdForPreview(0);
      this.capitalTd.skipIntro(this.camera);
      this.activeTutorial = 'td_basics';
      this.emitHud();
      return;
    }
    if (step === 'galaxy_fast_travel') {
      const p0 = CAMPAIGN_PLANETS[0];
      const p1 = CAMPAIGN_PLANETS[1];
      this.campaign.conqueredCities = [
        ...p0.regions.flatMap((r) => r.territories.flatMap((t) => t.cities.map((c) => c.id))),
        ...p1.regions.flatMap((r) => r.territories.flatMap((t) => t.cities.map((c) => c.id)))
      ];
      this.campaign.defendedZones = [
        ...p0.regions.map((r) => r.id),
        ...p1.regions.map((r) => r.id)
      ];
      this.campaign.selectedPlanetIndex = 2;
      this.campaign.selectedRegionIndex = 0;
      this.campaign.selectedTerritoryIndex = 0;
      this.campaign.selectedCityIndex = 0;
      this.campaign.planetLastCollectAt.valkar = Date.now() - 45 * 60 * 1000;
      this.campaign.planetLastCollectAt.kryos = Date.now() - 30 * 60 * 1000;
      this.status = 'menu';
      this.activeTutorial = 'galaxy_fast_travel';
      this.emitHud();
    }
  }

  private saveMeta(): void {
    if (this.isPreviewMode()) return;
    try {
      localStorage.setItem(STORAGE_META_KEY, JSON.stringify(this.meta));
    } catch {
      // Ignore quota
    }
  }

  private saveCampaign(): void {
    if (this.isPreviewMode()) return;
    try {
      localStorage.setItem(STORAGE_CAMPAIGN_KEY, JSON.stringify(this.campaign));
    } catch {
      // Ignore quota
    }
  }

  private bindInput(): void {
    const onPointerDown = (e: PointerEvent) => {
      this.sound.unlock();
      this.voice.unlock();
      if (this.status === 'capital_td') {
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
          if (this.capitalTd.handlePointerClick(ndcX, ndcY, this.camera) && this.activeTutorial === 'td_basics') {
            this.dismissTutorial('td_basics');
          }
        }
        return;
      }
      if (this.status !== 'playing' && this.status !== 'boss' && this.status !== 'space_travel') return;
      this.pointerActive = true;
      this.pointerLastClientX = e.clientX;
      this.canvas.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!this.pointerActive) return;
      const dx = e.clientX - this.pointerLastClientX;
      this.pointerLastClientX = e.clientX;
      const stageWidth = Math.max(240, this.canvas.clientWidth);
      if (this.status === 'space_travel') {
        this.spaceTravel.setTargetX(this.spaceTravel.targetX + (dx / stageWidth) * 8.4);
        return;
      }
      if (this.status !== 'playing' && this.status !== 'boss') return;
      const worldSpan = 9.4;
      this.targetX += (dx / stageWidth) * worldSpan;
      this.targetX = this.clampX(this.targetX);
    };

    const onPointerUp = () => {
      this.pointerActive = false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      this.voice.unlock();
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') this.keys.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') this.keys.right = true;
      if (this.status === 'siege' || this.status === 'defense') {
        if (e.key === '1') this.deploySiegeUnit('marine');
        else if (e.key === '2') this.deploySiegeUnit('shotgunner');
        else if (e.key === '3') this.deploySiegeUnit('moto');
        else if (e.key === '4') this.deploySiegeUnit('heavy');
      } else if (this.status === 'capital_td') {
        if (e.key === '1') this.selectTdBuild('barricade');
        else if (e.key === '2') this.selectTdBuild('gatling');
        else if (e.key === '3') this.selectTdBuild('cryo');
        else if (e.key === '4') this.selectTdBuild('mortar');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') this.keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') this.keys.right = false;
    };

    const onResize = () => this.resize();
    this.canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', onResize);
    this.inputCleanup = () => {
      this.canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
    };
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    const width = parent ? parent.clientWidth : window.innerWidth;
    const height = parent ? parent.clientHeight : window.innerHeight;
    if (width <= 0 || height <= 0) return;

    this.renderer.setSize(width, height, false);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  private clampX(x: number): number {
    const spreadMargin = Math.min(1.4, Math.sqrt(Math.max(0, this.squadCount - 1)) * 0.22);
    const limit = Math.max(1.5, ROAD_LIMIT_X - spreadMargin);
    return Math.max(-limit, Math.min(limit, x));
  }

  private clearActiveProjectiles(): void {
    for (const b of this.bullets) this.scene.remove(b.group);
    for (const sb of this.siegeBolts) this.scene.remove(sb.group);
    this.bullets = [];
    this.siegeBolts = [];
    this.bossController.clearHazards();
  }

  private resetCameraLens(): void {
    this.camera.rotation.z = 0;
    if (Math.abs(this.camera.fov - 40) > 0.05) {
      this.camera.fov = 40;
      this.camera.updateProjectionMatrix();
    }
  }

  private clearEntities(): void {
    this.sound.stopSpaceEngine();
    for (const b of this.bullets) this.scene.remove(b.group);
    for (const bar of this.barrels) this.scene.remove(bar.visual.group);
    for (const g of this.gates) this.scene.remove(g.visual.group);
    for (const e of this.enemies) this.scene.remove(e.rig.root);
    for (const tr of this.traps) this.scene.remove(tr.visual.group);
    this.bossController.stop();
    this.defenseIntroTimer = 0;
    for (const u of this.siegeUnits) {
      if (u.side === 'ally') unregisterRigSkinAccessories(u.rig.root);
      this.scene.remove(u.rig.root);
    }
    for (const sb of this.siegeBolts) this.scene.remove(sb.group);
    if (this.bastionVisual) {
      this.scene.remove(this.bastionVisual.group);
      this.bastionVisual = null;
    }
    if (this.defenseFortressVisual) {
      this.scene.remove(this.defenseFortressVisual.group);
      this.defenseFortressVisual = null;
    }
    if (this.outpostVisual) {
      this.scene.remove(this.outpostVisual);
      this.outpostVisual = null;
    }
    this.capitalTd.stop();
    this.spaceTravel.stop();
    this.planetLanding.stop();
    this.bossIntroTimer = 0;
    this.resetCameraLens();
    this.vfx.clear();

    this.bullets = [];
    this.barrels = [];
    this.gates = [];
    this.enemies = [];
    this.traps = [];
    this.siegeUnits = [];
    this.siegeBolts = [];
    this.siegeArrivalQueue = [];
    this.soldierInvuln.fill(0);
    this.cryoSlowTimer = 0;
  }

  private syncSquadWeapons(): void {
    for (const rig of this.soldierPool) {
      rig.setWeapon(this.weapon);
    }
  }

  private applyPlanetSelection(planetIdx: number): void {
    this.campaign.selectedPlanetIndex = planetIdx;
    const planet = CAMPAIGN_PLANETS[planetIdx];
    const nextRegionIdx = planet.regions.findIndex(
      (z, zIdx) =>
        isZoneUnlocked(planet, zIdx, this.campaign.conqueredCities) &&
        !isZoneConquered(z, this.campaign.conqueredCities)
    );
    this.campaign.selectedRegionIndex = nextRegionIdx >= 0 ? nextRegionIdx : 0;
    this.autoPickTerritoryAndCity();
    this.saveCampaign();
    this.env.applyBiome(planet.biome);
  }

  public selectTdBuild(kind: TdBuildKind): void {
    this.capitalTd.selectBuild(kind);
    if (this.activeTutorial === 'td_basics') {
      this.dismissTutorial('td_basics');
    }
  }

  public skipTdPrep(): void {
    if (this.activeTutorial === 'td_basics') {
      this.dismissTutorial('td_basics');
    }
    this.capitalTd.skipPrep();
  }

  private startCapitalTdForPreview(planetIdx: number): void {
    if (!this.assetsReady || !this.assets) return;
    const planet = CAMPAIGN_PLANETS[planetIdx] ?? CAMPAIGN_PLANETS[0];
    const zone = planet.regions[11];
    this.tdStartedZoneId = zone.id;
    this.defenseZoneId = zone.id;
    this.clearEntities();
    this.squadGroup.visible = false;
    this.env.applyBiome(planet.biome);
    this.env.setMode('td', false);
    this.camera.position.copy(TD_CAM_POS);
    this.camLookAt.copy(TD_CAM_LOOK);
    this.camera.lookAt(this.camLookAt);
    this.score = 0;
    this.lastOutcomeKind = 'city';
    const tdMeta =
      this.meta.startSquadLevel === 0 && this.meta.damageLevel === 0 && this.meta.fireRateLevel === 0
        ? computeAdminRecommendedMeta(planetIdx, 5, true)
        : this.meta;
    this.capitalTd.start(
      planet,
      zone.level,
      tdMeta,
      this.assets,
      this.previewTdEntrance,
      !this.qaCampaign
    );
    this.status = 'capital_td';
    this.emitHud();
  }

  public startSpaceTravel(targetPlanetIdx: number): void {
    if (!this.assetsReady) return;
    if (!this.isPlanetUnlocked(targetPlanetIdx)) return;
    if (!this.isPreviewMode() && !this.qaCampaign) {
      if (
        CAMPAIGN_PLANETS[targetPlanetIdx]?.id === 'nexo' &&
        isNexoDestroyed(this.campaign.conqueredCities, this.campaign.defendedZones)
      ) {
        this.showToast(t('toast_nexo_destroyed'));
        return;
      }
      if (Math.abs(targetPlanetIdx - this.campaign.selectedPlanetIndex) > 1) {
        return;
      }
    }
    const targetPlanet = CAMPAIGN_PLANETS[targetPlanetIdx];
    if (!targetPlanet) return;
    this.sound.unlock();
    this.clearEntities();
    this.score = 0;
    this.squadGroup.visible = false;
    this.pendingSpaceTargetIdx = targetPlanetIdx;
    this.score = 0;
    this.lastOutcomeKind = 'city';
    this.env.applyBiome(targetPlanet.biome);
    this.env.setMode('space', false);
    if (
      this.activeTutorial === 'galaxy_travel' ||
      this.activeTutorial === 'galaxy_passive' ||
      this.activeTutorial === 'galaxy_fast_travel'
    ) {
      this.dismissTutorial(this.activeTutorial);
    }
    this.camera.position.copy(SPACE_CAM_POS);
    this.camLookAt.copy(SPACE_CAM_LOOK);
    this.camera.lookAt(this.camLookAt);
    this.spaceTravel.start(targetPlanet);
    this.status = 'space_travel';
    this.sound.playUpgrade();
    this.emitHud();
  }

  public fastTravelToPlanet(targetPlanetIdx: number): void {
    if (!this.assetsReady) return;
    if (!this.isPlanetUnlocked(targetPlanetIdx)) return;
    if (targetPlanetIdx === this.campaign.selectedPlanetIndex) return;
    if (!CAMPAIGN_PLANETS[targetPlanetIdx]) return;
    if (
      !this.isPreviewMode() &&
      !this.qaCampaign &&
      CAMPAIGN_PLANETS[targetPlanetIdx].id === 'nexo' &&
      isNexoDestroyed(this.campaign.conqueredCities, this.campaign.defendedZones)
    ) {
      this.showToast(t('toast_nexo_destroyed'));
      return;
    }
    this.sound.unlock();
    if (
      this.activeTutorial === 'galaxy_travel' ||
      this.activeTutorial === 'galaxy_passive' ||
      this.activeTutorial === 'galaxy_fast_travel'
    ) {
      this.dismissTutorial(this.activeTutorial);
    }
    this.startPlanetLanding(targetPlanetIdx, 'travel', 0);
  }

  public selectRegion(regionIdx: number): void {
    if (this.status !== 'menu') return;
    const planet = this.getCurrentPlanet();
    if (regionIdx < 0 || regionIdx >= planet.regions.length) return;
    const isPreviewPlanet =
      this.previewPlanet !== null && this.campaign.selectedPlanetIndex === this.previewPlanetIdx;
    if (!isPreviewPlanet && !isZoneUnlocked(planet, regionIdx, this.campaign.conqueredCities)) return;
    if (this.activeTutorial === 'planet_regions') {
      this.dismissTutorial('planet_regions');
    }
    this.campaign.selectedRegionIndex = regionIdx;
    this.autoPickTerritoryAndCity();
    this.saveCampaign();
    this.emitHud();
  }

  public selectTerritory(territoryIdx: number): void {
    if (this.status !== 'menu') return;
    const zone = this.getCurrentRegion();
    if (territoryIdx < 0 || territoryIdx >= zone.territories.length) return;
    if (!isDistrictUnlocked(zone, territoryIdx, this.campaign.conqueredCities)) return;
    if (this.activeTutorial === 'district_unlocked') {
      this.dismissTutorial('district_unlocked');
    }
    this.campaign.selectedTerritoryIndex = territoryIdx;
    this.autoPickCityInTerritory();
    this.saveCampaign();
    this.emitHud();
  }

  private autoPickTerritoryAndCity(): void {
    const zone = this.getCurrentRegion();
    const nextTerrIdx = zone.territories.findIndex(
      (t, tIdx) =>
        isDistrictUnlocked(zone, tIdx, this.campaign.conqueredCities) &&
        !isTerritoryConquered(t, this.campaign.conqueredCities)
    );
    this.campaign.selectedTerritoryIndex = nextTerrIdx >= 0 ? nextTerrIdx : 0;
    this.autoPickCityInTerritory();
  }

  private autoPickCityInTerritory(): void {
    const territory = this.getCurrentTerritory();
    const nextCityIdx = territory.cities.findIndex(
      (c) => !this.campaign.conqueredCities.includes(c.id)
    );
    this.campaign.selectedCityIndex = nextCityIdx >= 0 ? nextCityIdx : 0;
  }

  public selectCity(cityIdx: number): void {
    if (this.status !== 'menu') return;
    if (
      !this.isCityUnlocked(
        this.campaign.selectedPlanetIndex,
        this.campaign.selectedRegionIndex,
        this.campaign.selectedTerritoryIndex,
        cityIdx
      )
    ) {
      return;
    }
    const city = this.getCurrentTerritory().cities[cityIdx];
    if (!city || this.campaign.conqueredCities.includes(city.id)) return;
    this.campaign.selectedCityIndex = cityIdx;
    this.saveCampaign();
    this.emitHud();
  }

  public buyUpgrade(key: UpgradeKey): boolean {
    const cost = getUpgradeCost(key, this.meta);
    if (this.meta.coins < cost) return false;
    this.sound.unlock();
    this.meta.coins -= cost;
    if (key === 'squad') this.meta.startSquadLevel += 1;
    else if (key === 'damage') this.meta.damageLevel += 1;
    else this.meta.fireRateLevel += 1;
    this.saveMeta();
    this.sound.playUpgrade();
    if (this.activeTutorial === 'postgame_upgrades') {
      this.dismissTutorial('postgame_upgrades');
    }
    this.emitHud();
    return true;
  }

  public refreshLocalization(): void {
    this.voice.stop();
    if (this.status === 'intro_comic') {
      const clip = getComicPanelVoice(this.introComicMode, this.introComicPlanetId, this.introComicStep);
      if (clip && !this.qaCampaign) {
        this.comicVoiceActive = this.voice.play(clip.id, () => {
          this.comicVoiceActive = false;
          this.comicVoicePostDelay = 0.55;
        });
      }
    } else if (this.activeTutorial) {
      this.lastSpokenTutorial = this.activeTutorial;
      if (!this.qaCampaign) {
        this.voice.play(getTutorialVoice(this.activeTutorial).id);
      }
    }
    this.emitHud();
  }

  public grantAdUpgrade(key: UpgradeKey): void {
    this.sound.unlock();
    if (key === 'squad') this.meta.startSquadLevel += 1;
    else if (key === 'damage') this.meta.damageLevel += 1;
    else this.meta.fireRateLevel += 1;
    this.saveMeta();
    this.sound.playUpgrade();
    const label = key === 'squad' ? t('upg_squad') : key === 'damage' ? t('upg_damage') : t('upg_fireRate');
    this.showToast(t('toast_free_upgrade', { label }));
    if (this.activeTutorial === 'postgame_upgrades') {
      this.dismissTutorial('postgame_upgrades');
    }
    this.emitHud();
  }

  public grantAdCoins(overrideAmount?: number): number {
    this.sound.unlock();
    const amount = overrideAmount && overrideAmount > 0 ? overrideAmount : getAdCoinsReward(this.meta);
    this.addCoins(amount);
    this.sound.playUpgrade();
    this.showToast(t('toast_free_coins', { amount: formatNum(amount) }));
    if (this.activeTutorial === 'postgame_upgrades') {
      this.dismissTutorial('postgame_upgrades');
    }
    this.emitHud();
    return amount;
  }

  public equipSkin(skinId: MarineSkinId): boolean {
    if (!this.meta.ownedSkins.includes(skinId)) return false;
    this.sound.unlock();
    this.meta.equippedSkin = skinId;
    applyMarineSkin(skinId);
    this.saveMeta();
    this.sound.playUpgrade();
    const def = MARINE_SKINS.find((s) => s.id === skinId);
    const skinKey =
      skinId === 'desert_commando'
        ? 'dune'
        : skinId === 'arctic_ghost'
          ? 'glacial'
          : skinId === 'crimson_ops'
            ? 'crimson'
            : skinId === 'cyber_ronin'
              ? 'quantum'
              : skinId === 'golden_commander'
                ? 'golden'
                : 'vanguard';
    this.showToast(t('toast_skin_equipped', { name: (def ? t(`skin_${skinKey}_name`) : skinId).toUpperCase() }));
    this.emitHud();
    return true;
  }

  public purchaseSkin(skinId: MarineSkinId): boolean {
    const def = MARINE_SKINS.find((s) => s.id === skinId);
    if (!def) return false;
    if (this.meta.ownedSkins.includes(skinId)) {
      return this.equipSkin(skinId);
    }
    this.sound.unlock();
    const skinKey =
      skinId === 'desert_commando'
        ? 'dune'
        : skinId === 'arctic_ghost'
          ? 'glacial'
          : skinId === 'crimson_ops'
            ? 'crimson'
            : skinId === 'cyber_ronin'
              ? 'quantum'
              : skinId === 'golden_commander'
                ? 'golden'
                : 'vanguard';
    const skinName = t(`skin_${skinKey}_name`);
    if (this.meta.coins < def.priceCoins) {
      const missing = def.priceCoins - this.meta.coins;
      this.showToast(t('toast_skin_missing', { amount: formatNum(missing), name: skinName }));
      this.emitHud();
      return false;
    }
    this.meta.coins -= def.priceCoins;
    this.meta.ownedSkins = [...this.meta.ownedSkins, skinId];
    this.meta.equippedSkin = skinId;
    applyMarineSkin(skinId);
    this.saveMeta();
    this.sound.playVictory();
    this.showToast(t('toast_skin_unlocked', { name: skinName.toUpperCase() }));
    this.emitHud();
    return true;
  }

  public purchaseCoinPack(packId: string): number {
    const pack = SHOP_COIN_PACKS.find((p) => p.id === packId);
    if (!pack) return 0;
    this.sound.unlock();
    this.addCoins(pack.coins);
    this.sound.playVictory();
    this.showToast(t('toast_coins_added', { amount: formatNum(pack.coins) }));
    this.emitHud();
    return pack.coins;
  }

  public startCity(allowConquered = false, forceCapitalGauntlet = false): void {
    if (!this.assetsReady) return;
    const planet = this.getCurrentPlanet();
    const zone = this.getCurrentRegion();
    const city = this.getCurrentCity();
    const canReplay = allowConquered || this.isPreviewMode() || this.qaCampaign;
    if (!canReplay && this.campaign.conqueredCities.includes(city.id)) {
      this.showToast(t('toast_zone_already_done'));
      this.emitHud();
      return;
    }
    this.lastCityAllowedConquered = allowConquered;
    this.sound.unlock();
    this.clearEntities();
    this.squadGroup.position.set(0, 0, PLAYER_Z);
    this.squadGroup.scale.setScalar(1);
    this.squadGroup.visible = true;
    this.camera.position.copy(RUNNER_CAM_POS);
    this.camLookAt.copy(RUNNER_CAM_LOOK);
    this.camera.lookAt(this.camLookAt);

    this.env.setMode('runner');
    this.env.applyBiome(planet.biome);
    this.levelDef = getZoneRunnerLevel(
      this.getGlobalCityNumber(),
      city,
      zone.level,
      planet.id
    );

    this.nextEventIndex = 0;
    this.distanceTraveled = 0;
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.runnerCoinKillCounter = 0;
    this.squadCount = getEffectiveStartSquad(this.meta);
    this.playerX = 0;
    this.targetX = 0;
    this.camBaseX = 0;
    this.weapon = 'rifle';
    this.bonusDamageMult = 1;
    this.fireTimer = 0;
    this.bastionHp = 0;
    this.bastionMaxHp = 0;
    this.vanguardHp = 0;
    this.vanguardMaxHp = 0;
    this.defenseZoneId = null;
    this.lastOutcomeKind = 'city';
    this.inCapitalGauntlet =
      this.isCapitalGauntletCity() &&
      (forceCapitalGauntlet || !this.campaign.defendedZones.includes(zone.id));
    this.capitalBossPhase = false;

    if (this.campaign.underAttackZoneId) {
      this.loseCapitalOfAttackedZone();
      if (!isZoneUnlocked(planet, this.campaign.selectedRegionIndex, this.campaign.conqueredCities)) {
        if (this.previewGalaxyFinale) {
      this.campaign.conqueredCities = CAMPAIGN_PLANETS.flatMap((p) =>
        p.regions.flatMap((r) => r.territories.flatMap((t) => t.cities.map((c) => c.id)))
      );
      this.campaign.defendedZones = CAMPAIGN_PLANETS.flatMap((p) => p.regions.map((r) => r.id));
      this.campaign.selectedPlanetIndex = 0;
      this.campaign.selectedRegionIndex = 0;
      this.campaign.selectedTerritoryIndex = 0;
      this.campaign.selectedCityIndex = 0;
      this.galaxyRevealNonce = 1;
    } else if (
      this.campaign.selectedPlanetIndex === 3 &&
      isNexoDestroyed(this.campaign.conqueredCities, this.campaign.defendedZones)
    ) {
      this.campaign.selectedPlanetIndex = 0;
      this.campaign.selectedRegionIndex = 0;
      this.campaign.selectedTerritoryIndex = 0;
      this.campaign.selectedCityIndex = 0;
    }
    this.ensureValidSelection();
        this.status = 'menu';
        this.toastText = t('toast_capital_lost');
        this.toastTimer = 2.4;
        this.emitHud();
        return;
      }
      this.toastText = t('toast_capital_abandoned');
      this.toastTimer = 2.4;
    } else {
      const localCity = localizeCityName(city.name).toUpperCase();
      this.toastText = city.isCitadel
        ? t('toast_citadel_intro', { city: localCity })
        : `⚔️ ${localCity}`;
      this.toastTimer = 2.0;
    }
    this.status = 'playing';

    this.syncSquadWeapons();
    this.syncSquadFormation(true);
    this.processLevelSpawns();
    if (
      this.activeTutorial === 'postgame_upgrades' ||
      this.activeTutorial === 'district_unlocked' ||
      this.activeTutorial === 'planet_regions' ||
      this.activeTutorial === 'zone_passive' ||
      this.activeTutorial === 'td_basics' ||
      this.activeTutorial === 'exit_to_map' ||
      this.activeTutorial === 'galaxy_passive' ||
      this.activeTutorial === 'galaxy_fast_travel'
    ) {
      this.dismissTutorial(this.activeTutorial);
    } else {
      const isFreshFirstRun =
        this.campaign.conqueredCities.length === 0 &&
        this.meta.startSquadLevel === 0 &&
        this.meta.damageLevel === 0 &&
        this.meta.fireRateLevel === 0;
      if (isFreshFirstRun && this.hasSeenTutorial('runner_controls')) {
        this.campaign.seenTutorials = (this.campaign.seenTutorials ?? []).filter(
          (s) => s !== 'runner_controls'
        );
        this.saveCampaign();
      }
      if (!this.hasSeenTutorial('runner_controls') || isFreshFirstRun) {
        this.triggerTutorial('runner_controls');
      }
    }
    this.resetTelemetry('city');
    this.emitHud();
  }

  private resetTelemetry(mode: 'city' | 'defense'): void {
    if (!this.isDevMode) return;
    this.telemetry = {
      active: true,
      mode,
      runStartMs: performance.now(),
      runnerEndMs: 0,
      bossStartMs: 0,
      barrelsBroken: 0,
      weaponsCollected: [],
      positiveGatesTaken: 0,
      negativeGatesTaken: 0,
      trapsHit: {},
      bossHitsTaken: 0,
      runnerEndSquad: 0,
      siegeDeployedOrder: [],
      siegeEnergySum: 0,
      siegeEnergySamples: 0,
      siegeEnergyCappedSec: 0,
      sampleTimer: 0,
      trace: []
    };
  }

  private recordTrapHit(kind: string): void {
    if (!this.isDevMode || !this.telemetry.active) return;
    this.telemetry.trapsHit[kind] = (this.telemetry.trapsHit[kind] ?? 0) + 1;
  }

  private flushTelemetry(outcome: 'victory' | 'gameover'): void {
    if (!this.isDevMode || !this.telemetry.active || this.qaCampaign) return;
    this.telemetry.active = false;
    const now = performance.now();
    const planet = this.getCurrentPlanet();
    const region = this.getCurrentRegion();
    const city = this.getCurrentCity();
    const payload = {
      timestamp: new Date().toISOString(),
      planet: planet.id,
      zone: region.index + 1,
      zoneLevel: region.level,
      city: city.name,
      isCitadel: city.isCitadel,
      mode: this.telemetry.mode,
      outcome,
      outcomeKind: this.lastOutcomeKind,
      upgrades: [
        this.meta.startSquadLevel,
        this.meta.damageLevel,
        this.meta.fireRateLevel
      ],
      coins: this.meta.coins,
      score: this.score,
      squadCount: this.squadCount,
      vanguardHp: Math.ceil(this.vanguardHp),
      vanguardMaxHp: this.vanguardMaxHp,
      bastionHp: Math.ceil(this.bastionHp),
      bastionMaxHp: this.bastionMaxHp,
      bossHp: this.bossController.getHudState().hp,
      bossMaxHp: this.bossController.getHudState().maxHp,
      barrelsBroken: this.telemetry.barrelsBroken,
      weaponsCollected: this.telemetry.weaponsCollected,
      positiveGatesTaken: this.telemetry.positiveGatesTaken,
      negativeGatesTaken: this.telemetry.negativeGatesTaken,
      trapsHit: this.telemetry.trapsHit,
      bossHitsTaken: this.telemetry.bossHitsTaken,
      runnerEndSquad: this.telemetry.runnerEndSquad,
      siegeDeployedOrder: this.telemetry.siegeDeployedOrder,
      avgSiegeEnergy:
        this.telemetry.siegeEnergySamples > 0
          ? Number((this.telemetry.siegeEnergySum / this.telemetry.siegeEnergySamples).toFixed(2))
          : 0,
      siegeEnergyCappedSec: Number(this.telemetry.siegeEnergyCappedSec.toFixed(2)),
      durationSec: Number(((now - this.telemetry.runStartMs) / 1000).toFixed(2)),
      runnerSec:
        this.telemetry.runnerEndMs > 0
          ? Number(((this.telemetry.runnerEndMs - this.telemetry.runStartMs) / 1000).toFixed(2))
          : undefined,
      trace: this.telemetry.trace
    };
    fetch('/__telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true
    }).catch(() => {});
  }

  private findZoneById(zoneId: string | null): { planetIdx: number; zoneIdx: number; zone: RegionDef } | null {
    if (!zoneId) return null;
    for (let pIdx = 0; pIdx < CAMPAIGN_PLANETS.length; pIdx++) {
      const regions = CAMPAIGN_PLANETS[pIdx].regions;
      for (let zIdx = 0; zIdx < regions.length; zIdx++) {
        if (regions[zIdx].id === zoneId) {
          return { planetIdx: pIdx, zoneIdx: zIdx, zone: regions[zIdx] };
        }
      }
    }
    return null;
  }

  private loseCapitalOfAttackedZone(): void {
    const found = this.findZoneById(this.campaign.underAttackZoneId);
    if (!found) {
      this.campaign.underAttackZoneId = null;
      this.saveCampaign();
      return;
    }
    const cap = getZoneCapitalCity(found.zone);
    this.campaign.conqueredCities = this.campaign.conqueredCities.filter((id) => id !== cap.id);
    this.campaign.underAttackZoneId = null;
    this.saveCampaign();
  }

  public startDefense(forceRoadDefense = false): void {
    if (!this.assetsReady) return;
    const found = this.findZoneById(this.campaign.underAttackZoneId);
    const targetZone = found ? found.zone : this.getCurrentRegion();
    const targetPlanetIdx = found ? found.planetIdx : this.campaign.selectedPlanetIndex;
    const targetZoneIdx = found ? found.zoneIdx : this.campaign.selectedRegionIndex;

    this.campaign.selectedPlanetIndex = targetPlanetIdx;
    this.campaign.selectedRegionIndex = targetZoneIdx;
    this.campaign.selectedTerritoryIndex = targetZone.territories.length - 1;
    this.campaign.selectedCityIndex = 2;
    this.saveCampaign();

    this.sound.unlock();
    this.clearEntities();
    this.score = 0;
    this.squadGroup.visible = false;

    const planet = CAMPAIGN_PLANETS[targetPlanetIdx];
    if (!forceRoadDefense && targetZone.level === 5 && this.assets) {
      this.tdStartedZoneId = targetZone.id;
      this.defenseZoneId = targetZone.id;
      this.env.applyBiome(planet.biome);
      this.env.setMode('td', false);
      this.camera.position.copy(TD_CAM_POS);
      this.camLookAt.copy(TD_CAM_LOOK);
      this.camera.lookAt(this.camLookAt);
      this.lastOutcomeKind = 'city';
      this.capitalTd.start(planet, targetZone.level, this.meta, this.assets, undefined, !this.qaCampaign);
      this.status = 'capital_td';
      if (this.qaCampaign) this.sound.playUpgrade();
      this.emitHud();
      return;
    }

    this.env.applyBiome(planet.biome);
    this.env.setMode('defense', false);

    this.camera.position.copy(DEFENSE_CAM_POS);
    this.camLookAt.copy(DEFENSE_CAM_LOOK);
    this.camera.lookAt(this.camLookAt);

    this.defenseFortressVisual = createDefenseFortressMesh(planet.id);
    this.defenseFortressVisual.group.position.set(0, 0, DEFENSE_WALL_Z);
    this.scene.add(this.defenseFortressVisual.group);

    this.defenseZoneId = targetZone.id;
    this.defenseEnemiesTotal = 16 + targetZone.level * 6 + targetPlanetIdx * 4;
    this.defenseSpawned = 2;
    this.defenseKilled = 0;

    this.bastionHp = 0;
    this.bastionMaxHp = 0;
    this.vanguardMaxHp =
      460 + targetZone.level * 85 + this.meta.startSquadLevel * 38 + targetPlanetIdx * 120;
    this.vanguardHp = this.vanguardMaxHp;
    this.energy = 4.5;
    this.siegeEnemyTimer = 1.6;
    this.siegeWaveCounter = 0;
    this.fortressTurretTimer = 1.4;
    this.lastOutcomeKind = 'city';
    this.squadCount = 2;

    // Starter defensive garrison guarding outside the Fortress gate + incoming highway raiders
    this.spawnSiegeAlly('marine', -1.6, 0.5);
    this.spawnSiegeAlly('marine', 1.6, 0.5);
    this.spawnSiegeEnemy('droid', -1.7, DEFENSE_SPAWN_Z);
    this.spawnSiegeEnemy(targetZone.level >= 3 ? 'mech' : 'droid', 1.7, DEFENSE_SPAWN_Z - 2.2);

    this.toastText = t('toast_enemy_attacks', { zone: tPlace(targetZone.name).toUpperCase() });
    this.toastTimer = 2.4;
    this.defenseIntroTimer = this.qaCampaign ? 0 : 2.3;
    if (this.defenseIntroTimer > 0) {
      this.camera.position.set(0, 4.6, -2.5);
      this.camLookAt.set(0, 1.4, DEFENSE_SPAWN_Z + 4);
      this.camera.lookAt(this.camLookAt);
    }
    this.status = 'defense';
    this.resetTelemetry('defense');
    this.sound.playWarTrumpet(false);
    this.emitHud();
  }

  private advanceToNextTarget(allowPlanetAdvance = false): void {
    const territory = this.getCurrentTerritory();
    const region = this.getCurrentRegion();
    const planet = this.getCurrentPlanet();
    if (this.campaign.selectedCityIndex + 1 < territory.cities.length) {
      this.campaign.selectedCityIndex += 1;
    } else {
      const nextTerrIdx = region.territories.findIndex(
        (t, tIdx) =>
          isDistrictUnlocked(region, tIdx, this.campaign.conqueredCities) &&
          !isTerritoryConquered(t, this.campaign.conqueredCities)
      );
      if (nextTerrIdx >= 0) {
        this.campaign.selectedTerritoryIndex = nextTerrIdx;
        this.autoPickCityInTerritory();
      } else {
        const nextRegIdx = planet.regions.findIndex(
          (z, zIdx) =>
            isZoneUnlocked(planet, zIdx, this.campaign.conqueredCities) &&
            !isZoneConquered(z, this.campaign.conqueredCities)
        );
        if (nextRegIdx >= 0) {
          this.campaign.selectedRegionIndex = nextRegIdx;
          this.autoPickTerritoryAndCity();
        } else if (
          allowPlanetAdvance &&
          this.campaign.selectedPlanetIndex + 1 < CAMPAIGN_PLANETS.length &&
          this.isPlanetUnlocked(this.campaign.selectedPlanetIndex + 1)
        ) {
          this.campaign.selectedPlanetIndex += 1;
          this.campaign.selectedRegionIndex = 0;
          this.campaign.selectedTerritoryIndex = 0;
          this.campaign.selectedCityIndex = 0;
        }
      }
    }
    this.saveCampaign();
  }

  public nextLevel(): void {
    this.advanceToNextTarget();
    if (this.campaign.conqueredCities.includes(this.getCurrentCity().id)) {
      this.returnToMap();
      return;
    }
    this.startCity();
  }

  public retryLevel(): void {
    if (this.lastOutcomeKind === 'space_loss' || this.lastOutcomeKind === 'space_win') {
      this.startSpaceTravel(this.pendingSpaceTargetIdx);
      return;
    }
    if (this.previewTd !== null) {
      const pIdx = Math.max(0, CAMPAIGN_PLANETS.findIndex((p) => p.id === this.previewTd));
      this.startCapitalTdForPreview(pIdx);
      return;
    }
    this.startCity(this.lastCityAllowedConquered, this.lastCityAllowedConquered && this.isCapitalGauntletCity());
  }

  public setAdminPaused(paused: boolean): void {
    this.adminPaused = paused;
  }

  public hasAdminBackup(): boolean {
    try {
      return Boolean(localStorage.getItem(STORAGE_ADMIN_BACKUP_KEY));
    } catch {
      return false;
    }
  }

  private syncPassiveTimers(now = Date.now()): boolean {
    let dirty = false;
    for (const p of CAMPAIGN_PLANETS) {
      const rate = getPlanetPassiveHourlyRate(
        p,
        this.campaign.conqueredCities,
        this.campaign.defendedZones
      );
      const lastAt = this.campaign.planetLastCollectAt[p.id];
      if (rate > 0 && (!lastAt || !Number.isFinite(lastAt) || lastAt <= 0 || lastAt > now + 60_000)) {
        this.campaign.planetLastCollectAt[p.id] = now;
        dirty = true;
      }
    }
    if (dirty) this.saveCampaign();
    return dirty;
  }

  private getPlanetPassiveState(
    planetIdx: number,
    now = Date.now()
  ): { hourlyRate: number; elapsedSec: number; pending: number } {
    const planet = CAMPAIGN_PLANETS[planetIdx];
    if (!planet) return { hourlyRate: 0, elapsedSec: 0, pending: 0 };
    const hourlyRate = getPlanetPassiveHourlyRate(
      planet,
      this.campaign.conqueredCities,
      this.campaign.defendedZones
    );
    if (hourlyRate <= 0) return { hourlyRate: 0, elapsedSec: 0, pending: 0 };
    const lastAt = this.campaign.planetLastCollectAt[planet.id] ?? now;
    const elapsedSec = Math.max(0, Math.min(PASSIVE_VAULT_MAX_SEC, (now - lastAt) / 1000));
    const pending = Math.floor((hourlyRate * elapsedSec) / PASSIVE_VAULT_MAX_SEC);
    return { hourlyRate, elapsedSec, pending };
  }

  public collectCurrentPlanetPassive(multiplier: 1 | 3): number {
    const planet = this.getCurrentPlanet();
    const state = this.getPlanetPassiveState(this.campaign.selectedPlanetIndex);
    if (state.pending <= 0) return 0;
    const total = state.pending * multiplier;
    this.campaign.planetLastCollectAt[planet.id] = Date.now();
    this.saveCampaign();
    this.sound.unlock();
    this.addCoins(total);
    this.sound.playUpgrade();
    this.showToast(
      multiplier === 3
        ? t('toast_tribute_x3', { amount: total })
        : `🏦 +${total} $ (${tPlace(planet.name).toUpperCase()})`
    );
    this.emitHud();
    return total;
  }

  public adminSimulatePassiveHour(): void {
    this.ensureAdminBackup();
    const past = Date.now() - PASSIVE_VAULT_MAX_SEC * 1000;
    let updated = false;
    for (const p of CAMPAIGN_PLANETS) {
      if (
        getPlanetPassiveHourlyRate(
          p,
          this.campaign.conqueredCities,
          this.campaign.defendedZones
        ) > 0
      ) {
        this.campaign.planetLastCollectAt[p.id] = past;
        updated = true;
      }
    }
    this.saveCampaign();
    if (updated && this.getPlanetPassiveState(this.campaign.selectedPlanetIndex).pending > 0) {
      this.passivePopupNonce += 1;
      this.showToast(t('toast_sim_hour'));
    } else if (!updated) {
      this.showToast(t('toast_need_zone'));
    }
    this.emitHud();
  }

  private ensureAdminBackup(): void {
    try {
      if (localStorage.getItem(STORAGE_ADMIN_BACKUP_KEY)) return;
      localStorage.setItem(
        STORAGE_ADMIN_BACKUP_KEY,
        JSON.stringify({
          meta: { ...this.meta },
          campaign: {
            ...this.campaign,
            conqueredCities: [...this.campaign.conqueredCities],
            defendedZones: [...this.campaign.defendedZones],
            planetLastCollectAt: { ...this.campaign.planetLastCollectAt },
            visitedPlanets: [...(this.campaign.visitedPlanets ?? [])],
            seenBossIntros: [...(this.campaign.seenBossIntros ?? [])],
            seenTutorials: [...(this.campaign.seenTutorials ?? [])],
            seenSectorComics: [...(this.campaign.seenSectorComics ?? [])]
          }
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  public adminRestoreBackup(): boolean {
    try {
      const raw = localStorage.getItem(STORAGE_ADMIN_BACKUP_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as { meta?: MetaUpgrades; campaign?: CampaignSave };
      if (parsed.meta) {
        const ownedSkins = sanitizeOwnedSkins(parsed.meta.ownedSkins);
        this.meta = {
          coins: Math.floor(sanitizeNonNegFinite(parsed.meta.coins)),
          startSquadLevel: Math.floor(sanitizeNonNegFinite(parsed.meta.startSquadLevel, MAX_UPGRADE_LEVEL)),
          damageLevel: Math.floor(sanitizeNonNegFinite(parsed.meta.damageLevel, MAX_UPGRADE_LEVEL)),
          fireRateLevel: Math.floor(sanitizeNonNegFinite(parsed.meta.fireRateLevel, MAX_UPGRADE_LEVEL)),
          ownedSkins,
          equippedSkin: sanitizeEquippedSkin(parsed.meta.equippedSkin, ownedSkins)
        };
        applyMarineSkin(this.meta.equippedSkin);
      }
      if (parsed.campaign) {
        this.campaign = {
          conqueredCities: Array.isArray(parsed.campaign.conqueredCities)
            ? parsed.campaign.conqueredCities.filter((x): x is string => typeof x === 'string')
            : [],
          defendedZones: Array.isArray(parsed.campaign.defendedZones)
            ? parsed.campaign.defendedZones.filter((x): x is string => typeof x === 'string')
            : [],
          underAttackZoneId:
            typeof parsed.campaign.underAttackZoneId === 'string'
              ? parsed.campaign.underAttackZoneId
              : null,
          selectedPlanetIndex: sanitizeIndex(parsed.campaign.selectedPlanetIndex, CAMPAIGN_PLANETS.length - 1),
          selectedRegionIndex: sanitizeIndex(parsed.campaign.selectedRegionIndex, 11),
          selectedTerritoryIndex: sanitizeIndex(parsed.campaign.selectedTerritoryIndex, 5),
          selectedCityIndex: sanitizeIndex(parsed.campaign.selectedCityIndex, 2),
          planetLastCollectAt: sanitizePassiveTimestamps(parsed.campaign.planetLastCollectAt),
          seenIntroComic: Boolean(parsed.campaign.seenIntroComic),
          seenIntroLanding: Boolean(parsed.campaign.seenIntroLanding),
          visitedPlanets: Array.isArray(parsed.campaign.visitedPlanets)
            ? parsed.campaign.visitedPlanets.filter((x): x is PlanetId => typeof x === 'string')
            : [],
          seenBossIntros: Array.isArray(parsed.campaign.seenBossIntros)
            ? parsed.campaign.seenBossIntros.filter((x): x is BossArchetype => typeof x === 'string')
            : [],
          seenTutorials: Array.isArray(parsed.campaign.seenTutorials)
            ? parsed.campaign.seenTutorials.filter((x): x is TutorialStep =>
                ALL_TUTORIAL_STEPS.includes(x as TutorialStep)
              )
            : [],
          seenSectorComics: Array.isArray(parsed.campaign.seenSectorComics)
            ? parsed.campaign.seenSectorComics.filter((x): x is PlanetId => typeof x === 'string')
            : []
        };
      }
      this.activeTutorial = null;
      localStorage.removeItem(STORAGE_ADMIN_BACKUP_KEY);
      if (this.previewGalaxyFinale) {
      this.campaign.conqueredCities = CAMPAIGN_PLANETS.flatMap((p) =>
        p.regions.flatMap((r) => r.territories.flatMap((t) => t.cities.map((c) => c.id)))
      );
      this.campaign.defendedZones = CAMPAIGN_PLANETS.flatMap((p) => p.regions.map((r) => r.id));
      this.campaign.selectedPlanetIndex = 0;
      this.campaign.selectedRegionIndex = 0;
      this.campaign.selectedTerritoryIndex = 0;
      this.campaign.selectedCityIndex = 0;
      this.galaxyRevealNonce = 1;
    } else if (
      this.campaign.selectedPlanetIndex === 3 &&
      isNexoDestroyed(this.campaign.conqueredCities, this.campaign.defendedZones)
    ) {
      this.campaign.selectedPlanetIndex = 0;
      this.campaign.selectedRegionIndex = 0;
      this.campaign.selectedTerritoryIndex = 0;
      this.campaign.selectedCityIndex = 0;
    }
    this.ensureValidSelection();
      this.saveMeta();
      this.saveCampaign();
      this.adminPaused = false;
      this.clearEntities();
      this.env.setMode('runner');
      this.status = 'menu';
      this.env.applyBiome(this.getCurrentPlanet().biome);
      this.showToast(t('toast_restored'));
      this.sound.playUpgrade();
      this.emitHud();
      return true;
    } catch {
      return false;
    }
  }

  public adminGrantCoins(amount = 10000): void {
    this.ensureAdminBackup();
    this.sound.unlock();
    this.addCoins(amount);
    this.sound.playUpgrade();
    this.showToast(`🛠️ +${amount} $ (Admin)`);
    this.emitHud();
  }

  public adminUnlockAllMaps(): void {
    this.ensureAdminBackup();
    this.sound.unlock();
    const allCities = new Set(this.campaign.conqueredCities);
    const allZones = new Set(this.campaign.defendedZones);
    for (const p of CAMPAIGN_PLANETS) {
      for (const z of p.regions) {
        allZones.add(z.id);
        for (const t of z.territories) {
          for (const c of t.cities) {
            allCities.add(c.id);
          }
        }
      }
    }
    this.campaign.conqueredCities = Array.from(allCities);
    this.campaign.defendedZones = Array.from(allZones);
    this.campaign.seenIntroComic = true;
    this.campaign.seenSectorComics = CAMPAIGN_PLANETS.map((p) => p.id);
    this.campaign.unlockedComics = STORY_COMIC_CHAPTERS.map((c) => c.id);
    this.campaign.underAttackZoneId = null;
    this.syncPassiveTimers();
    this.saveCampaign();
    this.adminPaused = false;
    if (this.status !== 'menu') {
      this.clearEntities();
      this.env.setMode('runner');
      this.status = 'menu';
    }
    this.env.applyBiome(this.getCurrentPlanet().biome);
    this.sound.playUpgrade();
    this.showToast(t('toast_unlocked_all'));
    this.emitHud();
  }

  private unlockPrerequisitesForTarget(
    planetIdx: number,
    regionIdx: number,
    territoryIdx: number,
    cityIdx: number
  ): void {
    const cities = new Set(this.campaign.conqueredCities);
    const zones = new Set(this.campaign.defendedZones);

    for (let p = 0; p < planetIdx; p++) {
      for (const z of CAMPAIGN_PLANETS[p].regions) {
        zones.add(z.id);
        for (const t of z.territories) {
          for (const c of t.cities) {
            cities.add(c.id);
          }
        }
      }
    }

    const planet = CAMPAIGN_PLANETS[planetIdx];
    const targetZone = planet.regions[regionIdx];
    for (let zIdx = 0; zIdx < planet.regions.length; zIdx++) {
      const z = planet.regions[zIdx];
      if (zIdx < regionIdx || (targetZone.level === 5 && z.level < 5)) {
        zones.add(z.id);
        for (const t of z.territories) {
          for (const c of t.cities) {
            cities.add(c.id);
          }
        }
      }
    }

    for (let tIdx = 0; tIdx < territoryIdx && tIdx < targetZone.territories.length; tIdx++) {
      for (const c of targetZone.territories[tIdx].cities) {
        cities.add(c.id);
      }
    }

    const targetTerritory = targetZone.territories[territoryIdx];
    if (targetTerritory) {
      for (let cIdx = 0; cIdx < cityIdx && cIdx < targetTerritory.cities.length; cIdx++) {
        cities.add(targetTerritory.cities[cIdx].id);
      }
    }

    this.campaign.conqueredCities = Array.from(cities);
    this.campaign.defendedZones = Array.from(zones);
  }

  public adminLaunch(req: AdminLaunchRequest): void {
    this.adminPaused = false;
    if (!this.assetsReady || !this.assets) return;
    if (!this.qaCampaign && this.isPreviewMode()) {
      this.clearPreviewMode();
    }
    this.ensureAdminBackup();
    applyMarineSkin(this.meta.equippedSkin);
    this.sound.unlock();

    const pIdx = Math.max(0, Math.min(CAMPAIGN_PLANETS.length - 1, req.planetIndex));
    const planet = CAMPAIGN_PLANETS[pIdx];
    const isCapitalMode =
      (req.mode === 'capital_gauntlet' && planet.id !== 'nexo') || req.mode === 'planet_boss';
    const rIdx = isCapitalMode ? 11 : Math.max(0, Math.min(planet.regions.length - 1, req.regionIndex));
    const zone = planet.regions[rIdx];
    const tIdx = isCapitalMode
      ? zone.territories.length - 1
      : Math.max(0, Math.min(zone.territories.length - 1, req.territoryIndex));
    const territory = zone.territories[tIdx];
    const cIdx = isCapitalMode ? 2 : Math.max(0, Math.min(territory.cities.length - 1, req.cityIndex));
    const city = territory.cities[cIdx];

    this.unlockPrerequisitesForTarget(pIdx, rIdx, tIdx, cIdx);
    this.campaign.selectedPlanetIndex = pIdx;
    this.campaign.selectedRegionIndex = rIdx;
    this.campaign.selectedTerritoryIndex = tIdx;
    this.campaign.selectedCityIndex = cIdx;
    this.campaign.underAttackZoneId = null;
    this.saveCampaign();

    if (req.autoLevel) {
      const rec = computeAdminRecommendedMeta(pIdx, zone.level, city.isCitadel);
      this.meta = {
        ...rec,
        ownedSkins: this.meta.ownedSkins,
        equippedSkin: this.meta.equippedSkin
      };
      this.saveMeta();
    }

    const tier = pIdx * 6 + Math.max(0, zone.level - 1) * 1.4 + (city.isCitadel ? 0.8 : 0);
    const adminWeapon: WeaponKind =
      tier < 3 ? 'shotgun' : tier < 8 ? 'moto' : tier < 15 ? 'minigun' : 'laser';

    if (req.mode === 'runner') {
      const isCap = isPlanetCapitalCity(zone, tIdx, city) && planet.id !== 'nexo';
      this.startCity(true, isCap);
      return;
    }

    if (req.mode === 'boss') {
      this.startCity(true);
      this.squadCount = Math.min(36, 12 + Math.round(tier * 1.15));
      this.weapon = adminWeapon;
      this.syncSquadWeapons();
      this.syncSquadFormation(true);
      this.startBossDuel(
        req.bossArchetype && req.bossArchetype !== 'auto' ? req.bossArchetype : undefined
      );
      this.toastText = `🛠️ JEFE: ${planet.name.toUpperCase()} (NV.${zone.level})`;
      this.toastTimer = 2.1;
      this.emitHud();
      return;
    }

    if (req.mode === 'siege') {
      const isCap = isPlanetCapitalCity(zone, tIdx, city) && planet.id !== 'nexo';
      this.startCity(true, isCap);
      this.squadCount = Math.min(40, 14 + Math.round(tier * 1.25));
      this.weapon = adminWeapon;
      this.status = 'transition';
      this.beginSiegeArrivalTransition();
      this.toastText = `🛠️ ASEDIO: ${city.name.toUpperCase()} (${planet.name.toUpperCase()})`;
      this.toastTimer = 2.1;
      this.emitHud();
      return;
    }

    if (req.mode === 'defense') {
      this.startDefense(true);
      return;
    }

    if (req.mode === 'capital_td') {
      this.tdStartedZoneId = zone.id;
      this.defenseZoneId = zone.id;
      this.clearEntities();
      this.squadGroup.visible = false;
      this.env.applyBiome(planet.biome);
      this.env.setMode('td', false);
      this.camera.position.copy(TD_CAM_POS);
      this.camLookAt.copy(TD_CAM_LOOK);
      this.camera.lookAt(this.camLookAt);
      this.score = 0;
      this.lastOutcomeKind = 'city';
      const entIdx = Math.max(0, Math.min(3, req.tdEntranceIndex));
      this.capitalTd.start(planet, zone.level, this.meta, this.assets, entIdx, !this.qaCampaign);
      this.status = 'capital_td';
      if (this.qaCampaign) this.sound.playUpgrade();
      this.emitHud();
      return;
    }

    if (req.mode === 'space_travel') {
      this.startSpaceTravel(pIdx);
      return;
    }

    if (req.mode === 'intro_comic') {
      this.startIntroComic('admin');
      return;
    }

    if (req.mode === 'finale_comic') {
      this.startFinaleComic('admin');
      return;
    }

    if (req.mode === 'sector_comic') {
      this.startSectorComic(CAMPAIGN_PLANETS[pIdx].id, 'admin');
      return;
    }

    if (req.mode === 'capital_gauntlet') {
      if (planet.id === 'nexo') {
        this.showToast('ℹ️ Nexo Zero usa su propio final como mundo de los robots');
        return;
      }
      this.campaign.selectedRegionIndex = 11;
      this.campaign.selectedTerritoryIndex = CAMPAIGN_PLANETS[pIdx].regions[11].territories.length - 1;
      this.campaign.selectedCityIndex = 2;
      this.startCity(true, true);
      this.toastText = `👑 CAPITAL COMPLETA: ${planet.name.toUpperCase()}`;
      this.toastTimer = 2.4;
      this.emitHud();
      return;
    }

    if (req.mode === 'planet_boss') {
      this.campaign.selectedRegionIndex = 11;
      this.campaign.selectedTerritoryIndex = CAMPAIGN_PLANETS[pIdx].regions[11].territories.length - 1;
      this.campaign.selectedCityIndex = 2;
      this.inCapitalGauntlet = true;
      this.squadCount = Math.max(10, Math.round(getEffectiveStartSquad(this.meta) * 1.35));
      this.startPlanetFinalBoss();
      return;
    }

    if (req.mode === 'capital_alert_comic' || req.mode === 'capital_victory_comic') {
      const capPlanet: Exclude<PlanetId, 'nexo'> =
        planet.id === 'nexo' ? 'valkar' : planet.id;
      this.startCapitalComic(
        capPlanet,
        req.mode === 'capital_alert_comic' ? 'capital_alert' : 'capital_victory',
        'admin'
      );
      if (planet.id === 'nexo') {
        this.showToast('ℹ️ Nexo Zero no usa este cómic — mostrando Valkar-IV');
      }
      return;
    }

    if (
      req.mode === 'landing_wilderness' ||
      req.mode === 'landing_camp' ||
      req.mode === 'landing_capital'
    ) {
      const stage: LandingStage =
        req.mode === 'landing_capital'
          ? 'capital'
          : req.mode === 'landing_camp'
            ? 'camp'
            : 'wilderness';
      this.startPlanetLanding(pIdx, 'admin', 0, stage);
    }
  }

  public startPlanetLanding(
    planetIdx: number,
    origin: 'boot' | 'travel' | 'admin',
    bonusCoins = 0,
    forcedStage?: LandingStage
  ): void {
    const safeIdx = Math.max(0, Math.min(CAMPAIGN_PLANETS.length - 1, planetIdx));
    const planet = CAMPAIGN_PLANETS[safeIdx];
    const stage =
      forcedStage ??
      getPlanetLandingStage(
        planet,
        this.campaign.conqueredCities,
        this.campaign.defendedZones,
        this.campaign.visitedPlanets ?? []
      );

    this.clearEntities();
    this.squadGroup.visible = false;
    this.campaign.selectedPlanetIndex = safeIdx;
    this.activeLandingStage = stage;
    this.activeLandingPhase = 'approach';
    this.cinematicVeilPlanetId = planet.id;
    this.cinematicVeilOpacity = 0;
    this.pendingLandingAutoLaunchRunner = stage === 'wilderness';
    this.pendingLandingOrigin = origin;
    this.pendingLandingBonusCoins = bonusCoins;
    this.toastText = null;
    this.toastTimer = 0;

    if (origin !== 'admin') {
      const visited = this.campaign.visitedPlanets ?? [];
      if (!visited.includes(planet.id)) {
        this.campaign.visitedPlanets = [...visited, planet.id];
        this.saveCampaign();
      }
    }

    this.env.applyBiome(planet.biome);
    this.env.setMode('space', false);
    if (
      this.activeTutorial === 'galaxy_travel' ||
      this.activeTutorial === 'galaxy_passive' ||
      this.activeTutorial === 'galaxy_fast_travel'
    ) {
      this.dismissTutorial(this.activeTutorial);
    }
    this.planetLanding.start(planet, stage, this.assets, getEffectiveStartSquad(this.meta));
    this.status = 'landing';
    this.emitHud();
  }

  private enterComicPanel(step: number): void {
    const count = Math.max(1, this.introComicPanelCount);
    const clamped = Math.max(0, Math.min(count - 1, step));
    this.introComicStep = clamped;
    this.introComicPanelTimer = 0;
    this.comicVoicePostDelay = 0;
    this.comicVoiceActive = false;
    if (this.introComicMode === 'sector' || this.introComicMode === 'capital_alert') {
      if (clamped === 1) this.sound.playOrbitalApproach();
      else if (clamped === 2) {
        if (this.introComicMode === 'capital_alert') this.sound.playWarTrumpet(true);
        else this.sound.playUpgrade();
      } else if (clamped === 3) this.sound.playWarTrumpet(false);
    } else if (this.introComicMode === 'capital_victory') {
      if (clamped === 1) this.sound.playVictory();
      else if (clamped === 3) this.sound.playWarTrumpet(false);
      else if (clamped === 5) this.sound.playWarTrumpet(true);
    } else if (this.introComicMode === 'intro') {
      if (clamped === 1) this.sound.playOrbitalApproach();
      else if (clamped === 3) this.sound.playExplosion(true);
      else if (clamped === 5) this.sound.playBossIntroStinger(false);
      else if (clamped === 6) this.sound.playWarTrumpet(false);
      else if (clamped === 7) this.sound.playWarTrumpet(true);
    } else if (this.introComicMode === 'finale') {
      if (clamped === 1) this.sound.playExplosion(true);
      else if (clamped === 3) this.sound.playUpgrade();
      else if (clamped === 7) this.sound.playVictory();
    }

    const clip = getComicPanelVoice(this.introComicMode, this.introComicPlanetId, clamped);
    if (clip && !this.qaCampaign) {
      const started = this.voice.play(clip.id, () => {
        this.comicVoiceActive = false;
        this.comicVoicePostDelay = 0.55;
      });
      this.comicVoiceActive = started;
    }
  }

  private unlockStoryComic(id: StoryComicId): void {
    const cur = this.campaign.unlockedComics ?? [];
    if (!cur.includes(id)) {
      this.campaign.unlockedComics = [...cur, id];
      this.saveCampaign();
    }
  }

  private getUnlockedStoryComics(): StoryComicId[] {
    const set = new Set<StoryComicId>(this.campaign.unlockedComics ?? []);
    if (this.campaign.seenIntroComic || this.campaign.conqueredCities.length > 0) {
      set.add('intro');
    }
    for (const p of CAMPAIGN_PLANETS) {
      const sectorId = `sector_${p.id}` as StoryComicId;
      if (
        (this.campaign.seenSectorComics ?? []).includes(p.id) ||
        isZoneConquered(p.regions[0], this.campaign.conqueredCities)
      ) {
        set.add(sectorId);
      }
      const planetDone = isPlanetConquered(p, this.campaign.conqueredCities, this.campaign.defendedZones);
      if (planetDone) {
        if (p.id === 'nexo') {
          set.add('finale');
        } else {
          set.add(`alert_${p.id}` as StoryComicId);
          set.add(`lib_${p.id}` as StoryComicId);
        }
      }
    }
    return STORY_COMIC_CHAPTERS.filter((c) => set.has(c.id)).map((c) => c.id);
  }

  public replayStoryComic(comicId: StoryComicId): void {
    const ch = STORY_COMIC_CHAPTERS.find((c) => c.id === comicId);
    if (!ch || !this.getUnlockedStoryComics().includes(comicId)) return;
    this.sound.unlock();
    this.voice.unlock();
    if (ch.mode === 'intro') {
      this.startIntroComic('library');
    } else if (ch.mode === 'sector') {
      this.startSectorComic(ch.planetId, 'library');
    } else if (ch.mode === 'finale') {
      this.startFinaleComic('library');
    } else if (ch.planetId !== 'nexo') {
      this.startCapitalComic(ch.planetId, ch.mode, 'library');
    }
  }

  public startIntroComic(origin: 'boot' | 'admin' | 'library'): void {
    if (origin === 'boot') this.unlockStoryComic('intro');
    this.clearEntities();
    this.squadGroup.visible = false;
    this.status = 'intro_comic';
    this.introComicMode = 'intro';
    this.introComicPanelCount = 8;
    this.introComicOrigin = origin;
    this.toastText = null;
    this.toastTimer = 0;
    this.cinematicVeilOpacity = 0;
    this.enterComicPanel(0);
    this.emitHud();
  }

  public startFinaleComic(origin: 'finale' | 'admin' | 'library'): void {
    if (origin === 'finale') this.unlockStoryComic('finale');
    this.clearEntities();
    this.squadGroup.visible = false;
    this.status = 'intro_comic';
    this.introComicMode = 'finale';
    this.introComicPlanetId = 'nexo';
    this.introComicPanelCount = 8;
    this.introComicOrigin = origin;
    this.toastText = null;
    this.toastTimer = 0;
    this.cinematicVeilOpacity = 0;
    this.sound.playWarTrumpet(true);
    this.enterComicPanel(0);
    this.emitHud();
  }

  private startSectorComic(planetId: PlanetId, origin: 'sector' | 'admin' | 'library'): void {
    if (origin === 'sector') this.unlockStoryComic(`sector_${planetId}` as StoryComicId);
    this.clearEntities();
    this.squadGroup.visible = false;
    this.status = 'intro_comic';
    this.introComicMode = 'sector';
    this.introComicPlanetId = planetId;
    this.introComicPanelCount = 4;
    this.introComicOrigin = origin;
    this.toastText = null;
    this.toastTimer = 0;
    this.cinematicVeilOpacity = 0;
    this.enterComicPanel(0);
    this.emitHud();
  }

  private isCapitalGauntletCity(): boolean {
    return isPlanetCapitalCity(
      this.getCurrentRegion(),
      this.campaign.selectedTerritoryIndex,
      this.getCurrentCity()
    );
  }

  private launchCapitalPreview(
    planetId: Exclude<PlanetId, 'nexo'>,
    stage: 'breach' | 'boss' | 'death' | 'alert' | 'victory'
  ): void {
    const pIdx = Math.max(0, CAMPAIGN_PLANETS.findIndex((p) => p.id === planetId));
    const planet = CAMPAIGN_PLANETS[pIdx];
    this.campaign.selectedPlanetIndex = pIdx;
    this.campaign.selectedRegionIndex = 11;
    this.campaign.selectedTerritoryIndex = planet.regions[11].territories.length - 1;
    this.campaign.selectedCityIndex = 2;
    const rec = computeAdminRecommendedMeta(pIdx, 5, true);
    this.meta = {
      ...rec,
      ownedSkins: this.meta.ownedSkins,
      equippedSkin: this.meta.equippedSkin
    };
    this.env.applyBiome(planet.biome);
    this.inCapitalGauntlet = true;
    this.capitalBossPhase = false;

    if (stage === 'alert') {
      this.startCapitalComic(planetId, 'capital_alert', 'capital_alert');
      return;
    }
    if (stage === 'victory') {
      this.startCapitalComic(planetId, 'capital_victory', 'capital_victory');
      return;
    }
    if (stage === 'boss') {
      this.startPlanetFinalBoss();
      return;
    }
    if (stage === 'death') {
      this.startPlanetFinalBoss();
      this.bossIntroTimer = 0;
      this.handlePlanetBossDefeated();
      return;
    }
    this.startCity();
    this.squadCount = 18;
    this.status = 'transition';
    this.beginSiegeArrivalTransition();
    this.siegeArrivalQueue = [];
    this.status = 'siege';
    this.beginCapitalBreachTransition();
  }

  private startCapitalComic(
    planetId: Exclude<PlanetId, 'nexo'>,
    mode: 'capital_alert' | 'capital_victory',
    origin: 'admin' | 'library' | 'capital_alert' | 'capital_victory'
  ): void {
    if (origin === 'capital_alert') this.unlockStoryComic(`alert_${planetId}` as StoryComicId);
    else if (origin === 'capital_victory') this.unlockStoryComic(`lib_${planetId}` as StoryComicId);
    this.clearEntities();
    this.squadGroup.visible = false;
    this.status = 'intro_comic';
    this.introComicMode = mode;
    this.introComicPlanetId = planetId;
    this.introComicPanelCount = mode === 'capital_alert' ? 4 : 6;
    this.introComicOrigin = origin;
    this.toastText = null;
    this.toastTimer = 0;
    this.enterComicPanel(0);
    this.emitHud();
  }

  private startCapitalTdForGauntlet(): void {
    if (!this.assets) return;
    this.qaMatchGameSec = 0;
    const planet = this.getCurrentPlanet();
    const zone = this.getCurrentRegion();
    this.clearEntities();
    this.squadGroup.visible = false;
    this.tdStartedZoneId = zone.id;
    this.defenseZoneId = zone.id;
    this.env.applyBiome(planet.biome);
    this.env.setMode('td', false);
    this.camera.position.copy(TD_CAM_POS);
    this.camLookAt.copy(TD_CAM_LOOK);
    this.camera.lookAt(this.camLookAt);
    this.lastOutcomeKind = 'city';
    this.resetTelemetry('defense');
    this.capitalTd.start(planet, zone.level, this.meta, this.assets, undefined, !this.qaCampaign);
    this.status = 'capital_td';
    this.cinematicVeilOpacity = this.qaCampaign ? 0 : 1.0;
    this.cinematicVeilPlanetId = planet.id;
    this.emitHud();
  }

  private beginCapitalBreachTransition(): void {
    this.sound.playGateBreach();
    this.sound.playWarTrumpet(true);
    this.shakeTime = 0.45;
    this.vfx.spawnBurst(0, 2.4, BASTION_Z + 1.0, 0xfacc15, 34);
    this.vfx.spawnBurst(-1.8, 1.8, BASTION_Z + 1.2, 0xf97316, 22);
    this.vfx.spawnBurst(1.8, 1.8, BASTION_Z + 1.2, 0xf97316, 22);
    this.vfx.spawnImpactRing(0, 2.1, BASTION_Z + 1.4, 0xfacc15, 6.2);

    const aliveAllies = this.siegeUnits.filter((u) => u.side === 'ally').length;
    this.squadCount = Math.max(
      this.squadCount,
      aliveAllies,
      Math.max(10, Math.round(getEffectiveStartSquad(this.meta) * 1.45))
    );

    // Clear enemy siege units and bolts so charging marines rush cleanly through the shattered doors
    for (let i = this.siegeUnits.length - 1; i >= 0; i--) {
      if (this.siegeUnits[i].side === 'enemy') {
        this.scene.remove(this.siegeUnits[i].rig.root);
        this.siegeUnits.splice(i, 1);
      } else {
        const ally = this.siegeUnits[i];
        ally.rig.setMode(ally.kind === 'moto' ? 'mount' : 'run');
        ally.rig.root.rotation.y = 0;
      }
    }
    for (const sb of this.siegeBolts) this.scene.remove(sb.group);
    this.siegeBolts = [];
    this.siegeArrivalQueue = [];

    const alliesNow = this.siegeUnits.filter((u) => u.side === 'ally').length;
    for (let i = alliesNow; i < 7; i++) {
      const lx = ((i % 4) - 1.5) * 0.95;
      const lz = 3.2 + Math.floor(i / 4) * 1.5;
      this.spawnSiegeAlly('marine', lx, lz);
    }

    this.transitionStage = 'capital_breach';
    this.transitionTimer = 0;
    this.breachBurstStep = 0;
    this.status = 'transition';
    this.toastText = t('toast_gate_broken');
    this.toastTimer = 2.6;
    this.emitHud();
  }

  private startPlanetFinalBoss(): void {
    if (!this.assets) return;
    this.qaMatchGameSec = 0;
    const planet = this.getCurrentPlanet();
    const zone = this.getCurrentRegion();
    const city = this.getCurrentCity();
    const globalCity = this.getGlobalCityNumber();
    const pIdx = this.campaign.selectedPlanetIndex;
    const cfg = getPlanetFinalBossConfig(planet.id);

    this.clearEntities();
    this.env.applyBiome(planet.biome);
    this.env.setMode('siege', true);
    this.camera.position.copy(BOSS_CAM_POS);
    this.camLookAt.copy(BOSS_CAM_LOOK);
    this.camera.lookAt(this.camLookAt);
    this.squadCount = Math.max(10, this.squadCount, Math.round(getEffectiveStartSquad(this.meta) * 1.35));
    this.playerX = 0;
    this.targetX = 0;
    this.camBaseX = 0;
    const minWeapon: WeaponKind = pIdx >= 1 ? 'minigun' : 'shotgun';
    if (WEAPON_CONFIGS[this.weapon].tier < WEAPON_CONFIGS[minWeapon].tier) {
      this.weapon = minWeapon;
    }
    this.squadGroup.visible = true;
    this.squadGroup.position.set(0, 0, PLAYER_Z);
    this.squadGroup.scale.setScalar(1);
    this.syncSquadWeapons();
    this.syncSquadFormation(true);

    this.bossController.start(
      planet.id,
      cfg.archetype,
      zone.level,
      globalCity,
      pIdx,
      city.name,
      this.assets,
      true
    );
    this.bossIntroName = cfg.name;
    this.bossIntroSubtitle = cfg.subtitle;
    this.bossIntroPlanetId = planet.id;
    this.bossIntroIsPlanetFinal = true;
    this.bossIntroDuration = 4.0;
    this.bossIntroTimer = this.qaCampaign ? 0 : 4.0;
    this.capitalBossPhase = true;
    this.status = 'boss';
    this.showToast(`👑 ¡${cfg.name}!`);
    this.sound.playWarTrumpet(true);
    this.sound.playBossIntroStinger(true);
    this.emitHud();
  }

  private handlePlanetBossDefeated(): void {
    const zone = this.getCurrentRegion();
    this.capitalBossPhase = false;
    this.clearActiveProjectiles();
    this.score += 1200 + zone.level * 300;
    this.addCoins(120 + this.campaign.selectedPlanetIndex * 55);
    this.sound.playVictory();
    if (this.qaCampaign) {
      this.startCapitalTdForGauntlet();
      return;
    }
    this.bossController.beginDeathSequence();
    this.transitionStage = 'boss_death';
    this.transitionTimer = 0;
    this.breachBurstStep = 0;
    this.status = 'transition';
    this.shakeTime = 0.25;
    this.emitHud();
  }

  public startCinematicReel(index = 0): void {
    if (!this.assetsReady || !this.assets) return;
    if (this.cinematicReelIndex === null) {
      this.savedReelIndices = {
        p: this.campaign.selectedPlanetIndex,
        r: this.campaign.selectedRegionIndex,
        t: this.campaign.selectedTerritoryIndex,
        c: this.campaign.selectedCityIndex
      };
    }
    const len = CINEMATIC_REEL_ITEMS.length;
    const safeIdx = ((Math.floor(index) % len) + len) % len;
    this.playCinematicReelItem(safeIdx);
  }

  public stepCinematicReel(delta: -1 | 1): void {
    if (this.cinematicReelIndex === null) return;
    const len = CINEMATIC_REEL_ITEMS.length;
    this.playCinematicReelItem((this.cinematicReelIndex + delta + len) % len);
  }

  public replayCinematicReelItem(): void {
    if (this.cinematicReelIndex === null) return;
    this.playCinematicReelItem(this.cinematicReelIndex);
  }

  public exitCinematicReel(): void {
    this.voice.stop();
    const saved = this.savedReelIndices;
    this.savedReelIndices = null;
    this.clearPreviewMode();
    if (saved) {
      this.campaign.selectedPlanetIndex = saved.p;
      this.campaign.selectedRegionIndex = saved.r;
      this.campaign.selectedTerritoryIndex = saved.t;
      this.campaign.selectedCityIndex = saved.c;
    }
    this.cinematicVeilOpacity = 0;
    this.activeTutorial = null;
    this.clearEntities();
    this.sound.stopSpaceEngine();
    this.env.setMode('runner');
    this.env.applyBiome(this.getCurrentPlanet().biome);
    this.status = 'menu';
    this.emitHud();
  }

  private playCinematicReelItem(idx: number): void {
    const item = CINEMATIC_REEL_ITEMS[idx];
    if (!item || !this.assets) return;
    this.cinematicReelIndex = idx;
    this.activeTutorial = null;
    this.adminPaused = false;
    this.inCapitalGauntlet = false;
    this.capitalBossPhase = false;
    this.cinematicVeilOpacity = 0;
    this.sound.unlock();

    switch (item.id) {
      case 'intro_comic':
        this.startIntroComic('admin');
        break;
      case 'landing_wilderness':
        this.startPlanetLanding(0, 'admin', 0, 'wilderness');
        break;
      case 'landing_camp':
        this.startPlanetLanding(0, 'admin', 0, 'camp');
        break;
      case 'landing_capital':
        this.startPlanetLanding(1, 'admin', 0, 'capital');
        break;
      case 'boss_intro':
        this.campaign.selectedPlanetIndex = 0;
        this.campaign.selectedRegionIndex = 0;
        this.campaign.selectedTerritoryIndex = 0;
        this.campaign.selectedCityIndex = 0;
        this.startCity(true);
        this.activeTutorial = null;
        this.squadCount = 16;
        this.startBossDuel('mortar');
        this.bossIntroIsPlanetFinal = false;
        this.bossIntroDuration = BOSS_INTRO_DURATION;
        this.bossIntroTimer = BOSS_INTRO_DURATION;
        this.emitHud();
        break;
      case 'siege_city':
        this.campaign.selectedPlanetIndex = 0;
        this.campaign.selectedRegionIndex = 0;
        this.campaign.selectedTerritoryIndex = 0;
        this.campaign.selectedCityIndex = 2;
        this.startCity(true, false);
        this.activeTutorial = null;
        this.squadCount = 18;
        this.status = 'transition';
        this.beginSiegeArrivalTransition();
        this.emitHud();
        break;
      case 'siege_capital': {
        const z12 = CAMPAIGN_PLANETS[0].regions[11];
        this.campaign.selectedPlanetIndex = 0;
        this.campaign.selectedRegionIndex = 11;
        this.campaign.selectedTerritoryIndex = z12.territories.length - 1;
        this.campaign.selectedCityIndex = 2;
        this.startCity(true, true);
        this.activeTutorial = null;
        this.squadCount = 24;
        this.status = 'transition';
        this.beginSiegeArrivalTransition();
        this.emitHud();
        break;
      }
      case 'capital_breach':
        this.launchCapitalPreview('valkar', 'breach');
        break;
      case 'planet_boss':
        this.launchCapitalPreview('pyros', 'boss');
        break;
      case 'boss_death':
        this.launchCapitalPreview('valkar', 'death');
        break;
      case 'defense_alert':
        this.campaign.selectedPlanetIndex = 1;
        this.campaign.selectedRegionIndex = 0;
        this.campaign.selectedTerritoryIndex = 0;
        this.campaign.selectedCityIndex = 0;
        this.startDefense(true);
        break;
      case 'capital_war': {
        const p2 = CAMPAIGN_PLANETS[2];
        this.campaign.selectedPlanetIndex = 2;
        this.campaign.selectedRegionIndex = 11;
        this.campaign.selectedTerritoryIndex = p2.regions[11].territories.length - 1;
        this.campaign.selectedCityIndex = 2;
        this.startCapitalTdForPreview(2);
        break;
      }
      case 'sector_comic':
        this.startSectorComic('valkar', 'admin');
        break;
      case 'capital_alert_comic':
        this.startCapitalComic('kryos', 'capital_alert', 'admin');
        break;
      case 'capital_victory_comic':
        this.startCapitalComic('pyros', 'capital_victory', 'admin');
        break;
      case 'finale_comic':
        this.startFinaleComic('admin');
        break;
    }
    this.activeTutorial = null;
  }

  private finishIntroComic(): void {
    if (this.status !== 'intro_comic') return;
    this.comicVoiceActive = false;
    this.comicVoicePostDelay = 0;
    this.voice.stop();
    if (this.cinematicReelIndex !== null) {
      this.stepCinematicReel(1);
      return;
    }
    if (this.introComicOrigin === 'library') {
      this.env.setMode('runner');
      this.status = 'menu';
      this.emitHud();
      return;
    }
    if (this.introComicOrigin === 'capital_alert') {
      this.startCapitalTdForGauntlet();
      return;
    }
    if (this.introComicOrigin === 'finale') {
      this.inCapitalGauntlet = false;
      this.capitalBossPhase = false;
      this.campaign.selectedPlanetIndex = 0;
      this.campaign.selectedRegionIndex = 0;
      this.campaign.selectedTerritoryIndex = 0;
      this.campaign.selectedCityIndex = 0;
      this.saveCampaign();
      this.returnToMap(false, false);
      this.galaxyRevealNonce += 1;
      this.showToast(t('toast_galaxy_freed'));
      this.sound.playVictory();
      this.emitHud();
      return;
    }
    if (this.introComicOrigin === 'capital_victory') {
      const planet = CAMPAIGN_PLANETS.find((p) => p.id === this.introComicPlanetId) ?? this.getCurrentPlanet();
      const nextIdx = CAMPAIGN_PLANETS.findIndex((p) => p.id === planet.id) + 1;
      const msg =
        nextIdx > 0 && nextIdx < CAMPAIGN_PLANETS.length
          ? t('toast_planet_unlocked', { planet: tPlace(planet.name).toUpperCase(), next: tPlace(CAMPAIGN_PLANETS[nextIdx].name).toUpperCase() })
          : t('toast_planet_yours', { planet: tPlace(planet.name).toUpperCase() });
      this.inCapitalGauntlet = false;
      this.capitalBossPhase = false;
      this.returnToMap(false, false);
      this.showToast(msg);
      if (planet.id === 'valkar' && !this.hasSeenTutorial('galaxy_travel')) {
        this.triggerTutorial('galaxy_travel');
      }
      this.emitHud();
      return;
    }
    if (this.introComicOrigin === 'sector') {
      this.returnToMap(true, true);
      if (this.introComicPlanetId === 'valkar' && !this.hasSeenTutorial('planet_regions')) {
        this.triggerTutorial('planet_regions');
      }
      this.emitHud();
      return;
    }
    if (this.introComicOrigin === 'boot' && !this.campaign.seenIntroLanding) {
      this.campaign.seenIntroLanding = true;
      this.saveCampaign();
      this.startPlanetLanding(this.campaign.selectedPlanetIndex, 'boot');
      return;
    }
    this.env.setMode('runner');
    this.status = 'menu';
    this.emitHud();
  }

  public advanceComicPanel(): void {
    if (this.status !== 'intro_comic') return;
    this.sound.unlock();
    this.voice.unlock();
    if (this.introComicStep + 1 >= this.introComicPanelCount) {
      this.finishIntroComic();
      return;
    }
    this.enterComicPanel(this.introComicStep + 1);
    this.emitHud();
  }

  public skipPlanetLanding(): void {
    if (this.status === 'intro_comic') {
      this.finishIntroComic();
    } else if (this.status === 'landing') {
      this.planetLanding.skip();
    } else if (this.status === 'transition' && this.transitionStage === 'to_siege_cam' && this.transitionTimer >= 0.45) {
      this.transitionTimer = this.siegeTransitionDuration;
    } else if (this.status === 'transition' && this.transitionStage === 'capital_breach' && this.transitionTimer >= 0.6) {
      this.transitionTimer = 2.8;
    } else if (this.status === 'transition' && this.transitionStage === 'boss_death' && this.transitionTimer >= 0.8) {
      this.transitionTimer = 3.2;
    } else if (this.status === 'defense' && this.defenseIntroTimer > 0 && this.defenseIntroTimer < 1.9) {
      this.defenseIntroTimer = 0;
      this.camera.position.copy(DEFENSE_CAM_POS);
      this.camLookAt.copy(DEFENSE_CAM_LOOK);
      this.camera.lookAt(this.camLookAt);
      this.emitHud();
    } else if (this.status === 'capital_td' && this.capitalTd.introActive) {
      this.capitalTd.skipIntro(this.camera);
    }
  }

  private finishPlanetLanding(): void {
    if (this.status !== 'landing') return;
    const planet = this.getCurrentPlanet();
    const origin = this.pendingLandingOrigin;
    const bonusCoins = this.pendingLandingBonusCoins;
    const autoLaunchRunner = this.pendingLandingAutoLaunchRunner;
    this.pendingLandingBonusCoins = 0;
    this.pendingLandingAutoLaunchRunner = false;
    this.cinematicVeilPlanetId = planet.id;
    this.cinematicVeilOpacity = Math.max(autoLaunchRunner ? 0.85 : 0.55, this.planetLanding.veilOpacity);

    this.planetLanding.stop();
    if (this.cinematicReelIndex !== null) {
      this.stepCinematicReel(1);
      return;
    }
    if (autoLaunchRunner) {
      this.campaign.selectedRegionIndex = 0;
      this.campaign.selectedTerritoryIndex = 0;
      this.campaign.selectedCityIndex = 0;
      this.saveCampaign();
      const firstCityConquered = this.campaign.conqueredCities.includes(this.getCurrentCity().id);
      if (origin === 'admin' || !firstCityConquered) {
        this.startCity(origin === 'admin');
        if (origin === 'travel' && bonusCoins > 0) {
          this.showToast(t('toast_space_win', { planet: tPlace(planet.name).toUpperCase(), bonus: bonusCoins }));
        }
        return;
      }
    }

    this.env.setMode('runner');
    this.env.applyBiome(planet.biome);
    this.status = 'menu';

    if (origin === 'travel') {
      this.showToast(`🚀 ATERRIZAJE EN ${planet.name.toUpperCase()} (+${bonusCoins} $)`);
      const otherPlanetHasPassive = CAMPAIGN_PLANETS.some(
        (_, idx) => idx !== this.campaign.selectedPlanetIndex && this.getPlanetPassiveState(idx).hourlyRate > 0
      );
      if (
        this.campaign.selectedPlanetIndex > 0 &&
        !this.hasSeenTutorial('galaxy_passive') &&
        otherPlanetHasPassive
      ) {
        this.triggerTutorial('galaxy_passive');
      } else if (
        !this.hasSeenTutorial('galaxy_fast_travel') &&
        this.hasNonContiguousUnlockedPlanet()
      ) {
        this.triggerTutorial('galaxy_fast_travel');
      } else if (this.getPlanetPassiveState(this.campaign.selectedPlanetIndex).pending > 0) {
        this.passivePopupNonce += 1;
      }
      this.sound.playVictory();
    }
    this.emitHud();
  }

  public returnToMap(allowPlanetAdvance = false, forceAdvance = false): void {
    this.adminPaused = false;
    this.inCapitalGauntlet = false;
    this.capitalBossPhase = false;
    if (!this.qaCampaign && this.isPreviewMode()) {
      this.clearPreviewMode();
    }
    const wasVictory = this.status === 'victory';
    const wasExitTutorial = this.activeTutorial === 'exit_to_map';
    this.clearEntities();
    this.sound.stopSpaceEngine();
    this.env.setMode('runner');
    this.status = 'menu';
    if ((wasVictory || forceAdvance) && this.lastOutcomeKind !== 'space_win') {
      this.advanceToNextTarget(allowPlanetAdvance);
    } else if (
      wasVictory &&
      this.lastOutcomeKind === 'space_win' &&
      this.getPlanetPassiveState(this.campaign.selectedPlanetIndex).pending > 0
    ) {
      this.passivePopupNonce += 1;
    }
    if (wasExitTutorial) {
      this.dismissTutorial('exit_to_map');
    } else if (this.activeTutorial === 'postgame_upgrades') {
      this.dismissTutorial('postgame_upgrades');
    }
    if (
      !this.qaCampaign &&
      !this.isPreviewMode() &&
      !this.hasSeenTutorial('district_unlocked') &&
      this.campaign.conqueredCities.length >= 3 &&
      (wasExitTutorial || this.hasSeenTutorial('exit_to_map'))
    ) {
      this.triggerTutorial('district_unlocked');
    }
    if (!this.qaCampaign && !this.isPreviewMode() && !this.activeTutorial) {
      const otherPlanetHasPassive = CAMPAIGN_PLANETS.some(
        (_, idx) => idx !== this.campaign.selectedPlanetIndex && this.getPlanetPassiveState(idx).hourlyRate > 0
      );
      if (
        this.campaign.selectedPlanetIndex > 0 &&
        !this.hasSeenTutorial('galaxy_passive') &&
        otherPlanetHasPassive
      ) {
        this.triggerTutorial('galaxy_passive');
      } else if (
        !this.hasSeenTutorial('galaxy_fast_travel') &&
        this.hasNonContiguousUnlockedPlanet()
      ) {
        this.triggerTutorial('galaxy_fast_travel');
      } else if (
        !this.hasSeenTutorial('zone_passive') &&
        this.getPlanetPassiveState(this.campaign.selectedPlanetIndex).hourlyRate > 0
      ) {
        this.triggerTutorial('zone_passive');
      }
    }
    this.env.applyBiome(this.getCurrentPlanet().biome);
    this.emitHud();
  }

  public toggleMute(): boolean {
    const muted = this.sound.toggleMute();
    this.voice.setMuted(muted);
    if (!muted && this.status === 'intro_comic') {
      const clip = getComicPanelVoice(this.introComicMode, this.introComicPlanetId, this.introComicStep);
      if (clip) {
        this.comicVoiceActive = this.voice.play(clip.id, () => {
          this.comicVoiceActive = false;
          this.comicVoicePostDelay = 0.55;
        });
      }
    }
    this.emitHud();
    return muted;
  }

  public resetProgress(): void {
    if (!this.qaCampaign && this.isPreviewMode()) {
      this.clearPreviewMode();
    }
    try {
      localStorage.removeItem(STORAGE_ADMIN_BACKUP_KEY);
    } catch {
      // Ignore
    }
    this.adminPaused = false;
    this.meta = {
      coins: 0,
      startSquadLevel: 0,
      damageLevel: 0,
      fireRateLevel: 0,
      ownedSkins: this.meta.ownedSkins,
      equippedSkin: this.meta.equippedSkin
    };
    this.campaign = {
      conqueredCities: [],
      defendedZones: [],
      underAttackZoneId: null,
      selectedPlanetIndex: 0,
      selectedRegionIndex: 0,
      selectedTerritoryIndex: 0,
      selectedCityIndex: 0,
      planetLastCollectAt: {},
      seenIntroComic: false,
      seenIntroLanding: false,
      visitedPlanets: [],
      seenBossIntros: [],
      seenTutorials: [],
      seenSectorComics: [],
      unlockedComics: []
    };
    this.activeTutorial = null;
    this.saveMeta();
    this.saveCampaign();
    this.env.setMode('runner');
    this.env.applyBiome(CAMPAIGN_PLANETS[0].biome);
    if (this.status !== 'menu') {
      this.clearEntities();
      this.status = 'menu';
    }
    if (!this.qaCampaign && this.assetsReady) {
      this.campaign.seenIntroComic = true;
      this.saveCampaign();
      this.startIntroComic('boot');
      return;
    }
    this.emitHud();
  }

  private showToast(text: string): void {
    this.toastText = text;
    this.toastTimer = 1.9;
  }

  private addCoins(amount: number): void {
    this.meta.coins += amount;
    this.saveMeta();
  }

  private bumpCombo(): void {
    this.combo += 1;
    this.comboTimer = 2.1;
  }

  private updateSquadBadge(): void {
    if (this.squadCount === this.lastBadgeCount) return;
    this.lastBadgeCount = this.squadCount;
    const ctx = this.squadBadgeCanvas.getContext('2d')!;
    ctx.clearRect(0, 0, this.squadBadgeCanvas.width, this.squadBadgeCanvas.height);

    const grad = ctx.createLinearGradient(0, 10, 0, 70);
    grad.addColorStop(0, '#2563eb');
    grad.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(18, 12, 124, 56, 28);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#7dd3fc';
    ctx.stroke();

    ctx.font = '900 34px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(this.squadCount), 80, 41);

    this.squadBadgeTex.needsUpdate = true;
  }

  private getFormationSlot(index: number): { x: number; z: number } {
    if (index === 0) return { x: this.playerX, z: 0 };
    const r = 0.78 * Math.sqrt(index);
    const angle = index * 2.39996;
    return {
      x: this.playerX + Math.cos(angle) * r,
      z: Math.sin(angle) * r * 0.88
    };
  }

  private syncSquadFormation(snap = false): void {
    if (snap) {
      this.soldierInvuln.fill(0);
    }
    const visibleCount = Math.min(MAX_VISIBLE_SOLDIERS, Math.max(0, this.squadCount));
    const stats = WEAPON_CONFIGS[this.weapon];
    this.motoMount.group.visible = stats.mountedMoto && visibleCount > 0;

    for (let i = 0; i < this.soldierPool.length; i++) {
      const rig = this.soldierPool[i];
      if (i >= visibleCount) {
        rig.root.visible = false;
        continue;
      }
      const wasHidden = !rig.root.visible;
      rig.root.visible = true;
      rig.setMode(i === 0 && stats.mountedMoto ? 'mount' : 'run');

      const slot = this.getFormationSlot(i);
      if (snap || wasHidden) {
        this.soldierPosX[i] = slot.x;
        this.soldierPosZ[i] = slot.z;
        this.soldierVelX[i] = 0;
        rig.root.rotation.y = 0;
        rig.modelWrapper.rotation.z = 0;
      }
      rig.root.position.set(this.soldierPosX[i], 0, this.soldierPosZ[i]);
    }

    if (snap) {
      this.squadBadgeSprite.position.x = this.playerX;
      this.motoMount.group.position.set(this.playerX, 0, this.soldierPosZ[0]);
      this.motoMount.group.rotation.set(0, 0, 0);
    }

    this.updateSquadBadge();
  }

  private updateSquadFormationPhysics(dt: number): void {
    const visibleCount = Math.min(MAX_VISIBLE_SOLDIERS, Math.max(0, this.squadCount));
    const stats = WEAPON_CONFIGS[this.weapon];

    for (let i = 0; i < Math.min(visibleCount, this.soldierPool.length); i++) {
      const rig = this.soldierPool[i];
      if (this.soldierInvuln[i] > 0) {
        this.soldierInvuln[i] = Math.max(0, this.soldierInvuln[i] - dt);
      }
      const slot = this.getFormationSlot(i);
      const stiffness = i === 0 ? 15 : Math.max(6.5, 11.5 - i * 0.16);
      const prevX = this.soldierPosX[i];

      this.soldierPosX[i] += (slot.x - prevX) * Math.min(1, dt * stiffness);
      this.soldierPosZ[i] += (slot.z - this.soldierPosZ[i]) * Math.min(1, dt * 10);

      const vx = (this.soldierPosX[i] - prevX) / Math.max(dt, 0.001);
      this.soldierVelX[i] += (vx - this.soldierVelX[i]) * Math.min(1, dt * 12);

      rig.root.position.set(this.soldierPosX[i], 0, this.soldierPosZ[i]);
      if (i === 0 && stats.mountedMoto) {
        const bikeYawY = THREE.MathUtils.clamp(-this.soldierVelX[0] * 0.035, -0.28, 0.28);
        const bikeLeanZ = THREE.MathUtils.clamp(-this.soldierVelX[0] * 0.032, -0.26, 0.26);
        rig.root.rotation.y = bikeYawY;
        rig.modelWrapper.rotation.z = bikeLeanZ;
        this.motoMount.group.position.set(this.soldierPosX[0], 0, this.soldierPosZ[0]);
        this.motoMount.group.rotation.set(0, bikeYawY, bikeLeanZ);
      } else {
        rig.root.rotation.y = THREE.MathUtils.clamp(-this.soldierVelX[i] * 0.045, -0.38, 0.38);
        rig.modelWrapper.rotation.z = THREE.MathUtils.clamp(-this.soldierVelX[i] * 0.022, -0.18, 0.18);
      }
    }

    this.squadBadgeSprite.position.x = this.soldierPosX[0];
  }

  private spawnBarrel(x: number, z: number, hp: number, reward: BarrelReward): void {
    const visual = createBarrelMesh(hp, reward, this.assets?.guns, this.getCurrentPlanet().id);
    visual.group.position.set(x, 0, z);
    this.scene.add(visual.group);
    this.barrels.push({
      id: this.nextEntityId++,
      x,
      z,
      hp,
      reward,
      visual,
      squish: 0
    });
  }

  private spawnGatePair(
    z: number,
    leftSpec: { op: GateOp; value: number; shootable?: boolean },
    rightSpec: { op: GateOp; value: number; shootable?: boolean }
  ): void {
    const rowId = this.nextGateRowId++;
    const specs: Array<{ x: number; spec: { op: GateOp; value: number; shootable?: boolean } }> = [
      { x: -2.28, spec: leftSpec },
      { x: 2.28, spec: rightSpec }
    ];

    for (const item of specs) {
      const visual = createGateMesh(item.spec.op, item.spec.value);
      visual.group.position.set(item.x, 0, z);
      this.scene.add(visual.group);
      this.gates.push({
        id: this.nextEntityId++,
        rowId,
        x: item.x,
        z,
        op: item.spec.op,
        value: item.spec.value,
        shootable: Boolean(item.spec.shootable),
        hitAccumulator: 0,
        visual,
        consumed: false
      });
    }
  }

  private spawnEnemyGroup(centerX: number, baseZ: number, count: number, hp: number, spread = 1.6): void {
    if (!this.assets) return;
    for (let i = 0; i < count; i++) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const offsetX = (col - 1) * (spread * 0.55) + ((row % 2) - 0.5) * 0.35;
      const offsetZ = -row * 1.05;
      const x = Math.max(-4.1, Math.min(4.1, centerX + offsetX));
      const z = baseZ + offsetZ;

      const rig = instantiateAnimatedRig(
        this.assets.droid,
        null,
        'enemy',
        this.getCurrentPlanet().id
      );
      rig.root.add(createContactShadow(0.46));
      rig.root.rotation.y = Math.PI;
      rig.root.position.set(x, 0, z);
      this.scene.add(rig.root);

      this.enemies.push({
        id: this.nextEntityId++,
        rig,
        x,
        z,
        hp,
        maxHp: hp,
        chargeSpeed: 3.2 + this.getCurrentRegion().level * 0.45,
        radius: 0.52,
        hitFlash: 0
      });
    }
  }

  private processLevelSpawns(): void {
    while (this.nextEventIndex < this.levelDef.events.length) {
      const ev = this.levelDef.events[this.nextEventIndex];
      if (this.distanceTraveled + SPAWN_LEAD < ev.atDistance) break;
      this.nextEventIndex++;

      const spawnZ = Math.min(
        PLAYER_Z - 24,
        SPAWN_Z + Math.max(0, this.distanceTraveled + SPAWN_LEAD - ev.atDistance)
      );

      if (ev.type === 'barrelRow') {
        for (const b of ev.barrels) {
          this.spawnBarrel(b.x, spawnZ, b.hp, b.reward);
        }
      } else if (ev.type === 'gatePair') {
        this.spawnGatePair(spawnZ, ev.left, ev.right);
      } else if (ev.type === 'enemyWave') {
        for (const g of ev.groups) {
          this.spawnEnemyGroup(g.x, spawnZ, g.count, g.hp, g.spread ?? 1.6);
        }
      } else if (ev.type === 'trapRow') {
        ev.traps.forEach((t, idx) => {
          const width = t.width ?? 2.8;
          const visual = createTrapMesh(t.kind, width, t.rangeX ?? 0);
          visual.group.position.set(t.x, 0, spawnZ);
          this.scene.add(visual.group);
          this.traps.push({
            id: this.nextEntityId++,
            kind: t.kind,
            baseX: t.x,
            x: t.x,
            z: spawnZ,
            width,
            speedX: t.speedX ?? 0,
            rangeX: t.rangeX ?? 0,
            phase: t.kind === 'lavaVent' ? idx * Math.PI : Math.random() * Math.PI * 2,
            damage: t.damage,
            visual,
            triggered: false,
            hitCooldown: 0
          });
        });
      }
    }
  }

  private getGlowMat(color: number, opacity = 0.48): THREE.MeshBasicMaterial {
    const key = color * 100 + Math.round(opacity * 100);
    let mat = this.glowMatCache.get(key);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        color,
        transparent: opacity < 1,
        opacity,
        blending: opacity < 1 ? THREE.AdditiveBlending : THREE.NormalBlending,
        depthWrite: opacity >= 1
      });
      this.glowMatCache.set(key, mat);
    }
    return mat;
  }

  private createTracerBullet(color: number): THREE.Group {
    const group = new THREE.Group();
    const core = new THREE.Mesh(this.bulletCoreGeo, this.bulletCoreMat);
    core.rotation.x = Math.PI / 2;

    const glow = new THREE.Mesh(this.bulletGlowGeo, this.getGlowMat(color, 0.48));
    glow.rotation.x = Math.PI / 2;

    group.add(core, glow);
    return group;
  }

  private fireWeapons(dt: number): void {
    if (this.soldierPool.length === 0) return;
    const stats = WEAPON_CONFIGS[this.weapon];
    const fireRateMult = getEffectiveFireRateMult(this.meta);
    const metaDamageMult = getEffectiveDamageMult(this.meta, this.getCurrentPlanet().id);

    this.fireTimer -= dt;
    if (this.fireTimer > 0) return;
    this.fireTimer = stats.fireInterval / fireRateMult;

    const shooterCount = Math.min(7, Math.max(1, Math.ceil(this.squadCount * 0.4)), this.soldierPool.length);
    const effectivePower = Math.pow(Math.max(1, this.squadCount), 0.72);
    const perBulletDamage =
      (stats.damage * effectivePower * metaDamageMult * this.bonusDamageMult) / shooterCount;

    for (let s = 0; s < shooterCount; s++) {
      const rig = this.soldierPool[s];
      const originX = (rig.root.visible ? rig.root.position.x : this.playerX) + 0.18;
      const originY = (rig.root.visible ? rig.root.position.y : 0) + 1.15;
      const originZ = PLAYER_Z + (rig.root.visible ? rig.root.position.z : 0) - 0.85;

      if (s === 0) {
        this.vfx.spawnMuzzleFlash(originX, originY, originZ, stats.color);
      }

      for (let p = 0; p < stats.pellets; p++) {
        const offsetIndex = stats.pellets === 1 ? 0 : p - (stats.pellets - 1) / 2;
        const angle = offsetIndex * stats.spreadAngle;

        const group = this.createTracerBullet(stats.color);
        group.rotation.y = -angle;
        group.position.set(originX + offsetIndex * 0.14, originY, originZ);
        this.scene.add(group);

        this.bullets.push({
          group,
          vx: Math.sin(angle) * stats.bulletSpeed,
          vz: -Math.cos(angle) * stats.bulletSpeed,
          damage: perBulletDamage,
          pierceLeft: stats.pierce,
          color: stats.color,
          hitIds: new Set(),
          life: 0.75
        });
      }
    }

    this.sound.playShot(this.weapon);
  }

  private applyBarrelReward(reward: BarrelReward, x: number, z: number): void {
    if (this.isDevMode && this.telemetry.active) {
      this.telemetry.barrelsBroken += 1;
      if (reward.kind === 'weapon') {
        this.telemetry.weaponsCollected.push(reward.weapon);
      }
    }
    if (reward.kind === 'weapon') {
      const nextTier = WEAPON_CONFIGS[reward.weapon].tier;
      const curTier = WEAPON_CONFIGS[this.weapon].tier;
      if (nextTier > curTier) {
        this.weapon = reward.weapon;
        this.syncSquadWeapons();
        const wLabel = t(`wpn_${reward.weapon}`);
        this.showToast(`🔫 ${wLabel}`);
        this.vfx.spawnPopup(x, 2.35, z, wLabel, '#38bdf8');
      } else {
        this.squadCount = Math.min(250, this.squadCount + 3);
        this.bonusDamageMult += 0.2;
        this.showToast(t('toast_bonus_marines'));
        this.vfx.spawnPopup(x, 2.35, z, t('toast_bonus_marines'), '#fde047');
      }
    } else {
      this.squadCount = Math.min(250, this.squadCount + reward.amount);
      const mLabel = t('barrel_marines', { amount: reward.amount });
      this.showToast(`👥 ${mLabel}`);
      this.vfx.spawnPopup(x, 2.35, z, mLabel, '#60a5fa');
    }
    this.syncSquadFormation();
    this.sound.playUpgrade();
  }

  private applyGateEffect(gate: ActiveGate): void {
    const positive = isGatePositive(gate.op, gate.value);
    if (this.isDevMode && this.telemetry.active) {
      if (positive) this.telemetry.positiveGatesTaken += 1;
      else this.telemetry.negativeGatesTaken += 1;
    }
    if (gate.op === 'add') this.squadCount += gate.value;
    else if (gate.op === 'sub') this.squadCount -= gate.value;
    else if (gate.op === 'mul') this.squadCount *= gate.value;
    else if (gate.op === 'div') this.squadCount = Math.floor(this.squadCount / Math.max(1, gate.value));

    this.squadCount = Math.max(0, Math.min(250, Math.round(this.squadCount)));
    this.sound.playGate(positive);
    this.syncSquadFormation();

    const label = `${gate.op === 'mul' ? '×' : gate.op === 'div' ? '÷' : gate.op === 'add' ? '+' : '-'}${gate.value}`;
    this.vfx.spawnBurst(gate.x, 1.4, gate.z, positive ? 0x38bdf8 : 0xef4444, 12);
    this.vfx.spawnPopup(gate.x, 2.5, gate.z, label, positive ? '#7dd3fc' : '#fca5a5');

    if (this.squadCount <= 0) {
      this.triggerGameOver();
    } else {
      this.showToast(`${positive ? '⚡' : '🔻'} ${label}`);
    }
  }

  private getVisibleSoldierCount(): number {
    return Math.min(MAX_VISIBLE_SOLDIERS, Math.max(0, this.squadCount), this.soldierPool.length);
  }

  private findHitSoldiers(predicate: (worldX: number, worldZ: number, index: number) => boolean): number[] {
    const visibleCount = this.getVisibleSoldierCount();
    const hits: number[] = [];
    for (let i = 0; i < visibleCount; i++) {
      if (this.soldierInvuln[i] > 0) continue;
      const worldX = this.soldierPosX[i];
      const worldZ = PLAYER_Z + this.soldierPosZ[i];
      if (predicate(worldX, worldZ, i)) {
        hits.push(i);
      }
    }
    return hits;
  }

  private killSpecificSoldiers(indices: number[], effectColor = 0xef4444, toastPrefix?: string): number {
    const visibleCount = this.getVisibleSoldierCount();
    if (visibleCount <= 0 || this.squadCount <= 0) return 0;

    const uniqueIndices = Array.from(new Set(indices)).filter((idx) => idx >= 0 && idx < visibleCount);
    if (uniqueIndices.length === 0) return 0;

    const troopsPerVisible =
      this.squadCount > visibleCount ? Math.max(1, Math.round(this.squadCount / visibleCount)) : 1;
    const totalKilled = Math.min(this.squadCount, uniqueIndices.length * troopsPerVisible);

    let sumX = 0;
    let sumZ = 0;
    for (const idx of uniqueIndices) {
      const wx = this.soldierPosX[idx];
      const wz = PLAYER_Z + this.soldierPosZ[idx];
      sumX += wx;
      sumZ += wz;
      this.vfx.spawnBurst(wx, 0.95, wz, effectColor, 8);
    }
    const avgX = sumX / uniqueIndices.length;
    const avgZ = sumZ / uniqueIndices.length;
    this.vfx.spawnPopup(avgX, 2.05, avgZ, `-${totalKilled}`, '#fca5a5');

    const killedSet = new Set(uniqueIndices);
    const survivors: Array<{ x: number; z: number; vx: number; invuln: number }> = [];
    for (let i = 0; i < visibleCount; i++) {
      if (!killedSet.has(i)) {
        survivors.push({
          x: this.soldierPosX[i],
          z: this.soldierPosZ[i],
          vx: this.soldierVelX[i],
          invuln: this.soldierInvuln[i]
        });
      }
    }

    this.squadCount = Math.max(0, this.squadCount - totalKilled);
    const newVisible = this.getVisibleSoldierCount();
    for (let i = 0; i < newVisible; i++) {
      if (i < survivors.length) {
        this.soldierPosX[i] = survivors[i].x;
        this.soldierPosZ[i] = survivors[i].z;
        this.soldierVelX[i] = survivors[i].vx;
        this.soldierInvuln[i] = survivors[i].invuln;
      } else {
        const slot = this.getFormationSlot(i);
        this.soldierPosX[i] = slot.x;
        this.soldierPosZ[i] = Math.max(slot.z, 1.35);
        this.soldierVelX[i] = 0;
        this.soldierInvuln[i] = 0.28;
      }
    }

    this.combo = 0;
    this.shakeTime = Math.min(0.28, 0.14 + uniqueIndices.length * 0.04);
    this.sound.playDamage();
    this.onDamageFlash();
    this.syncSquadFormation(false);

    if (toastPrefix) {
      this.showToast(`${toastPrefix} -${totalKilled}`);
    }
    if (this.squadCount <= 0) {
      this.triggerGameOver();
    }
    return totalKilled;
  }

  private hasObstaclesAhead(): boolean {
    return (
      this.barrels.some((b) => b.z < PLAYER_Z + 1.5) ||
      this.gates.some((g) => !g.consumed && g.z < PLAYER_Z + 1.2) ||
      this.enemies.some((e) => e.z < PLAYER_Z + 1.5) ||
      this.traps.some((tr) => tr.z < PLAYER_Z + 1.2)
    );
  }

  private startBossDuel(forcedArchetype?: BossArchetype): void {
    if (!this.assets || this.status !== 'playing') return;
    const city = this.getCurrentCity();
    const zone = this.getCurrentRegion();
    const pid = this.getCurrentPlanet().id;
    const globalCity = this.getGlobalCityNumber();
    const planetIdx = this.campaign.selectedPlanetIndex;
    const archetype =
      forcedArchetype ??
      getBossArchetypeForCity(
        planetIdx,
        zone.level,
        this.campaign.selectedTerritoryIndex,
        this.campaign.selectedCityIndex
      );

    for (const b of this.bullets) this.scene.remove(b.group);
    for (const bar of this.barrels) this.scene.remove(bar.visual.group);
    for (const g of this.gates) this.scene.remove(g.visual.group);
    for (const e of this.enemies) this.scene.remove(e.rig.root);
    for (const tr of this.traps) this.scene.remove(tr.visual.group);
    this.bullets = [];
    this.barrels = [];
    this.gates = [];
    this.enemies = [];
    this.traps = [];

    this.squadGroup.visible = true;
    this.squadGroup.position.set(0, 0, PLAYER_Z);
    this.squadGroup.scale.setScalar(1);

    this.bossController.start(
      pid,
      archetype,
      zone.level,
      globalCity,
      planetIdx,
      city.name,
      this.assets
    );

    const intro = getBossArchetypeIntro(archetype, pid, city.name, zone.level);
    this.bossIntroName = intro.name;
    this.bossIntroSubtitle = intro.subtitle;
    this.bossIntroPlanetId = pid;
    this.bossIntroIsPlanetFinal = false;
    this.bossIntroDuration = BOSS_INTRO_DURATION;

    const seenBosses = this.campaign.seenBossIntros ?? [];
    const showBossCard = !this.qaCampaign && !seenBosses.includes(archetype);
    if (showBossCard) {
      this.campaign.seenBossIntros = [...seenBosses, archetype];
      this.saveCampaign();
      this.bossIntroTimer = BOSS_INTRO_DURATION;
    } else {
      this.bossIntroTimer = 0;
    }

    this.status = 'boss';
    if (this.isDevMode && this.telemetry.active) {
      this.telemetry.runnerEndMs = performance.now();
      this.telemetry.bossStartMs = performance.now();
      this.telemetry.runnerEndSquad = this.squadCount;
    }
    this.showToast(`🤖 ¡${intro.name}!`);
    this.sound.playBossIntroStinger(false);
    if (!this.qaCampaign) {
      this.emitHud();
    }
  }

  private updateBossDuel(dt: number): void {
    const state = this.bossController.getHudState();
    if (this.bossIntroTimer > 0) {
      this.bossIntroTimer = Math.max(0, this.bossIntroTimer - dt);
      const p = 1 - this.bossIntroTimer / Math.max(0.01, this.bossIntroDuration);
      if (this.bossIntroIsPlanetFinal) {
        // Grand low-to-high heroic orbit sweep pulled back to frame the giant boss + imperial crown
        const ang = (p - 0.5) * 0.48;
        const dist = 17.8 - p * 3.8;
        this.camera.position.set(
          state.bossX + Math.sin(ang) * dist,
          2.6 + p * 1.6,
          state.bossZ + Math.cos(ang) * dist
        );
        this.camLookAt.set(state.bossX, 3.35, state.bossZ);
        this.camera.lookAt(this.camLookAt);
        this.camera.rotation.z = -0.055 + p * 0.055;
        const f = THREE.MathUtils.lerp(34, 40, p * p * (3 - 2 * p));
        if (Math.abs(this.camera.fov - f) > 0.05) {
          this.camera.fov = f;
          this.camera.updateProjectionMatrix();
        }
        if (Math.abs(p - 0.18) < 0.018 || Math.abs(p - 0.56) < 0.018) {
          this.vfx.spawnImpactRing(state.bossX, 0.25, state.bossZ, 0xfacc15, 5.2);
          this.grading?.pulseChroma(0.003);
        }
      } else {
        // Smooth 3.0s sweeping heroic low-angle framing on each archetype's first encounter
        this.camera.position.set(
          state.bossX + 1.75 - p * 2.35,
          2.0 + p * 0.25,
          state.bossZ + 10.6 - p * 1.9
        );
        this.camLookAt.set(state.bossX, 1.55, state.bossZ);
        this.camera.lookAt(this.camLookAt);
        this.camera.rotation.z = -0.055 + p * 0.03;
      }
      this.bossController.update(dt, this.playerX, PLAYER_Z, this.animClock, true);
      for (let i = 0; i < this.soldierPool.length; i++) {
        const rig = this.soldierPool[i];
        if (!rig.root.visible) break;
        const isRider = i === 0 && WEAPON_CONFIGS[this.weapon].mountedMoto;
        if (!isRider) rig.setMode('idle');
        rig.update(dt);
      }
      if (this.bossIntroTimer <= 0) {
        this.resetCameraLens();
        if (this.cinematicReelIndex !== null) {
          this.stepCinematicReel(1);
          return;
        }
      }
      return;
    }

    this.camera.position.lerp(BOSS_CAM_POS, Math.min(1, dt * 4.5));
    this.camLookAt.lerp(BOSS_CAM_LOOK, Math.min(1, dt * 4.5));
    this.camera.lookAt(this.camLookAt);

    const keyDir = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
    if (keyDir !== 0) {
      this.targetX = this.clampX(this.targetX + keyDir * 8.8 * dt);
    }
    this.playerX += (this.targetX - this.playerX) * Math.min(1, dt * 16);
    this.updateSquadFormationPhysics(dt);

    const isMounted = WEAPON_CONFIGS[this.weapon].mountedMoto;
    if (isMounted) {
      this.motoMount.frontWheel.rotation.x -= dt * 22;
      this.motoMount.rearWheel.rotation.x -= dt * 22;
    }
    for (const rig of this.soldierPool) {
      if (!rig.root.visible) break;
      rig.update(dt);
    }

    this.fireWeapons(dt);
    this.updateBullets(dt);
    this.bossController.update(dt, this.playerX, PLAYER_Z, this.animClock, false);
  }

  private startHorizonTransition(): void {
    if (this.status !== 'playing') return;
    if (this.isDevMode && this.telemetry.active) {
      this.telemetry.runnerEndMs = performance.now();
      this.telemetry.runnerEndSquad = this.squadCount;
    }
    this.status = 'transition';
    this.transitionStage = 'exit_horizon';
    this.transitionTimer = 0;
    this.shakeTime = 0;
    this.showToast(t('toast_bridge_cleared'));
    this.emitHud();
  }

  private beginSiegeArrivalTransition(): void {
    if (!this.assets || this.status !== 'transition') return;
    this.qaMatchGameSec = 0;
    const city = this.getCurrentCity();

    for (const b of this.bullets) this.scene.remove(b.group);
    for (const bar of this.barrels) this.scene.remove(bar.visual.group);
    for (const g of this.gates) this.scene.remove(g.visual.group);
    for (const e of this.enemies) this.scene.remove(e.rig.root);
    for (const tr of this.traps) this.scene.remove(tr.visual.group);
    this.bullets = [];
    this.barrels = [];
    this.gates = [];
    this.enemies = [];
    this.traps = [];

    this.squadGroup.visible = false;
    this.squadGroup.position.set(0, 0, PLAYER_Z);
    this.squadGroup.scale.setScalar(1);

    const isCap = isPlanetCapitalCity(
      this.getCurrentRegion(),
      this.campaign.selectedTerritoryIndex,
      city
    );
    this.siegeTransitionIsCapital = isCap;
    this.siegeTransitionDuration = this.qaCampaign ? 0.05 : isCap ? 4.0 : 2.4;
    this.siegeFlareCount = 0;
    this.transitionStage = 'to_siege_cam';
    this.transitionTimer = 0;
    if (!this.qaCampaign) {
      this.sound.playWarTrumpet(isCap);
    }

    this.env.setMode('siege', city.isCitadel);

    this.bastionVisual = createBastionMesh(city.isCitadel, this.getCurrentPlanet().id);
    this.bastionVisual.group.position.set(0, 0, BASTION_Z);
    this.scene.add(this.bastionVisual.group);

    this.outpostVisual = createOutpostBarricadeMesh();
    this.outpostVisual.position.set(0, 0, OUTPOST_Z);
    this.scene.add(this.outpostVisual);

    this.bastionMaxHp = city.bastionHp;
    this.bastionHp = city.bastionHp;
    this.vanguardMaxHp = 490 + this.meta.startSquadLevel * 32 + this.getGlobalCityNumber() * 11;
    this.vanguardHp = this.vanguardMaxHp;
    const vanguardCount = Math.min(4, Math.max(1, Math.ceil(this.squadCount * 0.085)));
    this.energy = Math.min(6.6, 2.0 + Math.max(0, this.squadCount - 5) * 0.08);
    this.siegeEnemyTimer = 0.9;
    this.siegeWaveCounter = 0;
    this.citadelCannonTimer = 1.6;
    this.siegeArrivalQueue = [];

    for (let i = 0; i < vanguardCount; i++) {
      let kind: SiegeUnitKind = 'marine';
      if (i === 0 && WEAPON_CONFIGS[this.weapon].mountedMoto) kind = 'moto';
      else if (i === 1 && (this.weapon === 'minigun' || this.weapon === 'laser')) kind = 'heavy';
      else if (i === 1 && this.weapon === 'shotgun') kind = 'shotgunner';

      const x = ((i % 5) - 2) * 1.45 + (Math.random() - 0.5) * 0.35;
      const targetZ = 2.6 - Math.floor(i / 5) * 1.4;
      const startZ = OUTPOST_Z + 8.5 + Math.floor(i / 5) * 1.8 + Math.random() * 0.9;
      const unit = this.spawnSiegeAlly(kind, x, startZ);
      if (unit) {
        this.siegeArrivalQueue.push({ unit, startZ, targetZ });
      }
    }

    this.spawnSiegeEnemy('droid', -2.2, BASTION_Z + 2.2);
    this.spawnSiegeEnemy('droid', 2.2, BASTION_Z + 2.2);
    if (city.isCitadel) {
      this.spawnSiegeEnemy(this.getCurrentRegion().level >= 3 ? 'mech' : 'droid', 0, BASTION_Z + 2.6);
    }
    this.emitHud();
  }

  public deploySiegeUnit(kind: SiegeUnitKind): boolean {
    if ((this.status !== 'siege' && this.status !== 'defense') || !this.assets) return false;
    const cfg = SIEGE_UNITS[kind];
    if (this.energy < cfg.cost) return false;

    this.sound.unlock();
    this.energy -= cfg.cost;
    const isDefense = this.status === 'defense';
    const laneX = isDefense ? (Math.random() - 0.5) * 1.8 : (Math.random() - 0.5) * 6.0;
    const spawnZ = isDefense ? DEFENSE_WALL_Z + 1.4 : OUTPOST_Z + 5.2;
    if (this.isDevMode && this.telemetry.active) {
      this.telemetry.siegeDeployedOrder.push(kind);
    }
    // Newly deployed reinforcements visibly enter from behind the bottom base line / fortress gate
    this.spawnSiegeAlly(kind, laneX, spawnZ);
    this.sound.playDeployUnit();
    if (this.activeTutorial === 'siege_basics') {
      this.dismissTutorial('siege_basics');
    }
    this.emitHud();
    return true;
  }

  private spawnSiegeAlly(kind: SiegeUnitKind, x: number, z: number): SiegeUnitEntity | null {
    if (!this.assets) return null;
    const cfg = SIEGE_UNITS[kind];
    const rig = instantiateAnimatedRig(this.assets.marine, this.assets.guns, 'player');
    rig.root.add(createContactShadow(0.46));

    let motoRig: MotorcycleRig | null = null;
    if (kind === 'moto') {
      motoRig = createMotorcycleMesh();
      rig.root.add(motoRig.group);
      rig.setMode('mount');
    } else if (kind === 'shotgunner') {
      rig.setWeapon('shotgun');
      rig.root.scale.setScalar(1.16);
    } else if (kind === 'heavy') {
      rig.setWeapon('minigun');
      rig.root.scale.setScalar(1.2);
    } else {
      rig.setWeapon(this.weapon === 'moto' ? 'rifle' : this.weapon);
    }

    const hpMult = 1 + this.meta.startSquadLevel * 0.068 + this.meta.damageLevel * 0.042;
    const scaledHp = Math.round(cfg.hp * hpMult);
    const damageMult = getEffectiveDamageMult(this.meta, this.getCurrentPlanet().id);
    const rateMult = getEffectiveFireRateMult(this.meta);

    rig.root.position.set(x, 0, z);
    this.scene.add(rig.root);

    const entity: SiegeUnitEntity = {
      id: this.nextEntityId++,
      side: 'ally',
      kind,
      rig,
      motoRig,
      x,
      z,
      hp: scaledHp,
      maxHp: scaledHp,
      damage: cfg.damage * damageMult,
      range: cfg.range,
      speed: cfg.speed,
      fireInterval: cfg.fireInterval / rateMult,
      fireTimer: Math.random() * 0.25,
      color: cfg.color,
      hitFlash: 0
    };
    this.siegeUnits.push(entity);
    return entity;
  }

  private spawnSiegeEnemy(kind: 'droid' | 'mech', x: number, z: number): void {
    if (!this.assets) return;
    const zone = this.getCurrentRegion();
    const g = this.getGlobalCityNumber();
    const pIdx = this.campaign.selectedPlanetIndex;
    const hpScale = 1 + (g - 1) * 0.028 + (zone.level - 1) * 0.12 + pIdx * 0.18;
    const dmgScale = 1 + (g - 1) * 0.015 + (zone.level - 1) * 0.065 + pIdx * 0.09;
    const isMech = kind === 'mech';
    const rig = instantiateAnimatedRig(
      isMech ? this.assets.boss : this.assets.droid,
      null,
      isMech ? 'boss' : 'enemy',
      this.getCurrentPlanet().id
    );
    rig.root.add(createContactShadow(isMech ? 1.45 : 0.46));
    if (isMech) {
      rig.root.scale.setScalar(0.62);
    }
    rig.root.rotation.y = Math.PI;
    rig.root.position.set(x, 0, z);
    this.scene.add(rig.root);

    const hp = Math.round((isMech ? 215 : 48) * hpScale);
    this.siegeUnits.push({
      id: this.nextEntityId++,
      side: 'enemy',
      kind,
      rig,
      motoRig: null,
      x,
      z,
      hp,
      maxHp: hp,
      damage: Math.round((isMech ? 17 : 8.5) * dmgScale),
      range: isMech ? 8.6 : 6.6,
      speed: isMech ? 1.65 : 2.55,
      fireInterval: isMech ? 0.72 : 0.56,
      fireTimer: Math.random() * 0.3,
      color: this.getPlanetEnemyColor(),
      hitFlash: 0
    });
  }

  private fireSiegeBolt(unit: SiegeUnitEntity, targetX: number, targetZ: number): void {
    const dx = targetX - unit.x;
    const dz = targetZ - unit.z;
    const len = Math.hypot(dx, dz) || 1;
    const boltSpeed = 38;

    const group = this.createTracerBullet(unit.color);
    group.position.set(unit.x, 1.15, unit.z);
    group.rotation.y = Math.atan2(-dx, -dz);
    this.scene.add(group);

    this.siegeBolts.push({
      group,
      side: unit.side,
      vx: (dx / len) * boltSpeed,
      vz: (dz / len) * boltSpeed,
      damage: unit.damage,
      color: unit.color,
      life: 0.7
    });

    if (unit.side === 'ally') {
      this.sound.playShot(unit.kind === 'heavy' ? 'minigun' : unit.kind === 'shotgunner' ? 'shotgun' : 'rifle');
    }
  }

  private updateTransition(dt: number): void {
    this.transitionTimer += dt;

    if (this.transitionStage === 'exit_horizon') {
      // Camera holds still while the player's squad sprints off into the horizon
      this.camera.position.lerp(RUNNER_CAM_POS, Math.min(1, dt * 6));
      this.camLookAt.lerp(RUNNER_CAM_LOOK, Math.min(1, dt * 6));
      this.camera.lookAt(this.camLookAt);

      const roadBrake = Math.max(0, 1 - this.transitionTimer / 0.65);
      const scrollDelta = this.levelDef.scrollSpeed * roadBrake * dt;
      if (scrollDelta > 0.001) {
        this.env.updateScroll(scrollDelta);
      }

      const isMounted = WEAPON_CONFIGS[this.weapon].mountedMoto;
      if (isMounted) {
        this.motoMount.frontWheel.rotation.x -= dt * 26;
        this.motoMount.rearWheel.rotation.x -= dt * 26;
      }
      for (const rig of this.soldierPool) {
        if (!rig.root.visible) break;
        rig.update(dt * 1.25);
      }

      this.playerX *= Math.max(0, 1 - dt * 2.5);
      this.updateSquadFormationPhysics(dt);
      this.updateBullets(dt);
      this.updateWorldEntities(dt, scrollDelta);

      const forwardSpeed = 16 + this.transitionTimer * 22;
      this.squadGroup.position.z -= forwardSpeed * dt;
      this.squadGroup.position.x *= Math.max(0, 1 - dt * 2.5);

      // Subtle horizon fade-down once far away in the mist
      if (this.squadGroup.position.z < -36) {
        const fade = Math.max(0.05, 1 - (-36 - this.squadGroup.position.z) / 24);
        this.squadGroup.scale.setScalar(fade);
      }

      if (this.squadGroup.position.z <= -58 || this.transitionTimer >= 1.9) {
        this.beginSiegeArrivalTransition();
      }
      return;
    }

    if (this.transitionStage === 'capital_breach') {
      const breachDur = this.qaCampaign ? 0.05 : 2.8;
      const rawT = Math.min(1, this.transitionTimer / breachDur);
      this.bastionVisual?.update(dt);
      this.bastionVisual?.setBreachProgress?.(Math.min(1, rawT / 0.35));

      if (this.breachBurstStep === 0 && rawT >= 0.16) {
        this.breachBurstStep = 1;
        this.vfx.spawnBurst(0, 1.9, BASTION_Z + 0.5, 0xf97316, 20);
        this.vfx.spawnImpactRing(0, 1.6, BASTION_Z, 0xfacc15, 5.2);
        this.grading?.pulseChroma(0.0045);
      } else if (this.breachBurstStep === 1 && rawT >= 0.45) {
        this.breachBurstStep = 2;
        this.vfx.spawnBurst(0, 2.2, BASTION_Z - 1.2, 0x38bdf8, 16);
        this.grading?.pulseChroma(0.0028);
      }

      // Funnel allied marines inward through the broken archway
      for (const u of this.siegeUnits) {
        if (u.side !== 'ally') continue;
        u.rig.update(dt * 1.4);
        if (u.motoRig) {
          u.motoRig.frontWheel.rotation.x -= dt * 24;
          u.motoRig.rearWheel.rotation.x -= dt * 24;
        }
        const laneTarget = Math.max(-1.45, Math.min(1.45, u.x * 0.42));
        u.x += (laneTarget - u.x) * Math.min(1, dt * 4.2);
        u.z -= 10.5 * dt;
        u.rig.root.position.set(u.x, 0, u.z);
      }

      // Track camera directly behind the charging squad straight into the broken citadel
      const surge = rawT * rawT * (3 - 2 * rawT);
      const camZ = THREE.MathUtils.lerp(SIEGE_CAM_POS.z, BASTION_Z + 2.8, surge);
      const camY = THREE.MathUtils.lerp(SIEGE_CAM_POS.y, 3.2, surge);
      this.camera.position.set(0, camY, camZ);
      this.camLookAt.set(0, 1.9, BASTION_Z - 10);
      this.camera.lookAt(this.camLookAt);
      this.camera.rotation.z = Math.sin(rawT * Math.PI * 3) * 0.024 * (1 - rawT * 0.4);
      const bFov = 40 + Math.sin(rawT * Math.PI) * 6.0;
      if (Math.abs(this.camera.fov - bFov) > 0.05) {
        this.camera.fov = bFov;
        this.camera.updateProjectionMatrix();
      }

      this.cinematicVeilPlanetId = this.getCurrentPlanet().id;
      this.cinematicVeilOpacity = rawT > 0.78 ? Math.min(1, (rawT - 0.78) / 0.22) : 0;

      if (rawT >= 1) {
        this.resetCameraLens();
        if (this.cinematicReelIndex !== null) {
          this.stepCinematicReel(1);
          return;
        }
        this.startPlanetFinalBoss();
      }
      return;
    }

    if (this.transitionStage === 'boss_death') {
      const deathDur = 3.2;
      const rawT = Math.min(1, this.transitionTimer / deathDur);
      const ease = rawT * rawT * (3 - 2 * rawT);
      const bx = this.bossController.bossX;
      const bz = this.bossController.bossZ;
      this.bossController.updateDeathSequence(dt, rawT, this.animClock);
      for (let i = 0; i < this.soldierPool.length; i++) {
        const rig = this.soldierPool[i];
        if (!rig.root.visible) break;
        const isRider = i === 0 && WEAPON_CONFIGS[this.weapon].mountedMoto;
        if (!isRider) rig.setMode('idle');
        rig.update(dt);
      }

      // Chain explosions ramping up into mega core detonation
      if (this.breachBurstStep === 0 && rawT >= 0.05) {
        this.breachBurstStep = 1;
        this.vfx.spawnBurst(bx - 1.2, 2.6, bz + 0.8, 0xf97316, 22);
        this.vfx.spawnImpactRing(bx - 1.0, 2.2, bz + 0.8, 0xfacc15, 3.6);
        this.sound.playExplosion(false);
        this.grading?.pulseChroma(0.0028);
      } else if (this.breachBurstStep === 1 && rawT >= 0.2) {
        this.breachBurstStep = 2;
        this.vfx.spawnBurst(bx + 1.3, 3.1, bz + 0.6, 0xef4444, 26);
        this.vfx.spawnImpactRing(bx + 1.1, 2.8, bz + 0.6, 0xf97316, 4.2);
        this.sound.playExplosion(false);
        this.shakeTime = 0.28;
        this.grading?.pulseChroma(0.0034);
      } else if (this.breachBurstStep === 2 && rawT >= 0.36) {
        this.breachBurstStep = 3;
        this.vfx.spawnBurst(bx, 1.8, bz + 1.2, 0xfacc15, 30);
        this.vfx.spawnImpactRing(bx, 1.6, bz + 1.2, 0x38bdf8, 4.8);
        this.sound.playExplosion(false);
        this.shakeTime = 0.32;
        this.grading?.pulseChroma(0.0038);
      } else if (this.breachBurstStep === 3 && rawT >= 0.5) {
        this.breachBurstStep = 4;
        this.vfx.spawnBurst(bx - 0.7, 3.8, bz - 0.3, 0xf97316, 28);
        this.vfx.spawnImpactRing(bx, 3.2, bz, 0xfacc15, 5.4);
        this.sound.playExplosion(false);
        this.grading?.pulseChroma(0.0042);
      } else if (this.breachBurstStep === 4 && rawT >= 0.62) {
        this.breachBurstStep = 5;
        // Mega core detonation
        this.vfx.spawnBurst(bx, 2.8, bz, 0xfacc15, 38);
        this.vfx.spawnBurst(bx - 1.1, 3.4, bz + 0.6, 0xf97316, 28);
        this.vfx.spawnBurst(bx + 1.1, 2.2, bz + 0.8, 0xef4444, 24);
        this.vfx.spawnImpactRing(bx, 2.6, bz, 0xfacc15, 7.5);
        this.vfx.spawnImpactRing(bx, 1.8, bz + 0.6, 0xf97316, 5.8);
        this.vfx.spawnImpactRing(bx, 3.2, bz - 0.4, 0xffffff, 4.5);
        this.shakeTime = 0.55;
        this.sound.playExplosion(true);
        this.sound.playWarTrumpet(true);
        this.grading?.pulseChroma(0.0055);
      }

      // Dramatic camera push-in and slight orbit around the collapsing boss
      const orbitX = Math.sin(ease * Math.PI * 0.65) * 4.2;
      this.camera.position.set(
        THREE.MathUtils.lerp(BOSS_CAM_POS.x, bx + orbitX, ease),
        THREE.MathUtils.lerp(BOSS_CAM_POS.y, 5.8, ease),
        THREE.MathUtils.lerp(BOSS_CAM_POS.z, bz + 12.6, ease)
      );
      this.camLookAt.set(bx, 2.4, bz);
      this.camera.lookAt(this.camLookAt);
      const detFov = rawT > 0.6 ? 40 + Math.sin(Math.min(1, (rawT - 0.6) / 0.35) * Math.PI) * 5.5 : 40;
      if (Math.abs(this.camera.fov - detFov) > 0.05) {
        this.camera.fov = detFov;
        this.camera.updateProjectionMatrix();
      }

      this.cinematicVeilPlanetId = this.getCurrentPlanet().id;
      this.cinematicVeilOpacity = rawT > 0.76 ? Math.min(1, (rawT - 0.76) / 0.24) : 0;

      if (rawT >= 1) {
        this.resetCameraLens();
        if (this.cinematicReelIndex !== null) {
          this.stepCinematicReel(1);
          return;
        }
        const planet = this.getCurrentPlanet();
        if (planet.id === 'nexo') {
          this.startCapitalTdForGauntlet();
        } else {
          this.startCapitalComic(planet.id, 'capital_alert', 'capital_alert');
        }
      }
      return;
    }

    // Stage 2: City Assault (2.4s) or grand Capital Assault (4.0s) sweeping reveal + arriving vanguard
    const dur = this.siegeTransitionDuration;
    const rawT = Math.min(1, this.transitionTimer / dur);
    const ease = rawT * rawT * (3 - 2 * rawT);

    if (this.siegeTransitionIsCapital && !this.qaCampaign) {
      if (this.siegeFlareCount === 0 && this.transitionTimer >= 0.55) {
        this.siegeFlareCount = 1;
        this.vfx.spawnBurst(-3.6, 5.8, BASTION_Z, 0xfacc15, 18);
        this.vfx.spawnImpactRing(-3.6, 5.8, BASTION_Z, 0xef4444, 4.5);
        this.grading?.pulseChroma(0.003);
      } else if (this.siegeFlareCount === 1 && this.transitionTimer >= 1.55) {
        this.siegeFlareCount = 2;
        this.vfx.spawnBurst(3.6, 5.8, BASTION_Z, 0xef4444, 18);
        this.vfx.spawnImpactRing(3.6, 5.8, BASTION_Z, 0xfacc15, 4.5);
        this.grading?.pulseChroma(0.003);
      }
      if (rawT < 0.52) {
        const p1 = rawT / 0.52;
        const e1 = p1 * p1 * (3 - 2 * p1);
        this.camera.position.set(
          THREE.MathUtils.lerp(-6.0, 6.0, e1),
          THREE.MathUtils.lerp(4.4, 6.2, e1),
          THREE.MathUtils.lerp(BASTION_Z + 13.5, BASTION_Z + 12.0, e1)
        );
        this.camLookAt.set(0, 5.2, BASTION_Z);
        this.camera.lookAt(this.camLookAt);
        this.camera.rotation.z = Math.sin(p1 * Math.PI) * 0.032;
      } else if (rawT < 0.78) {
        const p2 = (rawT - 0.52) / 0.26;
        const e2 = p2 * p2 * (3 - 2 * p2);
        this.camera.position.set(
          THREE.MathUtils.lerp(6.0, 0, e2),
          THREE.MathUtils.lerp(6.2, 14.5, e2),
          THREE.MathUtils.lerp(BASTION_Z + 12.0, 4.0, e2)
        );
        this.camLookAt.set(0, THREE.MathUtils.lerp(5.2, 2.8, e2), BASTION_Z + 3.0);
        this.camera.lookAt(this.camLookAt);
        this.camera.rotation.z *= 1 - e2;
      } else {
        const p3 = (rawT - 0.78) / 0.22;
        const e3 = p3 * p3 * (3 - 2 * p3);
        this.cinScratchA.set(0, 14.5, 4.0);
        this.cinScratchB.set(0, 2.8, BASTION_Z + 3.0);
        this.camera.position.lerpVectors(this.cinScratchA, SIEGE_CAM_POS, e3);
        this.camLookAt.lerpVectors(this.cinScratchB, SIEGE_CAM_LOOK, e3);
        this.camera.lookAt(this.camLookAt);
        this.camera.rotation.z = 0;
      }
    } else if (!this.qaCampaign) {
      if (rawT < 0.58) {
        const p1 = rawT / 0.58;
        const e1 = p1 * p1 * (3 - 2 * p1);
        this.camera.position.set(
          THREE.MathUtils.lerp(3.8, -2.4, e1),
          THREE.MathUtils.lerp(3.6, 5.4, e1),
          THREE.MathUtils.lerp(BASTION_Z + 11.5, BASTION_Z + 15.5, e1)
        );
        this.camLookAt.set(0, 3.1, BASTION_Z);
        this.camera.lookAt(this.camLookAt);
      } else {
        const p2 = (rawT - 0.58) / 0.42;
        const e2 = p2 * p2 * (3 - 2 * p2);
        this.cinScratchA.set(-2.4, 5.4, BASTION_Z + 15.5);
        this.cinScratchB.set(0, 3.1, BASTION_Z);
        this.camera.position.lerpVectors(this.cinScratchA, SIEGE_CAM_POS, e2);
        this.camLookAt.lerpVectors(this.cinScratchB, SIEGE_CAM_LOOK, e2);
        this.camera.lookAt(this.camLookAt);
      }
    } else {
      this.camera.position.lerpVectors(RUNNER_CAM_POS, SIEGE_CAM_POS, ease);
      this.camLookAt.lerpVectors(RUNNER_CAM_LOOK, SIEGE_CAM_LOOK, ease);
      this.camera.lookAt(this.camLookAt);
    }
    this.bastionVisual?.update(dt);

    for (const item of this.siegeArrivalQueue) {
      const u = item.unit;
      u.rig.update(dt * 1.15);
      if (u.motoRig) {
        u.motoRig.frontWheel.rotation.x -= dt * 22;
        u.motoRig.rearWheel.rotation.x -= dt * 22;
      }
      u.z = item.startZ + (item.targetZ - item.startZ) * ease;
      u.rig.root.position.set(u.x, 0, u.z);
    }

    if (rawT >= 1) {
      if (this.cinematicReelIndex !== null) {
        this.resetCameraLens();
        this.stepCinematicReel(1);
        return;
      }
      const city = this.getCurrentCity();
      this.siegeArrivalQueue = [];
      this.status = 'siege';
      this.showToast(
        city.isCitadel
          ? t('toast_siege_final', { city: localizeCityName(city.name).toUpperCase() })
          : t('toast_siege_city', { city: localizeCityName(city.name).toUpperCase() })
      );
      this.sound.playUpgrade();
      this.triggerTutorial('siege_basics');
      this.emitHud();
    }
  }

  private fireCitadelCannon(): void {
    const allies = this.siegeUnits.filter((u) => u.side === 'ally' && u.z <= OUTPOST_Z + 0.5);
    const priorityTargets = allies.filter((u) => u.kind === 'heavy' || u.kind === 'marine');
    const pool = priorityTargets.length > 0 ? priorityTargets : allies;
    const target = pool[Math.floor(Math.random() * pool.length)];
    const tx = target ? target.x : (Math.random() - 0.5) * 4.2;
    const tz = target ? target.z : OUTPOST_Z;

    const dx = tx;
    const dz = tz - (BASTION_Z + 1.8);
    const len = Math.max(0.01, Math.hypot(dx, dz));
    const speed = 15.5;
    const dy = 1.05 - 2.5;

    const boltGroup = new THREE.Group();
    const orb = new THREE.Mesh(this.citadelOrbGeo, this.getGlowMat(0xfacc15, 1.0));
    boltGroup.add(orb);
    boltGroup.position.set(0, 2.5, BASTION_Z + 1.8);
    this.scene.add(boltGroup);

    this.vfx.spawnMuzzleFlash(0, 2.5, BASTION_Z + 1.9, 0xfacc15);
    this.bastionVisual?.flash();

    this.siegeBolts.push({
      group: boltGroup,
      vx: (dx / len) * speed,
      vy: (dy / len) * speed,
      vz: (dz / len) * speed,
      damage: 26 + Math.round(this.getGlobalCityNumber() * 0.45),
      splashRadius: 1.85,
      side: 'enemy',
      color: 0xf97316,
      life: 2.2
    });
  }

  private updateSiege(dt: number): void {
    const isDefense = this.status === 'defense';
    this.camera.position.lerp(isDefense ? DEFENSE_CAM_POS : SIEGE_CAM_POS, Math.min(1, dt * 4));
    this.camLookAt.lerp(isDefense ? DEFENSE_CAM_LOOK : SIEGE_CAM_LOOK, Math.min(1, dt * 4));
    this.camera.lookAt(this.camLookAt);
    if (isDefense) {
      this.defenseFortressVisual?.update(dt);
    } else {
      this.bastionVisual?.update(dt);
    }

    this.energy = Math.min(this.maxEnergy, this.energy + (isDefense ? 1.36 : 1.4) * dt);

    const city = this.getCurrentCity();
    if (!isDefense && city.isCitadel) {
      this.citadelCannonTimer -= dt;
      if (this.citadelCannonTimer <= 0) {
        this.citadelCannonTimer = Math.max(2.6, 3.2 - this.getCurrentRegion().level * 0.12);
        this.fireCitadelCannon();
      }
    }

    if (isDefense) {
      this.fortressTurretTimer -= dt;
      if (this.fortressTurretTimer <= 0) {
        this.fortressTurretTimer = 3.4;
        let closestEnemy: SiegeUnitEntity | null = null;
        let bestDist = 23;
        for (const u of this.siegeUnits) {
          if (u.side !== 'enemy' || u.z < -20) continue;
          const d = Math.hypot(u.x, DEFENSE_WALL_Z - u.z);
          if (d < bestDist) {
            bestDist = d;
            closestEnemy = u;
          }
        }
        if (closestEnemy) {
          const zoneLvl = this.getCurrentRegion().level;
          const turretX = closestEnemy.x < 0 ? -2.8 : 2.8;
          const turretY = 1.85;
          const turretZ = DEFENSE_WALL_Z - 0.65;
          const dx = closestEnemy.x - turretX;
          const dz = closestEnemy.z - turretZ;
          const len = Math.max(0.01, Math.hypot(dx, dz));
          const boltSpeed = 40;
          const group = this.createTracerBullet(0x38bdf8);
          group.position.set(turretX, turretY, turretZ);
          group.rotation.y = Math.atan2(-dx, -dz);
          this.scene.add(group);
          this.vfx.spawnMuzzleFlash(turretX, turretY, turretZ, 0x38bdf8);
          this.siegeBolts.push({
            group,
            side: 'ally',
            vx: (dx / len) * boltSpeed,
            vy: ((1.05 - turretY) / len) * boltSpeed,
            vz: (dz / len) * boltSpeed,
            damage: Math.round((12 + zoneLvl * 4) * getEffectiveDamageMult(this.meta, this.getCurrentPlanet().id)),
            color: 0x38bdf8,
            life: 0.9
          });
        }
      }
    }

    if (!isDefense || this.defenseSpawned < this.defenseEnemiesTotal) {
      this.siegeEnemyTimer -= dt;
      if (this.siegeEnemyTimer <= 0) {
        this.siegeEnemyTimer = isDefense
          ? Math.max(1.42, city.enemySpawnInterval * 0.77)
          : Math.max(1.52, city.enemySpawnInterval * 0.85);
        this.siegeWaveCounter++;
        const nearDefenseClimax = isDefense && this.defenseSpawned >= this.defenseEnemiesTotal - 5;
        const spawnMech =
          nearDefenseClimax ||
          Math.random() < city.heavyChance * 0.55 ||
          ((city.isCitadel || isDefense) && this.siegeWaveCounter % 4 === 0);
        const laneX = (Math.random() - 0.5) * (isDefense ? 6.4 : 6.0);
        const enemySpawnZ = isDefense ? DEFENSE_SPAWN_Z - Math.random() * 2.5 : BASTION_Z + 1.8;
        this.spawnSiegeEnemy(spawnMech ? 'mech' : 'droid', laneX, enemySpawnZ);
        if (isDefense) this.defenseSpawned++;

        const extraDroids = nearDefenseClimax ? 2 : spawnMech ? 0 : 1;
        for (let ex = 0; ex < extraDroids; ex++) {
          if (isDefense && this.defenseSpawned >= this.defenseEnemiesTotal) break;
          const useSecondMech = nearDefenseClimax && ex === 0;
          this.spawnSiegeEnemy(
            useSecondMech ? 'mech' : 'droid',
            (Math.random() - 0.5) * (isDefense ? 6.4 : 6.0),
            isDefense
              ? DEFENSE_SPAWN_Z - 1.4 - ex * 1.1 - Math.random() * 1.4
              : BASTION_Z + 2.2 + ex * 0.6
          );
          if (isDefense) this.defenseSpawned++;
        }
      }
    }

    const allyFrontGateZ = isDefense ? DEFENSE_WALL_Z - 0.3 : OUTPOST_Z + 0.4;
    const allyExitZ = isDefense ? DEFENSE_WALL_Z - 0.2 : OUTPOST_Z - 0.6;
    const enemyBaseTargetZ = isDefense ? DEFENSE_WALL_Z - 0.5 : OUTPOST_Z;

    for (let i = 0; i < this.siegeUnits.length; i++) {
      const u = this.siegeUnits[i];
      u.rig.update(dt);

      if (u.hitFlash > 0) {
        u.hitFlash -= dt;
      }
      const baseScale =
        u.kind === 'mech' ? 0.62 : u.kind === 'heavy' ? 1.2 : u.kind === 'shotgunner' ? 1.16 : 1;
      u.rig.root.scale.setScalar(u.hitFlash > 0 ? baseScale * 1.08 : baseScale);

      let bestTarget: SiegeUnitEntity | null = null;
      let bestDist = Infinity;
      for (let j = 0; j < this.siegeUnits.length; j++) {
        const other = this.siegeUnits[j];
        if (other.side === u.side) continue;
        if (other.side === 'ally' && other.z > allyFrontGateZ) continue;
        const d = Math.hypot(other.x - u.x, other.z - u.z);
        if (d < bestDist) {
          bestDist = d;
          bestTarget = other;
        }
      }

      const baseTargetZ = u.side === 'ally' ? BASTION_Z + 1.4 : enemyBaseTargetZ;
      const distToBase = Math.abs(baseTargetZ - u.z);
      const canShootBase = !(isDefense && u.side === 'ally');
      const effectiveDist = canShootBase ? Math.min(bestDist, distToBase) : bestDist;
      const stillEnteringCourtyard = u.side === 'ally' && u.z > allyExitZ;
      const holdLineInDefense = isDefense && u.side === 'ally' && u.z <= -18;

      if (!stillEnteringCourtyard && effectiveDist <= u.range) {
        if (u.kind !== 'moto') u.rig.setMode('idle');
        const aimX = bestTarget && bestDist <= u.range ? bestTarget.x : u.x;
        const aimZ = bestTarget && bestDist <= u.range ? bestTarget.z : baseTargetZ;
        const desiredYaw = Math.atan2(-(aimX - u.x), -(aimZ - u.z));
        const curYaw = u.rig.root.rotation.y;
        const yawDelta = Math.atan2(Math.sin(desiredYaw - curYaw), Math.cos(desiredYaw - curYaw));
        u.rig.root.rotation.y = curYaw + yawDelta * Math.min(1, dt * 8);

        u.fireTimer -= dt;
        if (u.fireTimer <= 0) {
          u.fireTimer = u.fireInterval;
          this.fireSiegeBolt(u, aimX, aimZ);
        }
      } else if (holdLineInDefense) {
        if (u.kind !== 'moto') u.rig.setMode('idle');
      } else {
        if (u.kind !== 'moto') u.rig.setMode('run');
        if (u.motoRig) {
          u.motoRig.frontWheel.rotation.x -= dt * 20;
          u.motoRig.rearWheel.rotation.x -= dt * 20;
        }
        const dirZ = u.side === 'ally' ? -1 : 1;
        u.z += dirZ * u.speed * dt;
        u.rig.root.position.set(u.x, 0, u.z);
        u.rig.root.rotation.y = u.side === 'ally' ? 0 : Math.PI;
      }
    }

    for (let i = this.siegeBolts.length - 1; i >= 0; i--) {
      const b = this.siegeBolts[i];
      if (!b) break;
      b.life -= dt;
      b.group.position.x += b.vx * dt;
      if (b.vy) b.group.position.y = Math.max(0.8, b.group.position.y + b.vy * dt);
      b.group.position.z += b.vz * dt;

      let remove = b.life <= 0;
      const bx = b.group.position.x;
      const bz = b.group.position.z;

      if (!remove) {
        for (let j = this.siegeUnits.length - 1; j >= 0; j--) {
          const u = this.siegeUnits[j];
          if (u.side === b.side) continue;
          const hitR = u.kind === 'mech' ? 1.25 : 0.72;
          if (Math.hypot(bx - u.x, bz - u.z) < hitR) {
            remove = true;
            if (b.splashRadius && b.splashRadius > 0) {
              this.vfx.spawnImpactRing(bx, 1.15, bz, b.color, 2.4);
              for (let k = this.siegeUnits.length - 1; k >= 0; k--) {
                const other = this.siegeUnits[k];
                if (other.side === b.side) continue;
                const dSplash = Math.hypot(bx - other.x, bz - other.z);
                if (dSplash <= b.splashRadius) {
                  other.hp -= other === u ? b.damage : Math.round(b.damage * 0.65);
                  other.hitFlash = 0.08;
                  if (other.hp <= 0) {
                    this.vfx.spawnBurst(
                      other.x,
                      1.0,
                      other.z,
                      other.side === 'enemy' ? 0xef4444 : 0x38bdf8,
                      8
                    );
                    const deathScale =
                      other.kind === 'mech' ? 0.62 : other.kind === 'heavy' ? 1.2 : other.kind === 'shotgunner' ? 1.16 : 1;
                    this.vfx.spawnTumble(other.rig.root, deathScale);
                    if (other.side === 'ally') unregisterRigSkinAccessories(other.rig.root);
                    this.siegeUnits.splice(k, 1);
                    if (other.side === 'enemy') {
                      this.score += other.kind === 'mech' ? 120 : 25;
                      this.addCoins(other.kind === 'mech' ? 5 : 1);
                      this.sound.playEnemyPop();
                      if (isDefense) this.defenseKilled++;
                    }
                  }
                }
              }
            } else {
              u.hp -= b.damage;
              u.hitFlash = 0.08;
              this.vfx.spawnImpactRing(bx, 1.15, bz, b.color, 1.1);
              if (u.hp <= 0) {
                this.vfx.spawnBurst(u.x, 1.0, u.z, u.side === 'enemy' ? 0xef4444 : 0x38bdf8, 8);
                const deathScale =
                  u.kind === 'mech' ? 0.62 : u.kind === 'heavy' ? 1.2 : u.kind === 'shotgunner' ? 1.16 : 1;
                this.vfx.spawnTumble(u.rig.root, deathScale);
                if (u.side === 'ally') unregisterRigSkinAccessories(u.rig.root);
                this.siegeUnits.splice(j, 1);
                if (u.side === 'enemy') {
                  this.score += u.kind === 'mech' ? 120 : 25;
                  this.addCoins(u.kind === 'mech' ? 5 : 1);
                  this.sound.playEnemyPop();
                  if (isDefense) {
                    this.defenseKilled++;
                  }
                }
              }
            }
            break;
          }
        }
      }

      if (!isDefense && !remove && b.side === 'ally' && bz <= BASTION_Z + 1.4) {
        this.bastionHp = Math.max(0, this.bastionHp - b.damage);
        this.bastionVisual?.flash();
        this.vfx.spawnImpactRing(bx, 1.6, BASTION_Z + 1.25, b.color, 1.8);
        this.sound.playBossHit();
        remove = true;
        if (this.bastionHp <= 0) {
          this.vfx.spawnBurst(0, 2.2, BASTION_Z + 1.0, 0xfacc15, 28);
          if (this.inCapitalGauntlet) {
            this.beginCapitalBreachTransition();
          } else {
            this.triggerVictory();
          }
          return;
        }
      }

      const defendImpactZ = isDefense ? DEFENSE_WALL_Z - 0.6 : OUTPOST_Z;
      if (!remove && b.side === 'enemy' && bz >= defendImpactZ) {
        this.vanguardHp = Math.max(0, this.vanguardHp - b.damage);
        if (isDefense) this.defenseFortressVisual?.flash();
        this.onDamageFlash();
        this.vfx.spawnImpactRing(bx, 1.0, defendImpactZ, 0xef4444, 1.5);
        this.sound.playDamage();
        remove = true;
        if (this.vanguardHp <= 0) {
          this.triggerGameOver();
          return;
        }
      }

      if (remove) {
        this.scene.remove(b.group);
        this.siegeBolts.splice(i, 1);
      }
    }

    if (isDefense) {
      this.squadCount = this.siegeUnits.filter((u) => u.side === 'ally').length;
    }

    if (
      isDefense &&
      this.status === 'defense' &&
      this.defenseSpawned >= this.defenseEnemiesTotal &&
      !this.siegeUnits.some((u) => u.side === 'enemy')
    ) {
      this.triggerDefenseVictory();
    }
  }

  private updateHumanAutoplay(dt: number): void {
    if (!this.previewAutoplay) return;

    if (this.status === 'playing') {
      this.autoplayThinkTimer -= dt;
      if (this.autoplayThinkTimer <= 0) {
        this.autoplayThinkTimer = 0.055;
        const stats = WEAPON_CONFIGS[this.weapon];
        const speedMult = stats.mountedMoto ? 1.15 : 1;
        const roadSpeed = this.levelDef.scrollSpeed * speedMult;
        const estDps =
          (stats.damage *
            stats.pellets *
            Math.pow(Math.max(1, this.squadCount), 0.72) *
            getEffectiveDamageMult(this.meta, this.getCurrentPlanet().id) *
            this.bonusDamageMult) /
          (stats.fireInterval / getEffectiveFireRateMult(this.meta));

        // Precompute best gate per rowId in range
        const rowMap = new Map<number, ActiveGate[]>();
        for (const g of this.gates) {
          if (g.consumed || g.z >= PLAYER_Z + 0.4 || g.z < PLAYER_Z - 18) continue;
          const list = rowMap.get(g.rowId) ?? [];
          list.push(g);
          rowMap.set(g.rowId, list);
        }
        let nearestRow: ActiveGate[] | null = null;
        let nearestRowZ = -999;
        for (const list of rowMap.values()) {
          if (list[0].z > nearestRowZ) {
            nearestRowZ = list[0].z;
            nearestRow = list;
          }
        }
        const gateEval = (g: ActiveGate) => {
          if (g.op === 'add') return this.squadCount + g.value;
          if (g.op === 'mul') return this.squadCount * g.value;
          if (g.op === 'sub') return this.squadCount - g.value;
          return Math.floor(this.squadCount / Math.max(1, g.value));
        };
        let bestGate: ActiveGate | null = null;
        if (nearestRow && nearestRow.length > 0) {
          bestGate = nearestRow.reduce((best, g) => (gateEval(g) > gateEval(best) ? g : best));
        }

        // Closest oncoming enemy wave
        let nearestEnemyCenter = 0;
        let nearestEnemyWeight = 0;
        for (const en of this.enemies) {
          if (en.z < PLAYER_Z - 24 || en.z > PLAYER_Z - 1.5) continue;
          const w = 1 / Math.max(1, PLAYER_Z - en.z);
          nearestEnemyCenter += en.x * w;
          nearestEnemyWeight += w;
        }
        const enemyAimX = nearestEnemyWeight > 0 ? nearestEnemyCenter / nearestEnemyWeight : 0;

        let bestX = this.playerX;
        let bestScore = -1e9;
        for (let cx = -3.6; cx <= 3.601; cx += 0.4) {
          let score = -Math.abs(cx - this.playerX) * 6;

          // 1. Traps avoidance
          for (const tr of this.traps) {
            if (tr.z < PLAYER_Z - 15.5 || tr.z > PLAYER_Z + 1.2) continue;
            const tHit = Math.max(0, (PLAYER_Z - tr.z) / Math.max(1, roadSpeed));
            const urgency = Math.max(0.25, 1 - Math.max(0, PLAYER_Z - tr.z) / 16);

            if (tr.kind === 'laserBar') {
              if (Math.abs(cx - tr.x) < tr.width * 0.5 + 0.78) score -= 1450 * urgency;
            } else if (tr.kind === 'plasmaArc') {
              const predX =
                tr.rangeX > 0 && tr.speedX > 0
                  ? Math.max(-3.3, Math.min(3.3, tr.baseX + Math.sin(tr.phase + tHit * tr.speedX) * tr.rangeX))
                  : tr.x;
              if (Math.abs(cx - predX) < tr.width * 0.5 + 0.78) score -= 1450 * urgency;
            } else if (tr.kind === 'lavaPit') {
              if (Math.abs(cx - tr.x) < tr.width * 0.48 + 0.78) score -= 1450 * urgency;
            } else if (tr.kind === 'lavaVent') {
              const eruptAtArrival = Math.sin(tr.phase + tHit * 2.2) > -0.25;
              if (eruptAtArrival && Math.abs(cx - tr.x) < tr.width * 0.48 + 0.78) {
                score -= 1300 * urgency;
              }
            } else if (tr.kind === 'mineCluster' || tr.kind === 'cryoField') {
              if (Math.abs(cx - tr.x) < tr.width * 0.52 + 0.72) score -= 1150 * urgency;
            } else if (tr.kind === 'sawBlade') {
              const predX =
                tr.rangeX > 0 && tr.speedX > 0
                  ? Math.max(-3.3, Math.min(3.3, tr.baseX + Math.sin(tr.phase + tHit * tr.speedX) * tr.rangeX))
                  : tr.x;
              if (Math.abs(cx - predX) < 1.5) score -= 1300 * urgency;
            } else if (tr.kind === 'swingingAxe') {
              const predAng = Math.sin(tr.phase + tHit * (tr.speedX || 2.5)) * 0.88;
              const predBladeX = tr.x + Math.sin(predAng) * 3.55;
              if (Math.abs(cx - predBladeX) < 1.55) score -= 1450 * urgency;
            } else if (tr.kind === 'spinningLaser') {
              const halfLen = tr.width * 0.5 + 0.55;
              const dx = cx - tr.x;
              let hitBeam = Math.abs(dx) < 0.72;
              if (!hitBeam && Math.abs(dx) <= halfLen + 0.65) {
                for (const dtOff of [-0.14, 0, 0.14]) {
                  const aHit = tr.phase + Math.max(0, tHit + dtOff) * (tr.speedX || 2.0);
                  const cosA = Math.cos(aHit);
                  const sinA = Math.sin(aHit);
                  for (const dz of [-0.65, 0, 0.65]) {
                    const proj = dx * cosA - dz * sinA;
                    const perp = Math.abs(dx * sinA + dz * cosA);
                    if (Math.abs(proj) <= halfLen && perp <= 0.86) {
                      hitBeam = true;
                      break;
                    }
                  }
                  if (hitBeam) break;
                }
              }
              if (hitBeam) {
                score -= 1450 * urgency;
              }
            }
          }

          // 2. Gates optimization
          if (nearestRow && bestGate) {
            for (const g of nearestRow) {
              if (Math.abs(cx - g.x) < 1.45) {
                score += g === bestGate ? 480 : -420;
              }
            }
          }

          // 3. Barrels (break reward barrels, dodge close unbroken ones)
          for (const bar of this.barrels) {
            if (bar.z < PLAYER_Z - 30 || bar.z > PLAYER_Z + 0.5) continue;
            const tHit = Math.max(0, (PLAYER_Z - bar.z) / Math.max(1, roadSpeed));
            if (bar.z > PLAYER_Z - 3.6 && bar.hp > estDps * 0.45) {
              if (Math.abs(cx - bar.x) < 1.45) score -= 700;
            } else if (bar.hp < estDps * Math.max(0.45, tHit * 0.98)) {
              const rewardBonus = bar.reward.kind === 'weapon' ? 320 : 250;
              score += Math.max(0, 1 - Math.abs(cx - bar.x) / 1.35) * rewardBonus;
            }
          }

          // 4. Mild enemy wave alignment
          if (nearestEnemyWeight > 0) {
            score += Math.max(0, 1 - Math.abs(cx - enemyAimX) / 2.2) * 90;
          }

          if (score > bestScore) {
            bestScore = score;
            bestX = cx;
          }
        }
        this.autoplayDesiredX = bestX;
      }

      const diff = this.autoplayDesiredX - this.targetX;
      const step = Math.min(Math.abs(diff), 10.2 * dt);
      this.targetX = this.clampX(this.targetX + Math.sign(diff) * step);
      return;
    }

    if (this.status === 'boss') {
      const bestX = this.bossController.computeAutoplayTargetX(this.playerX, PLAYER_Z);
      const diff = bestX - this.targetX;
      const step = Math.min(Math.abs(diff), 9.8 * dt);
      this.targetX = this.clampX(this.targetX + Math.sign(diff) * step);
      return;
    }

    if (this.status === 'siege' || this.status === 'defense') {
      let shotguns = 0;
      let heavies = 0;
      let motos = 0;
      let allies = 0;
      let enemyMechs = 0;
      for (const u of this.siegeUnits) {
        if (u.side === 'ally') {
          allies++;
          if (u.kind === 'shotgunner') shotguns++;
          else if (u.kind === 'heavy') heavies++;
          else if (u.kind === 'moto') motos++;
        } else if (u.kind === 'mech') {
          enemyMechs++;
        }
      }
      if (motos === 0 && heavies === 0) {
        if (this.energy >= SIEGE_UNITS.moto.cost) {
          this.deploySiegeUnit('moto');
        }
      } else if (shotguns < 1) {
        if (this.energy >= SIEGE_UNITS.shotgunner.cost) {
          this.deploySiegeUnit('shotgunner');
        }
      } else if (heavies < 1) {
        if (this.energy >= SIEGE_UNITS.heavy.cost) {
          this.deploySiegeUnit('heavy');
        }
      } else if (motos < 2 || enemyMechs > 0) {
        if (this.energy >= SIEGE_UNITS.moto.cost) {
          this.deploySiegeUnit('moto');
        }
      } else if (shotguns < 2) {
        if (this.energy >= SIEGE_UNITS.shotgunner.cost) {
          this.deploySiegeUnit('shotgunner');
        }
      } else if (this.energy >= SIEGE_UNITS.heavy.cost) {
        this.deploySiegeUnit('heavy');
      } else if (
        this.getCurrentRegion().level <= 1 &&
        allies === 0 &&
        this.energy >= SIEGE_UNITS.marine.cost
      ) {
        this.deploySiegeUnit('marine');
      }
    }
  }

  private triggerDefenseVictory(): void {
    if (this.status !== 'defense' && this.status !== 'capital_td') return;
    const wasCapitalTd = this.status === 'capital_td';
    this.status = 'victory';
    this.lastOutcomeKind = 'defense_win';
    this.clearActiveProjectiles();
    this.toastText = null;
    this.toastTimer = 0;

    const targetId = this.defenseZoneId ?? this.campaign.underAttackZoneId;
    if (targetId && !this.campaign.defendedZones.includes(targetId)) {
      this.campaign.defendedZones.push(targetId);
    }
    this.campaign.underAttackZoneId = null;
    this.saveCampaign();

    const found = this.findZoneById(targetId);
    const zoneLvl = found ? found.zone.level : 1;
    const pIdx = found ? found.planetIdx : this.campaign.selectedPlanetIndex;
    this.squadCount = wasCapitalTd
      ? Math.max(1, Math.ceil(this.capitalTd.coreHp / 100))
      : Math.max(1, this.siegeUnits.filter((u) => u.side === 'ally').length);
    this.score += 500 + zoneLvl * 250;
    this.addCoins(35 + zoneLvl * 16 + pIdx * 32);
    this.vfx.spawnBurst(0, 2.4, DEFENSE_WALL_Z - 1.5, 0x38bdf8, 28);
    if (found && this.inCapitalGauntlet && wasCapitalTd) {
      const planet = CAMPAIGN_PLANETS[found.planetIdx];
      const cap = getZoneCapitalCity(found.zone);
      if (!this.campaign.conqueredCities.includes(cap.id)) {
        this.campaign.conqueredCities.push(cap.id);
      }
      this.inCapitalGauntlet = false;
      this.capitalBossPhase = false;
      this.saveCampaign();
      if (planet.id !== 'nexo' && !this.qaCampaign && !this.isPreviewMode()) {
        this.sound.playVictory();
        this.flushTelemetry('victory');
        this.startCapitalComic(planet.id, 'capital_victory', 'capital_victory');
        return;
      }
      if (
        planet.id === 'nexo' &&
        isPlanetConquered(planet, this.campaign.conqueredCities, this.campaign.defendedZones) &&
        !this.qaCampaign &&
        !this.isPreviewMode()
      ) {
        this.sound.playVictory();
        this.flushTelemetry('victory');
        this.startFinaleComic('finale');
        return;
      }
    }
    const ownedPlanet =
      found &&
      isPlanetConquered(
        CAMPAIGN_PLANETS[found.planetIdx],
        this.campaign.conqueredCities,
        this.campaign.defendedZones
      );
    if (found && ownedPlanet) {
      const planetName = tPlace(CAMPAIGN_PLANETS[found.planetIdx].name).toUpperCase();
      if (found.planetIdx + 1 < CAMPAIGN_PLANETS.length) {
        this.showToast(
          t('toast_planet_unlocked', {
            planet: planetName,
            next: tPlace(CAMPAIGN_PLANETS[found.planetIdx + 1].name).toUpperCase()
          })
        );
      } else {
        this.showToast(t('toast_planet_freed', { planet: planetName }));
      }
    } else {
      this.showToast(t('toast_defense_won'));
    }
    this.sound.playVictory();
    this.flushTelemetry('victory');
    if (
      found &&
      ownedPlanet &&
      found.planetIdx === 0 &&
      !this.qaCampaign &&
      !this.isPreviewMode() &&
      !this.hasSeenTutorial('galaxy_travel')
    ) {
      this.returnToMap(false, false);
      this.triggerTutorial('galaxy_travel');
      this.emitHud();
      return;
    }
    if (
      !ownedPlanet &&
      found &&
      found.zone.index === 0 &&
      !this.qaCampaign &&
      !this.isPreviewMode() &&
      !(this.campaign.seenSectorComics ?? []).includes(CAMPAIGN_PLANETS[pIdx].id)
    ) {
      const planetId = CAMPAIGN_PLANETS[pIdx].id;
      this.campaign.seenSectorComics = [...(this.campaign.seenSectorComics ?? []), planetId];
      this.saveCampaign();
      this.startSectorComic(planetId, 'sector');
      return;
    }
    if (
      !ownedPlanet &&
      this.campaign.defendedZones.length === 1 &&
      !this.qaCampaign &&
      !this.isPreviewMode() &&
      !this.hasSeenTutorial('planet_regions')
    ) {
      this.returnToMap(true);
      this.triggerTutorial('planet_regions');
      this.emitHud();
      return;
    }
    this.emitHud();
  }

  private triggerVictory(): void {
    if (this.status !== 'playing' && this.status !== 'boss' && this.status !== 'siege') return;
    this.status = 'victory';
    this.clearActiveProjectiles();
    this.toastText = null;
    this.toastTimer = 0;

    const zone = this.getCurrentRegion();
    const city = this.getCurrentCity();
    this.lastOutcomeKind = city.isCitadel ? 'citadel' : 'city';

    const wasZoneComplete = isZoneConquered(zone, this.campaign.conqueredCities);
    if (!this.campaign.conqueredCities.includes(city.id)) {
      this.campaign.conqueredCities.push(city.id);
    }
    const isNowComplete = isZoneConquered(zone, this.campaign.conqueredCities);
    let triggeredCounterattack = false;
    if (!wasZoneComplete && isNowComplete && !this.campaign.defendedZones.includes(zone.id)) {
      this.campaign.underAttackZoneId = zone.id;
      triggeredCounterattack = true;
    }
    this.syncPassiveTimers();
    this.saveCampaign();

    const globalLvl = this.getGlobalCityNumber();
    const clearBonus = (city.isCitadel ? 450 : 250) + globalLvl * 150 + this.squadCount * 35;
    this.score += clearBonus;
    const baseCoins = this.getCityClearBaseCoins();
    this.addCoins(city.isCitadel ? Math.round(baseCoins * 1.35) : baseCoins);
    if (triggeredCounterattack) {
      this.sound.playWarTrumpet(false);
      this.showToast(t('toast_enemy_attacks', { zone: zone.name.toUpperCase() }));
    } else {
      this.sound.playVictory();
    }
    const isFirstLevelUnupgraded =
      !city.isCitadel &&
      this.campaign.selectedPlanetIndex === 0 &&
      this.campaign.selectedRegionIndex === 0 &&
      this.campaign.selectedTerritoryIndex === 0 &&
      this.campaign.selectedCityIndex === 0 &&
      this.meta.startSquadLevel === 0 &&
      this.meta.damageLevel === 0 &&
      this.meta.fireRateLevel === 0;
    if (!city.isCitadel && (!this.hasSeenTutorial('postgame_upgrades') || isFirstLevelUnupgraded)) {
      if (!this.qaCampaign && !this.isPreviewMode()) {
        const minUpgradeCost = Math.min(
          getUpgradeCost('squad', this.meta),
          getUpgradeCost('damage', this.meta),
          getUpgradeCost('fireRate', this.meta)
        );
        if (this.meta.coins < minUpgradeCost) {
          this.addCoins(minUpgradeCost - this.meta.coins);
        }
        if (isFirstLevelUnupgraded && this.hasSeenTutorial('postgame_upgrades')) {
          this.campaign.seenTutorials = (this.campaign.seenTutorials ?? []).filter(
            (s) => s !== 'postgame_upgrades'
          );
          this.saveCampaign();
        }
      }
      this.triggerTutorial('postgame_upgrades');
    } else if (city.isCitadel && !triggeredCounterattack && !this.hasSeenTutorial('exit_to_map')) {
      this.triggerTutorial('exit_to_map');
    }
    this.flushTelemetry('victory');
    this.emitHud();
  }

  private triggerGameOver(): void {
    if (
      this.status !== 'playing' &&
      this.status !== 'boss' &&
      this.status !== 'siege' &&
      this.status !== 'defense' &&
      this.status !== 'capital_td'
    ) {
      return;
    }
    this.clearActiveProjectiles();
    this.toastText = null;
    this.toastTimer = 0;
    if (
      this.activeTutorial === 'runner_controls' ||
      this.activeTutorial === 'siege_basics' ||
      this.activeTutorial === 'td_basics'
    ) {
      this.activeTutorial = null;
    }
    let salvageRatio = 0.25;
    if (this.inCapitalGauntlet) {
      this.inCapitalGauntlet = false;
      this.capitalBossPhase = false;
      const zone = this.getCurrentRegion();
      if (!this.isPreviewMode() && !this.campaign.defendedZones.includes(zone.id)) {
        const cap = getZoneCapitalCity(zone);
        this.campaign.conqueredCities = this.campaign.conqueredCities.filter((id) => id !== cap.id);
        this.campaign.defendedZones = this.campaign.defendedZones.filter((id) => id !== zone.id);
        this.campaign.underAttackZoneId = null;
        this.campaign.selectedTerritoryIndex = zone.territories.length - 1;
        this.campaign.selectedCityIndex = 2;
        this.saveCampaign();
        this.showToast(t('toast_capital_failed'));
      }
      this.squadCount = 0;
      this.lastOutcomeKind = this.status === 'capital_td' ? 'defense_loss' : 'runner_loss';
      salvageRatio = 0.35;
    } else if (this.status === 'defense' || this.status === 'capital_td') {
      salvageRatio =
        this.status === 'capital_td'
          ? 0.45
          : this.defenseKilled / Math.max(1, this.defenseEnemiesTotal);
      const targetId = this.defenseZoneId ?? this.campaign.underAttackZoneId;
      const found = this.findZoneById(targetId);
      if (found) {
        const cap = getZoneCapitalCity(found.zone);
        this.campaign.conqueredCities = this.campaign.conqueredCities.filter((id) => id !== cap.id);
        this.campaign.selectedPlanetIndex = found.planetIdx;
        this.campaign.selectedRegionIndex = found.zoneIdx;
        this.campaign.selectedTerritoryIndex = found.zone.territories.length - 1;
        this.campaign.selectedCityIndex = 2;
      }
      this.campaign.underAttackZoneId = null;
      this.saveCampaign();
      this.squadCount = 0;
      this.lastOutcomeKind = 'defense_loss';
    } else {
      if (this.status === 'siege') {
        const dealt = 1 - this.bastionHp / Math.max(1, this.bastionMaxHp);
        salvageRatio = 0.6 + 0.4 * dealt;
      } else if (this.status === 'boss') {
        const bs = this.bossController.getHudState();
        const dealt = 1 - bs.hp / Math.max(1, bs.maxHp);
        salvageRatio = 0.65 + 0.35 * dealt;
      } else {
        salvageRatio = this.distanceTraveled / Math.max(1, this.levelDef.totalDistance);
      }
      this.lastOutcomeKind = 'runner_loss';
    }
    const baseWinCoins = this.getCityClearBaseCoins();
    const salvageCoins = Math.round(baseWinCoins * Math.max(0.25, Math.min(1, salvageRatio)) * 0.45);
    if (salvageCoins > 0) {
      this.addCoins(salvageCoins);
      if (!this.toastText) {
        this.showToast(t('toast_salvage', { amount: salvageCoins }));
      }
    }
    this.status = 'gameover';
    this.sound.playGameOver();
    this.flushTelemetry('gameover');
    this.emitHud();
  }

  private updateBullets(dt: number): void {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      if (!b) break;
      b.life -= dt;
      const stepCount = Math.min(4, Math.max(1, Math.ceil(Math.abs(b.vz * dt) / 0.52)));
      const subDt = dt / stepCount;
      let removeBullet = b.life <= 0;

      for (let s = 0; s < stepCount && !removeBullet; s++) {
        b.group.position.x += b.vx * subDt;
        b.group.position.z += b.vz * subDt;
        if (b.group.position.z < BULLET_MAX_Z) {
          removeBullet = true;
          break;
        }
        const bx = b.group.position.x;
        const bz = b.group.position.z;

        for (let j = this.barrels.length - 1; j >= 0; j--) {
          const bar = this.barrels[j];
          if (b.hitIds.has(bar.id)) continue;
          if (Math.abs(bx - bar.x) < 1.18 && Math.abs(bz - bar.z) < 0.98) {
            b.hitIds.add(bar.id);
            b.pierceLeft--;
            bar.hp -= b.damage;
            bar.squish = 1;
            bar.visual.setHp(bar.hp);
            bar.visual.flash();
            this.vfx.spawnImpactRing(bx, 1.05, bar.z + 0.85, b.color, 1.55);
            this.sound.playBarrelHit();

            if (bar.hp <= 0) {
              this.vfx.spawnBurst(bar.x, 0.9, bar.z, 0x94a3b8, 14);
              this.vfx.spawnImpactRing(bar.x, 1.0, bar.z, 0xfef08a, 2.8);
              this.scene.remove(bar.visual.group);
              this.barrels.splice(j, 1);
              this.score += 60;
              this.addCoins(1);
              this.bumpCombo();
              this.shakeTime = Math.max(this.shakeTime, 0.1);
              this.sound.playBarrelBreak();
              this.applyBarrelReward(bar.reward, bar.x, bar.z);
            }

            if (b.pierceLeft <= 0) {
              removeBullet = true;
              break;
            }
          }
        }

        if (!removeBullet) {
          for (const gate of this.gates) {
            if (
              !gate.shootable ||
              gate.consumed ||
              gate.op === 'div' ||
              gate.op === 'mul' ||
              b.hitIds.has(gate.id)
            ) {
              continue;
            }
            if (Math.abs(bx - gate.x) < 2.05 && Math.abs(bz - gate.z) < 0.65) {
              b.hitIds.add(gate.id);
              b.pierceLeft--;
              gate.hitAccumulator += b.damage;
              this.vfx.spawnImpactRing(bx, 1.25, gate.z + 0.2, 0x7dd3fc, 1.3);
              const gateStep = 22 + this.getGlobalCityNumber() * 5;
              let changed = false;
              while (gate.hitAccumulator >= gateStep) {
                gate.hitAccumulator -= gateStep;
                if (gate.op === 'sub') {
                  gate.value -= 1;
                  if (gate.value <= 0) {
                    gate.op = 'add';
                    gate.value = Math.abs(gate.value) + 1;
                  }
                  changed = true;
                } else if (gate.op === 'add' && gate.value < 25) {
                  gate.value += 1;
                  changed = true;
                }
              }
              if (changed) {
                gate.visual.update(gate.op, gate.value);
              }
              if (b.pierceLeft <= 0) {
                removeBullet = true;
                break;
              }
            }
          }
        }

        if (!removeBullet) {
          for (let k = this.enemies.length - 1; k >= 0; k--) {
            const en = this.enemies[k];
            if (b.hitIds.has(en.id)) continue;
            const dx = bx - en.x;
            const dz = bz - en.z;
            if (dx * dx + dz * dz < (en.radius + 0.34) * (en.radius + 0.34)) {
              b.hitIds.add(en.id);
              b.pierceLeft--;
              en.hp -= b.damage;
              en.hitFlash = 0.08;
              en.z -= 0.18;
              this.vfx.spawnImpactRing(bx, 1.1, en.z + 0.3, b.color, 1.2);

              if (en.hp <= 0) {
                this.vfx.spawnBurst(en.x, 1.0, en.z, this.getPlanetEnemyColor(), 8);
                this.vfx.spawnTumble(en.rig.root, 1);
                this.enemies.splice(k, 1);
                this.bumpCombo();
                if (++this.runnerCoinKillCounter % 2 === 0) this.addCoins(1);
                this.score += 25 + Math.min(50, this.combo * 2);
                this.sound.playEnemyPop();
              }

              if (b.pierceLeft <= 0) {
                removeBullet = true;
                break;
              }
            }
          }
          if (this.status === 'boss' && !removeBullet) {
            const bossHit = this.bossController.handleBulletHit(bx, bz, b.damage, b.hitIds);
            if (bossHit !== 'miss') {
              if (this.bullets[i] !== b) break;
              if (bossHit === 'absorb') {
                removeBullet = true;
              } else {
                b.pierceLeft--;
                if (b.pierceLeft <= 0) {
                  removeBullet = true;
                }
              }
            }
          }
        }
      }

      if (removeBullet) {
        this.scene.remove(b.group);
        this.bullets.splice(i, 1);
      }
    }
  }

  private updateWorldEntities(dt: number, scrollDelta: number): void {
    const roadSpeed = scrollDelta / Math.max(dt, 0.001);

    for (let i = this.barrels.length - 1; i >= 0; i--) {
      const bar = this.barrels[i];
      bar.z += scrollDelta;
      bar.visual.group.position.z = bar.z;
      bar.visual.setBadgeOpacity(THREE.MathUtils.clamp((bar.z + 82) / 24, 0, 1));
      bar.visual.preview.rotation.y += dt * 2.1;
      bar.visual.preview.position.y = 2.34 + Math.sin(this.animClock * 4.2 + i) * 0.11;

      if (bar.squish > 0) {
        bar.squish = Math.max(0, bar.squish - dt * 9);
        const s = 1 + bar.squish * 0.08;
        bar.visual.rollPivot.scale.set(s, 1 / s, s);
        bar.visual.rollPivot.position.z = -bar.squish * 0.16;
        bar.visual.rollPivot.rotation.x = -bar.squish * 0.12;
      } else {
        bar.visual.rollPivot.position.z = 0;
        bar.visual.rollPivot.rotation.x = 0;
      }

      const barTouched = this.findHitSoldiers(
        (mx, mz) => Math.abs(mz - bar.z) < 0.85 && Math.abs(mx - bar.x) < 1.05
      );
      if (barTouched.length > 0) {
        const barVictims = this.findHitSoldiers(
          (mx, mz) => Math.abs(mz - bar.z) < 1.15 && Math.abs(mx - bar.x) < 1.32
        );
        this.vfx.spawnBurst(bar.x, 0.9, bar.z, 0x94a3b8, 12);
        this.scene.remove(bar.visual.group);
        this.barrels.splice(i, 1);
        this.killSpecificSoldiers(barVictims.length > 0 ? barVictims : barTouched, 0x94a3b8);
      } else if (bar.z > PLAYER_Z + 9) {
        this.scene.remove(bar.visual.group);
        this.barrels.splice(i, 1);
      }
    }

    for (let i = this.gates.length - 1; i >= 0; i--) {
      const gate = this.gates[i];
      gate.z += scrollDelta;
      gate.visual.group.position.z = gate.z;
      gate.visual.tick(dt);
    }

    for (let i = this.gates.length - 1; i >= 0; i--) {
      const gate = this.gates[i];
      if (gate.z > PLAYER_Z + 9) {
        this.scene.remove(gate.visual.group);
        this.gates.splice(i, 1);
      }
    }

    const rowConsumed = new Set<number>();
    for (const gate of this.gates) {
      if (gate.consumed || rowConsumed.has(gate.rowId)) continue;
      if (Math.abs(gate.z - PLAYER_Z) >= 0.72) continue;

      const rowGates = this.gates.filter(
        (g) => g.rowId === gate.rowId && !g.consumed && Math.abs(g.x - this.playerX) < 2.45
      );
      if (rowGates.length === 0) continue;

      let chosen = rowGates[0];
      if (rowGates.length > 1) {
        if (Math.abs(this.playerX) < 0.12) {
          const neg = rowGates.find((g) => !isGatePositive(g.op, g.value));
          chosen = neg ?? rowGates[0];
        } else {
          chosen = rowGates.reduce((best, g) =>
            Math.abs(g.x - this.playerX) < Math.abs(best.x - this.playerX) ? g : best
          );
        }
      }

      rowConsumed.add(chosen.rowId);
      chosen.consumed = true;
      this.applyGateEffect(chosen);
      for (let k = this.gates.length - 1; k >= 0; k--) {
        if (this.gates[k].rowId === chosen.rowId) {
          this.scene.remove(this.gates[k].visual.group);
          this.gates.splice(k, 1);
        }
      }
      break;
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const en = this.enemies[i];
      const activeCharge = en.z > -38 ? en.chargeSpeed : 0;
      en.z += (roadSpeed + activeCharge) * dt;

      let blockedByGate = false;
      for (const gate of this.gates) {
        if (!gate.consumed && gate.z > en.z && gate.z - en.z < 1.35) {
          en.z = gate.z - 1.35;
          blockedByGate = true;
        }
      }

      let vx = 0;
      if (!blockedByGate && activeCharge > 0 && en.z > -18) {
        const dx = this.playerX - en.x;
        const stepX = Math.sign(dx) * Math.min(Math.abs(dx), 1.55 * dt);
        en.x += stepX;
        vx = stepX / Math.max(dt, 0.001);
      }

      en.rig.setMode(activeCharge > 0 && !blockedByGate ? 'run' : 'idle');
      en.rig.update(dt);
      en.rig.root.position.set(en.x, 0, en.z);

      const targetYaw = Math.PI + Math.atan2(vx, Math.max(1.5, activeCharge || 2));
      en.rig.root.rotation.y += (targetYaw - en.rig.root.rotation.y) * Math.min(1, dt * 8);

      if (en.hitFlash > 0) {
        en.hitFlash -= dt;
        en.rig.root.scale.setScalar(1.08);
      } else {
        en.rig.root.scale.setScalar(1);
      }

      let closestIdx = -1;
      let closestDist = 0.85;
      const visibleCount = this.getVisibleSoldierCount();
      for (let s = 0; s < visibleCount; s++) {
        if (this.soldierInvuln[s] > 0) continue;
        const d = Math.hypot(this.soldierPosX[s] - en.x, PLAYER_Z + this.soldierPosZ[s] - en.z);
        if (d < closestDist) {
          closestDist = d;
          closestIdx = s;
        }
      }
      if (closestIdx >= 0) {
        const enemyCol = this.getPlanetEnemyColor();
        this.vfx.spawnBurst(en.x, 0.95, en.z, enemyCol, 7);
        this.scene.remove(en.rig.root);
        this.enemies.splice(i, 1);
        this.killSpecificSoldiers([closestIdx], enemyCol);
      } else if (en.z > PLAYER_Z + 9) {
        this.scene.remove(en.rig.root);
        this.enemies.splice(i, 1);
      }
    }

    for (let i = this.traps.length - 1; i >= 0; i--) {
      const tr = this.traps[i];
      tr.z += scrollDelta;
      if (tr.hitCooldown > 0) tr.hitCooldown -= dt;
      tr.visual.update(dt);

      if (tr.kind === 'sawBlade') {
        if (tr.speedX > 0 && tr.rangeX > 0) {
          tr.phase += dt * tr.speedX;
          tr.x = Math.max(-3.3, Math.min(3.3, tr.baseX + Math.sin(tr.phase) * tr.rangeX));
        }
        tr.visual.group.position.set(tr.baseX, 0, tr.z);
        tr.visual.setPhase?.(tr.x - tr.baseX);
      } else {
        if (tr.kind !== 'spinningLaser' && tr.kind !== 'swingingAxe' && tr.speedX > 0 && tr.rangeX > 0) {
          tr.phase += dt * tr.speedX;
          tr.x = Math.max(-3.3, Math.min(3.3, tr.baseX + Math.sin(tr.phase) * tr.rangeX));
        }
        tr.visual.group.position.set(tr.x, 0, tr.z);
      }

      if (tr.kind === 'mineCluster') {
        const triggerRadius = tr.width * 0.48 + 0.32;
        const triggeredBy = this.findHitSoldiers(
          (mx, mz) => Math.hypot(mx - tr.x, mz - tr.z) < triggerRadius
        );
        if (!tr.triggered && triggeredBy.length > 0) {
          tr.triggered = true;
          const blastRadius = tr.width * 0.56 + 0.55;
          const victims = this.findHitSoldiers(
            (mx, mz) => Math.hypot(mx - tr.x, mz - tr.z) < blastRadius
          );
          this.vfx.spawnBurst(tr.x, 0.7, tr.z, 0xf97316, 20);
          this.vfx.spawnImpactRing(tr.x, 0.35, tr.z, 0xf97316, 2.3);
          this.scene.remove(tr.visual.group);
          this.traps.splice(i, 1);
          this.killSpecificSoldiers(victims.length > 0 ? victims : triggeredBy, 0xf97316, t('toast_trap_mine'));
          this.recordTrapHit('mineCluster');
          continue;
        }
      } else if (tr.kind === 'cryoField') {
        const slowRadius = tr.width * 0.48 + 0.12;
        const spikeRadius = tr.width * 0.43 + 0.14;
        const entered = this.findHitSoldiers(
          (mx, mz) => Math.hypot(mx - tr.x, mz - tr.z) < slowRadius
        );
        if (entered.length > 0) {
          this.cryoSlowTimer = 1.4;
        }
        const victims = this.findHitSoldiers(
          (mx, mz) => Math.hypot(mx - tr.x, mz - tr.z) < spikeRadius
        );
        if (victims.length > 0 && tr.hitCooldown <= 0) {
          tr.hitCooldown = 0.45;
          const toast = tr.triggered ? undefined : t('toast_trap_ice');
          if (!tr.triggered) this.recordTrapHit('cryoField');
          tr.triggered = true;
          this.vfx.spawnBurst(tr.x, 0.55, tr.z, 0x38bdf8, 16);
          this.killSpecificSoldiers(victims, 0x38bdf8, toast);
        }
      } else if (tr.kind === 'lavaVent') {
        tr.phase += dt * 2.2;
        const erupting = Math.sin(tr.phase) > -0.05;
        tr.visual.setActive?.(erupting);
        if (erupting && tr.hitCooldown <= 0) {
          const hitRadius = tr.width * 0.44 + 0.18;
          const victims = this.findHitSoldiers(
            (mx, mz) => Math.hypot(mx - tr.x, mz - tr.z) < hitRadius
          );
          if (victims.length > 0) {
            const toast = tr.triggered ? undefined : t('toast_trap_geyser');
            if (!tr.triggered) this.recordTrapHit('lavaVent');
            tr.triggered = true;
            tr.hitCooldown = 0.45;
            this.vfx.spawnBurst(tr.x, 0.8, tr.z, 0xf97316, 18);
            this.killSpecificSoldiers(victims, 0xf97316, toast);
          }
        }
      } else if (tr.kind === 'lavaPit') {
        if (tr.hitCooldown <= 0) {
          const hitHalfW = tr.width * 0.45 + 0.14;
          const victims = this.findHitSoldiers(
            (mx, mz) => Math.abs(mz - tr.z) < 0.86 && Math.abs(mx - tr.x) < hitHalfW
          );
          if (victims.length > 0) {
            const toast = tr.triggered ? undefined : t('toast_trap_lava');
            if (!tr.triggered) this.recordTrapHit('lavaPit');
            tr.triggered = true;
            tr.hitCooldown = 0.45;
            this.vfx.spawnBurst(tr.x, 0.45, tr.z, 0xf97316, 16);
            this.killSpecificSoldiers(victims, 0xf97316, toast);
          }
        }
      } else if (tr.kind === 'spinningLaser') {
        tr.phase += dt * (tr.speedX || 2.0);
        tr.visual.setPhase?.(tr.phase);
        if (tr.hitCooldown <= 0) {
          const cosA = Math.cos(tr.phase);
          const sinA = Math.sin(tr.phase);
          const halfLen = tr.width * 0.5 + 0.16;
          const victims = this.findHitSoldiers((mx, mz) => {
            const dx = mx - tr.x;
            const dz = mz - tr.z;
            const proj = dx * cosA - dz * sinA;
            const perp = Math.abs(dx * sinA + dz * cosA);
            return (Math.abs(proj) <= halfLen && perp <= 0.34) || Math.hypot(dx, dz) < 0.52;
          });
          if (victims.length > 0) {
            const toast = tr.triggered ? undefined : t('toast_trap_rotlaser');
            if (!tr.triggered) this.recordTrapHit('spinningLaser');
            tr.triggered = true;
            tr.hitCooldown = 0.45;
            this.killSpecificSoldiers(victims, 0xe879f9, toast);
          }
        }
      } else if (tr.kind === 'swingingAxe') {
        tr.phase += dt * (tr.speedX || 2.5);
        const swingAngle = Math.sin(tr.phase) * 0.88;
        tr.visual.setPhase?.(swingAngle);
        const bladeX = tr.x + Math.sin(swingAngle) * 3.55;
        const bladeY = 4.35 - Math.cos(swingAngle) * 3.55;
        if (bladeY < 2.25 && tr.hitCooldown <= 0) {
          const victims = this.findHitSoldiers(
            (mx, mz) => Math.abs(mz - tr.z) < 0.54 && Math.abs(mx - bladeX) < 0.92
          );
          if (victims.length > 0) {
            const toast = tr.triggered ? undefined : t('toast_trap_axe');
            if (!tr.triggered) this.recordTrapHit('swingingAxe');
            tr.triggered = true;
            tr.hitCooldown = 0.45;
            this.vfx.spawnBurst(bladeX, 0.85, tr.z, 0x38bdf8, 16);
            this.killSpecificSoldiers(victims, 0x38bdf8, toast);
          }
        }
      } else if (tr.kind === 'plasmaArc') {
        if (tr.hitCooldown <= 0) {
          const hitHalfW = tr.width * 0.5 + 0.22;
          const victims = this.findHitSoldiers(
            (mx, mz) => Math.abs(mz - tr.z) < 0.44 && Math.abs(mx - tr.x) < hitHalfW
          );
          if (victims.length > 0) {
            const toast = tr.triggered ? undefined : t('toast_trap_plasma');
            if (!tr.triggered) this.recordTrapHit('plasmaArc');
            tr.triggered = true;
            tr.hitCooldown = 0.45;
            this.killSpecificSoldiers(victims, 0xe879f9, toast);
          }
        }
      } else if (tr.kind === 'laserBar') {
        if (tr.hitCooldown <= 0) {
          const hitHalfW = tr.width * 0.5 + 0.22;
          const victims = this.findHitSoldiers(
            (mx, mz) => Math.abs(mz - tr.z) < 0.42 && Math.abs(mx - tr.x) < hitHalfW
          );
          if (victims.length > 0) {
            const toast = tr.triggered ? undefined : t('toast_trap_laser');
            if (!tr.triggered) this.recordTrapHit('laserBar');
            tr.triggered = true;
            tr.hitCooldown = 0.45;
            this.killSpecificSoldiers(victims, 0xef4444, toast);
          }
        }
      } else if (tr.hitCooldown <= 0) {
        const victims = this.findHitSoldiers((mx, mz) => Math.hypot(mx - tr.x, mz - tr.z) < 1.02);
        if (victims.length > 0) {
          const toast = tr.triggered ? undefined : t('toast_trap_saw');
          if (!tr.triggered) this.recordTrapHit('sawBlade');
          tr.triggered = true;
          tr.hitCooldown = 0.45;
          this.killSpecificSoldiers(victims, 0xef4444, toast);
        }
      }

      if (tr.z > PLAYER_Z + 9) {
        this.scene.remove(tr.visual.group);
        this.traps.splice(i, 1);
      }
    }
  }

  private getCinematicBanner(
    planet: PlanetDef,
    region: RegionDef,
    city: CityDef
  ): CinematicBanner | null {
    if (this.status === 'landing') {
      if (this.activeLandingStage === 'capital') {
        return {
          stage: 'capital',
          tag: t('landing_tag_capital'),
          title: tPlace(planet.name).toUpperCase(),
          subtitle: t('landing_sub_capital')
        };
      }
      if (this.activeLandingStage === 'camp') {
        return {
          stage: 'camp',
          tag: t('landing_tag_camp'),
          title: tPlace(planet.name).toUpperCase(),
          subtitle: t('landing_sub_camp')
        };
      }
      return {
        stage: 'wilderness',
        tag: t('landing_tag_wilderness'),
        title: tPlace(planet.name).toUpperCase(),
        subtitle: t('landing_sub_wilderness')
      };
    }
    if (this.status === 'transition' && this.transitionStage === 'capital_breach' && !this.qaCampaign) {
      return {
        stage: 'capital_breach',
        tag: t('cine_breach_tag'),
        title: localizeCityName(city.name).toUpperCase(),
        subtitle: t('cine_breach_sub', { planet: tPlace(planet.name).toUpperCase() })
      };
    }
    if (this.status === 'transition' && this.transitionStage === 'boss_death' && !this.qaCampaign) {
      return {
        stage: 'boss_death',
        tag: t('cine_boss_dead_tag'),
        title: getPlanetFinalBossConfig(planet.id).name,
        subtitle: t('cine_boss_dead_sub', { planet: tPlace(planet.name).toUpperCase() })
      };
    }
    if (this.status === 'transition' && this.transitionStage === 'to_siege_cam' && !this.qaCampaign) {
      if (this.siegeTransitionIsCapital) {
        return {
          stage: 'siege_capital',
          tag: t('cine_cap_assault_tag'),
          title: localizeCityName(city.name).toUpperCase(),
          subtitle: t('cine_cap_assault_sub', { planet: tPlace(planet.name).toUpperCase() })
        };
      }
      return {
        stage: 'siege_city',
        tag: t('cine_city_assault_tag'),
        title: localizeCityName(city.name).toUpperCase(),
        subtitle: t('cine_city_assault_sub')
      };
    }
    if (this.status === 'defense' && this.defenseIntroTimer > 0) {
      return {
        stage: 'defense_alert',
        tag: t('cine_defense_tag'),
        title: t('cine_defense_title'),
        subtitle: t('cine_defense_sub', { zone: tPlace(region.name).toUpperCase() })
      };
    }
    if (this.status === 'capital_td' && this.capitalTd.introActive) {
      return {
        stage: 'capital_war',
        tag: t('cine_war_tag', { planet: tPlace(planet.name).toUpperCase() }),
        title: t('cine_war_title'),
        subtitle: t('cine_war_sub')
      };
    }
    return null;
  }

  private emitHud(): void {
    const planet = this.getCurrentPlanet();
    const region = this.getCurrentRegion();
    const territory = this.getCurrentTerritory();
    const city = this.getCurrentCity();
    const tdState = this.capitalTd.getHudState();
    const progress =
      this.status === 'space_travel'
        ? this.spaceTravel.progress
        : this.levelDef.totalDistance > 0
          ? Math.min(1, Math.max(0, this.distanceTraveled / this.levelDef.totalDistance))
          : 0;

    const attackedInfo = this.findZoneById(this.campaign.underAttackZoneId);

    if (this.previewPlanet !== null || this.previewAutoplay) {
      (window as unknown as Record<string, unknown>).__DROPBRIDGE_QA__ = {
        status: this.status,
        planet: planet.id,
        zone: region.index,
        zoneLevel: region.level,
        city: city.name,
        isCitadel: city.isCitadel,
        squadCount: this.squadCount,
        weapon: this.weapon,
        progress: Number(progress.toFixed(3)),
        bossHp: this.bossController.getHudState().hp,
        bossMaxHp: this.bossController.getHudState().maxHp,
        bastionHp: Math.ceil(this.bastionHp),
        bastionMaxHp: Math.ceil(this.bastionMaxHp),
        vanguardHp: Math.ceil(this.vanguardHp),
        vanguardMaxHp: this.vanguardMaxHp,
        coins: this.meta.coins,
        upgrades: [
          this.meta.startSquadLevel,
          this.meta.damageLevel,
          this.meta.fireRateLevel
        ],
        lastOutcomeKind: this.lastOutcomeKind
      };
    }

    const passiveNow = Date.now();
    if (this.status !== 'intro_comic' && this.activeTutorial !== this.lastSpokenTutorial) {
      this.lastSpokenTutorial = this.activeTutorial;
      if (this.activeTutorial && !this.qaCampaign) {
        this.voice.play(getTutorialVoice(this.activeTutorial).id);
      } else {
        this.voice.stop();
      }
    }
    const curPassive = this.getPlanetPassiveState(this.campaign.selectedPlanetIndex, passiveNow);
    const planetPendingCoins = CAMPAIGN_PLANETS.map(
      (_, idx) => this.getPlanetPassiveState(idx, passiveNow).pending
    );

    this.onHudUpdate({
      status: this.status,
      assetsReady: this.assetsReady,
      previewPlanet: this.previewPlanet,
      previewGalaxy: this.previewGalaxy,
      level: this.getGlobalCityNumber(),
      unlockedLevel: this.campaign.conqueredCities.length + 1,
      planetIndex: this.campaign.selectedPlanetIndex,
      planetName: planet.name,
      planetSubtitle: planet.subtitle,
      planetLore: planet.lore,
      regionIndex: this.campaign.selectedRegionIndex,
      regionLevel: region.level,
      regionName: region.name,
      regionDescription: region.description,
      territoryIndex: this.campaign.selectedTerritoryIndex,
      territoryName: territory.name,
      territoryDescription: territory.description,
      cityIndex: this.campaign.selectedCityIndex,
      cityName: city.name,
      cityBriefing: city.briefing,
      isCitadel: city.isCitadel,
      isPlanetCapital: isPlanetCapitalCity(region, this.campaign.selectedTerritoryIndex, city),
      conqueredCities: [...this.campaign.conqueredCities],
      defendedZones: [...this.campaign.defendedZones],
      underAttackZoneId: this.campaign.underAttackZoneId,
      underAttackZoneName: attackedInfo ? attackedInfo.zone.name : null,
      isDefenseMode: this.status === 'defense' || this.status === 'capital_td',
      defenseEnemiesLeft: Math.max(0, this.defenseEnemiesTotal - this.defenseKilled),
      defenseEnemiesTotal: this.defenseEnemiesTotal,
      tdScrap: tdState.scrap,
      tdWave: tdState.wave,
      tdMaxWaves: tdState.maxWaves,
      tdSelectedBuild: tdState.selectedBuild,
      tdEntranceName: tdState.entranceName,
      tdEnemiesLeft: tdState.enemiesLeft,
      tdPrepSec: tdState.prepSec,
      spaceTargetPlanetIndex: this.spaceTravel.targetPlanetIndex,
      spaceTargetPlanetName: this.spaceTravel.targetPlanetName,
      spaceHull: this.spaceTravel.hull,
      spaceMaxHull: this.spaceTravel.maxHull,
      spaceCollectedCoins: this.spaceTravel.collectedCoins,
      lastOutcomeKind: this.lastOutcomeKind,
      squadCount: this.squadCount,
      weaponLabel: t(`wpn_${this.weapon}`),
      progress,
      bossHp: this.bossController.getHudState().hp,
      bossMaxHp: this.bossController.getHudState().maxHp,
      bossHudLabel:
      this.status === 'boss' && this.capitalBossPhase && this.bossIntroName
        ? `👑 ${this.bossIntroName}`
        : this.bossController.getHudState().label,
      energy: this.energy,
      maxEnergy: this.maxEnergy,
      vanguardHp:
        this.status === 'capital_td' ? tdState.coreHp : Math.ceil(this.vanguardHp),
      vanguardMaxHp:
        this.status === 'capital_td' ? tdState.coreMaxHp : this.vanguardMaxHp,
      bastionHp: Math.ceil(this.bastionHp),
      bastionMaxHp: this.bastionMaxHp,
      score: this.score,
      coins: this.meta.coins,
      combo: this.combo,
      meta: { ...this.meta },
      muted: this.sound.isMuted(),
      toast: this.toastText,
      hasAdminBackup: this.hasAdminBackup(),
      passiveHourlyRate: curPassive.hourlyRate,
      passivePendingCoins: curPassive.pending,
      passiveElapsedSec: curPassive.elapsedSec,
      passivePopupNonce: this.passivePopupNonce,
      planetPendingCoins,
      landingStage: this.activeLandingStage,
      landingPhase: this.activeLandingPhase,
      cinematicVeilOpacity: this.cinematicVeilOpacity,
      cinematicVeilPlanetId: this.cinematicVeilPlanetId,
      cinematicBanner: this.getCinematicBanner(planet, region, city),
      bossIntroActive: this.status === 'boss' && this.bossIntroTimer > 0,
      bossIntroName: this.bossIntroName,
      bossIntroSubtitle: this.bossIntroSubtitle,
      bossIntroPlanetId: this.bossIntroPlanetId,
      bossIntroIsPlanetFinal: this.bossIntroIsPlanetFinal,
      introComicActive: this.status === 'intro_comic',
      introComicProgress: (this.introComicStep + 0.5) / Math.max(1, this.introComicPanelCount),
      introComicMode: this.introComicMode,
      introComicPlanetId: this.introComicPlanetId,
      introComicPanelCount: this.introComicPanelCount,
      unlockedComics: this.getUnlockedStoryComics(),
      activeTutorial: this.activeTutorial,
      cinematicReelIndex: this.cinematicReelIndex,
      galaxyRevealNonce: this.galaxyRevealNonce
    });
  }

  private postCampaignQa(payload: Record<string, unknown>): void {
    if (!this.isDevMode || !this.qaCampaign) return;
    fetch('/__campaign_qa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ timestamp: new Date().toISOString(), ...payload }),
      keepalive: true
    }).catch(() => {});
  }

  private handleQaCampaignMatchEnd(): void {
    if (!this.qaCampaign || this.qaFinished) return;
    const planetIdx = this.campaign.selectedPlanetIndex;
    const region = this.getCurrentRegion();
    const city = this.getCurrentCity();
    const pStat = this.qaStats.planetStats[planetIdx];
    const isDefenseMatch =
      this.lastOutcomeKind === 'defense_win' || this.lastOutcomeKind === 'defense_loss';

    this.qaStats.matches += 1;
    pStat.matches += 1;

    // Credit realistic x1 passive tribute accrued naturally during active play (zero ads)
    const passiveGain = Math.floor(this.qaPassiveCarry);
    if (passiveGain > 0) {
      this.qaPassiveCarry -= passiveGain;
      this.qaStats.passiveCoinsCollected += passiveGain;
      this.meta.coins += passiveGain;
    }

    // Spend earned coins greedily on cheapest upgrade (human-style balancing)
    const upgradeKeys: UpgradeKey[] = ['squad', 'damage', 'fireRate'];
    let bought = true;
    while (bought) {
      bought = false;
      let bestKey: UpgradeKey = 'squad';
      let bestCost = Infinity;
      for (const k of upgradeKeys) {
        const c = getUpgradeCost(k, this.meta);
        if (c < bestCost) {
          bestCost = c;
          bestKey = k;
        }
      }
      if (this.meta.coins >= bestCost) {
        bought = this.buyUpgrade(bestKey);
      }
    }

    if (this.status === 'gameover') {
      this.qaStats.losses += 1;
      pStat.losses += 1;
      if (isDefenseMatch) {
        this.qaStats.defensesLost += 1;
        pStat.defensesLost += 1;
      }
      this.qaStats.consecutiveLosses += 1;
      if (this.qaStats.consecutiveLosses > this.qaStats.maxConsecutiveLosses) {
        this.qaStats.maxConsecutiveLosses = this.qaStats.consecutiveLosses;
      }
      if (this.qaStats.consecutiveLosses === 3) {
        this.postCampaignQa({
          event: 'DIFFICULTY_SPIKE',
          planet: pStat.id,
          zone: region.index + 1,
          zoneLevel: region.level,
          city: city.name,
          mode: isDefenseMatch ? 'defense' : 'city',
          streak: 3,
          upgrades: [this.meta.startSquadLevel, this.meta.damageLevel, this.meta.fireRateLevel],
          coins: this.meta.coins,
          match: this.qaStats.matches
        });
      }
      if (this.qaNoAds) {
        const streak = this.qaStats.consecutiveLosses;
        if (streak === 6 || streak === 15 || streak === 30) {
          const wallEntry = {
            planet: pStat.id,
            zone: region.index + 1,
            city: city.name,
            streak,
            upgrades: [this.meta.startSquadLevel, this.meta.damageLevel, this.meta.fireRateLevel]
          };
          this.qaStats.walls.push(wallEntry);
          this.postCampaignQa({
            event: 'HARD_WALL',
            ...wallEntry,
            zoneLevel: region.level,
            mode: isDefenseMatch ? 'defense' : 'city',
            coins: this.meta.coins,
            match: this.qaStats.matches,
            totalGameSec: Math.round(this.qaStats.totalGameSec)
          });
        }
        if (streak >= 50) {
          this.postCampaignQa({
            event: 'UNBEATABLE_WALL',
            planet: pStat.id,
            zone: region.index + 1,
            zoneLevel: region.level,
            city: city.name,
            mode: isDefenseMatch ? 'defense' : 'city',
            streak,
            upgrades: [this.meta.startSquadLevel, this.meta.damageLevel, this.meta.fireRateLevel],
            coins: this.meta.coins,
            match: this.qaStats.matches,
            totalGameSec: Math.round(this.qaStats.totalGameSec),
            passiveCoinsCollected: this.qaStats.passiveCoinsCollected,
            planetStats: this.qaStats.planetStats.map((ps) => ({
              ...ps,
              gameSec: Math.round(ps.gameSec)
            }))
          });
          this.qaFinished = true;
          this.emitHud();
          return;
        }
      } else if (this.qaStats.consecutiveLosses >= 6) {
        const wallEntry = {
          planet: pStat.id,
          zone: region.index + 1,
          city: city.name,
          streak: this.qaStats.consecutiveLosses,
          upgrades: [this.meta.startSquadLevel, this.meta.damageLevel, this.meta.fireRateLevel]
        };
        this.qaStats.walls.push(wallEntry);
        this.postCampaignQa({
          event: 'HARD_WALL',
          ...wallEntry,
          zoneLevel: region.level,
          mode: isDefenseMatch ? 'defense' : 'city',
          coins: this.meta.coins,
          match: this.qaStats.matches
        });
        const lowestKey: UpgradeKey =
          this.meta.startSquadLevel <= this.meta.damageLevel &&
          this.meta.startSquadLevel <= this.meta.fireRateLevel
            ? 'squad'
            : this.meta.damageLevel <= this.meta.fireRateLevel
              ? 'damage'
              : 'fireRate';
        this.grantAdUpgrade(lowestKey);
        this.qaStats.adsUsed += 1;
        pStat.adsUsed += 1;
        this.qaStats.consecutiveLosses = 3;
      }
      this.qaMatchGameSec = 0;
      if (this.lastOutcomeKind === 'space_loss') {
        this.startSpaceTravel(this.pendingSpaceTargetIdx);
      } else {
        this.startCity();
      }
      return;
    }

    // Victory
    this.qaStats.wins += 1;
    pStat.wins += 1;
    this.qaStats.consecutiveLosses = 0;

    if (isDefenseMatch) {
      this.qaStats.defensesWon += 1;
      pStat.defensesWon += 1;
      this.postCampaignQa({
        event: 'DEFENSE_CLEARED',
        planet: pStat.id,
        zone: region.index + 1,
        zoneLevel: region.level,
        matches: this.qaStats.matches,
        upgrades: [this.meta.startSquadLevel, this.meta.damageLevel, this.meta.fireRateLevel],
        coins: this.meta.coins
      });
      if (
        isPlanetConquered(
          CAMPAIGN_PLANETS[planetIdx],
          this.campaign.conqueredCities,
          this.campaign.defendedZones
        )
      ) {
        this.postCampaignQa({
          event: 'PLANET_CLEARED',
          planet: pStat.id,
          planetStats: { ...pStat, gameSec: Math.round(pStat.gameSec) },
          totalMatches: this.qaStats.matches,
          totalGameSec: Math.round(this.qaStats.totalGameSec),
          passiveCoinsCollected: this.qaStats.passiveCoinsCollected,
          upgrades: [this.meta.startSquadLevel, this.meta.damageLevel, this.meta.fireRateLevel],
          coins: this.meta.coins
        });
        if (planetIdx + 1 < CAMPAIGN_PLANETS.length) {
          this.qaMatchGameSec = 0;
          this.startSpaceTravel(planetIdx + 1);
          return;
        }
      }
    }

    if (this.campaign.underAttackZoneId) {
      this.qaMatchGameSec = 0;
      this.startDefense();
      return;
    }

    const allConquered = CAMPAIGN_PLANETS.every((p) =>
      isPlanetConquered(p, this.campaign.conqueredCities, this.campaign.defendedZones)
    );
    if (allConquered) {
      this.qaFinished = true;
      this.qaMatchGameSec = 0;
      this.postCampaignQa({
        event: 'CAMPAIGN_COMPLETE',
        ...this.qaStats,
        totalGameSec: Math.round(this.qaStats.totalGameSec),
        planetStats: this.qaStats.planetStats.map((ps) => ({
          ...ps,
          gameSec: Math.round(ps.gameSec)
        })),
        finalUpgrades: [this.meta.startSquadLevel, this.meta.damageLevel, this.meta.fireRateLevel],
        finalCoins: this.meta.coins
      });
      this.emitHud();
      return;
    }

    this.qaMatchGameSec = 0;
    this.returnToMap(true);
    this.startCity();
  }

  private stepSimulation(dt: number): void {
    this.animClock += dt;
    this.env.updateAmbient(dt);
    if (this.previewAutoplay) {
      this.updateHumanAutoplay(dt);
    }

    if (
      this.isDevMode &&
      !this.qaCampaign &&
      this.telemetry.active &&
      (this.status === 'playing' ||
        this.status === 'boss' ||
        this.status === 'siege' ||
        this.status === 'defense')
    ) {
      if (this.status === 'siege' || this.status === 'defense') {
        this.telemetry.siegeEnergySum += this.energy;
        this.telemetry.siegeEnergySamples += 1;
        if (this.energy >= this.maxEnergy - 0.1) {
          this.telemetry.siegeEnergyCappedSec += dt;
        }
      }
      this.telemetry.sampleTimer += dt;
      if (this.telemetry.sampleTimer >= 0.5 && this.telemetry.trace.length < 180) {
        this.telemetry.sampleTimer = 0;
        const elapsed = Number(((performance.now() - this.telemetry.runStartMs) / 1000).toFixed(1));
        this.telemetry.trace.push({
          t: elapsed,
          s: this.status,
          x: Number(this.playerX.toFixed(2)),
          sq: this.squadCount,
          ...(this.status === 'siege' || this.status === 'defense'
            ? { e: Number(this.energy.toFixed(1)) }
            : {})
        });
      }
    }

    if (this.status === 'playing') {
      this.cryoSlowTimer = Math.max(0, this.cryoSlowTimer - dt);
      const steerMult = this.cryoSlowTimer > 0 ? 0.52 : 1;
      const keyDir = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
      if (keyDir !== 0) {
        this.targetX = this.clampX(this.targetX + keyDir * 8.8 * steerMult * dt);
      }

      this.playerX += (this.targetX - this.playerX) * Math.min(1, dt * 16 * steerMult);
      this.updateSquadFormationPhysics(dt);

      const isMounted = WEAPON_CONFIGS[this.weapon].mountedMoto;
      if (isMounted) {
        this.motoMount.frontWheel.rotation.x -= dt * 22;
        this.motoMount.rearWheel.rotation.x -= dt * 22;
      }

      for (const rig of this.soldierPool) {
        if (!rig.root.visible) break;
        rig.update(dt);
      }

      if (this.activeTutorial === 'runner_controls' && this.cinematicVeilOpacity <= 0.15) {
        this.runnerTutorialTimer += dt;
        if (
          (this.runnerTutorialTimer >= 2.2 && Math.abs(this.playerX) > 1.25) ||
          this.runnerTutorialTimer >= 7.5
        ) {
          this.dismissTutorial('runner_controls');
        }
      }

      const speedMult = isMounted ? 1.15 : 1;
      const scrollDelta = this.levelDef.scrollSpeed * speedMult * dt;
      this.distanceTraveled += scrollDelta;
      this.env.updateScroll(scrollDelta);

      this.processLevelSpawns();
      this.fireWeapons(dt);
      this.updateBullets(dt);
      this.updateWorldEntities(dt, scrollDelta);
      this.vfx.update(dt);

      if (
        this.distanceTraveled >= this.levelDef.totalDistance &&
        !this.hasObstaclesAhead() &&
        this.status === 'playing'
      ) {
        if (this.getCurrentCity().isCitadel) {
          this.startHorizonTransition();
        } else {
          this.startBossDuel();
        }
      }

      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.combo = 0;
      }

      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) this.toastText = null;
      }

      this.camBaseX += (this.playerX * 0.2 - this.camBaseX) * Math.min(1, dt * 6);
      this.camera.position.x = this.camBaseX;
      this.camera.position.y = RUNNER_CAM_POS.y;
    } else if (this.status === 'boss') {
      this.updateBossDuel(dt);
      this.vfx.update(dt);

      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) this.toastText = null;
      }
    } else if (this.status === 'transition') {
      this.updateTransition(dt);
      this.vfx.update(dt);

      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) this.toastText = null;
      }
    } else if (this.status === 'defense' && this.defenseIntroTimer > 0) {
      const prevIntro = this.defenseIntroTimer;
      this.defenseIntroTimer = Math.max(0, this.defenseIntroTimer - dt);
      const p = 1 - this.defenseIntroTimer / 2.3;
      const ease = p * p * (3 - 2 * p);
      if (prevIntro >= 2.3 && this.defenseIntroTimer < 2.3) {
        this.grading?.pulseChroma(0.0026);
      }
      this.cinScratchA.set(0, 4.6, -2.5);
      this.cinScratchB.set(0, 1.4, DEFENSE_SPAWN_Z + 4);
      this.camera.position.lerpVectors(this.cinScratchA, DEFENSE_CAM_POS, ease);
      this.camLookAt.lerpVectors(this.cinScratchB, DEFENSE_CAM_LOOK, ease);
      this.camera.lookAt(this.camLookAt);
      const defFov = THREE.MathUtils.lerp(35, 40, ease);
      if (Math.abs(this.camera.fov - defFov) > 0.05) {
        this.camera.fov = defFov;
        this.camera.updateProjectionMatrix();
      }
      this.defenseFortressVisual?.update(dt);
      for (const u of this.siegeUnits) {
        if (u.side === 'ally' && u.kind !== 'moto') u.rig.setMode('idle');
        u.rig.update(dt);
        if (u.side === 'enemy') {
          u.z += 2.6 * dt;
          u.rig.root.position.set(u.x, 0, u.z);
        }
      }
      if (this.defenseIntroTimer <= 0) {
        this.resetCameraLens();
        if (this.cinematicReelIndex !== null) {
          this.stepCinematicReel(1);
          return;
        }
      }
      this.vfx.update(dt);
    } else if (this.status === 'siege' || this.status === 'defense') {
      if (this.status === 'siege' && this.activeTutorial === 'siege_basics') {
        for (const u of this.siegeUnits) {
          if (u.kind !== 'moto') u.rig.setMode('idle');
          u.rig.update(dt);
        }
        this.vfx.update(dt);
      } else {
        this.updateSiege(dt);
        this.vfx.update(dt);
      }

      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) this.toastText = null;
      }
    } else if (this.status === 'capital_td') {
      if (
        !this.capitalTd.introActive &&
        !this.qaCampaign &&
        !this.isPreviewMode() &&
        !this.activeTutorial &&
        !this.hasSeenTutorial('td_basics')
      ) {
        this.triggerTutorial('td_basics');
        this.emitHud();
      }
      if (this.activeTutorial === 'td_basics') {
        this.vfx.update(dt);
      } else {
        const wasTdIntro = this.capitalTd.introActive;
        this.capitalTd.update(dt, this.previewAutoplay, this.camera);
        if (wasTdIntro && !this.capitalTd.introActive && this.cinematicReelIndex !== null) {
          this.stepCinematicReel(1);
          return;
        }
        this.vfx.update(dt);
      }

      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) this.toastText = null;
      }
    } else if (this.status === 'intro_comic') {
      this.introComicPanelTimer += dt;
      let shouldAdvance = false;
      if (this.comicVoicePostDelay > 0) {
        this.comicVoicePostDelay -= dt;
        if (this.comicVoicePostDelay <= 0) shouldAdvance = true;
      } else if (this.comicVoiceActive) {
        if (this.introComicPanelTimer >= 10.0) shouldAdvance = true;
      } else if (this.introComicPanelTimer >= 4.5) {
        shouldAdvance = true;
      }
      if (shouldAdvance) {
        if (this.introComicStep + 1 >= this.introComicPanelCount) {
          this.finishIntroComic();
        } else {
          this.enterComicPanel(this.introComicStep + 1);
          this.emitHud();
        }
      }
    } else if (this.status === 'landing') {
      this.planetLanding.update(dt, this.camera);
      this.cinematicVeilOpacity = this.planetLanding.veilOpacity;
      this.vfx.update(dt);
    } else if (this.status === 'space_travel') {
      const keyDir = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
      this.spaceTravel.update(dt, keyDir, this.previewAutoplay);
      const targetCamX = this.spaceTravel.shipX * 0.28;
      this.camera.position.x += (targetCamX - this.camera.position.x) * Math.min(1, dt * 6.5);
      const bobY = SPACE_CAM_POS.y + Math.sin(this.spaceTravel.progress * Math.PI * 16) * 0.08;
      this.camera.position.y += (bobY - this.camera.position.y) * Math.min(1, dt * 4.5);
      this.camera.position.z = SPACE_CAM_POS.z;
      this.camLookAt.set(this.spaceTravel.shipX * 0.16, SPACE_CAM_LOOK.y, SPACE_CAM_LOOK.z);
      this.camera.lookAt(this.camLookAt);
      this.camera.rotation.z = -this.spaceTravel.shipBank * 0.14;
      this.vfx.update(dt);

      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) this.toastText = null;
      }
    } else {
      this.vfx.update(dt);
    }

    // Universal post-camera screen shake across runner, boss, breach, boss_death, siege, defense & space
    if (
      this.shakeTime > 0 &&
      (this.status === 'playing' ||
        this.status === 'boss' ||
        this.status === 'transition' ||
        this.status === 'siege' ||
        this.status === 'defense' ||
        this.status === 'space_travel')
    ) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const amp = Math.min(1, this.shakeTime / 0.28);
      this.camera.position.x += (Math.random() - 0.5) * 0.28 * amp;
      this.camera.position.y += (Math.random() - 0.5) * 0.2 * amp;
    }
  }

  private loop = (now: number): void => {
    if (this.qaCampaign) {
      this.lastFrameTime = now;
      if (!this.assetsReady) {
        this.qaTimerId = window.setTimeout(() => this.loop(performance.now()), 16);
        return;
      }
      if (this.status === 'menu' && !this.qaFinished) {
        this.qaMatchGameSec = 0;
        this.startCity();
      }
      const frameStart = performance.now();
      let substeps = 0;
      while (!this.qaFinished && substeps < 9600 && performance.now() - frameStart < 145) {
        if (
          this.status === 'playing' ||
          this.status === 'boss' ||
          this.status === 'transition' ||
          this.status === 'siege' ||
          this.status === 'defense' ||
          this.status === 'capital_td' ||
          this.status === 'space_travel'
        ) {
          this.stepSimulation(1 / 60);
          this.qaMatchGameSec += 1 / 60;
          this.qaStats.totalGameSec += 1 / 60;
          const activePStat = this.qaStats.planetStats[this.campaign.selectedPlanetIndex];
          if (activePStat) activePStat.gameSec += 1 / 60;
          for (let pi = 0; pi < CAMPAIGN_PLANETS.length; pi++) {
            const hr = this.getPlanetPassiveState(pi).hourlyRate;
            if (hr > 0) this.qaPassiveCarry += (hr / 3600) * (1 / 60);
          }
          substeps++;
          if (this.qaMatchGameSec > 180) {
            this.qaStats.stalls += 1;
            const region = this.getCurrentRegion();
            const city = this.getCurrentCity();
            this.postCampaignQa({
              event: 'TIMEOUT_STALL',
              planet: this.getCurrentPlanet().id,
              zone: region.index + 1,
              city: city.name,
              status: this.status,
              match: this.qaStats.matches + 1
            });
            this.triggerGameOver();
          }
        } else if (this.status === 'victory' || this.status === 'gameover') {
          this.handleQaCampaignMatchEnd();
        } else {
          break;
        }
      }
      if (this.qaFinished || now - this.qaLastRenderMs >= 2000) {
        this.qaLastRenderMs = now;
        this.emitHud();
        this.composer.render();
      }
      if (!this.qaFinished) {
        this.qaTimerId = window.setTimeout(() => this.loop(performance.now()), 4);
      }
      return;
    }

    this.rafId = requestAnimationFrame(this.loop);

    if (this.status === 'menu') {
      const menuDt = Math.min(0.1, Math.max(0.001, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;
      let dirty = false;
      if (this.toastTimer > 0) {
        this.toastTimer -= menuDt;
        if (this.toastTimer <= 0) {
          this.toastTimer = 0;
          this.toastText = null;
          dirty = true;
        }
      }
      if (this.cinematicVeilOpacity > 0) {
        this.cinematicVeilOpacity = Math.max(0, this.cinematicVeilOpacity - menuDt * 2.2);
        dirty = true;
      }
      if (this.getPlanetPassiveState(this.campaign.selectedPlanetIndex).hourlyRate > 0) {
        this.passiveTickTimer += menuDt;
        if (this.passiveTickTimer >= 1.0) {
          this.passiveTickTimer = 0;
          dirty = true;
        }
      }
      if (dirty) this.emitHud();
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;
    let veilChanged = false;
    if (this.status !== 'landing' && this.cinematicVeilOpacity > 0) {
      this.cinematicVeilOpacity = Math.max(0, this.cinematicVeilOpacity - dt * 2.4);
      veilChanged = true;
    }
    if (!this.adminPaused) {
      this.stepSimulation(dt);
    }
    this.grading.setBiome(this.getCurrentPlanet().id);
    this.grading.setSpaceMode(
      this.status === 'space_travel' ||
        (this.status === 'landing' && this.activeLandingPhase === 'approach')
    );
    this.grading.pass.enabled = true;
    this.grading.update(dt);
    if (
      veilChanged ||
      this.status === 'intro_comic' ||
      this.status === 'landing' ||
      this.status === 'playing' ||
      this.status === 'boss' ||
      this.status === 'transition' ||
      this.status === 'siege' ||
      this.status === 'defense' ||
      this.status === 'capital_td' ||
      this.status === 'space_travel'
    ) {
      this.emitHud();
    }
    this.composer.render();
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    if (this.qaTimerId !== null) {
      clearTimeout(this.qaTimerId);
      this.qaTimerId = null;
    }
    this.inputCleanup?.();
    this.inputCleanup = null;
    this.grading.dispose();
    this.composer.dispose();
    this.env.dispose();
    this.renderer.dispose();
  }
}
