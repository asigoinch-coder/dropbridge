import './style.css';
import { LastBridgeEngine } from './game/engine';
import { initI18n, setLanguage } from './game/i18n';
import { GameUi } from './game/ui';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;

void initI18n().then(() => {
  let engine: LastBridgeEngine;

  const ui = new GameUi({
    onStart: () => engine.startCity(),
    onStartDefense: () => engine.startDefense(),
    onNextLevel: () => engine.nextLevel(),
    onRetry: () => engine.retryLevel(),
    onReturnMap: () => engine.returnToMap(),
    onToggleMute: () => engine.toggleMute(),
    onResetProgress: () => engine.resetProgress(),
    onBuyUpgrade: (key) => engine.buyUpgrade(key),
    onGrantAdUpgrade: (key) => engine.grantAdUpgrade(key),
    onGrantAdCoins: (amount) => engine.grantAdCoins(amount),
    onEquipSkin: (skinId) => engine.equipSkin(skinId),
    onPurchaseSkin: (skinId) => engine.purchaseSkin(skinId),
    onPurchaseCoinPack: (packId) => engine.purchaseCoinPack(packId),
    onSelectRegion: (idx) => engine.selectRegion(idx),
    onSelectTerritory: (idx) => engine.selectTerritory(idx),
    onSelectCity: (idx) => engine.selectCity(idx),
    onDeployUnit: (kind) => engine.deploySiegeUnit(kind),
    onSelectTdBuild: (kind) => engine.selectTdBuild(kind),
    onSkipTdPrep: () => engine.skipTdPrep(),
    onTravelToPlanet: (idx) => engine.startSpaceTravel(idx),
    onFastTravelToPlanet: (idx) => engine.fastTravelToPlanet(idx),
    onAdminSetPaused: (paused) => engine.setAdminPaused(paused),
    onAdminLaunch: (req) => engine.adminLaunch(req),
    onAdminUnlockAll: () => engine.adminUnlockAllMaps(),
    onAdminGrantCoins: () => engine.adminGrantCoins(),
    onAdminSimulatePassiveHour: () => engine.adminSimulatePassiveHour(),
    onAdminRestoreBackup: () => engine.adminRestoreBackup(),
    onCollectPassiveCoins: (multiplier) => engine.collectCurrentPlanetPassive(multiplier),
    onSkipLanding: () => engine.skipPlanetLanding(),
    onAdvanceComic: () => engine.advanceComicPanel(),
    onReplayComic: (comicId) => engine.replayStoryComic(comicId),
    onDismissTutorial: (step) => engine.dismissTutorial(step),
    onStartCinematicReel: (index) => engine.startCinematicReel(index ?? 0),
    onStepCinematicReel: (delta) => engine.stepCinematicReel(delta),
    onReplayCinematicReel: () => engine.replayCinematicReelItem(),
    onExitCinematicReel: () => engine.exitCinematicReel(),
    onChangeLanguage: (lang) => {
      void setLanguage(lang).then(() => engine.refreshLocalization());
    }
  });

  engine = new LastBridgeEngine(
    canvas,
    (snapshot) => ui.render(snapshot),
    () => ui.triggerDamageFlash()
  );
});
