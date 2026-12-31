import '@fontsource/chakra-petch/600.css';
import '@fontsource/chakra-petch/700.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import './style.css';
import { LastBridgeEngine } from './game/engine';
import { initI18n, setLanguage, t } from './game/i18n';
import { GameUi } from './game/ui';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const bootScreen = document.getElementById('boot-screen');
const bootFill = document.getElementById('boot-progress-fill');
const bootPct = document.getElementById('boot-progress-pct');
const bootStatus = document.getElementById('boot-status');
const isQaFastBoot =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('qaCampaign') === '1';

let maxBootPct = 0;
let bootFinished = false;

function setBootProgress(pct: number): void {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  if (clamped < maxBootPct) return;
  maxBootPct = clamped;
  if (bootFill) bootFill.style.width = `${clamped}%`;
  if (bootPct) bootPct.textContent = `${clamped}%`;
}

function finishBootScreen(): void {
  if (bootFinished) return;
  bootFinished = true;
  setBootProgress(100);
  if (!bootScreen) return;
  const hideDelay = isQaFastBoot ? 0 : 140;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      window.setTimeout(() => {
        bootScreen.classList.add('is-done');
        window.setTimeout(() => bootScreen.classList.add('hidden'), 360);
      }, hideDelay);
    });
  });
}

setBootProgress(15);

void initI18n()
  .then(() => {
    if (bootStatus) bootStatus.textContent = t('start_loading');
    setBootProgress(32);
    let engine: LastBridgeEngine;

    const ui = new GameUi({
      onStart: () => engine.startCity(),
      onStartDefense: () => engine.startDefense(),
      onNextLevel: () => engine.nextLevel(),
      onRetry: () => engine.retryLevel(),
      onReturnMap: () => engine.returnToMap(),
      onToggleMute: () => engine.toggleMute(),
      onToggleHaptics: () => engine.toggleHaptics(),
      onResetProgress: () => engine.resetProgress(),
      onBuyUpgrade: (key) => engine.buyUpgrade(key),
      onGrantAdUpgrade: (key) => engine.grantAdUpgrade(key),
      onGrantAdCoins: (amount) => engine.grantAdCoins(amount),
      onEquipSkin: (skinId) => engine.equipSkin(skinId),
      onPurchaseSkin: (skinId) => engine.purchaseSkin(skinId),
      onSelectRegion: (idx) => engine.selectRegion(idx),
      onSelectTerritory: (idx) => engine.selectTerritory(idx),
      onSelectCity: (idx) => engine.selectCity(idx),
      onDeployUnit: (kind) => engine.deploySiegeUnit(kind),
      onSelectTdBuild: (kind) => engine.selectTdBuild(kind),
      onSkipTdPrep: () => engine.skipTdPrep(),
      onTravelToPlanet: (idx) => engine.startSpaceTravel(idx),
      onFastTravelToPlanet: (idx) => engine.fastTravelToPlanet(idx),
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
      },
      onUiTap: () => engine.pulseUiTap(),
      onUiError: () => engine.pulseUiError()
    });

    engine = new LastBridgeEngine(
      canvas,
      (snapshot) => ui.render(snapshot),
      () => ui.triggerDamageFlash(),
      (ratio, ready) => {
        setBootProgress(Math.round(ratio * 100));
        if (ready) finishBootScreen();
      }
    );
  })
  .catch((err) => {
    console.error('Boot init error:', err);
    finishBootScreen();
  });
