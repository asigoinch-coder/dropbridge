import type { PlanetId } from './campaign';
import type { TutorialStep } from './types';

export type ComicMode = 'intro' | 'sector' | 'capital_alert' | 'capital_victory' | 'finale';

export interface VoiceLine {
  id: string;
  text: string;
}

export const INTRO_VOICE_LINES: VoiceLine[] = [
  { id: 'intro_p1', text: 'Durante generaciones, Valkar-IV fue un mundo de paz, vida y esperanza.' },
  { id: 'intro_p2', text: 'Pero un día, el cielo ardió en rojo. Cientos de naves enemigas cayeron sobre nosotros.' },
  { id: 'intro_p3', text: 'Nadie estaba preparado para una invasión así. El miedo lo paralizó todo.' },
  { id: 'intro_p4', text: 'Arrasaron las ciudades sin piedad. Solo quedaba huir para sobrevivir.' },
  { id: 'intro_p5', text: 'La humanidad abandonó su hogar rumbo al vacío del espacio.' },
  { id: 'intro_p6', text: 'Las máquinas extendieron su guerra a cada planeta del sistema.' },
  { id: 'intro_p7', text: 'En la estación Vanguard, los generales trazaron el plan de contraataque.' },
  { id: 'intro_p8', text: 'Ha llegado la hora de volver. Empezaremos recuperando Valkar-IV.' }
];

export const SECTOR_VOICE_LINES: Record<PlanetId, VoiceLine[]> = {
  valkar: [
    { id: 'sector_valkar_p1', text: 'El primer sector de Valkar-IV es nuestro. Las tropas celebran la victoria.' },
    { id: 'sector_valkar_p2', text: 'Tres cruceros aliados descienden de la órbita con refuerzos.' },
    { id: 'sector_valkar_p3', text: 'Los ingenieros levantan nuestra primera base militar en la superficie.' },
    { id: 'sector_valkar_p4', text: 'El mando prepara el avance sobre el resto del planeta.' }
  ],
  kryos: [
    { id: 'sector_kryos_p1', text: 'El frente glaciar de Kryos-9 ha caído. La moral de la escuadra se dispara.' },
    { id: 'sector_kryos_p2', text: 'La flota aliada atraviesa la tormenta de hielo con suministros.' },
    { id: 'sector_kryos_p3', text: 'Nuestras tropas construyen un puesto fortificado sobre el glaciar.' },
    { id: 'sector_kryos_p4', text: 'Los generales fijan los objetivos para liberar el mundo helado.' }
  ],
  pyros: [
    { id: 'sector_pyros_p1', text: 'Hemos tomado el primer bastión de Pyros-Prime entre cenizas y lava.' },
    { id: 'sector_pyros_p2', text: 'Tres naves de apoyo cruzan el cielo volcánico hacia nuestra posición.' },
    { id: 'sector_pyros_p3', text: 'La base militar resiste el calor extremo mientras se prepara la ofensiva.' },
    { id: 'sector_pyros_p4', text: 'El asalto final a los sectores volcánicos está en marcha.' }
  ],
  nexo: [
    { id: 'sector_nexo_p1', text: 'Primera brecha en Nexo Zero. La fortaleza de las máquinas empieza a ceder.' },
    { id: 'sector_nexo_p2', text: 'Los refuerzos Vanguard irrumpen por la órbita de la ciudadela.' },
    { id: 'sector_nexo_p3', text: 'Aseguramos una cabeza de puente en pleno territorio enemigo.' },
    { id: 'sector_nexo_p4', text: 'El mando traza la ruta final hacia el Núcleo Cero.' }
  ]
};

export const CAPITAL_ALERT_VOICE_LINES: Record<Exclude<PlanetId, 'nexo'>, VoiceLine[]> = {
  valkar: [
    { id: 'alert_valkar_p1', text: 'La capital ha caído. Los soldados celebran el triunfo en las calles.' },
    { id: 'alert_valkar_p2', text: '¡Alerta! El cielo vuelve a teñirse de rojo. El enemigo contraataca.' },
    { id: 'alert_valkar_p3', text: '¡Todos a sus puestos defensivos! No podemos perder esta ciudad.' },
    { id: 'alert_valkar_p4', text: 'El pelotón sale en formación para defender la entrada.' }
  ],
  kryos: [
    { id: 'alert_kryos_p1', text: 'El soberano de Kryos-9 ha sido derrotado. Victoria en la capital helada.' },
    { id: 'alert_kryos_p2', text: '¡Cuidado! Naves enemigas emergen entre las nubes de hielo.' },
    { id: 'alert_kryos_p3', text: '¡A las torretas! Hay que resistir la oleada a toda costa.' },
    { id: 'alert_kryos_p4', text: 'Las escuadras corren hacia las puertas antes del impacto.' }
  ],
  pyros: [
    { id: 'alert_pyros_p1', text: 'La capital volcánica es nuestra. Un respiro tras la batalla.' },
    { id: 'alert_pyros_p2', text: '¡Atención! Cápsulas enemigas caen desde el cielo ardiente.' },
    { id: 'alert_pyros_p3', text: '¡Defended la línea! Esta ciudad no volverá a caer.' },
    { id: 'alert_pyros_p4', text: 'Los marines se despliegan en los accesos de Pyros-Prime.' }
  ]
};

export const CAPITAL_VICTORY_VOICE_LINES: Record<Exclude<PlanetId, 'nexo'>, VoiceLine[]> = {
  valkar: [
    { id: 'lib_valkar_p1', text: 'Entre el humo de la batalla, el estandarte de la humanidad se alza en Valkar-IV.' },
    { id: 'lib_valkar_p2', text: 'Cientos de naves de colonos regresan por fin a su hogar.' },
    { id: 'lib_valkar_p3', text: 'Los primeros equipos comienzan a reconstruir la capital.' },
    { id: 'lib_valkar_p4', text: 'Pero la guerra no termina aquí. El mando apunta al siguiente mundo.' },
    { id: 'lib_valkar_p5', text: 'Los soldados regresan a las naves de desembarco.' },
    { id: 'lib_valkar_p6', text: 'La flota despega rumbo a Kryos-9.' }
  ],
  kryos: [
    { id: 'lib_kryos_p1', text: 'La bandera humana ondea al fin sobre el hielo de Kryos-9.' },
    { id: 'lib_kryos_p2', text: 'Las naves civiles entran en órbita para repoblar el planeta.' },
    { id: 'lib_kryos_p3', text: 'La vida vuelve a brillar bajo las cúpulas de la capital.' },
    { id: 'lib_kryos_p4', text: 'El alto mando señala el próximo objetivo: el mundo volcánico.' },
    { id: 'lib_kryos_p5', text: 'Las tropas embarcan preparadas para el calor extremo.' },
    { id: 'lib_kryos_p6', text: 'Próxima parada: Pyros-Prime.' }
  ],
  pyros: [
    { id: 'lib_pyros_p1', text: 'Pyros-Prime ha sido liberado. El estandarte brilla sobre la ceniza.' },
    { id: 'lib_pyros_p2', text: 'Flotas de ciudadanos llegan para dar una nueva vida al planeta.' },
    { id: 'lib_pyros_p3', text: 'Las ciudades se reconstruyen con energía limpia.' },
    { id: 'lib_pyros_p4', text: 'Solo queda un enemigo en pie: el planeta natal de las máquinas.' },
    { id: 'lib_pyros_p5', text: 'Toda la flota corre hacia el asalto definitivo.' },
    { id: 'lib_pyros_p6', text: 'Rumbo final: Nexo Zero.' }
  ]
};

export const FINALE_VOICE_LINES: VoiceLine[] = [
  { id: 'finale_p1', text: 'El Núcleo Cero colapsa. Una onda de energía desgarra el corazón de la ciudadela.' },
  { id: 'finale_p2', text: 'Nexo Zero estalla en mil pedazos mientras las naves Vanguard escapan de la explosión.' },
  { id: 'finale_p3', text: 'En cada mundo liberado, las máquinas caen y se apagan para siempre.' },
  { id: 'finale_p4', text: 'De vuelta en Valkar-IV, el cielo por fin es azul. La flota regresa en paz.' },
  { id: 'finale_p5', text: 'Esta vez no hay miedo. Solo esperanza en los ojos de quienes nunca dejaron de creer.' },
  { id: 'finale_p6', text: 'Gracias a tu mando, el hogar está a salvo y la paz tiene nombre propio.' },
  { id: 'finale_p7', text: 'Tres mundos libres unidos por rutas de luz, dejando atrás las cenizas de Nexo Zero.' },
  { id: 'finale_p8', text: 'La humanidad vuelve a caminar unida. Gracias por luchar, Comandante.' }
];

export const TUTORIAL_VOICE_LINES: Record<TutorialStep, VoiceLine> = {
  runner_controls: {
    id: 'tut_runner_controls',
    text: 'Desliza el dedo a izquierda o derecha para guiar al escuadrón y esquivar obstáculos.'
  },
  postgame_upgrades: {
    id: 'tut_postgame_upgrades',
    text: 'El botín de batalla está listo, Comandante. Invierte tus créditos abajo para reforzar el próximo asalto.'
  },
  siege_basics: {
    id: 'tut_siege_basics',
    text: 'Los reactores recargan energía. Despliega escuadras abajo y reduce su bastión a escombros.'
  },
  exit_to_map: {
    id: 'tut_exit_to_map',
    text: 'La línea enemiga ha cedido. Abre el Mapa Táctico abajo para trazar la siguiente ofensiva.'
  },
  district_unlocked: {
    id: 'tut_district_unlocked',
    text: 'Las rutas vecinas han quedado expuestas. Toma cada distrito conectado y repele su contraataque para asegurar la zona.'
  },
  planet_regions: {
    id: 'tut_planet_regions',
    text: 'Vanguard ya tiene cabeza de playa. Rota el globo y libera las zonas contiguas hasta asaltar la capital enemiga.'
  },
  zone_passive: {
    id: 'tut_zone_passive',
    text: 'Cada zona liberada reactiva su industria y genera créditos de forma pasiva. Toca la bóveda dorada arriba para recoger el tributo.'
  },
  td_basics: {
    id: 'tut_td_basics',
    text: 'El enemigo avanza hacia la capital, Comandante. Elige una torre o barricada abajo y toca una casilla verde para construirla antes de la oleada.'
  },
  galaxy_travel: {
    id: 'tut_galaxy_travel',
    text: 'La flota espera órdenes, Comandante. Fija rumbo al siguiente planeta y atraviesa el cinturón de asteroides para abrir un nuevo frente.'
  },
  galaxy_passive: {
    id: 'tut_galaxy_passive',
    text: 'Tus planetas conquistados siguen generando créditos de forma pasiva, Comandante. Viaja de vuelta a ellos desde el Mapa Galáctico para recoger su tributo.'
  },
  galaxy_fast_travel: {
    id: 'tut_galaxy_fast_travel',
    text: 'El vuelo normal solo llega a planetas contiguos, Comandante. Para saltar directo a mundos lejanos sin pasar por los intermedios, usa el botón de Viaje Rápido viendo un anuncio.'
  }
};

export function getComicPanelVoice(
  mode: ComicMode,
  planetId: PlanetId,
  panelIdx: number
): VoiceLine | null {
  if (panelIdx < 0) return null;
  if (mode === 'intro') return INTRO_VOICE_LINES[panelIdx] ?? null;
  if (mode === 'finale') return FINALE_VOICE_LINES[panelIdx] ?? null;
  if (mode === 'sector') return SECTOR_VOICE_LINES[planetId]?.[panelIdx] ?? null;
  const capPlanet: Exclude<PlanetId, 'nexo'> = planetId === 'nexo' ? 'valkar' : planetId;
  if (mode === 'capital_alert') return CAPITAL_ALERT_VOICE_LINES[capPlanet]?.[panelIdx] ?? null;
  if (mode === 'capital_victory') return CAPITAL_VICTORY_VOICE_LINES[capPlanet]?.[panelIdx] ?? null;
  return null;
}
