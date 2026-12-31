import type { PlanetId } from './campaign';

export type WeaponKind =
  | 'rifle'
  | 'twin'
  | 'shotgun'
  | 'minigun'
  | 'moto'
  | 'laser';

export type GateOp = 'add' | 'sub' | 'mul' | 'div';

export type BarrelReward =
  | { kind: 'weapon'; weapon: WeaponKind; label: string }
  | { kind: 'squad'; amount: number; label: string };

export interface GateSpec {
  op: GateOp;
  value: number;
  shootable?: boolean;
}

export interface BarrelSpec {
  x: number;
  hp: number;
  reward: BarrelReward;
}

export interface EnemyGroupSpec {
  x: number;
  count: number;
  hp: number;
  spread?: number;
}

export type TrapKind =
  | 'laserBar'
  | 'sawBlade'
  | 'mineCluster'
  | 'cryoField'
  | 'lavaVent'
  | 'lavaPit'
  | 'plasmaArc'
  | 'spinningLaser'
  | 'swingingAxe';

export interface TrapSpec {
  kind: TrapKind;
  x: number;
  width?: number;
  speedX?: number;
  rangeX?: number;
  damage: number;
}

export type LevelEvent =
  | {
      atDistance: number;
      type: 'gatePair';
      left: GateSpec;
      right: GateSpec;
    }
  | {
      atDistance: number;
      type: 'barrelRow';
      barrels: BarrelSpec[];
    }
  | {
      atDistance: number;
      type: 'enemyWave';
      groups: EnemyGroupSpec[];
    }
  | {
      atDistance: number;
      type: 'trapRow';
      traps: TrapSpec[];
    };

export interface LevelDefinition {
  level: number;
  totalDistance: number;
  scrollSpeed: number;
  events: LevelEvent[];
}

export type GameStatus =
  | 'menu'
  | 'intro_comic'
  | 'landing'
  | 'playing'
  | 'boss'
  | 'transition'
  | 'siege'
  | 'defense'
  | 'capital_td'
  | 'space_travel'
  | 'victory'
  | 'gameover';

export type LandingStage = 'wilderness' | 'camp' | 'capital';
export type LandingPhase = 'approach' | 'descent' | 'disembark';
export type BossArchetype = 'striker' | 'mortar' | 'brawler' | 'shielder' | 'sweeper';

export type StoryComicId =
  | 'intro'
  | 'sector_valkar'
  | 'alert_valkar'
  | 'lib_valkar'
  | 'sector_kryos'
  | 'alert_kryos'
  | 'lib_kryos'
  | 'sector_pyros'
  | 'alert_pyros'
  | 'lib_pyros'
  | 'sector_nexo'
  | 'finale';

export interface StoryComicChapterDef {
  id: StoryComicId;
  chapterNum: number;
  mode: 'intro' | 'sector' | 'capital_alert' | 'capital_victory' | 'finale';
  planetId: PlanetId;
  panelCount: number;
  titleKey: string;
  lockHintKey: string;
}

export const STORY_COMIC_CHAPTERS: StoryComicChapterDef[] = [
  { id: 'intro', chapterNum: 1, mode: 'intro', planetId: 'valkar', panelCount: 8, titleKey: 'comic_ch_intro', lockHintKey: 'comic_lock_intro' },
  { id: 'sector_valkar', chapterNum: 2, mode: 'sector', planetId: 'valkar', panelCount: 4, titleKey: 'comic_ch_sector', lockHintKey: 'comic_lock_sector' },
  { id: 'alert_valkar', chapterNum: 3, mode: 'capital_alert', planetId: 'valkar', panelCount: 4, titleKey: 'comic_ch_alert', lockHintKey: 'comic_lock_alert' },
  { id: 'lib_valkar', chapterNum: 4, mode: 'capital_victory', planetId: 'valkar', panelCount: 6, titleKey: 'comic_ch_lib', lockHintKey: 'comic_lock_lib' },
  { id: 'sector_kryos', chapterNum: 5, mode: 'sector', planetId: 'kryos', panelCount: 4, titleKey: 'comic_ch_sector', lockHintKey: 'comic_lock_sector' },
  { id: 'alert_kryos', chapterNum: 6, mode: 'capital_alert', planetId: 'kryos', panelCount: 4, titleKey: 'comic_ch_alert', lockHintKey: 'comic_lock_alert' },
  { id: 'lib_kryos', chapterNum: 7, mode: 'capital_victory', planetId: 'kryos', panelCount: 6, titleKey: 'comic_ch_lib', lockHintKey: 'comic_lock_lib' },
  { id: 'sector_pyros', chapterNum: 8, mode: 'sector', planetId: 'pyros', panelCount: 4, titleKey: 'comic_ch_sector', lockHintKey: 'comic_lock_sector' },
  { id: 'alert_pyros', chapterNum: 9, mode: 'capital_alert', planetId: 'pyros', panelCount: 4, titleKey: 'comic_ch_alert', lockHintKey: 'comic_lock_alert' },
  { id: 'lib_pyros', chapterNum: 10, mode: 'capital_victory', planetId: 'pyros', panelCount: 6, titleKey: 'comic_ch_lib', lockHintKey: 'comic_lock_lib' },
  { id: 'sector_nexo', chapterNum: 11, mode: 'sector', planetId: 'nexo', panelCount: 4, titleKey: 'comic_ch_sector_nexo', lockHintKey: 'comic_lock_sector' },
  { id: 'finale', chapterNum: 12, mode: 'finale', planetId: 'nexo', panelCount: 8, titleKey: 'comic_ch_finale', lockHintKey: 'comic_lock_finale' }
];

export type TutorialStep =
  | 'runner_controls'
  | 'postgame_upgrades'
  | 'siege_basics'
  | 'exit_to_map'
  | 'district_unlocked'
  | 'planet_regions'
  | 'zone_passive'
  | 'td_basics'
  | 'galaxy_travel'
  | 'galaxy_passive'
  | 'galaxy_fast_travel';

export const CINEMATIC_REEL_ITEMS = [
  { id: 'intro_comic', label: '1/16 · Cómic Intro (8 viñetas)' },
  { id: 'landing_wilderness', label: '2/16 · Llegada 3D: Yermo (Valkar-IV)' },
  { id: 'landing_camp', label: '3/16 · Aterrizaje 3D: Campo Militar (Valkar-IV)' },
  { id: 'landing_capital', label: '4/16 · Aterrizaje 3D: Capital (Kryos-9)' },
  { id: 'boss_intro', label: '5/16 · Jefe Normal: Carta XXX (Valkar-IV)' },
  { id: 'siege_city', label: '6/16 · Asalto 3D: Ciudad (Valkar-IV)' },
  { id: 'siege_capital', label: '7/16 · Asalto 3D: Capital (Valkar-IV)' },
  { id: 'capital_breach', label: '8/16 · Brecha en la Puerta (Valkar-IV)' },
  { id: 'planet_boss', label: '9/16 · Jefe Final de Planeta (Pyros-Prime)' },
  { id: 'boss_death', label: '10/16 · Muerte del Soberano (Valkar-IV)' },
  { id: 'defense_alert', label: '11/16 · Contraataque: Trompeta (Kryos-9)' },
  { id: 'capital_war', label: '12/16 · Guerra Final: Intro TD (Pyros-Prime)' },
  { id: 'sector_comic', label: '13/16 · Cómic 1er Sector (Valkar-IV)' },
  { id: 'capital_alert_comic', label: '14/16 · Cómic Alerta Capital (Kryos-9)' },
  { id: 'capital_victory_comic', label: '15/16 · Cómic Liberación (Pyros-Prime)' },
  { id: 'finale_comic', label: '16/16 · Cómic Final: Nexo Zero Destruido (8)' }
] as const;

export interface CinematicBanner {
  stage:
    | 'wilderness'
    | 'camp'
    | 'capital'
    | 'siege_city'
    | 'siege_capital'
    | 'capital_breach'
    | 'boss_death'
    | 'defense_alert'
    | 'capital_war';
  tag: string;
  title: string;
  subtitle: string;
}

export type TdBuildKind = 'barricade' | 'gatling' | 'cryo' | 'mortar';

export interface TdBuildConfig {
  kind: TdBuildKind;
  label: string;
  cost: number;
  upgradeCost: number;
  repairCost?: number;
  icon: string;
}

export const TD_BUILD_CONFIGS: Record<TdBuildKind, TdBuildConfig> = {
  barricade: {
    kind: 'barricade',
    label: 'Barricada',
    cost: 35,
    upgradeCost: 45,
    repairCost: 20,
    icon: '🧱'
  },
  gatling: {
    kind: 'gatling',
    label: 'Gatling',
    cost: 45,
    upgradeCost: 60,
    icon: '🔫'
  },
  cryo: {
    kind: 'cryo',
    label: 'Láser Crio',
    cost: 65,
    upgradeCost: 80,
    icon: '❄️'
  },
  mortar: {
    kind: 'mortar',
    label: 'Mortero',
    cost: 95,
    upgradeCost: 105,
    icon: '💥'
  }
};

export type AdminLaunchMode =
  | 'runner'
  | 'boss'
  | 'siege'
  | 'defense'
  | 'capital_td'
  | 'space_travel'
  | 'landing_wilderness'
  | 'landing_camp'
  | 'landing_capital'
  | 'intro_comic'
  | 'sector_comic'
  | 'capital_gauntlet'
  | 'planet_boss'
  | 'capital_alert_comic'
  | 'capital_victory_comic'
  | 'finale_comic';

export interface AdminLaunchRequest {
  planetIndex: number;
  regionIndex: number;
  territoryIndex: number;
  cityIndex: number;
  mode: AdminLaunchMode;
  tdEntranceIndex: number;
  bossArchetype?: BossArchetype | 'auto';
  autoLevel: boolean;
}

export type UpgradeKey = 'squad' | 'damage' | 'fireRate';

export type MarineSkinId =
  | 'vanguard'
  | 'desert_commando'
  | 'arctic_ghost'
  | 'crimson_ops'
  | 'cyber_ronin'
  | 'golden_commander';

export interface MarineSkinDef {
  id: MarineSkinId;
  name: string;
  tagline: string;
  rarity: 'COMÚN' | 'RARA' | 'ÉPICA' | 'LEGENDARIA';
  priceCoins: number;
  damageBonusPct: number;
  bonusPlanetId: PlanetId | 'all' | null;
  bonusLabel: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  fatiguesHex: string;
  skinToneHex: string;
}

export const MARINE_SKINS: MarineSkinDef[] = [
  {
    id: 'vanguard',
    name: 'Vanguard Clásico',
    tagline: 'Infantería humana estándar',
    rarity: 'COMÚN',
    priceCoins: 0,
    damageBonusPct: 0,
    bonusPlanetId: null,
    bonusLabel: 'Estándar',
    primaryHex: '#3472dc',
    secondaryHex: '#214a96',
    accentHex: '#38bdf8',
    fatiguesHex: '#3b4858',
    skinToneHex: '#e0ab84'
  },
  {
    id: 'desert_commando',
    name: 'Comando Duna',
    tagline: 'Pañuelo táctico y camuflaje árido',
    rarity: 'RARA',
    priceCoins: 100_000,
    damageBonusPct: 20,
    bonusPlanetId: 'valkar',
    bonusLabel: '+20% Daño en Valkar-IV',
    primaryHex: '#c89a5b',
    secondaryHex: '#8c6334',
    accentHex: '#fbbf24',
    fatiguesHex: '#7c6a4d',
    skinToneHex: '#d69b72'
  },
  {
    id: 'arctic_ghost',
    name: 'Espectro Glacial',
    tagline: 'Cuello térmico y blindaje polar',
    rarity: 'RARA',
    priceCoins: 100_000,
    damageBonusPct: 20,
    bonusPlanetId: 'kryos',
    bonusLabel: '+20% Daño en Kryos-9',
    primaryHex: '#e8f1fa',
    secondaryHex: '#93c5fd',
    accentHex: '#22d3ee',
    fatiguesHex: '#647a92',
    skinToneHex: '#e5b89a'
  },
  {
    id: 'crimson_ops',
    name: 'Operaciones Carmesí',
    tagline: 'Visor nocturno cuádruple y aletas rojas',
    rarity: 'ÉPICA',
    priceCoins: 250_000,
    damageBonusPct: 20,
    bonusPlanetId: 'pyros',
    bonusLabel: '+20% Daño en Pyros-Prime',
    primaryHex: '#272c36',
    secondaryHex: '#b91c1c',
    accentHex: '#ff2a2a',
    fatiguesHex: '#1c2028',
    skinToneHex: '#d8a17c'
  },
  {
    id: 'cyber_ronin',
    name: 'Ronin Cuántico',
    tagline: 'Cresta neón y katana de energía',
    rarity: 'ÉPICA',
    priceCoins: 250_000,
    damageBonusPct: 20,
    bonusPlanetId: 'nexo',
    bonusLabel: '+20% Daño en Nexo Zero',
    primaryHex: '#1e1b4b',
    secondaryHex: '#7e22ce',
    accentHex: '#e879f9',
    fatiguesHex: '#23253e',
    skinToneHex: '#dba683'
  },
  {
    id: 'golden_commander',
    name: 'Comandante Dorado',
    tagline: 'Capa imperial carmesí y oro real',
    rarity: 'LEGENDARIA',
    priceCoins: 500_000,
    damageBonusPct: 50,
    bonusPlanetId: 'all',
    bonusLabel: '+50% Daño en TODOS los mapas',
    primaryHex: '#f1f5f9',
    secondaryHex: '#d99b1e',
    accentHex: '#facc15',
    fatiguesHex: '#1e2d4d',
    skinToneHex: '#dfa984'
  }
];

export const SHOP_AD_COINS_REWARD = 10_000;

export interface ShopCoinPackDef {
  id: string;
  name: string;
  coins: number;
  priceEur: string;
  badge?: string;
}

export const SHOP_COIN_PACKS: ShopCoinPackDef[] = [
  { id: 'pack_small', name: 'Pack Raro', coins: 100_000, priceEur: '1,99 €' },
  { id: 'pack_medium', name: 'Cofre Épico', coins: 250_000, priceEur: '3,99 €', badge: 'POPULAR' },
  { id: 'pack_large', name: 'Bóveda Legendaria', coins: 500_000, priceEur: '6,99 €', badge: 'MEJOR VALOR' }
];

export interface MetaUpgrades {
  coins: number;
  startSquadLevel: number;
  damageLevel: number;
  fireRateLevel: number;
  ownedSkins: MarineSkinId[];
  equippedSkin: MarineSkinId;
}

export const PASSIVE_VAULT_MAX_SEC = 3600;

export interface HudSnapshot {
  status: GameStatus;
  assetsReady: boolean;
  previewPlanet: PlanetId | null;
  previewGalaxy: boolean;
  level: number;
  unlockedLevel: number;
  planetIndex: number;
  planetName: string;
  planetSubtitle: string;
  planetLore: string;
  regionIndex: number;
  regionLevel: number;
  regionName: string;
  regionDescription: string;
  territoryIndex: number;
  territoryName: string;
  territoryDescription: string;
  cityIndex: number;
  cityName: string;
  cityBriefing: string;
  isCitadel: boolean;
  isPlanetCapital: boolean;
  conqueredCities: string[];
  defendedZones: string[];
  underAttackZoneId: string | null;
  underAttackZoneName: string | null;
  isDefenseMode: boolean;
  defenseEnemiesLeft: number;
  defenseEnemiesTotal: number;
  tdScrap: number;
  tdWave: number;
  tdMaxWaves: number;
  tdSelectedBuild: TdBuildKind;
  tdEntranceName: string;
  tdEnemiesLeft: number;
  tdPrepSec: number;
  spaceTargetPlanetIndex: number;
  spaceTargetPlanetName: string;
  spaceHull: number;
  spaceMaxHull: number;
  spaceCollectedCoins: number;
  lastOutcomeKind:
    | 'city'
    | 'citadel'
    | 'defense_win'
    | 'defense_loss'
    | 'runner_loss'
    | 'space_win'
    | 'space_loss';
  squadCount: number;
  weaponLabel: string;
  progress: number;
  bossHp: number;
  bossMaxHp: number;
  bossHudLabel: string;
  energy: number;
  maxEnergy: number;
  vanguardHp: number;
  vanguardMaxHp: number;
  bastionHp: number;
  bastionMaxHp: number;
  score: number;
  coins: number;
  combo: number;
  meta: MetaUpgrades;
  muted: boolean;
  toast: string | null;
  hasAdminBackup: boolean;
  passiveHourlyRate: number;
  passivePendingCoins: number;
  passiveElapsedSec: number;
  passivePopupNonce: number;
  planetPendingCoins: number[];
  landingStage: LandingStage;
  landingPhase: LandingPhase;
  cinematicVeilOpacity: number;
  cinematicVeilPlanetId: PlanetId;
  cinematicBanner: CinematicBanner | null;
  bossIntroActive: boolean;
  bossIntroName: string;
  bossIntroSubtitle: string;
  bossIntroPlanetId: PlanetId;
  bossIntroIsPlanetFinal: boolean;
  introComicActive: boolean;
  introComicProgress: number;
  introComicMode: 'intro' | 'sector' | 'capital_alert' | 'capital_victory' | 'finale';
  introComicPlanetId: PlanetId;
  introComicPanelCount: number;
  unlockedComics: StoryComicId[];
  activeTutorial: TutorialStep | null;
  cinematicReelIndex: number | null;
  galaxyRevealNonce: number;
}

export function getUpgradeCost(key: UpgradeKey, meta: MetaUpgrades): number {
  const lvl =
    key === 'squad'
      ? meta.startSquadLevel
      : key === 'damage'
        ? meta.damageLevel
        : meta.fireRateLevel;
  return Math.round(160 + lvl * 115 + Math.pow(lvl, 1.75) * 28);
}

export function getAdCoinsReward(meta: MetaUpgrades): number {
  const minCost = Math.min(
    getUpgradeCost('squad', meta),
    getUpgradeCost('damage', meta),
    getUpgradeCost('fireRate', meta)
  );
  return Math.max(110, Math.round((minCost * 0.42) / 10) * 10);
}

export function getEffectiveStartSquad(meta: MetaUpgrades): number {
  return Math.min(
    28,
    1 + Math.min(4, meta.startSquadLevel) + Math.floor(Math.max(0, meta.startSquadLevel - 4) / 2)
  );
}

export function getSkinDamageMult(skinId: MarineSkinId, planetId?: PlanetId): number {
  const skin = MARINE_SKINS.find((s) => s.id === skinId);
  if (!skin || skin.damageBonusPct <= 0) return 1;
  if (skin.bonusPlanetId === 'all') return 1 + skin.damageBonusPct / 100;
  if (planetId && skin.bonusPlanetId === planetId) return 1 + skin.damageBonusPct / 100;
  return 1;
}

export function getEffectiveDamageMult(meta: MetaUpgrades, planetId?: PlanetId): number {
  return (1 + meta.damageLevel * 0.085) * getSkinDamageMult(meta.equippedSkin, planetId);
}

export function getEffectiveFireRateMult(meta: MetaUpgrades): number {
  return (
    1 +
    Math.min(8, meta.fireRateLevel) * 0.05 +
    Math.max(0, meta.fireRateLevel - 8) * 0.038
  );
}

export function computeAdminRecommendedMeta(
  planetIndex: number,
  regionLevel: number,
  isCitadel: boolean
): MetaUpgrades {
  const tier = planetIndex * 6 + Math.max(0, regionLevel - 1) * 1.4 + (isCitadel ? 0.8 : 0);
  return {
    startSquadLevel: Math.max(1, Math.round(1 + tier * 1.0)),
    damageLevel: Math.max(1, Math.round(1 + tier * 1.12)),
    fireRateLevel: Math.max(1, Math.round(1 + tier * 0.95)),
    coins: Math.round(450 + tier * 520),
    ownedSkins: ['vanguard'],
    equippedSkin: 'vanguard'
  };
}

export interface WeaponStats {
  tier: number;
  label: string;
  fireInterval: number;
  damage: number;
  pellets: number;
  spreadAngle: number;
  bulletSpeed: number;
  pierce: number;
  color: number;
  mountedMoto: boolean;
}

export const WEAPON_CONFIGS: Record<WeaponKind, WeaponStats> = {
  rifle: {
    tier: 1,
    label: 'RIFLE DE PULSO',
    fireInterval: 0.175,
    damage: 8,
    pellets: 1,
    spreadAngle: 0,
    bulletSpeed: 56,
    pierce: 1,
    color: 0x67e8ff,
    mountedMoto: false
  },
  twin: {
    tier: 2,
    label: 'DOBLE PULSO',
    fireInterval: 0.17,
    damage: 5.5,
    pellets: 2,
    spreadAngle: 0.03,
    bulletSpeed: 60,
    pierce: 1,
    color: 0x7df9ff,
    mountedMoto: false
  },
  shotgun: {
    tier: 3,
    label: 'ESCOPETA IÓNICA',
    fireInterval: 0.24,
    damage: 6.5,
    pellets: 3,
    spreadAngle: 0.11,
    bulletSpeed: 54,
    pierce: 1,
    color: 0xffe066,
    mountedMoto: false
  },
  moto: {
    tier: 4,
    label: 'MOTO INTERCEPTORA',
    fireInterval: 0.14,
    damage: 6.5,
    pellets: 2,
    spreadAngle: 0.025,
    bulletSpeed: 66,
    pierce: 1,
    color: 0x38bdf8,
    mountedMoto: true
  },
  minigun: {
    tier: 5,
    label: 'CAÑÓN ROTATIVO',
    fireInterval: 0.075,
    damage: 8.0,
    pellets: 1,
    spreadAngle: 0.035,
    bulletSpeed: 68,
    pierce: 1,
    color: 0xfef08a,
    mountedMoto: false
  },
  laser: {
    tier: 6,
    label: 'LÁSER DE PLASMA',
    fireInterval: 0.14,
    damage: 8.5,
    pellets: 2,
    spreadAngle: 0.015,
    bulletSpeed: 78,
    pierce: 2,
    color: 0xc084fc,
    mountedMoto: true
  }
};
