import type { PlanetId } from './campaign';
import { tVoice } from './i18n';
import type { TutorialStep } from './types';

export type ComicMode = 'intro' | 'sector' | 'capital_alert' | 'capital_victory' | 'finale';

export interface VoiceLine {
  id: string;
  text: string;
}

const INTRO_IDS = [
  'intro_p1',
  'intro_p2',
  'intro_p3',
  'intro_p4',
  'intro_p5',
  'intro_p6',
  'intro_p7',
  'intro_p8'
];

const SECTOR_IDS: Record<PlanetId, string[]> = {
  valkar: ['sector_valkar_p1', 'sector_valkar_p2', 'sector_valkar_p3', 'sector_valkar_p4'],
  kryos: ['sector_kryos_p1', 'sector_kryos_p2', 'sector_kryos_p3', 'sector_kryos_p4'],
  pyros: ['sector_pyros_p1', 'sector_pyros_p2', 'sector_pyros_p3', 'sector_pyros_p4'],
  nexo: ['sector_nexo_p1', 'sector_nexo_p2', 'sector_nexo_p3', 'sector_nexo_p4']
};

const CAPITAL_ALERT_IDS: Record<Exclude<PlanetId, 'nexo'>, string[]> = {
  valkar: ['alert_valkar_p1', 'alert_valkar_p2', 'alert_valkar_p3', 'alert_valkar_p4'],
  kryos: ['alert_kryos_p1', 'alert_kryos_p2', 'alert_kryos_p3', 'alert_kryos_p4'],
  pyros: ['alert_pyros_p1', 'alert_pyros_p2', 'alert_pyros_p3', 'alert_pyros_p4']
};

const CAPITAL_VICTORY_IDS: Record<Exclude<PlanetId, 'nexo'>, string[]> = {
  valkar: ['lib_valkar_p1', 'lib_valkar_p2', 'lib_valkar_p3', 'lib_valkar_p4', 'lib_valkar_p5', 'lib_valkar_p6'],
  kryos: ['lib_kryos_p1', 'lib_kryos_p2', 'lib_kryos_p3', 'lib_kryos_p4', 'lib_kryos_p5', 'lib_kryos_p6'],
  pyros: ['lib_pyros_p1', 'lib_pyros_p2', 'lib_pyros_p3', 'lib_pyros_p4', 'lib_pyros_p5', 'lib_pyros_p6']
};

const FINALE_IDS = [
  'finale_p1',
  'finale_p2',
  'finale_p3',
  'finale_p4',
  'finale_p5',
  'finale_p6',
  'finale_p7',
  'finale_p8'
];

export const TUTORIAL_VOICE_IDS: Record<TutorialStep, string> = {
  runner_controls: 'tut_runner_controls',
  postgame_upgrades: 'tut_postgame_upgrades',
  siege_basics: 'tut_siege_basics',
  exit_to_map: 'tut_exit_to_map',
  district_unlocked: 'tut_district_unlocked',
  planet_regions: 'tut_planet_regions',
  zone_passive: 'tut_zone_passive',
  td_basics: 'tut_td_basics',
  galaxy_travel: 'tut_galaxy_travel',
  galaxy_passive: 'tut_galaxy_passive',
  galaxy_fast_travel: 'tut_galaxy_fast_travel'
};

export function getTutorialVoice(step: TutorialStep): VoiceLine {
  const id = TUTORIAL_VOICE_IDS[step];
  return { id, text: tVoice(id) };
}

export function getComicPanelVoice(
  mode: ComicMode,
  planetId: PlanetId,
  panelIdx: number
): VoiceLine | null {
  if (panelIdx < 0) return null;
  let id: string | undefined;
  if (mode === 'intro') id = INTRO_IDS[panelIdx];
  else if (mode === 'finale') id = FINALE_IDS[panelIdx];
  else if (mode === 'sector') id = SECTOR_IDS[planetId]?.[panelIdx];
  else {
    const capPlanet: Exclude<PlanetId, 'nexo'> = planetId === 'nexo' ? 'valkar' : planetId;
    if (mode === 'capital_alert') id = CAPITAL_ALERT_IDS[capPlanet]?.[panelIdx];
    else if (mode === 'capital_victory') id = CAPITAL_VICTORY_IDS[capPlanet]?.[panelIdx];
  }
  return id ? { id, text: tVoice(id) } : null;
}
