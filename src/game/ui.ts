import {
  CAMPAIGN_PLANETS,
  getLowerLevelZonesProgress,
  getPlanetConqueredZonesCount,
  getTerritoryConqueredCount,
  getZoneConqueredTerritoriesCount,
  isDistrictUnlocked,
  isPlanetConquered,
  isPlanetUnlocked,
  isTerritoryConquered,
  isZoneConquered,
  isZoneUnlocked,
  SIEGE_UNITS,
  ZONE_TIER_STYLES,
  type SiegeUnitKind
} from './campaign';
import { PlanetGlobeView } from './planetMap';
import {
  getAdCoinsReward,
  getUpgradeCost,
  type HudSnapshot,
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
  onGrantAdCoins: () => void;
  onSelectPlanet: (planetIdx: number) => void;
  onSelectRegion: (regionIdx: number) => void;
  onSelectTerritory: (territoryIdx: number) => void;
  onSelectCity: (cityIdx: number) => void;
  onDeployUnit: (kind: SiegeUnitKind) => void;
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

  private siegeHud = document.getElementById('siege-hud')!;
  private vanguardNameLabel = document.getElementById('vanguard-name-label')!;
  private vanguardHpText = document.getElementById('vanguard-hp-text')!;
  private vanguardHpFill = document.getElementById('vanguard-hp-fill')!;
  private bastionNameLabel = document.getElementById('bastion-name-label')!;
  private bastionHpText = document.getElementById('bastion-hp-text')!;
  private bastionHpFill = document.getElementById('bastion-hp-fill')!;

  private siegeBar = document.getElementById('siege-bar')!;
  private energyFill = document.getElementById('energy-fill')!;
  private energyText = document.getElementById('energy-text')!;
  private deployButtons: HTMLButtonElement[];

  private toastBanner = document.getElementById('toast-banner')!;
  private muteBtn = document.getElementById('mute-btn')!;
  private resetBtn = document.getElementById('reset-btn') as HTMLButtonElement;
  private damageFlash = document.getElementById('damage-flash')!;

  private mapScreen = document.getElementById('map-screen')!;
  private mapPlanetHeading = document.getElementById('map-planet-heading')!;
  private mapCoins = document.getElementById('map-coins')!;
  private planetTabsEl = document.getElementById('planet-tabs')!;
  private defenseAlertBtn = document.getElementById('defense-alert-btn') as HTMLButtonElement;

  private globeContainer = document.getElementById('globe-container')!;
  private openZoneBtn = document.getElementById('open-zone-btn') as HTMLButtonElement;
  private mapLockNotice = document.getElementById('map-lock-notice')!;
  private zoneMapContainer = document.getElementById('zone-map-container')!;
  private backToGlobeBtn = document.getElementById('back-to-globe-btn') as HTMLButtonElement;
  private zoneMapTitle = document.getElementById('zone-map-title')!;
  private zoneMapCount = document.getElementById('zone-map-count')!;
  private zoneLockNotice = document.getElementById('zone-lock-notice')!;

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
  private mapLevel: 'globe' | 'zone' = 'globe';
  private lastSnapshot: HudSnapshot | null = null;
  private flashTimeout = 0;
  private lockNoticeTimeout = 0;
  private resetConfirmTimer = 0;
  private resetArmed = false;
  private adTimerId = 0;
  private lastMapSignature = '';
  private handlers: UiHandlers;

  constructor(handlers: UiHandlers) {
    this.handlers = handlers;

    const globeCanvas = document.getElementById('globe-canvas') as HTMLCanvasElement;
    this.globeView = new PlanetGlobeView(globeCanvas, (regionIdx) => {
      this.handleGlobeZoneClick(regionIdx);
    });

    const zoneCanvas = document.getElementById('zone-canvas') as HTMLCanvasElement;
    this.zoneMapView = new ZoneTacticalMapView(
      zoneCanvas,
      (terrIdx) => this.handleDistrictClick(terrIdx),
      (cityIdx) => handlers.onSelectCity(cityIdx)
    );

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
      if (this.lastSnapshot?.underAttackZoneId) {
        handlers.onStartDefense();
      } else {
        handlers.onNextLevel();
      }
    });
    document.getElementById('replay-victory-btn')!.addEventListener('click', handlers.onRetry);
    document.getElementById('victory-map-btn')!.addEventListener('click', handlers.onReturnMap);
    document.getElementById('retry-btn')!.addEventListener('click', handlers.onRetry);
    document.getElementById('gameover-map-btn')!.addEventListener('click', handlers.onReturnMap);
    this.muteBtn.addEventListener('click', handlers.onToggleMute);
    this.resetBtn.addEventListener('click', () => {
      if (!this.resetArmed) {
        this.resetArmed = true;
        this.resetBtn.classList.add('confirm');
        this.resetBtn.textContent = '¿Reiniciar?';
        window.clearTimeout(this.resetConfirmTimer);
        this.resetConfirmTimer = window.setTimeout(() => {
          this.resetArmed = false;
          this.resetBtn.classList.remove('confirm');
          this.resetBtn.textContent = '🔄';
        }, 3000);
        return;
      }
      window.clearTimeout(this.resetConfirmTimer);
      this.resetArmed = false;
      this.resetBtn.classList.remove('confirm');
      this.resetBtn.textContent = '🔄';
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
          const name = key === 'squad' ? '+1 Marine' : key === 'damage' ? '+Daño' : '+Cadencia';
          const curLvl =
            key === 'squad'
              ? this.lastSnapshot.meta.startSquadLevel
              : key === 'damage'
                ? this.lastSnapshot.meta.damageLevel
                : this.lastSnapshot.meta.fireRateLevel;
          this.showRewardedAd(
            `Mejora gratis: ${name} (Nv.${curLvl} → Nv.${curLvl + 1})`,
            () => handlers.onGrantAdUpgrade(key)
          );
        }
      });
    }

    this.adCoinsButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-ad-coins]'));
    for (const btn of this.adCoinsButtons) {
      btn.addEventListener('click', () => {
        if (!this.lastSnapshot) return;
        const reward = getAdCoinsReward(this.lastSnapshot.meta);
        this.showRewardedAd(`+${reward} monedas gratis`, () => handlers.onGrantAdCoins());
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
    this.adTitleEl.textContent = 'ANUNCIO EN REPRODUCCIÓN';
    this.adRewardDescEl.textContent = rewardLabel;
    this.adProgressFill.style.width = '0%';
    this.adCountdownEl.textContent = 'Recompensa en 5s...';
    this.overlayAd.classList.remove('hidden');

    const totalMs = 5000;
    const startAt = performance.now();
    this.adTimerId = window.setInterval(() => {
      const elapsed = performance.now() - startAt;
      const pct = Math.min(100, (elapsed / totalMs) * 100);
      const leftSec = Math.max(0, Math.ceil((totalMs - elapsed) / 1000));
      this.adProgressFill.style.width = `${pct.toFixed(1)}%`;
      this.adCountdownEl.textContent =
        leftSec > 0 ? `Recompensa en ${leftSec}s...` : '¡Recompensa lista!';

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
          `👑 ${zone.name} (Bastión Final) bloqueado · Conquista antes las regiones Nv.1–Nv.4 (${prog.done}/${prog.total})`
        );
      } else {
        this.showLockNotice(
          this.mapLockNotice,
          `🔒 ${zone.name} (Nv.${zone.level}) bloqueada · Conquista una zona contigua primero`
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
      this.showLockNotice(
        targetNotice,
        `🔒 ${dist.name} bloqueado · Conquista las 3 ciudades de un distrito contiguo primero`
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

  private setMapLevel(level: 'globe' | 'zone'): void {
    this.mapLevel = level;
    this.lastMapSignature = '';
    this.mapLockNotice.classList.add('hidden');
    this.zoneLockNotice.classList.add('hidden');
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

    this.globeContainer.classList.toggle('hidden', inZoneView);
    this.zoneMapContainer.classList.toggle('hidden', !inZoneView);
    this.globeView.setVisible(!inZoneView);
    this.zoneMapView.setVisible(inZoneView);

    this.globeDrawerHeader.classList.toggle('hidden', inZoneView);
    this.territoryInfoRow.classList.toggle('hidden', !inZoneView);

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

    const sig = `${this.mapLevel}:${snapshot.planetIndex}:${snapshot.regionIndex}:${snapshot.territoryIndex}:${snapshot.cityIndex}:${snapshot.conqueredCities.join(',')}:${snapshot.defendedZones.join(',')}:${snapshot.underAttackZoneId ?? ''}`;
    if (sig === this.lastMapSignature) return;
    this.lastMapSignature = sig;

    if (snapshot.underAttackZoneId && snapshot.underAttackZoneName) {
      this.defenseAlertBtn.classList.remove('hidden');
      this.defenseAlertBtn.textContent = `⚠️ ¡CONTRAATAQUE EN ${snapshot.underAttackZoneName.toUpperCase()}! DEFENDER AHORA →`;
    } else {
      this.defenseAlertBtn.classList.add('hidden');
    }

    const planetOwned = isPlanetConquered(planet, snapshot.conqueredCities, snapshot.defendedZones);
    const planetDoneZones = getPlanetConqueredZonesCount(planet, snapshot.conqueredCities);
    this.mapPlanetHeading.textContent = planetOwned
      ? `👑 ${planet.name} · ¡PLANETA TUYO! (${planetDoneZones}/${planet.regions.length})`
      : `${planet.name} · ${planetDoneZones}/${planet.regions.length} Zonas`;

    this.planetTabsEl.innerHTML = '';
    CAMPAIGN_PLANETS.forEach((p, idx) => {
      const unlocked =
        isPlanetUnlocked(idx, snapshot.conqueredCities, snapshot.defendedZones) ||
        snapshot.previewPlanet === p.id;
      const pOwned = isPlanetConquered(p, snapshot.conqueredCities, snapshot.defendedZones);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `planet-tab${idx === snapshot.planetIndex ? ' active' : ''}`;
      btn.disabled = !unlocked;
      btn.textContent = unlocked ? `${idx + 1}. ${p.name}${pOwned ? ' 👑' : ''}` : `🔒 ${p.name}`;
      if (!unlocked) {
        btn.title = `Conquista todas las regiones y el 👑 Bastión Final de ${CAMPAIGN_PLANETS[idx - 1].name} para desbloquear`;
      }
      btn.addEventListener('click', () => {
        this.mapLevel = 'globe';
        this.globeView.resetZoomInstant();
        this.handlers.onSelectPlanet(idx);
      });
      this.planetTabsEl.appendChild(btn);
    });

    const conqueredDists = getZoneConqueredTerritoriesCount(region, snapshot.conqueredCities);
    const zoneDone = isZoneConquered(region, snapshot.conqueredCities);
    const zoneDefended = snapshot.defendedZones.includes(region.id);
    const zoneUnderAttack = snapshot.underAttackZoneId === region.id;
    const tierStyle = ZONE_TIER_STYLES[region.level];
    const zoneBadgeText = zoneUnderAttack
      ? '⚠️ ¡Contraataque!'
      : zoneDone
        ? zoneDefended
          ? `🛡️ Nv.${region.level} Asegurada`
          : `✓ Nv.${region.level} Liberada`
        : `Nv.${region.level} ${tierStyle.stars} · ${conqueredDists}/${region.territories.length} Distritos`;

    this.mapRegionName.textContent = `Z${region.index + 1} · ${region.name}`;
    this.mapRegionProgress.textContent = zoneBadgeText;
    this.mapRegionProgress.classList.toggle('liberated', zoneDone);
    this.mapRegionDesc.textContent = region.description;
    this.openZoneBtn.textContent = `🗺️ ABRIR ${region.name.toUpperCase()} (NV.${region.level} · ${region.territories.length} DISTRITOS) →`;

    this.zoneMapTitle.textContent = `Z${region.index + 1} · ${region.name} (Nv.${region.level})`;
    this.zoneMapCount.textContent = `${conqueredDists}/${region.territories.length} Distritos`;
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
      pill.textContent = tDone
        ? `✓ ${t.name}`
        : !tUnlocked
          ? `🔒 ${t.name}`
          : `${tCount}/3 ${t.name}`;
      pill.addEventListener('click', () => this.handleDistrictClick(dIdx, true));
      this.territoryTabsEl.appendChild(pill);
    });

    const terrDone = isTerritoryConquered(territory, snapshot.conqueredCities);
    const terrCitiesDone = getTerritoryConqueredCount(territory, snapshot.conqueredCities);
    this.mapTerritoryName.textContent = `Distrito ${territory.index + 1}: ${territory.name}`;
    this.mapTerritoryProgress.textContent = terrDone
      ? '✓ Distrito Azul'
      : `${terrCitiesDone}/${territory.cities.length} Ciudades`;
    this.mapTerritoryProgress.classList.toggle('liberated', terrDone);

    this.cityGridEl.innerHTML = '';
    territory.cities.forEach((c, idx) => {
      const conquered = snapshot.conqueredCities.includes(c.id);
      const unlocked = idx === 0 || snapshot.conqueredCities.includes(territory.cities[idx - 1].id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `city-card${conquered ? ' conquered' : ''}${idx === snapshot.cityIndex ? ' selected' : ''}`;
      btn.disabled = !unlocked;
      const icon = conquered ? '✅' : !unlocked ? '🔒' : c.isCitadel ? '🏰' : '🤖';
      btn.innerHTML = `<span>${icon} ${c.name}</span><span class="city-sub">${c.isCitadel ? 'Bastión ■' : `Jefe ${idx + 1} ●`}</span>`;
      btn.addEventListener('click', () => this.handlers.onSelectCity(idx));
      this.cityGridEl.appendChild(btn);
    });

    this.mapCityName.textContent = `${snapshot.cityName}:`;
    this.mapCityBrief.textContent = snapshot.cityBriefing;
  }

  public render(snapshot: HudSnapshot): void {
    this.lastSnapshot = snapshot;
    const inMenu = snapshot.status === 'menu';
    const inBoss = snapshot.status === 'boss';
    const inSiege = snapshot.status === 'siege';
    const inDefense =
      snapshot.status === 'defense' ||
      (snapshot.status === 'victory' && snapshot.lastOutcomeKind === 'defense_win') ||
      (snapshot.status === 'gameover' && snapshot.lastOutcomeKind === 'defense_loss');
    const inTactical = snapshot.status === 'siege' || snapshot.status === 'defense';

    this.stageEl.classList.toggle('in-menu', inMenu);
    this.stageEl.classList.toggle('in-siege', inSiege);
    this.stageEl.classList.toggle('in-defense', inDefense);
    this.stageEl.classList.toggle('is-citadel', !inMenu && (snapshot.isCitadel || inDefense));

    this.mapScreen.classList.toggle('hidden', !inMenu);
    this.hudEl.classList.toggle('hidden', inMenu);
    if (!inMenu) {
      this.globeView.setVisible(false);
      this.zoneMapView.setVisible(false);
    }

    this.hudSector.textContent = snapshot.planetName.split('-')[0].toUpperCase();
    this.hudLevel.textContent = inDefense
      ? `🛡️ DEF·NV${snapshot.regionLevel}`
      : snapshot.isCitadel
        ? `👑 NV${snapshot.regionLevel}·BASTIÓN`
        : `NV${snapshot.regionLevel}·JEFE ${snapshot.cityIndex + 1}`;
    this.hudProgressIcon.textContent = inDefense ? '🛡️' : snapshot.isCitadel ? '🏰' : '🤖';
    this.vanguardNameLabel.textContent = inDefense ? '🛡️ FORTALEZA ALIADA' : 'PUESTO VANGUARD';
    this.bastionNameLabel.textContent = inDefense
      ? `⚠️ INVASIÓN EN RUTA (${snapshot.defenseEnemiesLeft}/${snapshot.defenseEnemiesTotal})`
      : snapshot.isCitadel
        ? '👑 CIUDADELA CARMESÍ'
        : 'PUESTO CARMESÍ';
    const curPlanet = CAMPAIGN_PLANETS[snapshot.planetIndex];
    const curPlanetOwned = curPlanet
      ? isPlanetConquered(curPlanet, snapshot.conqueredCities, snapshot.defendedZones)
      : false;
    this.victoryBadgeTag.textContent =
      snapshot.lastOutcomeKind === 'defense_win'
        ? curPlanetOwned
          ? '👑 ¡PLANETA CONQUISTADO — ES TUYO!'
          : '🛡️ ¡REGIÓN ASEGURADA!'
        : snapshot.underAttackZoneId
          ? '⚠️ ¡ZONA CAPTURADA — CONTRAATAQUE!'
          : snapshot.isCitadel
            ? '🏰 ¡CIUDADELA LIBERADA!'
            : '🤖 ¡JEFE DERROTADO!';

    this.hudProgress.style.width = `${Math.round(snapshot.progress * 100)}%`;
    this.hudCoins.textContent = String(snapshot.coins);
    this.mapCoins.textContent = String(snapshot.coins);
    this.hudScore.textContent = String(snapshot.score);
    this.hudSquad.textContent = String(snapshot.squadCount);
    this.hudWeapon.textContent = snapshot.weaponLabel;
    this.muteBtn.textContent = snapshot.muted ? '🔇' : '🔊';

    const curZone = CAMPAIGN_PLANETS[snapshot.planetIndex]?.regions[snapshot.regionIndex];
    const viewingAttackedZone = Boolean(
      snapshot.underAttackZoneId && curZone && curZone.id === snapshot.underAttackZoneId
    );
    this.startBtn.disabled = !snapshot.assetsReady;
    this.startBtn.classList.toggle('defense-ready', viewingAttackedZone);
    this.startBtn.textContent = !snapshot.assetsReady
      ? 'CARGANDO MODELOS 3D...'
      : viewingAttackedZone
        ? `🛡️ DEFENDER CAPITAL: ${curZone.name.toUpperCase()}`
        : `ATACAR: ${snapshot.cityName.toUpperCase()}`;

    this.hudRunnerSub.classList.toggle('hidden', inTactical || inBoss);
    this.bossHud.classList.toggle('hidden', !inBoss);
    this.siegeHud.classList.toggle('hidden', !inTactical);
    this.siegeBar.classList.toggle('hidden', !inTactical);

    if (inBoss) {
      this.bossNameLabel.textContent = `🤖 JEFE: ${snapshot.cityName.toUpperCase()}`;
      this.bossHpText.textContent = String(snapshot.bossHp);
      this.bossHpFill.style.width = `${Math.max(0, Math.min(100, (snapshot.bossHp / Math.max(1, snapshot.bossMaxHp)) * 100))}%`;
    }

    if (inTactical) {
      this.vanguardHpText.textContent = String(snapshot.vanguardHp);
      this.vanguardHpFill.style.width = `${Math.max(0, Math.min(100, (snapshot.vanguardHp / Math.max(1, snapshot.vanguardMaxHp)) * 100))}%`;
      if (inDefense) {
        const ratio =
          snapshot.defenseEnemiesTotal > 0
            ? snapshot.defenseEnemiesLeft / snapshot.defenseEnemiesTotal
            : 0;
        this.bastionHpText.textContent = `${snapshot.defenseEnemiesLeft}`;
        this.bastionHpFill.style.width = `${Math.max(0, Math.min(100, ratio * 100))}%`;
      } else {
        this.bastionHpText.textContent = String(snapshot.bastionHp);
        this.bastionHpFill.style.width = `${Math.max(0, Math.min(100, (snapshot.bastionHp / Math.max(1, snapshot.bastionMaxHp)) * 100))}%`;
      }

      this.energyFill.style.width = `${Math.min(100, (snapshot.energy / snapshot.maxEnergy) * 100)}%`;
      this.energyText.textContent = `${snapshot.energy.toFixed(1)} / ${snapshot.maxEnergy}`;
      for (const btn of this.deployButtons) {
        const kind = btn.dataset.deploy as SiegeUnitKind;
        btn.disabled = snapshot.energy < SIEGE_UNITS[kind].cost;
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

    if (inMenu) {
      this.renderGalacticMap(snapshot);
    }

    const adCoinsReward = getAdCoinsReward(snapshot.meta);
    for (const el of this.postgameCoinsEls) {
      el.textContent = String(snapshot.coins);
    }
    for (const btn of this.adCoinsButtons) {
      btn.textContent = btn.classList.contains('compact')
        ? `📺 +${adCoinsReward} 🪙`
        : `📺 +${adCoinsReward} 🪙 Ver anuncio por monedas`;
    }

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
      if (lvlEl) lvlEl.textContent = `Nv.${lvl}`;
      if (costEl) costEl.textContent = canAfford ? String(cost) : `📺 Nv.${lvl + 1}`;
      btn.classList.toggle('ad-upgrade', !canAfford);
      btn.disabled = false;
      btn.title = canAfford
        ? `Mejorar por ${cost} monedas`
        : `Sin monedas suficientes (${cost} necesarias) · Ver anuncio para subir a Nv.${lvl + 1} gratis`;
    }

    if (snapshot.status === 'victory') {
      this.victorySquad.textContent = String(snapshot.squadCount);
      this.victoryScore.textContent = String(snapshot.score);

      const planet = CAMPAIGN_PLANETS[snapshot.planetIndex];
      const zone = planet.regions[snapshot.regionIndex];
      const terr = zone.territories[snapshot.territoryIndex] ?? zone.territories[0];
      if (snapshot.underAttackZoneId) {
        this.nextLevelBtn.textContent = '🛡️ ¡DEFENDER LA CAPITAL!';
      } else if (snapshot.cityIndex + 1 < terr.cities.length) {
        this.nextLevelBtn.textContent = 'SIGUIENTE CIUDAD';
      } else if (
        zone.territories.some(
          (t, tIdx) =>
            isDistrictUnlocked(zone, tIdx, snapshot.conqueredCities) &&
            !isTerritoryConquered(t, snapshot.conqueredCities)
        )
      ) {
        this.nextLevelBtn.textContent = 'SIGUIENTE DISTRITO';
      } else if (
        planet.regions.some(
          (z, zIdx) =>
            isZoneUnlocked(planet, zIdx, snapshot.conqueredCities) &&
            !isZoneConquered(z, snapshot.conqueredCities)
        )
      ) {
        this.nextLevelBtn.textContent = 'SIGUIENTE ZONA';
      } else if (
        curPlanetOwned &&
        snapshot.planetIndex + 1 < CAMPAIGN_PLANETS.length &&
        isPlanetUnlocked(snapshot.planetIndex + 1, snapshot.conqueredCities, snapshot.defendedZones)
      ) {
        this.nextLevelBtn.textContent = '🚀 SIGUIENTE PLANETA';
      } else {
        this.nextLevelBtn.textContent = 'REPETIR CIUDAD';
      }
    } else if (snapshot.status === 'gameover') {
      this.gameoverBadgeTag.textContent =
        snapshot.lastOutcomeKind === 'defense_loss'
          ? '⚠️ ¡CAPITAL PERDIDA! RECUPÉRALA'
          : 'PUESTO SUPERADO';
      this.retryBtn.textContent =
        snapshot.lastOutcomeKind === 'defense_loss' ? 'RECONQUISTAR CAPITAL' : 'REINTENTAR CIUDAD';
      this.gameoverProgress.textContent =
        snapshot.lastOutcomeKind === 'defense_loss'
          ? `Quedaban ${snapshot.defenseEnemiesLeft}/${snapshot.defenseEnemiesTotal} enemigos`
          : snapshot.bastionMaxHp > 0 && snapshot.bastionHp > 0
            ? `Bastión al ${Math.round((snapshot.bastionHp / snapshot.bastionMaxHp) * 100)}%`
            : snapshot.bossMaxHp > 0 && snapshot.bossHp > 0
              ? `Jefe al ${Math.round((snapshot.bossHp / snapshot.bossMaxHp) * 100)}%`
              : `${Math.round(snapshot.progress * 100)}%`;
      this.gameoverScore.textContent = String(snapshot.score);
    }
  }
}
