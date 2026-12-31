import comicPanel1 from '../assets/intro/panel_1.jpg';
import comicPanel2 from '../assets/intro/panel_2.jpg';
import comicPanel3 from '../assets/intro/panel_3.jpg';
import comicPanel4 from '../assets/intro/panel_4.jpg';
import comicPanel5 from '../assets/intro/panel_5.jpg';
import comicPanel6 from '../assets/intro/panel_6.jpg';
import comicPanel7 from '../assets/intro/panel_7.jpg';
import comicPanel8 from '../assets/intro/panel_8.jpg';
import { SECTOR_COMIC_PANELS } from './sectorComicAssets';
import {
  CAPITAL_ALERT_PANELS,
  CAPITAL_VICTORY_PANELS,
  type CapitalComicPlanetId
} from './capitalComicAssets';
import { FINALE_COMIC_PANELS } from './finaleComicAssets';
import { getComicPanelVoice, getTutorialVoice } from './voiceScript';
import {
  formatNum,
  getCurrentLang,
  localizeCityName,
  onLanguageChange,
  SUPPORTED_LANGUAGES,
  t,
  tPlace,
  type LangCode
} from './i18n';
import {
  CAMPAIGN_PLANETS,
  getLowerLevelZonesProgress,
  getPlanetConqueredZonesCount,
  getTerritoryConqueredCount,
  getZoneConqueredTerritoriesCount,
  isDistrictUnlocked,
  isPlanetCapitalCity,
  isPlanetConquered,
  isPlanetUnlocked,
  isTerritoryConquered,
  isZoneConquered,
  isZoneUnlocked,
  SIEGE_UNITS,
  ZONE_TIER_STYLES,
  type SiegeUnitKind
} from './campaign';
import { GalaxyMapView } from './galaxyMap';
import { PlanetGlobeView } from './planetMap';
import { SkinShowcase } from './skinShowcase';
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
  SHOP_AD_COINS_REWARD,
  SHOP_COIN_PACKS,
  STORY_COMIC_CHAPTERS,
  TD_BUILD_CONFIGS,
  type AdminLaunchMode,
  type AdminLaunchRequest,
  type BossArchetype,
  type HudSnapshot,
  type MarineSkinDef,
  type MarineSkinId,
  type StoryComicChapterDef,
  type StoryComicId,
  type TdBuildKind,
  type TutorialStep,
  type UpgradeKey
} from './types';
import { ZoneTacticalMapView } from './zoneMap';

export interface UiHandlers {
  onStart: () => void;
  onStartDefense: () => void;
  onNextLevel: () => void;
  onRetry: () => void;
  onReturnMap: () => void;
  onToggleMute: () => void;
  onResetProgress: () => void;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onGrantAdUpgrade: (key: UpgradeKey) => void;
  onGrantAdCoins: (amount?: number) => void;
  onEquipSkin: (skinId: MarineSkinId) => void;
  onPurchaseSkin: (skinId: MarineSkinId) => void;
  onPurchaseCoinPack: (packId: string) => void;
  onSelectRegion: (regionIdx: number) => void;
  onSelectTerritory: (territoryIdx: number) => void;
  onSelectCity: (cityIdx: number) => void;
  onDeployUnit: (kind: SiegeUnitKind) => void;
  onSelectTdBuild: (kind: TdBuildKind) => void;
  onSkipTdPrep: () => void;
  onTravelToPlanet: (planetIdx: number) => void;
  onFastTravelToPlanet: (planetIdx: number) => void;
  onAdminSetPaused: (paused: boolean) => void;
  onAdminLaunch: (req: AdminLaunchRequest) => void;
  onAdminUnlockAll: () => void;
  onAdminGrantCoins: () => void;
  onAdminSimulatePassiveHour: () => void;
  onAdminRestoreBackup: () => void;
  onCollectPassiveCoins: (multiplier: 1 | 3) => void;
  onSkipLanding: () => void;
  onAdvanceComic: () => void;
  onReplayComic: (comicId: StoryComicId) => void;
  onDismissTutorial: (step?: TutorialStep) => void;
  onStartCinematicReel: (index?: number) => void;
  onStepCinematicReel: (delta: -1 | 1) => void;
  onReplayCinematicReel: () => void;
  onExitCinematicReel: () => void;
  onChangeLanguage: (lang: LangCode) => void;
}

export class GameUi {
  private stageEl = document.getElementById('game-stage')!;
  private hudEl = document.getElementById('hud')!;
  private hudSector = document.getElementById('hud-sector')!;
  private hudLevel = document.getElementById('hud-level')!;
  private hudProgress = document.getElementById('hud-progress')!;
  private hudProgressIcon = document.getElementById('hud-progress-icon')!;
  private hudCoins = document.getElementById('hud-coins')!;
  private hudScore = document.getElementById('hud-score')!;
  private hudRunnerSub = document.getElementById('hud-runner-sub')!;
  private hudSquad = document.getElementById('hud-squad')!;
  private hudCombo = document.getElementById('hud-combo')!;
  private hudComboVal = document.getElementById('hud-combo-val')!;
  private hudWeapon = document.getElementById('hud-weapon')!;

  private bossHud = document.getElementById('boss-hud')!;
  private bossNameLabel = document.getElementById('boss-name-label')!;
  private bossHpText = document.getElementById('boss-hp-text')!;
  private bossHpFill = document.getElementById('boss-hp-fill')!;
  private bossHpTrail = document.getElementById('boss-hp-trail')!;

  private siegeHud = document.getElementById('siege-hud')!;
  private vanguardNameLabel = document.getElementById('vanguard-name-label')!;
  private vanguardHpText = document.getElementById('vanguard-hp-text')!;
  private vanguardHpFill = document.getElementById('vanguard-hp-fill')!;
  private vanguardHpTrail = document.getElementById('vanguard-hp-trail')!;
  private bastionNameLabel = document.getElementById('bastion-name-label')!;
  private bastionHpText = document.getElementById('bastion-hp-text')!;
  private bastionHpFill = document.getElementById('bastion-hp-fill')!;
  private bastionHpTrail = document.getElementById('bastion-hp-trail')!;

  private siegeBar = document.getElementById('siege-bar')!;
  private energyFill = document.getElementById('energy-fill')!;
  private energyText = document.getElementById('energy-text')!;
  private deployButtons: HTMLButtonElement[];

  private tdBar = document.getElementById('td-bar')!;
  private tdScrapVal = document.getElementById('td-scrap-val')!;
  private tdWaveStatus = document.getElementById('td-wave-status')!;
  private tdSkipPrepBtn = document.getElementById('td-skip-prep-btn') as HTMLButtonElement;
  private tdBuildButtons: HTMLButtonElement[];

  private spaceHud = document.getElementById('space-hud')!;
  private spaceTargetLabel = document.getElementById('space-target-label')!;
  private spaceHullText = document.getElementById('space-hull-text')!;
  private spaceBonusCoins = document.getElementById('space-bonus-coins')!;

  private toastBanner = document.getElementById('toast-banner')!;
  private muteBtn = document.getElementById('mute-btn')!;
  private ingameAdminBtn = document.getElementById('ingame-admin-btn') as HTMLButtonElement;
  private cinematicReelBar = document.getElementById('cinematic-reel-bar')!;
  private reelPrevBtn = document.getElementById('reel-prev-btn') as HTMLButtonElement;
  private reelSelect = document.getElementById('reel-select') as HTMLSelectElement;
  private reelReplayBtn = document.getElementById('reel-replay-btn') as HTMLButtonElement;
  private reelNextBtn = document.getElementById('reel-next-btn') as HTMLButtonElement;
  private reelExitBtn = document.getElementById('reel-exit-btn') as HTMLButtonElement;
  private openAdminBtn = document.getElementById('open-admin-btn') as HTMLButtonElement;
  private overlayAdmin = document.getElementById('overlay-admin')!;
  private adminCloseBtn = document.getElementById('admin-close-btn') as HTMLButtonElement;
  private adminPlanetSelect = document.getElementById('admin-planet') as HTMLSelectElement;
  private adminRegionSelect = document.getElementById('admin-region') as HTMLSelectElement;
  private adminCitySelect = document.getElementById('admin-city') as HTMLSelectElement;
  private adminModeSelect = document.getElementById('admin-mode') as HTMLSelectElement;
  private adminTdEntranceRow = document.getElementById('admin-td-entrance-row')!;
  private adminTdEntranceSelect = document.getElementById('admin-td-entrance') as HTMLSelectElement;
  private adminBossTypeRow = document.getElementById('admin-boss-type-row')!;
  private adminBossTypeSelect = document.getElementById('admin-boss-type') as HTMLSelectElement;
  private adminAutoLevelCheck = document.getElementById('admin-autolevel') as HTMLInputElement;
  private adminLevelPreview = document.getElementById('admin-level-preview')!;
  private adminLaunchBtn = document.getElementById('admin-launch-btn') as HTMLButtonElement;
  private adminUnlockAllBtn = document.getElementById('admin-unlock-all-btn') as HTMLButtonElement;
  private adminCoinsBtn = document.getElementById('admin-coins-btn') as HTMLButtonElement;
  private adminSimHourBtn = document.getElementById('admin-sim-hour-btn') as HTMLButtonElement;
  private adminRestoreBtn = document.getElementById('admin-restore-btn') as HTMLButtonElement;
  private adminReturnMapBtn = document.getElementById('admin-return-map-btn') as HTMLButtonElement;
  private passiveVaultBtn = document.getElementById('passive-vault-btn') as HTMLButtonElement;
  private passiveVaultLabel = document.getElementById('passive-vault-label')!;
  private mapSettingsBtn = document.getElementById('map-settings-btn') as HTMLButtonElement;
  private mapSettingsMenu = document.getElementById('map-settings-menu')!;
  private mapMuteBtn = document.getElementById('map-mute-btn') as HTMLButtonElement;
  private mapMuteLabel = document.getElementById('map-mute-label')!;
  private langSelect = document.getElementById('lang-select') as HTMLSelectElement;
  private resetBtnLabel = document.getElementById('reset-btn-label')!;
  private shopSheet = document.getElementById('shop-sheet')!;
  private shopSheetBackdrop = document.getElementById('shop-sheet-backdrop')!;
  private shopSheetClose = document.getElementById('shop-sheet-close') as HTMLButtonElement;
  private shopSkinsGrid = document.getElementById('shop-skins-grid')!;
  private shopCoinsGrid = document.getElementById('shop-coins-grid')!;
  private shopVideoSub = document.getElementById('shop-video-sub')!;
  private shopScrollEl = document.querySelector<HTMLElement>('.shop-scroll');
  private shopShowcaseEl = document.getElementById('shop-showcase')!;
  private shop3dHost = document.getElementById('shop-3d-canvas-host')!;
  private shopShowcaseRarity = document.getElementById('shop-showcase-rarity')!;
  private shopShowcaseName = document.getElementById('shop-showcase-name')!;
  private shopShowcaseTagline = document.getElementById('shop-showcase-tagline')!;
  private shopShowcaseBonus = document.getElementById('shop-showcase-bonus')!;
  private shopShowcaseCta = document.getElementById('shop-showcase-cta') as HTMLButtonElement;
  private skinShowcase: SkinShowcase;
  private inspectedSkinId: MarineSkinId | null = null;
  private skinPortraitCache: Map<MarineSkinId, string> | null = null;
  private navCampaignBtn = document.getElementById('nav-campaign-btn') as HTMLButtonElement;
  private navShopBtn = document.getElementById('nav-shop-btn') as HTMLButtonElement;
  private navShopDot = document.getElementById('nav-shop-dot')!;
  private navComicsBtn = document.getElementById('nav-comics-btn') as HTMLButtonElement;
  private navComicsDot = document.getElementById('nav-comics-dot')!;
  private navGalaxyDot = document.getElementById('nav-galaxy-dot')!;
  private comicsSheet = document.getElementById('comics-sheet')!;
  private comicsSheetBackdrop = document.getElementById('comics-sheet-backdrop')!;
  private comicsSheetClose = document.getElementById('comics-sheet-close') as HTMLButtonElement;
  private comicsProgressPill = document.getElementById('comics-progress-pill')!;
  private comicsGrid = document.getElementById('comics-grid')!;
  private overlayIap = document.getElementById('overlay-iap')!;
  private iapItemTitle = document.getElementById('iap-item-title')!;
  private iapItemDesc = document.getElementById('iap-item-desc')!;
  private iapItemPrice = document.getElementById('iap-item-price')!;
  private iapConfirmBtn = document.getElementById('iap-confirm-btn') as HTMLButtonElement;
  private iapCancelBtn = document.getElementById('iap-cancel-btn') as HTMLButtonElement;
  private pendingIapConfirm: (() => void) | null = null;
  private shopSheetOpen = false;
  private shopCloseTimer = 0;
  private lastShopSig = '';
  private comicsSheetOpen = false;
  private comicsCloseTimer = 0;
  private lastComicsSig = '';
  private returnToComicsAfterReplay = false;
  private wasInComicOverlay = false;
  private seenUnlockedComicsCount: number | null = null;
  private overlayPassive = document.getElementById('overlay-passive')!;
  private passivePlanetTitle = document.getElementById('passive-planet-title')!;
  private passiveCloseBtn = document.getElementById('passive-close-btn') as HTMLButtonElement;
  private passiveRateDesc = document.getElementById('passive-rate-desc')!;
  private passiveTimeFill = document.getElementById('passive-time-fill')!;
  private passiveTimeLabel = document.getElementById('passive-time-label')!;
  private passiveAmountVal = document.getElementById('passive-amount-val')!;
  private passiveCollectBtn = document.getElementById('passive-collect-btn') as HTMLButtonElement;
  private passiveCollectX3Btn = document.getElementById('passive-collect-x3-btn') as HTMLButtonElement;
  private overlayLanding = document.getElementById('overlay-landing')!;
  private cinematicVeil = document.getElementById('cinematic-veil')!;
  private overlayIntroComic = document.getElementById('overlay-intro-comic')!;
  private comicCaptionBox = document.getElementById('comic-caption-box')!;
  private comicCaptionText = document.getElementById('comic-caption-text')!;
  private introComicSkipBtn = document.getElementById('intro-comic-skip') as HTMLButtonElement;
  private comicDots = Array.from(document.querySelectorAll<HTMLElement>('.comic-dot'));
  private comicPages = Array.from(document.querySelectorAll<HTMLElement>('.comic-page'));
  private comicPanels = Array.from(document.querySelectorAll<HTMLElement>('.comic-panel'));
  private comicImgEls: HTMLImageElement[] = [];
  private comicIntroSrcs: string[] = [];
  private lastComicKey = '';
  private lastComicCaptionKey = '';
  private tutorialLayer = document.getElementById('tutorial-layer')!;
  private tutRunnerGesture = document.getElementById('tut-runner-gesture')!;
  private tutCoachCard = document.getElementById('tut-coach-card')!;
  private tutArrow = document.getElementById('tut-arrow')!;
  private tutTag = document.getElementById('tut-tag')!;
  private tutTitle = document.getElementById('tut-title')!;
  private tutVisualRow = document.getElementById('tut-visual-row')!;
  private tutDesc = document.getElementById('tut-desc')!;
  private tutOkBtn = document.getElementById('tut-ok-btn') as HTMLButtonElement;
  private victoryUpgradeDock = document.querySelector<HTMLElement>('#overlay-victory .postgame-upgrade-dock');
  private victoryMapBtnEl = document.getElementById('victory-map-btn');
  private lastRenderedTutorial: TutorialStep | null = null;
  private landingStageTag = document.getElementById('landing-stage-tag')!;
  private landingPlanetTitle = document.getElementById('landing-planet-title')!;
  private landingSubtitle = document.getElementById('landing-subtitle')!;
  private bossIntroCard = document.getElementById('boss-intro-card')!;
  private bossIntroStamp = document.getElementById('boss-intro-stamp')!;
  private bossIntroName = document.getElementById('boss-intro-name')!;
  private bossIntroSubtitle = document.getElementById('boss-intro-subtitle')!;
  private lastBossIntroActive = false;
  private resetBtn = document.getElementById('reset-btn') as HTMLButtonElement;
  private damageFlash = document.getElementById('damage-flash')!;

  private mapScreen = document.getElementById('map-screen')!;
  private mapPlanetHeading = document.getElementById('map-planet-heading')!;
  private mapPlanetProgress = document.getElementById('map-planet-progress')!;
  private mapCoins = document.getElementById('map-coins')!;
  private defenseAlertBtn = document.getElementById('defense-alert-btn') as HTMLButtonElement;

  private globeContainer = document.getElementById('globe-container')!;
  private openZoneBtn = document.getElementById('open-zone-btn') as HTMLButtonElement;
  private mapLockNotice = document.getElementById('map-lock-notice')!;
  private zoneMapContainer = document.getElementById('zone-map-container')!;
  private backToGlobeBtn = document.getElementById('back-to-globe-btn') as HTMLButtonElement;
  private zoneMapTitle = document.getElementById('zone-map-title')!;
  private zoneMapCount = document.getElementById('zone-map-count')!;
  private zoneLockNotice = document.getElementById('zone-lock-notice')!;

  private openGalaxyBtn = document.getElementById('open-galaxy-btn') as HTMLButtonElement;
  private galaxyContainer = document.getElementById('galaxy-container')!;
  private backFromGalaxyBtn = document.getElementById('back-from-galaxy-btn') as HTMLButtonElement;
  private galaxyTravelBtn = document.getElementById('galaxy-travel-btn') as HTMLButtonElement;
  private galaxyLockNotice = document.getElementById('galaxy-lock-notice')!;
  private galaxyPlanetStatus = document.getElementById('galaxy-planet-status')!;

  private globeDrawerHeader = document.getElementById('globe-drawer-header')!;
  private mapRegionName = document.getElementById('map-region-name')!;
  private mapRegionProgress = document.getElementById('map-region-progress')!;
  private mapRegionDesc = document.getElementById('map-region-desc')!;
  private territoryTabsEl = document.getElementById('territory-tabs')!;
  private territoryInfoRow = document.getElementById('territory-info-row')!;
  private mapTerritoryName = document.getElementById('map-territory-name')!;
  private mapTerritoryProgress = document.getElementById('map-territory-progress')!;
  private cityGridEl = document.getElementById('city-grid')!;
  private mapCityName = document.getElementById('map-city-name')!;
  private mapCityBrief = document.getElementById('map-city-brief')!;

  private overlayVictory = document.getElementById('overlay-victory')!;
  private overlayGameOver = document.getElementById('overlay-gameover')!;
  private overlayAd = document.getElementById('overlay-ad')!;
  private adTitleEl = document.getElementById('ad-title')!;
  private adRewardDescEl = document.getElementById('ad-reward-desc')!;
  private adProgressFill = document.getElementById('ad-progress-fill')!;
  private adCountdownEl = document.getElementById('ad-countdown')!;
  private adCancelBtn = document.getElementById('ad-cancel-btn') as HTMLButtonElement;
  private startBtn = document.getElementById('start-btn') as HTMLButtonElement;

  private nextLevelBtn = document.getElementById('next-level-btn') as HTMLButtonElement;
  private retryBtn = document.getElementById('retry-btn') as HTMLButtonElement;
  private victoryBadgeTag = document.getElementById('victory-badge-tag')!;
  private gameoverBadgeTag = document.getElementById('gameover-badge-tag')!;
  private victorySquad = document.getElementById('victory-squad')!;
  private victoryScore = document.getElementById('victory-score')!;
  private gameoverProgress = document.getElementById('gameover-progress')!;
  private gameoverScore = document.getElementById('gameover-score')!;

  private upgradeButtons: HTMLButtonElement[];
  private adCoinsButtons: HTMLButtonElement[];
  private postgameCoinsEls: HTMLElement[];
  private globeView: PlanetGlobeView;
  private zoneMapView: ZoneTacticalMapView;
  private galaxyMapView: GalaxyMapView;
  private mapLevel: 'galaxy' | 'globe' | 'zone' = 'globe';
  private galaxyTargetPlanetIdx = 0;
  private appliedPreviewGalaxy = false;
  private lastGalaxyRevealNonce = 0;
  private lastSnapshot: HudSnapshot | null = null;
  private flashTimeout = 0;
  private lockNoticeTimeout = 0;
  private resetConfirmTimer = 0;
  private resetArmed = false;
  private adTimerId = 0;
  private settingsClosedAt = 0;
  private lastMapSignature = '';
  private lastPassivePopupNonce = 0;
  private handlers: UiHandlers;

  constructor(handlers: UiHandlers) {
    this.handlers = handlers;

    const globeCanvas = document.getElementById('globe-canvas') as HTMLCanvasElement;
    this.globeView = new PlanetGlobeView(globeCanvas, (regionIdx) => {
      if (performance.now() - this.settingsClosedAt < 220) return;
      this.handleGlobeZoneClick(regionIdx);
    });

    const zoneCanvas = document.getElementById('zone-canvas') as HTMLCanvasElement;
    this.zoneMapView = new ZoneTacticalMapView(
      zoneCanvas,
      (terrIdx) => this.handleDistrictClick(terrIdx),
      (cityIdx) => handlers.onSelectCity(cityIdx)
    );

    const galaxyCanvas = document.getElementById('galaxy-canvas') as HTMLCanvasElement;
    this.galaxyMapView = new GalaxyMapView(galaxyCanvas, (planetIdx) => {
      this.handleGalaxyPlanetClick(planetIdx);
    });
    this.skinShowcase = new SkinShowcase(this.shop3dHost);

    this.shopShowcaseCta.addEventListener('click', () => {
      if (!this.lastSnapshot || !this.inspectedSkinId) return;
      const skin = MARINE_SKINS.find((s) => s.id === this.inspectedSkinId);
      if (!skin) return;
      this.handleSkinAction(skin, this.lastSnapshot.meta.ownedSkins, this.lastSnapshot.meta.equippedSkin, this.lastSnapshot.coins);
    });

    this.navCampaignBtn.addEventListener('click', () => {
      this.setShopSheetOpen(false);
      this.setComicsSheetOpen(false);
      if (this.mapLevel === 'galaxy') {
        this.setMapLevel('globe');
      }
    });
    this.navShopBtn.addEventListener('click', () => {
      this.setShopSheetOpen(!this.shopSheetOpen);
    });
    this.navComicsBtn.addEventListener('click', () => {
      this.setComicsSheetOpen(!this.comicsSheetOpen);
    });
    this.shopSheetBackdrop.addEventListener('click', () => this.setShopSheetOpen(false));
    this.shopSheetClose.addEventListener('click', () => this.setShopSheetOpen(false));
    this.comicsSheetBackdrop.addEventListener('click', () => this.setComicsSheetOpen(false));
    this.comicsSheetClose.addEventListener('click', () => this.setComicsSheetOpen(false));
    this.iapCancelBtn.addEventListener('click', () => this.closeIapModal());
    this.iapConfirmBtn.addEventListener('click', () => {
      const fn = this.pendingIapConfirm;
      this.closeIapModal();
      if (fn) fn();
    });
    this.renderShopCoinPacks();

    this.mapSettingsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = this.mapSettingsMenu.classList.contains('hidden');
      this.mapSettingsMenu.classList.toggle('hidden', !willOpen);
      this.mapSettingsBtn.setAttribute('aria-expanded', String(willOpen));
    });
    document.addEventListener('click', (e) => {
      if (
        !this.mapSettingsMenu.classList.contains('hidden') &&
        !this.mapSettingsMenu.contains(e.target as Node) &&
        e.target !== this.mapSettingsBtn
      ) {
        this.closeSettingsMenu();
      }
    });
    this.mapMuteBtn.addEventListener('click', () => {
      handlers.onToggleMute();
    });

    this.openGalaxyBtn.addEventListener('click', () => {
      this.setShopSheetOpen(false);
      this.setComicsSheetOpen(false);
      if (this.mapLevel !== 'galaxy') {
        if (this.lastSnapshot) {
          this.galaxyTargetPlanetIdx = this.lastSnapshot.planetIndex;
        }
        this.setMapLevel('galaxy');
      }
    });
    this.backFromGalaxyBtn.addEventListener('click', () => {
      this.setMapLevel('globe');
    });
    this.galaxyTravelBtn.addEventListener('click', () => {
      if (!this.lastSnapshot) return;
      const targetIdx = this.galaxyTargetPlanetIdx;
      const targetPlanet = CAMPAIGN_PLANETS[targetIdx];
      if (!targetPlanet) return;
      if (!this.lastSnapshot.assetsReady) return;
      if (targetIdx === this.lastSnapshot.planetIndex) {
        this.setMapLevel('globe');
        return;
      }
      const isDestroyed =
        targetPlanet.id === 'nexo' &&
        isPlanetConquered(
          targetPlanet,
          this.lastSnapshot.conqueredCities,
          this.lastSnapshot.defendedZones
        );
      if (isDestroyed) {
        this.showLockNotice(this.galaxyLockNotice, t('lock_nexo_destroyed'));
        return;
      }
      const unlocked =
        this.lastSnapshot.previewGalaxy ||
        isPlanetUnlocked(
          targetIdx,
          this.lastSnapshot.conqueredCities,
          this.lastSnapshot.defendedZones
        ) ||
        this.lastSnapshot.previewPlanet === targetPlanet.id;
      if (!unlocked) {
        this.showLockNotice(
          this.galaxyLockNotice,
          t('lock_planet', { planet: tPlace(CAMPAIGN_PLANETS[targetIdx - 1].name) })
        );
        return;
      }
      const isFastTravel = Math.abs(targetIdx - this.lastSnapshot.planetIndex) > 1;
      if (isFastTravel) {
        this.showRewardedAd(
          t('ad_fast_travel_desc', { planet: tPlace(targetPlanet.name) }),
          () => {
            this.mapLevel = 'globe';
            this.lastMapSignature = '';
            this.globeView.resetZoomInstant();
            handlers.onFastTravelToPlanet(targetIdx);
          }
        );
        return;
      }
      this.mapLevel = 'globe';
      this.lastMapSignature = '';
      this.globeView.resetZoomInstant();
      handlers.onTravelToPlanet(targetIdx);
    });

    this.openZoneBtn.addEventListener('click', () => {
      if (!this.lastSnapshot) return;
      this.openZoneWithZoom(this.lastSnapshot.regionIndex);
    });
    this.backToGlobeBtn.addEventListener('click', () => {
      this.globeView.pullBackFromZone();
      this.setMapLevel('globe');
    });

    this.startBtn.addEventListener('click', () => {
      if (this.lastSnapshot) {
        const zone = CAMPAIGN_PLANETS[this.lastSnapshot.planetIndex].regions[this.lastSnapshot.regionIndex];
        if (this.lastSnapshot.underAttackZoneId && zone.id === this.lastSnapshot.underAttackZoneId) {
          handlers.onStartDefense();
          return;
        }
      }
      handlers.onStart();
    });
    this.defenseAlertBtn.addEventListener('click', handlers.onStartDefense);
    this.nextLevelBtn.addEventListener('click', () => {
      if (this.lastSnapshot?.lastOutcomeKind === 'space_win') {
        this.mapLevel = 'globe';
        handlers.onReturnMap();
        return;
      }
      if (this.lastSnapshot?.underAttackZoneId) {
        handlers.onStartDefense();
        return;
      }
      const curPlanet = this.lastSnapshot
        ? CAMPAIGN_PLANETS[this.lastSnapshot.planetIndex]
        : null;
      const curOwned =
        curPlanet && this.lastSnapshot
          ? isPlanetConquered(
              curPlanet,
              this.lastSnapshot.conqueredCities,
              this.lastSnapshot.defendedZones
            )
          : false;
      if (
        curOwned &&
        this.lastSnapshot &&
        this.lastSnapshot.planetIndex + 1 < CAMPAIGN_PLANETS.length
      ) {
        this.galaxyTargetPlanetIdx = this.lastSnapshot.planetIndex + 1;
        this.mapLevel = 'galaxy';
        handlers.onReturnMap();
        return;
      }
      handlers.onNextLevel();
    });
    document.getElementById('victory-map-btn')!.addEventListener('click', handlers.onReturnMap);
    document.getElementById('retry-btn')!.addEventListener('click', handlers.onRetry);
    document.getElementById('gameover-map-btn')!.addEventListener('click', handlers.onReturnMap);
    this.muteBtn.addEventListener('click', handlers.onToggleMute);
    this.resetBtn.addEventListener('click', () => {
      if (!this.resetArmed) {
        this.resetArmed = true;
        this.resetBtn.classList.add('confirm');
        this.resetBtnLabel.textContent = t('settings_reset_confirm');
        window.clearTimeout(this.resetConfirmTimer);
        this.resetConfirmTimer = window.setTimeout(() => {
          this.resetArmed = false;
          this.resetBtn.classList.remove('confirm');
          this.resetBtnLabel.textContent = t('settings_reset');
        }, 3000);
        return;
      }
      window.clearTimeout(this.resetConfirmTimer);
      this.resetArmed = false;
      this.resetBtn.classList.remove('confirm');
      this.resetBtnLabel.textContent = t('settings_reset');
      this.closeRewardedAd();
      this.closeIapModal();
      this.closeSettingsMenu();
      this.setShopSheetOpen(false, true);
      this.setComicsSheetOpen(false, true);
      this.mapLevel = 'globe';
      this.lastMapSignature = '';
      this.globeView.resetZoomInstant();
      handlers.onResetProgress();
    });

    this.upgradeButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-upgrade]'));
    for (const btn of this.upgradeButtons) {
      btn.addEventListener('click', () => {
        const key = btn.dataset.upgrade as UpgradeKey | undefined;
        if (!key || !this.lastSnapshot) return;
        const cost = getUpgradeCost(key, this.lastSnapshot.meta);
        if (this.lastSnapshot.coins >= cost) {
          handlers.onBuyUpgrade(key);
        } else {
          const name = key === 'squad' ? t('upg_squad') : key === 'damage' ? t('upg_damage') : t('upg_fireRate');
          const curLvl =
            key === 'squad'
              ? this.lastSnapshot.meta.startSquadLevel
              : key === 'damage'
                ? this.lastSnapshot.meta.damageLevel
                : this.lastSnapshot.meta.fireRateLevel;
          this.showRewardedAd(
            t('ad_free_upg_desc', { name, cur: curLvl, next: curLvl + 1 }),
            () => handlers.onGrantAdUpgrade(key)
          );
        }
      });
    }

    this.adCoinsButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-ad-coins]'));
    for (const btn of this.adCoinsButtons) {
      btn.addEventListener('click', () => {
        if (!this.lastSnapshot) return;
        const isShopAd = btn.hasAttribute('data-shop-ad-coins');
        const reward = isShopAd ? SHOP_AD_COINS_REWARD : getAdCoinsReward(this.lastSnapshot.meta);
        this.showRewardedAd(t('ad_free_coins_desc', { amount: formatNum(reward) }), () =>
          handlers.onGrantAdCoins(isShopAd ? SHOP_AD_COINS_REWARD : undefined)
        );
      });
    }

    this.postgameCoinsEls = Array.from(document.querySelectorAll<HTMLElement>('[data-postgame-coins]'));
    this.adCancelBtn.addEventListener('click', () => {
      this.closeRewardedAd();
    });

    this.deployButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-deploy]'));
    for (const btn of this.deployButtons) {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.deploy as SiegeUnitKind | undefined;
        if (kind) handlers.onDeployUnit(kind);
      });
    }

    this.tdBuildButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-td-build]'));
    for (const btn of this.tdBuildButtons) {
      const kind = btn.dataset.tdBuild as TdBuildKind | undefined;
      const costEl = btn.querySelector<HTMLElement>('.dep-cost');
      if (kind && costEl) {
        costEl.textContent = `⚙️ ${TD_BUILD_CONFIGS[kind].cost}`;
      }
      btn.addEventListener('click', () => {
        if (kind) handlers.onSelectTdBuild(kind);
      });
    }
    this.tdSkipPrepBtn.addEventListener('click', handlers.onSkipTdPrep);
    this.overlayLanding.addEventListener('click', handlers.onSkipLanding);
    this.overlayLanding.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handlers.onSkipLanding();
      }
    });
    this.comicIntroSrcs = [
      comicPanel1,
      comicPanel2,
      comicPanel3,
      comicPanel4,
      comicPanel5,
      comicPanel6,
      comicPanel7,
      comicPanel8
    ];
    this.comicImgEls = Array.from(
      this.overlayIntroComic.querySelectorAll<HTMLImageElement>('[data-comic-img]')
    );
    // Lazy-load comic panel images only when a comic actually opens
    this.lastComicKey = '';
    this.overlayIntroComic.addEventListener('click', () => {
      handlers.onAdvanceComic();
    });
    this.introComicSkipBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      handlers.onSkipLanding();
    });
    this.tutOkBtn.addEventListener('click', () => {
      handlers.onDismissTutorial();
    });

    // Populate global 20-language selector inside Settings popover
    this.langSelect.innerHTML = '';
    for (const info of SUPPORTED_LANGUAGES) {
      const opt = document.createElement('option');
      opt.value = info.code;
      opt.textContent = `${info.flag} · ${info.nativeName}`;
      this.langSelect.appendChild(opt);
    }
    this.langSelect.value = getCurrentLang();
    this.langSelect.addEventListener('change', () => {
      handlers.onChangeLanguage(this.langSelect.value as LangCode);
    });
    onLanguageChange((lang) => {
      this.langSelect.value = lang;
      this.globeView.invalidateLabels();
      this.populateLocalizedSelects();
      this.updateAdminPreview();
      this.lastShopSig = '';
      this.lastComicsSig = '';
      this.lastMapSignature = '';
      this.shopVideoSub.textContent = t('shop_video_sub', { amount: formatNum(SHOP_AD_COINS_REWARD) });
      this.renderShopCoinPacks();
      if (this.lastSnapshot) {
        this.render(this.lastSnapshot);
      }
    });

    // Populate Admin Mode planet dropdown & cinematics reel selector
    this.populateLocalizedSelects();
    this.cinematicReelBar.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.cinematicReelBar.addEventListener('click', (e) => e.stopPropagation());
    this.reelPrevBtn.addEventListener('click', () => handlers.onStepCinematicReel(-1));
    this.reelNextBtn.addEventListener('click', () => handlers.onStepCinematicReel(1));
    this.reelReplayBtn.addEventListener('click', () => handlers.onReplayCinematicReel());
    this.reelExitBtn.addEventListener('click', () => handlers.onExitCinematicReel());
    this.reelSelect.addEventListener('change', () => {
      const idx = Number(this.reelSelect.value);
      if (Number.isFinite(idx)) handlers.onStartCinematicReel(idx);
    });

    this.openAdminBtn.addEventListener('click', () => {
      this.closeSettingsMenu();
      this.openAdminModal();
    });
    this.ingameAdminBtn.addEventListener('click', () => this.openAdminModal());
    this.adminCloseBtn.addEventListener('click', () => this.closeAdminModal());
    this.overlayAdmin.addEventListener('click', (e) => {
      if (e.target === this.overlayAdmin) this.closeAdminModal();
    });
    this.adminPlanetSelect.addEventListener('change', () => {
      this.populateAdminRegions(0);
      this.populateAdminCities(0, 0);
      this.updateAdminPreview();
    });
    this.adminRegionSelect.addEventListener('change', () => {
      this.populateAdminCities(0, 0);
      this.updateAdminPreview();
    });
    this.adminCitySelect.addEventListener('change', () => this.updateAdminPreview());
    this.adminModeSelect.addEventListener('change', () => this.updateAdminPreview());
    this.adminAutoLevelCheck.addEventListener('change', () => this.updateAdminPreview());

    this.adminLaunchBtn.addEventListener('click', () => {
      const planetIndex = Number(this.adminPlanetSelect.value) || 0;
      const regionIndex = Number(this.adminRegionSelect.value) || 0;
      const [tStr, cStr] = (this.adminCitySelect.value || '0:0').split(':');
      const territoryIndex = Number(tStr) || 0;
      const cityIndex = Number(cStr) || 0;
      const mode = (this.adminModeSelect.value as AdminLaunchMode) || 'runner';
      const tdEntranceIndex = Number(this.adminTdEntranceSelect.value) || 0;
      const bossArchetype = (this.adminBossTypeSelect.value as BossArchetype | 'auto') || 'auto';
      const autoLevel = this.adminAutoLevelCheck.checked;

      this.overlayAdmin.classList.add('hidden');
      this.setShopSheetOpen(false, true);
      this.setComicsSheetOpen(false, true);
      this.handlers.onAdminSetPaused(false);
      this.mapLevel = 'globe';
      this.lastMapSignature = '';
      this.globeView.resetZoomInstant();
      this.handlers.onAdminLaunch({
        planetIndex,
        regionIndex,
        territoryIndex,
        cityIndex,
        mode,
        tdEntranceIndex,
        bossArchetype,
        autoLevel
      });
    });

    this.adminUnlockAllBtn.addEventListener('click', () => {
      this.overlayAdmin.classList.add('hidden');
      this.handlers.onAdminUnlockAll();
    });
    this.adminCoinsBtn.addEventListener('click', () => {
      this.handlers.onAdminGrantCoins();
    });
    this.adminSimHourBtn.addEventListener('click', () => {
      this.overlayAdmin.classList.add('hidden');
      this.handlers.onAdminSetPaused(false);
      this.handlers.onAdminSimulatePassiveHour();
    });
    this.passiveVaultBtn.addEventListener('click', () => {
      if (this.lastSnapshot?.activeTutorial === 'zone_passive') {
        this.handlers.onDismissTutorial('zone_passive');
      }
      if (this.lastSnapshot) this.syncPassiveModal(this.lastSnapshot);
      this.overlayPassive.classList.remove('hidden');
    });
    this.passiveCloseBtn.addEventListener('click', () => {
      this.overlayPassive.classList.add('hidden');
    });
    this.overlayPassive.addEventListener('click', (e) => {
      if (e.target === this.overlayPassive) this.overlayPassive.classList.add('hidden');
    });
    this.passiveCollectBtn.addEventListener('click', () => {
      this.overlayPassive.classList.add('hidden');
      this.handlers.onCollectPassiveCoins(1);
    });
    this.passiveCollectX3Btn.addEventListener('click', () => {
      const pending = this.lastSnapshot?.passivePendingCoins ?? 0;
      if (pending <= 0) return;
      this.overlayPassive.classList.add('hidden');
      this.showRewardedAd(t('ad_tribute_x3_desc', { amount: pending * 3 }), () => {
        this.handlers.onCollectPassiveCoins(3);
      });
    });
    this.adminRestoreBtn.addEventListener('click', () => {
      this.closeRewardedAd();
      this.overlayAdmin.classList.add('hidden');
      this.mapLevel = 'globe';
      this.lastMapSignature = '';
      this.globeView.resetZoomInstant();
      this.handlers.onAdminRestoreBackup();
    });
    this.adminReturnMapBtn.addEventListener('click', () => {
      this.overlayAdmin.classList.add('hidden');
      this.handlers.onAdminSetPaused(false);
      this.handlers.onReturnMap();
    });
  }

  private openAdminModal(): void {
    this.closeRewardedAd();
    const snap = this.lastSnapshot;
    const pIdx = snap ? snap.planetIndex : 0;
    const rIdx = snap ? snap.regionIndex : 0;
    const tIdx = snap ? snap.territoryIndex : 0;
    const cIdx = snap ? snap.cityIndex : 0;

    this.adminPlanetSelect.value = String(pIdx);
    this.populateAdminRegions(rIdx);
    this.populateAdminCities(tIdx, cIdx);
    this.adminRestoreBtn.disabled = !snap?.hasAdminBackup;
    this.adminReturnMapBtn.classList.toggle('hidden', !snap || snap.status === 'menu');
    this.updateAdminPreview();
    this.overlayAdmin.classList.remove('hidden');
    this.handlers.onAdminSetPaused(true);
  }

  private closeAdminModal(): void {
    this.overlayAdmin.classList.add('hidden');
    this.handlers.onAdminSetPaused(false);
  }

  private populateAdminRegions(selectedRegionIdx: number): void {
    const pIdx = Number(this.adminPlanetSelect.value) || 0;
    const planet = CAMPAIGN_PLANETS[pIdx] ?? CAMPAIGN_PLANETS[0];
    this.adminRegionSelect.innerHTML = '';
    planet.regions.forEach((r, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      const badge = r.level === 5 ? '👑 ' : r.isBaseOrigin ? '🛡️ ' : '';
      opt.textContent = `${badge}Z${r.index + 1} · ${tPlace(r.name)} (${t('upg_lvl', { lvl: r.level })})`;
      this.adminRegionSelect.appendChild(opt);
    });
    this.adminRegionSelect.value = String(
      Math.max(0, Math.min(planet.regions.length - 1, selectedRegionIdx))
    );
  }

  private populateAdminCities(selectedTerrIdx: number, selectedCityIdx: number): void {
    const pIdx = Number(this.adminPlanetSelect.value) || 0;
    const rIdx = Number(this.adminRegionSelect.value) || 0;
    const planet = CAMPAIGN_PLANETS[pIdx] ?? CAMPAIGN_PLANETS[0];
    const zone = planet.regions[rIdx] ?? planet.regions[0];
    this.adminCitySelect.innerHTML = '';
    let fallbackVal = '0:0';
    let targetVal = `${selectedTerrIdx}:${selectedCityIdx}`;
    let foundTarget = false;

    zone.territories.forEach((t, tIdx) => {
      t.cities.forEach((c, cIdx) => {
        const val = `${tIdx}:${cIdx}`;
        if (tIdx === 0 && cIdx === 0) fallbackVal = val;
        if (val === targetVal) foundTarget = true;
        const opt = document.createElement('option');
        opt.value = val;
        const icon = isPlanetCapitalCity(zone, tIdx, c) ? '👑 ' : c.isCitadel ? '🏰 ' : '● ';
        opt.textContent = `D${tIdx + 1} ${tPlace(t.name)} · ${icon}${localizeCityName(c.name)}`;
        this.adminCitySelect.appendChild(opt);
      });
    });
    this.adminCitySelect.value = foundTarget ? targetVal : fallbackVal;
  }

  private updateAdminPreview(): void {
    const mode = (this.adminModeSelect.value as AdminLaunchMode) || 'runner';
    this.adminTdEntranceRow.classList.toggle('hidden', mode !== 'capital_td');
    this.adminBossTypeRow.classList.toggle('hidden', mode !== 'boss');

    if (!this.adminAutoLevelCheck.checked) {
      const m = this.lastSnapshot?.meta;
      this.adminLevelPreview.textContent = m
        ? t('admin_preview_cur', { sq: m.startSquadLevel, dmg: m.damageLevel, rof: m.fireRateLevel })
        : '';
      return;
    }

    const pIdx = Number(this.adminPlanetSelect.value) || 0;
    const rIdx = Number(this.adminRegionSelect.value) || 0;
    const [tStr, cStr] = (this.adminCitySelect.value || '0:0').split(':');
    const planet = CAMPAIGN_PLANETS[pIdx] ?? CAMPAIGN_PLANETS[0];
    const zone = planet.regions[rIdx] ?? planet.regions[0];
    const territory = zone.territories[Number(tStr) || 0] ?? zone.territories[0];
    const city = territory.cities[Number(cStr) || 0] ?? territory.cities[0];

    const rec = computeAdminRecommendedMeta(pIdx, zone.level, city.isCitadel);
    const startSq = getEffectiveStartSquad(rec);
    const dmgPct = Math.round(getEffectiveDamageMult(rec) * 100);
    const rofPct = Math.round(getEffectiveFireRateMult(rec) * 100);
    this.adminLevelPreview.textContent = t('admin_preview_auto', {
      sq: rec.startSquadLevel,
      sqCount: startSq,
      dmg: rec.damageLevel,
      dmgPct,
      rof: rec.fireRateLevel,
      rofPct
    });
  }

  private populateLocalizedSelects(): void {
    const prevAdminPlanet = this.adminPlanetSelect.value;
    this.adminPlanetSelect.innerHTML = '';
    CAMPAIGN_PLANETS.forEach((p, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      opt.textContent = `${p.order}. ${tPlace(p.name)} — ${t(`planet_${p.id}_sub`)}`;
      this.adminPlanetSelect.appendChild(opt);
    });
    if (prevAdminPlanet) this.adminPlanetSelect.value = prevAdminPlanet;

    const prevReel = this.reelSelect.value;
    this.reelSelect.innerHTML = '';
    CINEMATIC_REEL_ITEMS.forEach((item, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      const reelKey = `reel_${String(idx + 1).padStart(2, '0')}`;
      opt.textContent = t(reelKey) || item.label;
      this.reelSelect.appendChild(opt);
    });
    if (prevReel) this.reelSelect.value = prevReel;
  }

  private skinKeyPrefix(id: MarineSkinId): string {
    return id === 'desert_commando'
      ? 'dune'
      : id === 'arctic_ghost'
        ? 'glacial'
        : id === 'crimson_ops'
          ? 'crimson'
          : id === 'cyber_ronin'
            ? 'quantum'
            : id === 'golden_commander'
              ? 'golden'
              : 'vanguard';
  }

  private rarityLabel(rarity: string): string {
    return rarity === 'LEGENDARIA'
      ? t('rarity_legendary')
      : rarity === 'ÉPICA'
        ? t('rarity_epic')
        : rarity === 'RARA'
          ? t('rarity_rare')
          : t('rarity_common');
  }

  private buildTutChips(key: string): string {
    const tones = ['blue', 'bad', 'gold', 'good'];
    return t(key)
      .split('|')
      .map((label, i) => `<span class="tut-chip ${tones[i % tones.length]}">${label}</span>`)
      .join('');
  }

  private closeRewardedAd(): void {
    if (this.adTimerId) {
      window.clearInterval(this.adTimerId);
      this.adTimerId = 0;
    }
    this.overlayAd.classList.add('hidden');
  }

  private showRewardedAd(rewardLabel: string, onComplete: () => void): void {
    this.closeRewardedAd();
    this.adTitleEl.textContent = t('ad_title');
    this.adRewardDescEl.textContent = rewardLabel;
    this.adProgressFill.style.width = '0%';
    this.adCountdownEl.textContent = t('ad_countdown', { sec: 5 });
    this.overlayAd.classList.remove('hidden');

    const totalMs = 5000;
    const startAt = performance.now();
    this.adTimerId = window.setInterval(() => {
      const elapsed = performance.now() - startAt;
      const pct = Math.min(100, (elapsed / totalMs) * 100);
      const leftSec = Math.max(0, Math.ceil((totalMs - elapsed) / 1000));
      this.adProgressFill.style.width = `${pct.toFixed(1)}%`;
      this.adCountdownEl.textContent =
        leftSec > 0 ? t('ad_countdown', { sec: leftSec }) : t('ad_countdown_done');

      if (elapsed >= totalMs) {
        this.closeRewardedAd();
        onComplete();
      }
    }, 100);
  }

  private showLockNotice(el: HTMLElement, text: string): void {
    el.textContent = text;
    el.classList.remove('hidden');
    window.clearTimeout(this.lockNoticeTimeout);
    this.lockNoticeTimeout = window.setTimeout(() => {
      el.classList.add('hidden');
    }, 2600);
  }

  private handleGlobeZoneClick(regionIdx: number): void {
    if (!this.lastSnapshot) return;
    const planet = CAMPAIGN_PLANETS[this.lastSnapshot.planetIndex];
    const zone = planet.regions[regionIdx];
    if (!zone) return;

    if (!isZoneUnlocked(planet, regionIdx, this.lastSnapshot.conqueredCities)) {
      if (zone.level === 5) {
        const prog = getLowerLevelZonesProgress(planet, this.lastSnapshot.conqueredCities);
        this.showLockNotice(
          this.mapLockNotice,
          t('lock_zone_final', { zone: tPlace(zone.name), done: prog.done, total: prog.total })
        );
      } else {
        this.showLockNotice(
          this.mapLockNotice,
          t('lock_zone_adj', { zone: tPlace(zone.name), lvl: zone.level })
        );
      }
      return;
    }

    this.mapLockNotice.classList.add('hidden');
    this.handlers.onSelectRegion(regionIdx);
    this.openZoneWithZoom(regionIdx);
  }

  private openZoneWithZoom(regionIdx: number): void {
    this.globeView.zoomToRegion(regionIdx, () => {
      this.zoneMapContainer.classList.remove('zoom-enter');
      void this.zoneMapContainer.offsetWidth;
      this.zoneMapContainer.classList.add('zoom-enter');
      this.setMapLevel('zone');
    });
  }

  private handleDistrictClick(districtIdx: number, openZoneIfGlobe = false): void {
    if (!this.lastSnapshot) return;
    const planet = CAMPAIGN_PLANETS[this.lastSnapshot.planetIndex];
    const zone = planet.regions[this.lastSnapshot.regionIndex];
    const dist = zone.territories[districtIdx];
    if (!dist) return;

    if (!isDistrictUnlocked(zone, districtIdx, this.lastSnapshot.conqueredCities)) {
      const targetNotice = this.mapLevel === 'zone' ? this.zoneLockNotice : this.mapLockNotice;
      const isFinalCapitalDist = zone.level === 5 && districtIdx === zone.territories.length - 1;
      this.showLockNotice(
        targetNotice,
        isFinalCapitalDist
          ? t('lock_dist_final', { dist: tPlace(dist.name), count: zone.territories.length - 1 })
          : t('lock_dist_adj', { dist: tPlace(dist.name) })
      );
      return;
    }

    this.zoneLockNotice.classList.add('hidden');
    this.mapLockNotice.classList.add('hidden');
    this.handlers.onSelectTerritory(districtIdx);
    if (openZoneIfGlobe && this.mapLevel !== 'zone') {
      this.openZoneWithZoom(this.lastSnapshot.regionIndex);
    }
  }

  private handleGalaxyPlanetClick(planetIdx: number): void {
    if (!this.lastSnapshot) return;
    this.galaxyTargetPlanetIdx = planetIdx;
    const p = CAMPAIGN_PLANETS[planetIdx];
    const unlocked =
      this.lastSnapshot.previewGalaxy ||
      isPlanetUnlocked(
        planetIdx,
        this.lastSnapshot.conqueredCities,
        this.lastSnapshot.defendedZones
      ) ||
      this.lastSnapshot.previewPlanet === p?.id;
    if (!unlocked && p) {
      this.showLockNotice(
        this.galaxyLockNotice,
        `🔒 ${p.name} bloqueado · Conquista ${CAMPAIGN_PLANETS[planetIdx - 1]?.name ?? 'el planeta anterior'} primero`
      );
    } else {
      this.galaxyLockNotice.classList.add('hidden');
    }
    this.lastMapSignature = '';
    this.renderGalacticMap(this.lastSnapshot);
  }

  private closeSettingsMenu(): void {
    if (!this.mapSettingsMenu.classList.contains('hidden')) {
      this.settingsClosedAt = performance.now();
    }
    this.mapSettingsMenu.classList.add('hidden');
    this.mapSettingsBtn.setAttribute('aria-expanded', 'false');
  }

  private getRarityClass(rarity: MarineSkinDef['rarity']): string {
    if (rarity === 'RARA') return 'rarity-rara';
    if (rarity === 'ÉPICA') return 'rarity-epica';
    if (rarity === 'LEGENDARIA') return 'rarity-legendaria';
    return 'rarity-comun';
  }

  private getInspectedSkin(ownedSkins: MarineSkinId[], equippedSkin: MarineSkinId): MarineSkinDef {
    if (this.inspectedSkinId) {
      const found = MARINE_SKINS.find((s) => s.id === this.inspectedSkinId);
      if (found) return found;
    }
    const heroId: MarineSkinId = ownedSkins.includes('golden_commander')
      ? equippedSkin
      : 'golden_commander';
    this.inspectedSkinId = heroId;
    return MARINE_SKINS.find((s) => s.id === heroId) ?? MARINE_SKINS[0];
  }

  private handleSkinAction(
    skin: MarineSkinDef,
    ownedSkins: MarineSkinId[],
    equippedSkin: MarineSkinId,
    coins: number
  ): void {
    if (equippedSkin === skin.id) return;
    if (ownedSkins.includes(skin.id)) {
      this.handlers.onEquipSkin(skin.id);
      return;
    }
    this.handlers.onPurchaseSkin(skin.id);
    if (coins < skin.priceCoins && this.shopScrollEl) {
      this.shopScrollEl.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  private updateShopShowcaseMeta(
    skin: MarineSkinDef,
    ownedSkins: MarineSkinId[],
    equippedSkin: MarineSkinId,
    coins: number
  ): void {
    const owned = ownedSkins.includes(skin.id);
    const equipped = equippedSkin === skin.id;
    const canAfford = coins >= skin.priceCoins;
    const rc = this.getRarityClass(skin.rarity);
    const sk = this.skinKeyPrefix(skin.id);
    this.shopShowcaseEl.dataset.rarity = skin.rarity;
    this.shopShowcaseRarity.className = `skin-rarity ${rc}`;
    this.shopShowcaseRarity.textContent = this.rarityLabel(skin.rarity);
    this.shopShowcaseName.textContent = t(`skin_${sk}_name`);
    this.shopShowcaseTagline.textContent = t(`skin_${sk}_tag`);
    if (skin.damageBonusPct > 0) {
      this.shopShowcaseBonus.textContent = `⚔ ${t(`skin_${sk}_bonus`)}`;
      this.shopShowcaseBonus.className = `skin-bonus-pill${skin.bonusPlanetId === 'all' ? ' legendary' : ''}`;
    } else {
      this.shopShowcaseBonus.className = 'skin-bonus-pill hidden';
    }
    this.shopShowcaseCta.textContent = equipped
      ? t('shop_equipped')
      : owned
        ? t('shop_equip')
        : t('shop_buy_price', { price: formatNum(skin.priceCoins) });
    this.shopShowcaseCta.className = `skin-action-btn showcase-cta${equipped ? ' equipped' : owned ? ' owned' : canAfford ? '' : ' locked-coins'}`;
    this.shopShowcaseCta.disabled = equipped;
  }

  private openIapModal(title: string, desc: string, priceEur: string, onConfirm: () => void): void {
    this.iapItemTitle.textContent = title;
    this.iapItemDesc.textContent = desc;
    this.iapItemPrice.textContent = priceEur;
    this.pendingIapConfirm = onConfirm;
    this.overlayIap.classList.remove('hidden');
  }

  private closeIapModal(): void {
    this.pendingIapConfirm = null;
    this.overlayIap.classList.add('hidden');
  }

  private renderShopCoinPacks(): void {
    this.shopCoinsGrid.innerHTML = '';
    for (const pack of SHOP_COIN_PACKS) {
      const packName = t(`shop_${pack.id}`);
      const badgeLabel =
        pack.id === 'pack_medium'
          ? t('shop_badge_popular')
          : pack.id === 'pack_large'
            ? t('shop_badge_best')
            : '';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'coin-pack-card';
      btn.innerHTML = `
        ${badgeLabel ? `<span class="coin-pack-badge">${badgeLabel}</span>` : ''}
        <span class="coin-pack-amount">+${formatNum(pack.coins)} $</span>
        <span class="coin-pack-name">${packName}</span>
        <span class="coin-pack-price">${pack.priceEur}</span>
      `;
      btn.addEventListener('click', () => {
        this.openIapModal(
          `${packName} (+${formatNum(pack.coins)} $)`,
          t('shop_pack_desc'),
          pack.priceEur,
          () => this.handlers.onPurchaseCoinPack(pack.id)
        );
      });
      this.shopCoinsGrid.appendChild(btn);
    }
  }

  private renderShopSkins(ownedSkins: MarineSkinId[], equippedSkin: MarineSkinId, coins: number): void {
    const inspected = this.getInspectedSkin(ownedSkins, equippedSkin);
    const affordMask = MARINE_SKINS.map((s) => (coins >= s.priceCoins ? '1' : '0')).join('');
    const sig = `${equippedSkin}|${inspected.id}|${ownedSkins.join(',')}|${affordMask}|${this.skinPortraitCache ? '3d' : 'loading'}`;
    if (sig === this.lastShopSig) return;
    this.lastShopSig = sig;
    this.updateShopShowcaseMeta(inspected, ownedSkins, equippedSkin, coins);
    this.shopSkinsGrid.innerHTML = '';

    for (const skin of MARINE_SKINS) {
      const owned = ownedSkins.includes(skin.id);
      const equipped = equippedSkin === skin.id;
      const canAfford = coins >= skin.priceCoins;
      const isInspecting = inspected.id === skin.id;
      const rarityClass = this.getRarityClass(skin.rarity);
      const portrait = this.skinPortraitCache?.get(skin.id);

      const sk = this.skinKeyPrefix(skin.id);
      const skinName = t(`skin_${sk}_name`);
      const card = document.createElement('div');
      card.className = `skin-card ${rarityClass}${equipped ? ' equipped' : ''}${isInspecting ? ' inspecting' : ''}`;
      const btnLabel = equipped
        ? t('shop_equipped')
        : owned
          ? t('shop_equip')
          : `${formatNum(skin.priceCoins)} $`;
      const btnClass = `skin-action-btn${equipped ? ' equipped' : owned ? ' owned' : canAfford ? '' : ' locked-coins'}`;
      const previewContent = portrait
        ? `<img class="skin-portrait-img" src="${portrait}" alt="${skinName}" draggable="false" />`
        : `<div class="skin-portrait-loading" aria-hidden="true"></div>`;
      const featuredBadge =
        skin.id === 'golden_commander' ? `<span class="skin-featured-badge">${t('shop_featured')}</span>` : '';
      const bonusHtml =
        skin.damageBonusPct > 0
          ? `<div class="skin-bonus-pill${skin.bonusPlanetId === 'all' ? ' legendary' : ''}">⚔ ${t(`skin_${sk}_bonus`)}</div>`
          : `<div class="skin-bonus-pill neutral">${t('shop_no_bonus')}</div>`;
      card.innerHTML = `
        <div class="skin-preview-box ${rarityClass}">
          <span class="skin-rarity ${rarityClass}">${this.rarityLabel(skin.rarity)}</span>
          ${featuredBadge}
          ${previewContent}
        </div>
        <div class="skin-name">${skinName}</div>
        ${bonusHtml}
        <button type="button" class="${btnClass}" ${equipped ? 'disabled' : ''}>${btnLabel}</button>
      `;
      card.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        this.inspectedSkinId = skin.id;
        this.skinShowcase.setSkin(skin);
        this.renderShopSkins(ownedSkins, equippedSkin, coins);
      });
      const actionBtn = card.querySelector('button')!;
      actionBtn.addEventListener('click', () => {
        this.inspectedSkinId = skin.id;
        this.skinShowcase.setSkin(skin);
        this.handleSkinAction(skin, ownedSkins, equippedSkin, coins);
      });
      this.shopSkinsGrid.appendChild(card);
    }
  }

  private setShopSheetOpen(open: boolean, instant = false): void {
    window.clearTimeout(this.shopCloseTimer);
    this.shopCloseTimer = 0;
    this.shopSheetOpen = open;
    this.syncBottomNavState();
    const owned = this.lastSnapshot?.meta.ownedSkins ?? ['vanguard'];
    const equipped = this.lastSnapshot?.meta.equippedSkin ?? 'vanguard';
    const coins = this.lastSnapshot?.coins ?? 0;
    if (open) {
      if (this.comicsSheetOpen) this.setComicsSheetOpen(false);
      if (this.shopSheet.classList.contains('closing')) {
        this.shopSheet.classList.remove('closing');
        this.shopSheet.classList.add('hidden');
        void this.shopSheet.offsetWidth;
      }
      this.shopSheet.classList.remove('closing', 'hidden');
      if (this.mapLevel === 'globe') {
        this.globeView.resetZoomInstant();
      }
      const inspected = this.getInspectedSkin(owned, equipped);
      this.updateShopShowcaseMeta(inspected, owned, equipped, coins);
      this.skinShowcase.open(inspected, equipped);
      this.lastShopSig = '';
      this.renderShopSkins(owned, equipped, coins);
      if (!this.skinPortraitCache) {
        void this.skinShowcase.getPortraits().then((map) => {
          if (map.size === 0) return;
          this.skinPortraitCache = map;
          this.lastShopSig = '';
          const snap = this.lastSnapshot;
          if (snap) {
            this.renderShopSkins(snap.meta.ownedSkins, snap.meta.equippedSkin, snap.coins);
          }
        });
      }
    } else {
      this.closeIapModal();
      this.closeRewardedAd();
      this.skinShowcase.close(equipped);
      if (instant || this.shopSheet.classList.contains('hidden')) {
        this.shopSheet.classList.remove('closing');
        this.shopSheet.classList.add('hidden');
      } else {
        this.shopSheet.classList.add('closing');
        this.shopCloseTimer = window.setTimeout(() => {
          this.shopCloseTimer = 0;
          if (!this.shopSheetOpen) {
            this.shopSheet.classList.remove('closing');
            this.shopSheet.classList.add('hidden');
          }
        }, 280);
      }
    }
  }

  private getChapterCoverUrl(ch: StoryComicChapterDef): string {
    if (ch.mode === 'intro') return comicPanel1;
    if (ch.mode === 'sector') return SECTOR_COMIC_PANELS[ch.planetId][0];
    if (ch.mode === 'finale') return FINALE_COMIC_PANELS[0];
    const capPlanet: CapitalComicPlanetId = ch.planetId === 'nexo' ? 'valkar' : ch.planetId;
    return ch.mode === 'capital_alert'
      ? CAPITAL_ALERT_PANELS[capPlanet][0]
      : CAPITAL_VICTORY_PANELS[capPlanet][0];
  }

  private setComicsSheetOpen(open: boolean, instant = false): void {
    window.clearTimeout(this.comicsCloseTimer);
    this.comicsCloseTimer = 0;
    this.comicsSheetOpen = open;
    this.syncBottomNavState();
    if (open) {
      if (this.shopSheetOpen) this.setShopSheetOpen(false);
      if (this.comicsSheet.classList.contains('closing')) {
        this.comicsSheet.classList.remove('closing');
        this.comicsSheet.classList.add('hidden');
        void this.comicsSheet.offsetWidth;
      }
      this.comicsSheet.classList.remove('closing', 'hidden');
      if (this.mapLevel === 'globe') {
        this.globeView.resetZoomInstant();
      }
      if (this.lastSnapshot) {
        this.seenUnlockedComicsCount = this.lastSnapshot.unlockedComics.length;
        this.navComicsDot.classList.add('hidden');
        this.lastComicsSig = '';
        this.renderComicsLibrary(this.lastSnapshot);
      }
    } else if (instant || this.comicsSheet.classList.contains('hidden')) {
      this.comicsSheet.classList.remove('closing');
      this.comicsSheet.classList.add('hidden');
    } else {
      this.comicsSheet.classList.add('closing');
      this.comicsCloseTimer = window.setTimeout(() => {
        this.comicsCloseTimer = 0;
        if (!this.comicsSheetOpen) {
          this.comicsSheet.classList.remove('closing');
          this.comicsSheet.classList.add('hidden');
        }
      }, 280);
    }
  }

  private renderComicsLibrary(snapshot: HudSnapshot): void {
    const unlockedSet = new Set(snapshot.unlockedComics);
    const sig = `${getCurrentLang()}:${snapshot.unlockedComics.join(',')}`;
    if (sig === this.lastComicsSig) return;
    this.lastComicsSig = sig;

    this.comicsProgressPill.textContent = t('comics_progress', {
      unlocked: unlockedSet.size,
      total: STORY_COMIC_CHAPTERS.length
    });
    this.comicsGrid.innerHTML = '';

    for (const ch of STORY_COMIC_CHAPTERS) {
      const unlocked = unlockedSet.has(ch.id);
      const planet = CAMPAIGN_PLANETS.find((p) => p.id === ch.planetId) ?? CAMPAIGN_PLANETS[0];
      const planetName = tPlace(planet.name);
      const numLabel = t('comics_chapter_num', { num: String(ch.chapterNum).padStart(2, '0') });
      const titleText = t(ch.titleKey, { planet: planetName });
      const panelsText = t('comics_panels_count', { count: ch.panelCount });
      const lockHint = t(ch.lockHintKey, { planet: planetName });

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `comic-chapter-card ${unlocked ? 'unlocked' : 'locked'}`;
      card.dataset.planet = ch.planetId;
      card.dataset.comicId = ch.id;
      card.setAttribute('aria-label', `${numLabel} · ${titleText}`);
      card.innerHTML = `
        <div class="comic-cover-wrap">
          <img class="comic-cover-img" src="${this.getChapterCoverUrl(ch)}" alt="" loading="lazy" />
          <span class="comic-cover-num">${numLabel}</span>
          <span class="comic-cover-panels">${panelsText}</span>
          ${unlocked ? '' : '<div class="comic-lock-overlay"><span class="comic-lock-badge"><svg class="ico" viewBox="0 0 24 24"><use href="#ico-lock" /></svg></span></div>'}
        </div>
        <div class="comic-card-body">
          <div class="comic-card-title">${titleText}</div>
          ${unlocked ? '' : `<div class="comic-card-hint">${lockHint}</div>`}
          <span class="comic-card-cta">${unlocked ? t('comics_read_btn') : t('comics_locked_btn')}</span>
        </div>
      `;
      card.addEventListener('click', () => {
        if (!unlocked) {
          card.classList.remove('shake');
          void card.offsetWidth;
          card.classList.add('shake');
          return;
        }
        this.returnToComicsAfterReplay = true;
        this.setComicsSheetOpen(false, true);
        this.handlers.onReplayComic(ch.id);
      });
      this.comicsGrid.appendChild(card);
    }
  }

  private syncBottomNavState(): void {
    this.navCampaignBtn.classList.toggle('active', !this.shopSheetOpen && !this.comicsSheetOpen && this.mapLevel !== 'galaxy');
    this.navShopBtn.classList.toggle('active', this.shopSheetOpen);
    this.navComicsBtn.classList.toggle('active', this.comicsSheetOpen);
    this.openGalaxyBtn.classList.toggle('active', !this.shopSheetOpen && !this.comicsSheetOpen && this.mapLevel === 'galaxy');
  }

  private setMapLevel(level: 'galaxy' | 'globe' | 'zone'): void {
    this.mapLevel = level;
    if (this.shopSheetOpen) {
      this.setShopSheetOpen(false);
    }
    if (this.comicsSheetOpen) {
      this.setComicsSheetOpen(false);
    }
    this.syncBottomNavState();
    this.lastMapSignature = '';
    this.mapLockNotice.classList.add('hidden');
    this.zoneLockNotice.classList.add('hidden');
    this.galaxyLockNotice.classList.add('hidden');
    if (this.lastSnapshot) {
      this.renderGalacticMap(this.lastSnapshot);
    }
  }

  public triggerDamageFlash(): void {
    this.damageFlash.classList.add('active');
    window.clearTimeout(this.flashTimeout);
    this.flashTimeout = window.setTimeout(() => {
      this.damageFlash.classList.remove('active');
    }, 150);
  }

  private renderGalacticMap(snapshot: HudSnapshot): void {
    const planet = CAMPAIGN_PLANETS[snapshot.planetIndex];
    const region = planet.regions[snapshot.regionIndex];
    const territory = region.territories[snapshot.territoryIndex] ?? region.territories[0];
    const inZoneView = this.mapLevel === 'zone';
    const inGalaxyView = this.mapLevel === 'galaxy';

    this.globeContainer.classList.toggle('hidden', inZoneView || inGalaxyView);
    this.zoneMapContainer.classList.toggle('hidden', !inZoneView);
    this.galaxyContainer.classList.toggle('hidden', !inGalaxyView);
    this.globeView.setVisible(!inZoneView && !inGalaxyView);
    this.zoneMapView.setVisible(inZoneView);
    this.galaxyMapView.setVisible(inGalaxyView);

    this.globeDrawerHeader.classList.toggle('hidden', inZoneView);
    this.territoryTabsEl.classList.toggle('hidden', !inZoneView);
    this.territoryInfoRow.classList.toggle('hidden', !inZoneView);
    this.syncBottomNavState();

    this.globeView.syncState(
      planet,
      snapshot.regionIndex,
      snapshot.conqueredCities,
      snapshot.defendedZones,
      snapshot.underAttackZoneId
    );
    this.zoneMapView.syncState(
      planet,
      region,
      snapshot.territoryIndex,
      snapshot.cityIndex,
      snapshot.conqueredCities,
      snapshot.defendedZones,
      snapshot.underAttackZoneId
    );
    this.galaxyMapView.syncState(
      snapshot.planetIndex,
      this.galaxyTargetPlanetIdx,
      snapshot.conqueredCities,
      snapshot.defendedZones,
      snapshot.previewPlanet,
      snapshot.previewGalaxy,
      snapshot.planetPendingCoins
    );

    const sig = `${this.mapLevel}:${this.galaxyTargetPlanetIdx}:${snapshot.planetIndex}:${snapshot.regionIndex}:${snapshot.territoryIndex}:${snapshot.cityIndex}:${snapshot.conqueredCities.join(',')}:${snapshot.defendedZones.join(',')}:${snapshot.underAttackZoneId ?? ''}`;
    if (sig === this.lastMapSignature) return;
    this.lastMapSignature = sig;

    const selectedTargetPlanet = CAMPAIGN_PLANETS[this.galaxyTargetPlanetIdx] ?? planet;
    const isDestroyed =
      selectedTargetPlanet.id === 'nexo' &&
      isPlanetConquered(selectedTargetPlanet, snapshot.conqueredCities, snapshot.defendedZones);
    const targetUnlocked =
      snapshot.previewGalaxy ||
      isPlanetUnlocked(
        this.galaxyTargetPlanetIdx,
        snapshot.conqueredCities,
        snapshot.defendedZones
      ) ||
      snapshot.previewPlanet === selectedTargetPlanet.id;
    const isCurrent = this.galaxyTargetPlanetIdx === snapshot.planetIndex;
    const isFastTravel =
      !isDestroyed &&
      targetUnlocked &&
      Math.abs(this.galaxyTargetPlanetIdx - snapshot.planetIndex) > 1;
    const localTargetPlanet = tPlace(selectedTargetPlanet.name);
    this.galaxyPlanetStatus.textContent = isDestroyed
      ? t('galaxy_status_destroyed')
      : isFastTravel
        ? t('galaxy_status_fast', { planet: localTargetPlanet })
        : `${localTargetPlanet} · ${t(`planet_${selectedTargetPlanet.id}_sub`)}`;
    this.galaxyTravelBtn.classList.toggle('fast-travel', isFastTravel);
    if (isDestroyed) {
      this.galaxyTravelBtn.disabled = true;
      this.galaxyTravelBtn.textContent = t('galaxy_btn_destroyed');
    } else if (!targetUnlocked) {
      this.galaxyTravelBtn.disabled = true;
      this.galaxyTravelBtn.textContent = t('galaxy_btn_locked', { planet: localTargetPlanet.toUpperCase() });
    } else if (isCurrent) {
      this.galaxyTravelBtn.disabled = false;
      this.galaxyTravelBtn.textContent = t('galaxy_btn_view', { planet: localTargetPlanet.toUpperCase() });
    } else if (isFastTravel) {
      this.galaxyTravelBtn.disabled = false;
      this.galaxyTravelBtn.textContent = t('galaxy_btn_fast', { planet: localTargetPlanet.toUpperCase() });
    } else {
      this.galaxyTravelBtn.disabled = false;
      this.galaxyTravelBtn.textContent = t('galaxy_btn_travel', { planet: localTargetPlanet.toUpperCase() });
    }

    if (snapshot.underAttackZoneId && snapshot.underAttackZoneName) {
      this.defenseAlertBtn.classList.remove('hidden');
      this.defenseAlertBtn.textContent = t('defense_alert_btn', { zone: tPlace(snapshot.underAttackZoneName).toUpperCase() });
    } else {
      this.defenseAlertBtn.classList.add('hidden');
    }

    const planetOwned = isPlanetConquered(planet, snapshot.conqueredCities, snapshot.defendedZones);
    const planetDoneZones = getPlanetConqueredZonesCount(planet, snapshot.conqueredCities);
    const localPlanetName = tPlace(planet.name);
    this.mapPlanetHeading.textContent = planetOwned ? `👑 ${localPlanetName}` : localPlanetName;
    this.mapPlanetProgress.textContent = `${planetDoneZones}/${planet.regions.length}`;
    this.mapPlanetProgress.classList.toggle('owned', planetOwned);

    const anyHigherUnlocked = CAMPAIGN_PLANETS.some(
      (p, idx) =>
        idx > snapshot.planetIndex &&
        (snapshot.previewGalaxy ||
          isPlanetUnlocked(idx, snapshot.conqueredCities, snapshot.defendedZones) ||
          snapshot.previewPlanet === p.id)
    );
    this.navGalaxyDot.classList.toggle('hidden', !anyHigherUnlocked);

    const conqueredDists = getZoneConqueredTerritoriesCount(region, snapshot.conqueredCities);
    const zoneDone = isZoneConquered(region, snapshot.conqueredCities);
    const zoneDefended = snapshot.defendedZones.includes(region.id);
    const zoneUnderAttack = snapshot.underAttackZoneId === region.id;
    const tierStyle = ZONE_TIER_STYLES[region.level];
    const zoneBadgeText = zoneUnderAttack
      ? t('zone_badge_attack')
      : zoneDone
        ? zoneDefended
          ? t('zone_badge_defended', { lvl: region.level })
          : t('zone_badge_liberated', { lvl: region.level })
        : t('zone_badge_progress', {
            lvl: region.level,
            stars: tierStyle.stars,
            done: conqueredDists,
            total: region.territories.length
          });

    const localRegionName = tPlace(region.name);
    this.mapRegionName.textContent = `Z${region.index + 1} · ${localRegionName}`;
    this.mapRegionProgress.textContent = zoneBadgeText;
    this.mapRegionProgress.classList.toggle('liberated', zoneDone);
    this.mapRegionDesc.textContent = region.description;
    this.openZoneBtn.textContent = t('open_zone_btn', {
      zone: localRegionName.toUpperCase(),
      lvl: region.level,
      count: region.territories.length
    });

    this.zoneMapTitle.textContent = t('zone_map_title', { num: region.index + 1, zone: localRegionName, lvl: region.level });
    this.zoneMapCount.textContent = t('districts_count', { done: conqueredDists, total: region.territories.length });
    this.zoneMapCount.classList.toggle('liberated', zoneDone);

    // 3-6 Districts pill selector (with locked vs attackable vs blue states)
    this.territoryTabsEl.innerHTML = '';
    region.territories.forEach((t, dIdx) => {
      const tDone = isTerritoryConquered(t, snapshot.conqueredCities);
      const tUnlocked = isDistrictUnlocked(region, dIdx, snapshot.conqueredCities);
      const tCount = getTerritoryConqueredCount(t, snapshot.conqueredCities);
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = `territory-pill${tDone ? ' conquered' : !tUnlocked ? ' locked' : ''}${dIdx === snapshot.territoryIndex ? ' active' : ''}`;
      const localPillName = tPlace(t.name);
      pill.textContent = tDone
        ? `✓ ${localPillName}`
        : !tUnlocked
          ? `🔒 ${localPillName}`
          : `${tCount}/3 ${localPillName}`;
      pill.addEventListener('click', () => this.handleDistrictClick(dIdx, true));
      this.territoryTabsEl.appendChild(pill);
    });

    const terrDone = isTerritoryConquered(territory, snapshot.conqueredCities);
    const terrCitiesDone = getTerritoryConqueredCount(territory, snapshot.conqueredCities);
    this.mapTerritoryName.textContent = t('district_label', { num: territory.index + 1, name: tPlace(territory.name) });
    this.mapTerritoryProgress.textContent = terrDone
      ? t('district_blue')
      : t('cities_count', { done: terrCitiesDone, total: territory.cities.length });
    this.mapTerritoryProgress.classList.toggle('liberated', terrDone);

    this.cityGridEl.innerHTML = '';
    territory.cities.forEach((c, idx) => {
      const conquered = snapshot.conqueredCities.includes(c.id);
      const unlocked = idx === 0 || snapshot.conqueredCities.includes(territory.cities[idx - 1].id);
      const isCapital = isPlanetCapitalCity(region, snapshot.territoryIndex, c);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `city-card${isCapital ? ' capital-card' : ''}${conquered ? ' conquered' : ''}${!conquered && idx === snapshot.cityIndex ? ' selected' : ''}`;
      btn.disabled = !unlocked || conquered;
      const icon = conquered ? '✅' : !unlocked ? '🔒' : isCapital ? '👑' : c.isCitadel ? '🏰' : '🤖';
      const subText = isCapital
        ? t('city_sub_capital')
        : c.isCitadel
          ? t('city_sub_bastion')
          : t('city_sub_boss', { num: idx + 1 });
      const titleSpan = document.createElement('span');
      titleSpan.textContent = `${icon} ${localizeCityName(c.name)}`;
      const subSpan = document.createElement('span');
      subSpan.className = 'city-sub';
      subSpan.textContent = subText;
      btn.append(titleSpan, subSpan);
      btn.addEventListener('click', () => this.handlers.onSelectCity(idx));
      this.cityGridEl.appendChild(btn);
    });

    this.mapCityName.textContent = `${localizeCityName(snapshot.cityName)}:`;
    this.mapCityBrief.textContent = snapshot.cityBriefing;
  }

  private syncPassiveModal(snapshot: HudSnapshot): void {
    const planet = CAMPAIGN_PLANETS[snapshot.planetIndex] ?? CAMPAIGN_PLANETS[0];
    const doneZones = getPlanetConqueredZonesCount(planet, snapshot.conqueredCities);
    const pct = Math.min(100, (snapshot.passiveElapsedSec / PASSIVE_VAULT_MAX_SEC) * 100);
    const mins = Math.floor(snapshot.passiveElapsedSec / 60);
    const pending = snapshot.passivePendingCoins;

    this.passivePlanetTitle.textContent = tPlace(planet.name).toUpperCase();
    this.passiveRateDesc.textContent = t('passive_rate_desc', {
      done: doneZones,
      total: planet.regions.length,
      rate: snapshot.passiveHourlyRate
    });
    this.passiveTimeFill.style.width = `${pct.toFixed(1)}%`;
    this.passiveTimeLabel.textContent = t('passive_time_label', { mins });
    this.passiveAmountVal.textContent = String(pending);
    this.passiveCollectBtn.textContent = t('passive_collect', { amount: pending });
    this.passiveCollectBtn.disabled = pending <= 0;
    this.passiveCollectX3Btn.textContent = t('passive_collect_x3', { amount: pending * 3 });
    this.passiveCollectX3Btn.disabled = pending <= 0;
  }

  private syncTutorialUi(snapshot: HudSnapshot): void {
    const tut = snapshot.activeTutorial;
    if (tut !== this.lastRenderedTutorial) {
      this.lastRenderedTutorial = tut;
      if (tut === 'district_unlocked') {
        this.setMapLevel('zone');
      } else if (tut === 'planet_regions' || tut === 'zone_passive') {
        this.setMapLevel('globe');
      } else if (tut === 'galaxy_travel') {
        this.galaxyTargetPlanetIdx = Math.min(
          CAMPAIGN_PLANETS.length - 1,
          snapshot.planetIndex + 1
        );
        this.setMapLevel('galaxy');
      } else if (tut === 'galaxy_passive') {
        this.galaxyTargetPlanetIdx = Math.max(0, snapshot.planetIndex - 1);
        this.setMapLevel('galaxy');
      } else if (tut === 'galaxy_fast_travel') {
        const farIdx = CAMPAIGN_PLANETS.findIndex(
          (_, idx) =>
            Math.abs(idx - snapshot.planetIndex) > 1 &&
            (snapshot.previewGalaxy ||
              isPlanetUnlocked(idx, snapshot.conqueredCities, snapshot.defendedZones))
        );
        this.galaxyTargetPlanetIdx = farIdx >= 0 ? farIdx : 0;
        this.setMapLevel('galaxy');
      }
    }

    // Clear previous spotlight rings before highlighting the current target
    this.victoryUpgradeDock?.classList.remove('tut-highlight');
    this.siegeBar.classList.remove('tut-highlight');
    this.tdBar.classList.remove('tut-highlight');
    this.victoryMapBtnEl?.classList.remove('tut-highlight');
    this.passiveVaultBtn.classList.remove('tut-highlight');
    this.galaxyTravelBtn.classList.remove('tut-highlight');

    if (!tut) {
      this.tutorialLayer.classList.add('hidden');
      this.tutRunnerGesture.classList.add('hidden');
      this.tutCoachCard.classList.add('hidden');
      return;
    }

    this.tutorialLayer.classList.remove('hidden');
    if (tut === 'runner_controls') {
      this.tutRunnerGesture.classList.remove('hidden');
      this.tutCoachCard.classList.add('hidden');
      return;
    }

    this.tutRunnerGesture.classList.add('hidden');
    this.tutCoachCard.classList.remove('hidden');
    this.tutCoachCard.dataset.step = tut;

    this.tutArrow.classList.remove('hidden', 'tut-arrow-down', 'tut-arrow-up');
    if (tut === 'postgame_upgrades') {
      this.victoryUpgradeDock?.classList.add('tut-highlight');
      this.tutArrow.classList.add('tut-arrow-down');
      this.tutArrow.textContent = '▼';
      this.tutTag.textContent = t('tut_postgame_tag');
      this.tutTitle.textContent = t('tut_postgame_title');
      this.tutVisualRow.innerHTML = this.buildTutChips('tut_postgame_chips');
      this.tutDesc.textContent = getTutorialVoice('postgame_upgrades').text;
      this.tutOkBtn.textContent = t('tut_postgame_ok');
    } else if (tut === 'siege_basics') {
      this.siegeBar.classList.add('tut-highlight');
      this.tutArrow.classList.add('tut-arrow-down');
      this.tutArrow.textContent = '▼';
      this.tutTag.textContent = t('tut_siege_tag');
      this.tutTitle.textContent = t('tut_siege_title');
      this.tutVisualRow.innerHTML = this.buildTutChips('tut_siege_chips');
      this.tutDesc.textContent = getTutorialVoice('siege_basics').text;
      this.tutOkBtn.textContent = t('tut_siege_ok');
    } else if (tut === 'td_basics') {
      this.tdBar.classList.add('tut-highlight');
      this.tutArrow.classList.add('tut-arrow-down');
      this.tutArrow.textContent = '▼';
      this.tutTag.textContent = t('tut_td_tag');
      this.tutTitle.textContent = t('tut_td_title');
      this.tutVisualRow.innerHTML = this.buildTutChips('tut_td_chips');
      this.tutDesc.textContent = getTutorialVoice('td_basics').text;
      this.tutOkBtn.textContent = t('tut_td_ok');
    } else if (tut === 'exit_to_map') {
      this.victoryMapBtnEl?.classList.add('tut-highlight');
      this.tutArrow.classList.add('tut-arrow-down');
      this.tutArrow.textContent = '▼';
      this.tutTag.textContent = t('tut_exit_tag');
      this.tutTitle.textContent = t('tut_exit_title');
      this.tutVisualRow.innerHTML = this.buildTutChips('tut_exit_chips');
      this.tutDesc.textContent = getTutorialVoice('exit_to_map').text;
      this.tutOkBtn.textContent = t('tut_exit_ok');
    } else if (tut === 'district_unlocked') {
      this.tutArrow.classList.add('hidden');
      this.tutTag.textContent = t('tut_district_tag');
      this.tutTitle.textContent = t('tut_district_title');
      this.tutVisualRow.innerHTML = this.buildTutChips('tut_district_chips');
      this.tutDesc.textContent = getTutorialVoice('district_unlocked').text;
      this.tutOkBtn.textContent = t('tut_district_ok');
    } else if (tut === 'planet_regions') {
      this.tutArrow.classList.add('hidden');
      this.tutTag.textContent = t('tut_planet_tag');
      this.tutTitle.textContent = t('tut_planet_title');
      this.tutVisualRow.innerHTML = this.buildTutChips('tut_planet_chips');
      this.tutDesc.textContent = getTutorialVoice('planet_regions').text;
      this.tutOkBtn.textContent = t('tut_planet_ok');
    } else if (tut === 'zone_passive') {
      this.passiveVaultBtn.classList.add('tut-highlight');
      this.tutArrow.classList.add('tut-arrow-up');
      this.tutArrow.textContent = '▲';
      this.tutTag.textContent = t('tut_zone_passive_tag');
      this.tutTitle.textContent = t('tut_zone_passive_title');
      this.tutVisualRow.innerHTML = this.buildTutChips('tut_zone_passive_chips');
      this.tutDesc.textContent = getTutorialVoice('zone_passive').text;
      this.tutOkBtn.textContent = t('tut_zone_passive_ok');
    } else if (tut === 'galaxy_passive') {
      this.galaxyTravelBtn.classList.add('tut-highlight');
      this.tutArrow.classList.add('hidden');
      this.tutTag.textContent = t('tut_galaxy_passive_tag');
      this.tutTitle.textContent = t('tut_galaxy_passive_title');
      this.tutVisualRow.innerHTML = this.buildTutChips('tut_galaxy_passive_chips');
      this.tutDesc.textContent = getTutorialVoice('galaxy_passive').text;
      this.tutOkBtn.textContent = t('tut_galaxy_passive_ok');
    } else if (tut === 'galaxy_fast_travel') {
      this.galaxyTravelBtn.classList.add('tut-highlight');
      this.tutArrow.classList.add('hidden');
      this.tutTag.textContent = t('tut_fast_tag');
      this.tutTitle.textContent = t('tut_fast_title');
      this.tutVisualRow.innerHTML = this.buildTutChips('tut_fast_chips');
      this.tutDesc.textContent = getTutorialVoice('galaxy_fast_travel').text;
      this.tutOkBtn.textContent = t('tut_fast_ok');
    } else {
      // 'galaxy_travel'
      this.galaxyTravelBtn.classList.add('tut-highlight');
      this.tutArrow.classList.add('hidden');
      this.tutTag.textContent = t('tut_galaxy_tag');
      this.tutTitle.textContent = t('tut_galaxy_title');
      this.tutVisualRow.innerHTML = this.buildTutChips('tut_galaxy_chips');
      this.tutDesc.textContent = getTutorialVoice('galaxy_travel').text;
      this.tutOkBtn.textContent = t('tut_galaxy_ok');
    }
  }

  public render(snapshot: HudSnapshot): void {
    this.lastSnapshot = snapshot;
    const inReel = snapshot.cinematicReelIndex !== null;
    this.cinematicReelBar.classList.toggle('hidden', !inReel);
    if (inReel) {
      this.reelSelect.value = String(snapshot.cinematicReelIndex);
    }
    this.adminRestoreBtn.disabled = !snapshot.hasAdminBackup;
    if (snapshot.status === 'menu' && snapshot.passiveHourlyRate > 0) {
      const mins = Math.floor(snapshot.passiveElapsedSec / 60);
      this.passiveVaultBtn.classList.remove('hidden');
      this.passiveVaultLabel.textContent =
        snapshot.passivePendingCoins > 0
          ? `+${snapshot.passivePendingCoins}`
          : `${mins}m`;
    } else {
      this.passiveVaultBtn.classList.add('hidden');
    }
    if (!this.overlayPassive.classList.contains('hidden')) {
      this.syncPassiveModal(snapshot);
    }
    if (
      snapshot.status === 'menu' &&
      snapshot.passivePendingCoins > 0 &&
      snapshot.passivePopupNonce > this.lastPassivePopupNonce &&
      !snapshot.activeTutorial
    ) {
      this.lastPassivePopupNonce = snapshot.passivePopupNonce;
      this.syncPassiveModal(snapshot);
      this.overlayPassive.classList.remove('hidden');
    }
    if (snapshot.status === 'menu' && snapshot.galaxyRevealNonce > this.lastGalaxyRevealNonce) {
      this.lastGalaxyRevealNonce = snapshot.galaxyRevealNonce;
      this.appliedPreviewGalaxy = true;
      this.galaxyTargetPlanetIdx = 3;
      this.setMapLevel('galaxy');
    } else if (snapshot.previewGalaxy && !this.appliedPreviewGalaxy) {
      this.appliedPreviewGalaxy = true;
      this.mapLevel = 'galaxy';
      this.galaxyTargetPlanetIdx = Math.min(CAMPAIGN_PLANETS.length - 1, snapshot.planetIndex + 1);
    }
    const inMenu = snapshot.status === 'menu';
    const inLanding = snapshot.status === 'landing';
    const inBoss = snapshot.status === 'boss';
    const inSiege = snapshot.status === 'siege';
    const inCapitalTd =
      snapshot.status === 'capital_td' ||
      (snapshot.status === 'victory' &&
        snapshot.lastOutcomeKind === 'defense_win' &&
        snapshot.regionLevel === 5) ||
      (snapshot.status === 'gameover' &&
        snapshot.lastOutcomeKind === 'defense_loss' &&
        snapshot.regionLevel === 5);
    const inDefense = snapshot.status === 'defense';
    const inOutcome = snapshot.status === 'victory' || snapshot.status === 'gameover';
    const inSpaceTravel =
      snapshot.status === 'space_travel' ||
      (snapshot.status === 'victory' && snapshot.lastOutcomeKind === 'space_win') ||
      (snapshot.status === 'gameover' && snapshot.lastOutcomeKind === 'space_loss');
    const inTactical = snapshot.status === 'siege' || snapshot.status === 'defense';

    const inCinematic = snapshot.cinematicBanner !== null;
    this.stageEl.classList.toggle('in-menu', inMenu);
    this.stageEl.classList.toggle('in-comic', snapshot.introComicActive);
    this.stageEl.classList.toggle('in-landing', inLanding);
    this.stageEl.classList.toggle('in-cinematic', inCinematic);
    this.stageEl.classList.toggle('in-boss', snapshot.status === 'boss');
    this.stageEl.classList.toggle('in-boss-intro', snapshot.bossIntroActive);
    this.stageEl.classList.toggle('in-siege', inSiege);
    this.stageEl.classList.toggle('in-defense', inDefense);
    this.stageEl.classList.toggle('in-outcome', inOutcome);
    this.stageEl.classList.toggle('in-td', snapshot.status === 'capital_td');
    this.stageEl.classList.toggle('is-citadel', !inMenu && (snapshot.isCitadel || inDefense));

    this.mapScreen.classList.toggle('hidden', !inMenu);
    this.hudEl.classList.toggle('hidden', inMenu || inCinematic || snapshot.introComicActive);
    this.overlayIntroComic.classList.toggle('hidden', !snapshot.introComicActive);
    if (snapshot.introComicActive) {
      const comicKey =
        snapshot.introComicMode === 'intro'
          ? 'intro'
          : `${snapshot.introComicMode}:${snapshot.introComicPlanetId}`;
      if (comicKey !== this.lastComicKey) {
        const capPlanet: CapitalComicPlanetId =
          snapshot.introComicPlanetId === 'nexo' ? 'valkar' : snapshot.introComicPlanetId;
        const srcs =
          snapshot.introComicMode === 'finale'
            ? FINALE_COMIC_PANELS
            : snapshot.introComicMode === 'sector'
              ? SECTOR_COMIC_PANELS[snapshot.introComicPlanetId]
              : snapshot.introComicMode === 'capital_alert'
                ? CAPITAL_ALERT_PANELS[capPlanet]
                : snapshot.introComicMode === 'capital_victory'
                  ? CAPITAL_VICTORY_PANELS[capPlanet]
                  : this.comicIntroSrcs;
        for (const img of this.comicImgEls) {
          const idx = Number(img.dataset.comicImg);
          if (srcs[idx]) img.src = srcs[idx];
        }
        this.lastComicKey = comicKey;
      }
      const count = Math.max(1, snapshot.introComicPanelCount);
      const pageCount = Math.ceil(count / 2);
      const step = Math.min(count - 1, Math.floor(snapshot.introComicProgress * count));
      const pageIdx = Math.floor(step / 2);
      this.overlayIntroComic.dataset.planet =
        snapshot.introComicMode === 'intro' ? 'intro' : snapshot.introComicPlanetId;
      this.overlayIntroComic.dataset.step = String(step);
      this.comicPages.forEach((page, idx) => {
        page.classList.toggle('hidden', idx >= pageCount);
        page.classList.toggle('active', idx === pageIdx);
      });
      this.comicPanels.forEach((panel, idx) => {
        panel.classList.toggle('active', idx === step);
        panel.classList.toggle('prev', step % 2 === 1 && idx === step - 1);
      });
      this.comicDots.forEach((dot, idx) => {
        dot.classList.toggle('hidden', idx >= count);
        dot.classList.toggle('active', idx === step);
        dot.classList.toggle('done', idx < step);
      });
      const captionKey = `${comicKey}:${step}`;
      if (captionKey !== this.lastComicCaptionKey) {
        this.lastComicCaptionKey = captionKey;
        const voice = getComicPanelVoice(
          snapshot.introComicMode,
          snapshot.introComicPlanetId,
          step
        );
        if (voice?.text) {
          this.comicCaptionText.textContent = voice.text;
          this.comicCaptionBox.classList.remove('hidden');
          this.comicCaptionBox.style.animation = 'none';
          void this.comicCaptionBox.offsetWidth;
          this.comicCaptionBox.style.animation = '';
        } else {
          this.comicCaptionBox.classList.add('hidden');
        }
      }
    } else if (this.lastComicCaptionKey !== '') {
      this.lastComicCaptionKey = '';
      this.comicCaptionBox.classList.add('hidden');
    }
    this.syncTutorialUi(snapshot);
    this.cinematicVeil.dataset.planet = snapshot.cinematicVeilPlanetId;
    this.cinematicVeil.style.opacity =
      snapshot.cinematicVeilOpacity > 0.005
        ? snapshot.cinematicVeilOpacity.toFixed(3)
        : '0';
    this.overlayLanding.classList.toggle('hidden', !inCinematic);
    if (snapshot.cinematicBanner) {
      this.overlayLanding.dataset.stage = snapshot.cinematicBanner.stage;
      this.overlayLanding.dataset.phase = snapshot.landingPhase;
      this.landingStageTag.textContent = snapshot.cinematicBanner.tag;
      this.landingPlanetTitle.textContent = snapshot.cinematicBanner.title;
      this.landingSubtitle.textContent = snapshot.cinematicBanner.subtitle;
    }
    if (snapshot.bossIntroActive) {
      this.bossIntroCard.dataset.planet = snapshot.bossIntroPlanetId;
      this.bossIntroCard.classList.toggle('is-planet-final', snapshot.bossIntroIsPlanetFinal);
      this.bossIntroStamp.textContent = snapshot.bossIntroIsPlanetFinal
        ? t('boss_stamp_final')
        : t('boss_stamp_normal');
      this.bossIntroName.textContent = snapshot.bossIntroName;
      this.bossIntroSubtitle.textContent = snapshot.bossIntroSubtitle;
      if (!this.lastBossIntroActive) {
        this.bossIntroCard.classList.remove('hidden', 'play');
        void this.bossIntroCard.offsetWidth;
        this.bossIntroCard.classList.add('play');
      }
    } else if (this.lastBossIntroActive || !this.bossIntroCard.classList.contains('hidden')) {
      this.bossIntroCard.classList.add('hidden');
      this.bossIntroCard.classList.remove('play', 'is-planet-final');
    }
    this.lastBossIntroActive = snapshot.bossIntroActive;
    if (!inMenu) {
      this.globeView.setVisible(false);
      this.zoneMapView.setVisible(false);
      this.galaxyMapView.setVisible(false);
    }

    this.hudSector.textContent = inSpaceTravel
      ? t('hud_space')
      : tPlace(snapshot.planetName).split('-')[0].toUpperCase();
    this.hudLevel.textContent = inSpaceTravel
      ? t('hud_hyper')
      : inCapitalTd
        ? t('hud_td_wave', { wave: snapshot.tdWave, max: snapshot.tdMaxWaves })
        : inDefense
          ? t('hud_def_lvl', { lvl: snapshot.regionLevel })
          : snapshot.isCitadel
            ? t('hud_bastion_lvl', { lvl: snapshot.regionLevel })
            : t('hud_boss_lvl', { lvl: snapshot.regionLevel, num: snapshot.cityIndex + 1 });
    this.hudProgressIcon.textContent = inSpaceTravel
      ? '🪐'
      : inCapitalTd
        ? '👑'
        : inDefense
          ? '🛡️'
          : snapshot.isCitadel
            ? '🏰'
            : '🤖';
    this.vanguardNameLabel.textContent = inCapitalTd
      ? `👑 ${snapshot.tdEntranceName.toUpperCase()}`
      : inDefense
        ? t('hud_fortress_ally')
        : t('hud_vanguard_outpost');
    this.bastionNameLabel.textContent = inCapitalTd
      ? t('hud_wave_enemies', { wave: snapshot.tdWave, max: snapshot.tdMaxWaves, left: snapshot.tdEnemiesLeft })
      : inDefense
        ? t('hud_invasion_route', { left: snapshot.defenseEnemiesLeft, total: snapshot.defenseEnemiesTotal })
        : snapshot.isCitadel
          ? t('hud_citadel_enemy')
          : t('hud_outpost_enemy');
    const curPlanet = CAMPAIGN_PLANETS[snapshot.planetIndex];
    if (curPlanet) {
      this.stageEl.dataset.planet = curPlanet.id;
    }
    const curPlanetOwned = curPlanet
      ? isPlanetConquered(curPlanet, snapshot.conqueredCities, snapshot.defendedZones)
      : false;
    this.victoryBadgeTag.textContent =
      snapshot.lastOutcomeKind === 'space_win'
        ? t('victory_badge_space', { planet: tPlace(snapshot.spaceTargetPlanetName).toUpperCase() })
        : snapshot.lastOutcomeKind === 'defense_win'
          ? curPlanetOwned
            ? t('victory_badge_planet')
            : t('victory_badge_defense')
          : snapshot.underAttackZoneId
            ? snapshot.isPlanetCapital
              ? t('victory_badge_cap_attack')
              : t('victory_badge_zone_attack')
            : snapshot.isCitadel
              ? t('victory_badge_citadel')
              : t('victory_badge_boss');

    this.hudProgress.style.width = `${Math.round(snapshot.progress * 100)}%`;
    this.hudCoins.textContent = String(snapshot.coins);
    this.mapCoins.textContent = formatNum(snapshot.coins);
    this.hudScore.textContent = String(snapshot.score);
    this.hudSquad.textContent = String(snapshot.squadCount);
    this.hudWeapon.textContent = snapshot.weaponLabel;
    const soundHref = snapshot.muted ? '#ico-sound-off' : '#ico-sound-on';
    const muteUse = this.muteBtn.querySelector('use');
    if (muteUse) muteUse.setAttribute('href', soundHref);
    const mapMuteUse = this.mapMuteBtn.querySelector('use');
    if (mapMuteUse) mapMuteUse.setAttribute('href', soundHref);
    this.mapMuteLabel.textContent = snapshot.muted ? t('settings_sound_off') : t('settings_sound_on');

    const curZone = CAMPAIGN_PLANETS[snapshot.planetIndex]?.regions[snapshot.regionIndex];
    const curTerr = curZone?.territories[snapshot.territoryIndex];
    const curCity = curTerr?.cities[snapshot.cityIndex];
    const curCityConquered = Boolean(curCity && snapshot.conqueredCities.includes(curCity.id));
    const viewingAttackedZone = Boolean(
      snapshot.underAttackZoneId && curZone && curZone.id === snapshot.underAttackZoneId
    );
    this.startBtn.disabled = !snapshot.assetsReady || (!viewingAttackedZone && curCityConquered);
    this.startBtn.classList.toggle('defense-ready', viewingAttackedZone);
    this.startBtn.classList.toggle('conquered-done', !viewingAttackedZone && curCityConquered);
    this.startBtn.textContent = !snapshot.assetsReady
      ? t('start_loading')
      : viewingAttackedZone
        ? curZone.level === 5
          ? t('start_defend_td', { zone: tPlace(curZone.name).toUpperCase() })
          : t('start_defend', { zone: tPlace(curZone.name).toUpperCase() })
        : curCityConquered
          ? t('start_conquered', { city: localizeCityName(snapshot.cityName).toUpperCase() })
          : t('start_attack', { city: localizeCityName(snapshot.cityName).toUpperCase() });

    this.hudRunnerSub.classList.toggle('hidden', inTactical || inBoss || inCapitalTd || inSpaceTravel);
    this.bossHud.classList.toggle('hidden', !inBoss);
    this.siegeHud.classList.toggle('hidden', !inTactical && snapshot.status !== 'capital_td');
    this.siegeBar.classList.toggle('hidden', !inTactical);
    this.tdBar.classList.toggle('hidden', snapshot.status !== 'capital_td');
    this.spaceHud.classList.toggle('hidden', snapshot.status !== 'space_travel');

    if (inBoss) {
      this.bossNameLabel.textContent = snapshot.bossHudLabel || t('hud_boss_prefix', { city: localizeCityName(snapshot.cityName).toUpperCase() });
      this.bossHpText.textContent = String(snapshot.bossHp);
      const bPct = `${Math.max(0, Math.min(100, (snapshot.bossHp / Math.max(1, snapshot.bossMaxHp)) * 100))}%`;
      this.bossHpFill.style.width = bPct;
      this.bossHpTrail.style.width = bPct;
    }

    if (snapshot.status === 'capital_td') {
      this.vanguardHpText.textContent = String(snapshot.vanguardHp);
      const vPct = `${Math.max(0, Math.min(100, (snapshot.vanguardHp / Math.max(1, snapshot.vanguardMaxHp)) * 100))}%`;
      this.vanguardHpFill.style.width = vPct;
      this.vanguardHpTrail.style.width = vPct;
      this.bastionHpText.textContent = `${snapshot.tdEnemiesLeft}`;
      const tdPct = `${Math.min(100, (snapshot.tdWave / Math.max(1, snapshot.tdMaxWaves)) * 100)}%`;
      this.bastionHpFill.style.width = tdPct;
      this.bastionHpTrail.style.width = tdPct;

      this.tdScrapVal.textContent = String(snapshot.tdScrap);
      this.tdSkipPrepBtn.classList.toggle('hidden', snapshot.tdPrepSec <= 0);
      this.tdWaveStatus.textContent =
        snapshot.tdPrepSec > 0
          ? t('td_wave_prep', { entrance: snapshot.tdEntranceName, wave: snapshot.tdWave, max: snapshot.tdMaxWaves, sec: snapshot.tdPrepSec })
          : t('td_wave_active', { entrance: snapshot.tdEntranceName, wave: snapshot.tdWave, max: snapshot.tdMaxWaves, left: snapshot.tdEnemiesLeft });
      for (const btn of this.tdBuildButtons) {
        const kind = btn.dataset.tdBuild as TdBuildKind;
        const cost = TD_BUILD_CONFIGS[kind].cost;
        const charge = Math.max(0, Math.min(100, (snapshot.tdScrap / cost) * 100));
        btn.style.setProperty('--charge', `${charge.toFixed(1)}%`);
        btn.classList.toggle('selected', kind === snapshot.tdSelectedBuild);
        btn.classList.toggle('is-ready', snapshot.tdScrap >= cost);
        btn.disabled = snapshot.tdScrap < cost;
      }
    }

    if (snapshot.status === 'space_travel') {
      this.spaceTargetLabel.textContent = t('hud_heading_to', { planet: tPlace(snapshot.spaceTargetPlanetName).toUpperCase() });
      this.spaceHullText.textContent = `${snapshot.spaceHull}/${snapshot.spaceMaxHull}`;
      this.spaceBonusCoins.textContent = `+${snapshot.spaceCollectedCoins}`;
    }

    if (inTactical) {
      this.vanguardHpText.textContent = String(snapshot.vanguardHp);
      const vPct = `${Math.max(0, Math.min(100, (snapshot.vanguardHp / Math.max(1, snapshot.vanguardMaxHp)) * 100))}%`;
      this.vanguardHpFill.style.width = vPct;
      this.vanguardHpTrail.style.width = vPct;
      if (inDefense) {
        const ratio =
          snapshot.defenseEnemiesTotal > 0
            ? snapshot.defenseEnemiesLeft / snapshot.defenseEnemiesTotal
            : 0;
        this.bastionHpText.textContent = `${snapshot.defenseEnemiesLeft}`;
        const dPct = `${Math.max(0, Math.min(100, ratio * 100))}%`;
        this.bastionHpFill.style.width = dPct;
        this.bastionHpTrail.style.width = dPct;
      } else {
        this.bastionHpText.textContent = String(snapshot.bastionHp);
        const basPct = `${Math.max(0, Math.min(100, (snapshot.bastionHp / Math.max(1, snapshot.bastionMaxHp)) * 100))}%`;
        this.bastionHpFill.style.width = basPct;
        this.bastionHpTrail.style.width = basPct;
      }

      this.energyFill.style.width = `${Math.min(100, (snapshot.energy / snapshot.maxEnergy) * 100)}%`;
      this.energyText.textContent = `${snapshot.energy.toFixed(1)} / ${snapshot.maxEnergy}`;
      for (const btn of this.deployButtons) {
        const kind = btn.dataset.deploy as SiegeUnitKind;
        const cost = SIEGE_UNITS[kind].cost;
        const charge = Math.max(0, Math.min(100, (snapshot.energy / cost) * 100));
        btn.style.setProperty('--charge', `${charge.toFixed(1)}%`);
        btn.classList.toggle('is-ready', snapshot.energy >= cost);
        btn.disabled = snapshot.energy < cost;
      }
    }

    if (snapshot.combo >= 3 && snapshot.status === 'playing') {
      this.hudCombo.classList.remove('hidden');
      this.hudComboVal.textContent = `x${snapshot.combo}`;
    } else {
      this.hudCombo.classList.add('hidden');
    }

    if (snapshot.toast) {
      this.toastBanner.textContent = snapshot.toast;
      this.toastBanner.classList.remove('hidden');
    } else {
      this.toastBanner.classList.add('hidden');
    }

    this.overlayVictory.classList.toggle('hidden', snapshot.status !== 'victory');
    this.overlayGameOver.classList.toggle('hidden', snapshot.status !== 'gameover');

    if (this.wasInComicOverlay && !snapshot.introComicActive && inMenu && this.returnToComicsAfterReplay) {
      this.returnToComicsAfterReplay = false;
      this.setComicsSheetOpen(true);
    }
    this.wasInComicOverlay = snapshot.introComicActive;
    if (!inMenu && this.comicsSheetOpen) {
      this.setComicsSheetOpen(false, true);
    }
    if (this.seenUnlockedComicsCount === null) {
      this.seenUnlockedComicsCount = snapshot.unlockedComics.length;
    } else if (this.comicsSheetOpen) {
      this.seenUnlockedComicsCount = snapshot.unlockedComics.length;
      this.navComicsDot.classList.add('hidden');
    } else if (snapshot.unlockedComics.length > this.seenUnlockedComicsCount) {
      this.navComicsDot.classList.remove('hidden');
    }

    if (inMenu) {
      this.renderGalacticMap(snapshot);
      if (this.comicsSheetOpen) {
        this.renderComicsLibrary(snapshot);
      }
    }

    const adCoinsReward = getAdCoinsReward(snapshot.meta);
    for (const el of this.postgameCoinsEls) {
      el.textContent = snapshot.coins.toLocaleString('es-ES');
    }
    for (const btn of this.adCoinsButtons) {
      if (btn.classList.contains('shop-video-banner')) continue;
      btn.textContent = btn.classList.contains('compact')
        ? `+${adCoinsReward.toLocaleString('es-ES')} $ · Vídeo`
        : `+${adCoinsReward.toLocaleString('es-ES')} $ · Ver vídeo gratis`;
    }
    this.shopVideoSub.textContent = t('shop_video_sub', { amount: formatNum(SHOP_AD_COINS_REWARD) });
    this.renderShopSkins(snapshot.meta.ownedSkins, snapshot.meta.equippedSkin, snapshot.coins);

    const canAffordNewSkin = MARINE_SKINS.some(
      (s) => !snapshot.meta.ownedSkins.includes(s.id) && snapshot.coins >= s.priceCoins
    );
    this.navShopDot.classList.toggle('hidden', !canAffordNewSkin);

    for (const btn of this.upgradeButtons) {
      const key = btn.dataset.upgrade as UpgradeKey;
      const lvl =
        key === 'squad'
          ? snapshot.meta.startSquadLevel
          : key === 'damage'
            ? snapshot.meta.damageLevel
            : snapshot.meta.fireRateLevel;
      const cost = getUpgradeCost(key, snapshot.meta);
      const canAfford = snapshot.coins >= cost;

      const lvlEl = btn.querySelector<HTMLElement>(`[data-upg-lvl="${key}"]`);
      const costEl = btn.querySelector<HTMLElement>(`[data-upg-cost="${key}"]`);
      if (lvlEl) lvlEl.textContent = t('upg_lvl', { lvl });
      if (costEl) costEl.textContent = canAfford ? String(cost) : `${cost} $ · 📺`;
      btn.classList.toggle('ad-upgrade', !canAfford);
      btn.disabled = false;
      btn.title = canAfford
        ? t('upg_tooltip_buy', { cost })
        : t('upg_tooltip_ad', { cost, lvl: lvl + 1 });
    }

    if (snapshot.status === 'victory') {
      this.victorySquad.textContent = String(snapshot.squadCount);
      this.victoryScore.textContent = String(snapshot.score);
      this.nextLevelBtn.classList.remove('hidden');

      const planet = CAMPAIGN_PLANETS[snapshot.planetIndex];
      const zone = planet.regions[snapshot.regionIndex];
      const terr = zone.territories[snapshot.territoryIndex] ?? zone.territories[0];
      if (snapshot.lastOutcomeKind === 'space_win') {
        this.nextLevelBtn.textContent = t('victory_explore', { planet: tPlace(snapshot.planetName).toUpperCase() });
      } else if (snapshot.underAttackZoneId) {
        this.nextLevelBtn.textContent = snapshot.isPlanetCapital
          ? t('victory_defend_td')
          : t('victory_defend');
      } else if (snapshot.cityIndex + 1 < terr.cities.length) {
        this.nextLevelBtn.textContent = t('victory_next_btn');
      } else if (
        zone.territories.some(
          (t, tIdx) =>
            isDistrictUnlocked(zone, tIdx, snapshot.conqueredCities) &&
            !isTerritoryConquered(t, snapshot.conqueredCities)
        )
      ) {
        this.nextLevelBtn.textContent = t('victory_next_district');
      } else if (
        planet.regions.some(
          (z, zIdx) =>
            isZoneUnlocked(planet, zIdx, snapshot.conqueredCities) &&
            !isZoneConquered(z, snapshot.conqueredCities)
        )
      ) {
        this.nextLevelBtn.textContent = t('victory_next_zone');
      } else if (
        curPlanetOwned &&
        snapshot.planetIndex + 1 < CAMPAIGN_PLANETS.length &&
        isPlanetUnlocked(snapshot.planetIndex + 1, snapshot.conqueredCities, snapshot.defendedZones)
      ) {
        this.nextLevelBtn.textContent = t('victory_next_planet');
      } else {
        this.nextLevelBtn.classList.add('hidden');
      }
    } else if (snapshot.status === 'gameover') {
      this.gameoverBadgeTag.textContent =
        snapshot.lastOutcomeKind === 'space_loss'
          ? t('gameover_badge_space')
          : snapshot.lastOutcomeKind === 'defense_loss'
            ? t('gameover_badge_defense')
            : t('gameover_badge');
      this.retryBtn.textContent =
        snapshot.lastOutcomeKind === 'space_loss'
          ? t('gameover_retry_space')
          : snapshot.lastOutcomeKind === 'defense_loss'
            ? t('gameover_retry_defense')
            : t('gameover_retry');
      this.gameoverProgress.textContent =
        snapshot.lastOutcomeKind === 'space_loss'
          ? t('gameover_prog_space', { pct: Math.round(snapshot.progress * 100) })
          : snapshot.lastOutcomeKind === 'defense_loss'
            ? t('gameover_prog_defense', {
                left: snapshot.regionLevel === 5 ? snapshot.tdEnemiesLeft : snapshot.defenseEnemiesLeft
              })
            : snapshot.bastionMaxHp > 0 && snapshot.bastionHp > 0
              ? t('gameover_prog_bastion', {
                  pct: Math.round((snapshot.bastionHp / snapshot.bastionMaxHp) * 100)
                })
              : snapshot.bossMaxHp > 0 && snapshot.bossHp > 0
                ? t('gameover_prog_boss', {
                    pct: Math.round((snapshot.bossHp / snapshot.bossMaxHp) * 100)
                  })
                : `${Math.round(snapshot.progress * 100)}%`;
      this.gameoverScore.textContent = String(snapshot.score);
    }
  }
}
