import type { BossArchetype, LandingStage } from './types';

export type PlanetId = 'valkar' | 'kryos' | 'pyros' | 'nexo';

export interface PlanetBiome {
  id: PlanetId;
  skyTop: string;
  skyHorizon: string;
  skySand: string;
  fogColor: number;
  terrainColor: number;
  roadColor: number;
  accentColor: number;
  globePrimary: string;
  globeSecondary: string;
  globeAtmosphere: number;
}

export interface CityDef {
  id: string;
  index: number;
  name: string;
  briefing: string;
  isCitadel: boolean;
  runnerDistance: number;
  runnerSpeed: number;
  bastionHp: number;
  enemySpawnInterval: number;
  heavyChance: number;
}

export interface TerritoryDef {
  id: string;
  index: number;
  name: string;
  description: string;
  /** Normalized coordinates [0.14..0.86] on the Zone Tactical Map */
  mapX: number;
  mapY: number;
  /** Contiguous district indices inside the same Zone */
  neighbors: number[];
  cities: CityDef[];
}

export interface RegionDef {
  id: string;
  index: number;
  level: 1 | 2 | 3 | 4 | 5;
  isBaseOrigin?: boolean;
  name: string;
  description: string;
  /** Latitude in degrees [-65, 65] and Longitude in degrees [-180, 180] on the 3D globe */
  lat: number;
  lon: number;
  /** Contiguous Zone indices on the 3D globe (matching spherical Voronoi neighbors) */
  neighbors: number[];
  territories: TerritoryDef[];
}

export interface PlanetDef {
  id: PlanetId;
  order: number;
  name: string;
  subtitle: string;
  lore: string;
  biome: PlanetBiome;
  regions: RegionDef[];
}

export type SiegeUnitKind = 'marine' | 'shotgunner' | 'moto' | 'heavy';

export interface SiegeUnitConfig {
  kind: SiegeUnitKind;
  name: string;
  cost: number;
  hp: number;
  damage: number;
  fireInterval: number;
  range: number;
  speed: number;
  color: number;
  hotkey: string;
}

export const SIEGE_UNITS: Record<SiegeUnitKind, SiegeUnitConfig> = {
  marine: {
    kind: 'marine',
    name: 'Marine Pulso',
    cost: 2,
    hp: 52,
    damage: 10,
    fireInterval: 0.36,
    range: 8.0,
    speed: 3.1,
    color: 0x38bdf8,
    hotkey: '1'
  },
  shotgunner: {
    kind: 'shotgunner',
    name: 'Escopetero',
    cost: 4,
    hp: 175,
    damage: 18,
    fireInterval: 0.56,
    range: 5.2,
    speed: 2.35,
    color: 0xfacc15,
    hotkey: '2'
  },
  moto: {
    kind: 'moto',
    name: 'Interceptora',
    cost: 5,
    hp: 88,
    damage: 17,
    fireInterval: 0.34,
    range: 5.8,
    speed: 6.4,
    color: 0x60a5fa,
    hotkey: '3'
  },
  heavy: {
    kind: 'heavy',
    name: 'Artillero',
    cost: 7,
    hp: 115,
    damage: 34,
    fireInterval: 0.25,
    range: 9.8,
    speed: 1.85,
    color: 0xc084fc,
    hotkey: '4'
  }
};

export function isTerritoryConquered(territory: TerritoryDef, conqueredCities: string[]): boolean {
  return territory.cities.every((c) => conqueredCities.includes(c.id));
}

export function getTerritoryConqueredCount(
  territory: TerritoryDef,
  conqueredCities: string[]
): number {
  return territory.cities.filter((c) => conqueredCities.includes(c.id)).length;
}

export function isDistrictUnlocked(
  zone: RegionDef,
  districtIdx: number,
  conqueredCities: string[]
): boolean {
  if (districtIdx <= 0) return true;
  const dist = zone.territories[districtIdx];
  if (!dist) return false;
  if (zone.level === 5 && districtIdx === zone.territories.length - 1) {
    return zone.territories
      .slice(0, -1)
      .every((t) => isTerritoryConquered(t, conqueredCities));
  }
  return dist.neighbors.some((nIdx) => {
    const neighbor = zone.territories[nIdx];
    return neighbor ? isTerritoryConquered(neighbor, conqueredCities) : false;
  });
}

export function getZoneConqueredTerritoriesCount(
  zone: RegionDef,
  conqueredCities: string[]
): number {
  return zone.territories.filter((t) => isTerritoryConquered(t, conqueredCities)).length;
}

export function isZoneConquered(zone: RegionDef, conqueredCities: string[]): boolean {
  return zone.territories.every((t) => isTerritoryConquered(t, conqueredCities));
}

export function getLowerLevelZonesProgress(
  planet: PlanetDef,
  conqueredCities: string[]
): { done: number; total: number } {
  const lower = planet.regions.filter((z) => z.level < 5);
  const done = lower.filter((z) => isZoneConquered(z, conqueredCities)).length;
  return { done, total: lower.length };
}

export function isZoneUnlocked(
  planet: PlanetDef,
  zoneIdx: number,
  conqueredCities: string[]
): boolean {
  if (zoneIdx <= 0) return true;
  const zone = planet.regions[zoneIdx];
  if (!zone) return false;
  if (zone.level === 5) {
    const { done, total } = getLowerLevelZonesProgress(planet, conqueredCities);
    return done >= total;
  }
  return zone.neighbors.some((nIdx) => {
    const neighbor = planet.regions[nIdx];
    return neighbor ? isZoneConquered(neighbor, conqueredCities) : false;
  });
}

export function getPlanetConqueredZonesCount(
  planet: PlanetDef,
  conqueredCities: string[]
): number {
  return planet.regions.filter((z) => isZoneConquered(z, conqueredCities)).length;
}

export function getPlanetLandingStage(
  planet: PlanetDef,
  conqueredCities: string[],
  defendedZones: string[],
  visitedPlanets: PlanetId[] = []
): LandingStage {
  if (isPlanetConquered(planet, conqueredCities, defendedZones)) return 'capital';
  if (
    getPlanetConqueredZonesCount(planet, conqueredCities) >= 1 ||
    visitedPlanets.includes(planet.id)
  ) {
    return 'camp';
  }
  return 'wilderness';
}

export function getBossArchetypeForCity(
  planetIdx: number,
  zoneLevel: number,
  territoryIdx: number,
  cityIdx: number
): BossArchetype {
  const c = cityIdx === 1 ? 1 : 0;
  // Planet 0 (Valkar-IV): progressive syllabus introducing each mechanic cleanly
  if (planetIdx === 0) {
    if (zoneLevel <= 1) {
      return c === 0 ? 'striker' : 'mortar';
    }
    if (zoneLevel === 2) {
      const pairs: Array<[BossArchetype, BossArchetype]> = [
        ['brawler', 'shielder'],
        ['mortar', 'brawler']
      ];
      return pairs[territoryIdx % pairs.length][c];
    }
    const pairs: Array<[BossArchetype, BossArchetype]> = [
      ['sweeper', 'brawler'],
      ['shielder', 'mortar'],
      ['mortar', 'sweeper'],
      ['brawler', 'shielder']
    ];
    return pairs[(zoneLevel + territoryIdx) % pairs.length][c];
  }

  // Planets 1–3: full rotation with signature planet emphasis (always C0 !== C1)
  const planetPairs: Record<number, Array<[BossArchetype, BossArchetype]>> = {
    1: [
      ['shielder', 'sweeper'],
      ['mortar', 'shielder'],
      ['brawler', 'sweeper'],
      ['sweeper', 'mortar']
    ],
    2: [
      ['mortar', 'brawler'],
      ['brawler', 'shielder'],
      ['sweeper', 'mortar'],
      ['mortar', 'sweeper']
    ],
    3: [
      ['sweeper', 'brawler'],
      ['shielder', 'sweeper'],
      ['mortar', 'brawler'],
      ['brawler', 'shielder']
    ]
  };
  const list = planetPairs[planetIdx] ?? planetPairs[1];
  return list[(zoneLevel + territoryIdx) % list.length][c];
}

const PASSIVE_ZONE_LEVEL_WEIGHT: Record<1 | 2 | 3 | 4 | 5, number> = {
  1: 1.0,
  2: 2.1,
  3: 3.6,
  4: 5.8,
  5: 9.5
};

export function getPlanetPassiveHourlyRate(
  planet: PlanetDef,
  conqueredCities: string[],
  defendedZones: string[] = []
): number {
  if (planet.id === 'nexo' && isPlanetConquered(planet, conqueredCities, defendedZones)) {
    return 0;
  }
  const planetMult = 1 + (planet.order - 1) * 0.85;
  let total = 0;
  for (const zone of planet.regions) {
    if (isZoneConquered(zone, conqueredCities)) {
      total += Math.round(90 * PASSIVE_ZONE_LEVEL_WEIGHT[zone.level] * planetMult);
    }
  }
  return total;
}

export const ZONE_TIER_STYLES: Record<
  1 | 2 | 3 | 4 | 5,
  {
    fillRgb: [number, number, number];
    borderRgb: [number, number, number];
    stars: string;
    label: string;
    hex: string;
    beaconScale: number;
  }
> = {
  1: {
    fillRgb: [220, 56, 52],
    borderRgb: [255, 110, 95],
    stars: '★',
    label: 'DESEMBARCO',
    hex: '#ef4444',
    beaconScale: 0.9
  },
  2: {
    fillRgb: [210, 38, 42],
    borderRgb: [255, 86, 86],
    stars: '★★',
    label: 'FORTIFICADO',
    hex: '#dc2626',
    beaconScale: 1.0
  },
  3: {
    fillRgb: [178, 22, 34],
    borderRgb: [248, 113, 113],
    stars: '★★★',
    label: 'ALTA AMENAZA',
    hex: '#b91c1c',
    beaconScale: 1.1
  },
  4: {
    fillRgb: [132, 16, 42],
    borderRgb: [244, 63, 94],
    stars: '★★★★',
    label: 'ZONA ÉLITE',
    hex: '#9f1239',
    beaconScale: 1.2
  },
  5: {
    fillRgb: [92, 10, 28],
    borderRgb: [250, 204, 21],
    stars: '★★★★★',
    label: 'BASTIÓN FINAL',
    hex: '#facc15',
    beaconScale: 1.32
  }
};

export function getZoneCapitalCity(zone: RegionDef): CityDef {
  const lastDistrict = zone.territories[zone.territories.length - 1] ?? zone.territories[0];
  return lastDistrict.cities[lastDistrict.cities.length - 1] ?? lastDistrict.cities[0];
}

export function isPlanetConquered(
  planet: PlanetDef,
  conqueredCities: string[],
  defendedZones: string[] = []
): boolean {
  const bossZone =
    planet.regions.find((z) => z.level === 5) ?? planet.regions[planet.regions.length - 1];
  return (
    planet.regions.every((z) => isZoneConquered(z, conqueredCities)) &&
    defendedZones.includes(bossZone.id)
  );
}

export function isPlanetUnlocked(
  planetIdx: number,
  conqueredCities: string[],
  defendedZones: string[] = []
): boolean {
  if (planetIdx <= 0) return true;
  const prevPlanet = CAMPAIGN_PLANETS[planetIdx - 1];
  if (!prevPlanet) return false;
  return isPlanetConquered(prevPlanet, conqueredCities, defendedZones);
}

export function isNexoDestroyed(
  conqueredCities: string[],
  defendedZones: string[] = []
): boolean {
  const nexo = CAMPAIGN_PLANETS[3];
  return nexo ? isPlanetConquered(nexo, conqueredCities, defendedZones) : false;
}

/**
 * Exact 12-zone spherical Voronoi partition & contiguous neighbor graph:
 * Level distribution per planet:
 *   1x Nv.1 (slot 0: Base de Origen, 3 distritos)
 *   4x Nv.2 (slots 1..4, 3 distritos cada una)
 *   3x Nv.3 (slots 5..7, 4 distritos cada una)
 *   3x Nv.4 (slots 8..10, 5 distritos cada una)
 *   1x Nv.5 (slot 11: Fortaleza Suprema, 6 distritos)
 */
const ZONE_TOPOLOGY: Array<{
  lat: number;
  lon: number;
  level: 1 | 2 | 3 | 4 | 5;
  districtCount: 3 | 4 | 5 | 6;
  neighbors: number[];
}> = [
  { lat: 18, lon: -18, level: 1, districtCount: 3, neighbors: [1, 2, 3, 4] },
  { lat: 44, lon: -56, level: 2, districtCount: 3, neighbors: [0, 2, 3, 5, 8, 10] },
  { lat: 44, lon: 20, level: 2, districtCount: 3, neighbors: [0, 1, 4, 6, 9, 10] },
  { lat: -20, lon: -48, level: 2, districtCount: 3, neighbors: [0, 1, 4, 7, 8] },
  { lat: -20, lon: 12, level: 2, districtCount: 3, neighbors: [0, 2, 3, 7, 9] },
  { lat: 34, lon: -130, level: 3, districtCount: 4, neighbors: [1, 8, 10, 11] },
  { lat: 34, lon: 94, level: 3, districtCount: 4, neighbors: [2, 9, 10, 11] },
  { lat: -60, lon: -18, level: 3, districtCount: 4, neighbors: [3, 4, 8, 9, 11] },
  { lat: -16, lon: -125, level: 4, districtCount: 5, neighbors: [1, 3, 5, 7, 11] },
  { lat: -16, lon: 90, level: 4, districtCount: 5, neighbors: [2, 4, 6, 7, 11] },
  { lat: 56, lon: 162, level: 4, districtCount: 5, neighbors: [1, 2, 5, 6, 11] },
  { lat: -24, lon: 162, level: 5, districtCount: 6, neighbors: [5, 6, 7, 8, 9, 10] }
];

const DISTRICT_GRAPH: Record<
  3 | 4 | 5 | 6,
  Array<{ x: number; y: number; neighbors: number[] }>
> = {
  3: [
    { x: 0.24, y: 0.52, neighbors: [1, 2] },
    { x: 0.72, y: 0.28, neighbors: [0] },
    { x: 0.72, y: 0.74, neighbors: [0] }
  ],
  4: [
    { x: 0.21, y: 0.50, neighbors: [1, 2] },
    { x: 0.50, y: 0.26, neighbors: [0, 3] },
    { x: 0.50, y: 0.74, neighbors: [0, 3] },
    { x: 0.80, y: 0.50, neighbors: [1, 2] }
  ],
  5: [
    { x: 0.19, y: 0.50, neighbors: [1, 2] },
    { x: 0.48, y: 0.26, neighbors: [0, 3] },
    { x: 0.48, y: 0.74, neighbors: [0, 4] },
    { x: 0.79, y: 0.28, neighbors: [1, 4] },
    { x: 0.79, y: 0.73, neighbors: [2, 3] }
  ],
  6: [
    { x: 0.18, y: 0.29, neighbors: [1, 2] },
    { x: 0.18, y: 0.74, neighbors: [0, 3] },
    { x: 0.50, y: 0.26, neighbors: [0, 4] },
    { x: 0.50, y: 0.74, neighbors: [1, 5] },
    { x: 0.82, y: 0.29, neighbors: [2, 5] },
    { x: 0.82, y: 0.74, neighbors: [3, 4] }
  ]
};

interface ZoneBlueprint {
  name: string;
  desc: string;
  districtNames: string[];
  cityBases: string[];
}

function makeCity(
  id: string,
  index: number,
  name: string,
  briefing: string,
  planetOrder: number,
  zoneLevel: 1 | 2 | 3 | 4 | 5,
  districtIndex: number,
  isCitadel: boolean
): CityDef {
  // Difficulty comes from BOTH zone level (1..5), planet order (1..4), and deeper districts
  const tier =
    (planetOrder - 1) * 7.5 + (zoneLevel - 1) * 2.8 + districtIndex * 0.55 + index * 0.45;
  const bastionScale = 1 + tier * 0.082;
  return {
    id,
    index,
    name,
    briefing,
    isCitadel,
    runnerDistance: Math.min(320, Math.round(175 + tier * 4.2)),
    runnerSpeed: Math.min(16.5, Number((11.8 + tier * 0.13).toFixed(2))),
    bastionHp: Math.round((1150 + (isCitadel ? 1500 : 0)) * bastionScale),
    enemySpawnInterval: Math.max(1.45, Number((3.2 - tier * 0.045).toFixed(2))),
    heavyChance: Math.min(
      0.62,
      Math.max(0, Number(((tier - 1.4) * 0.024 + (isCitadel ? 0.12 : 0)).toFixed(2)))
    )
  };
}

function buildZonesForPlanet(
  planetId: PlanetId,
  planetOrder: number,
  blueprints: ZoneBlueprint[]
): RegionDef[] {
  return blueprints.map((bp, zIdx) => {
    const topo = ZONE_TOPOLOGY[zIdx];
    const layout = DISTRICT_GRAPH[topo.districtCount];
    const territories: TerritoryDef[] = [];

    for (let dIdx = 0; dIdx < topo.districtCount; dIdx++) {
      const node = layout[dIdx];
      const rawName = bp.districtNames[dIdx] ?? `Distrito ${dIdx + 1}`;
      const tName = zIdx === 0 && dIdx === 0 ? `Base ${rawName}` : rawName;
      const cBase = bp.cityBases[dIdx] ?? rawName.split(' ')[0];

      const cities: CityDef[] = [
        makeCity(
          `${planetId}-z${zIdx + 1}-t${dIdx + 1}-c1`,
          0,
          `Puesto ${cBase}`,
          zIdx === 0 && dIdx === 0
            ? `Primera de las 3 ciudades cercanas a tu base de aterrizaje en ${planetId.toUpperCase()}.`
            : `Asalta el perímetro de ${tName} y multiplica tus Marines.`,
          planetOrder,
          topo.level,
          dIdx,
          false
        ),
        makeCity(
          `${planetId}-z${zIdx + 1}-t${dIdx + 1}-c2`,
          1,
          `Viaducto ${cBase}`,
          `Atraviesa la ruta fortificada de ${tName} antes del choque contra el Bastión.`,
          planetOrder,
          topo.level,
          dIdx,
          false
        ),
        makeCity(
          `${planetId}-z${zIdx + 1}-t${dIdx + 1}-c3`,
          2,
          `Bastión ${cBase}`,
          `Ciudadela del distrito ${tName}. Libérala para desbloquear los distritos contiguos.`,
          planetOrder,
          topo.level,
          dIdx,
          true
        )
      ];

      territories.push({
        id: `${planetId}-z${zIdx + 1}-t${dIdx + 1}`,
        index: dIdx,
        name: tName,
        description:
          zIdx === 0 && dIdx === 0
            ? 'Punto de aterrizaje inicial. Conquista sus 3 ciudades cercanas para expandirte a los distritos de la zona.'
            : `Conquista sus 3 ciudades para liberar ${tName} y abrir paso a los distritos contiguos.`,
        mapX: node.x,
        mapY: node.y,
        neighbors: node.neighbors,
        cities
      });
    }

    return {
      id: `${planetId}-z${zIdx + 1}`,
      index: zIdx,
      level: topo.level,
      isBaseOrigin: zIdx === 0,
      name: bp.name,
      description: bp.desc,
      lat: topo.lat,
      lon: topo.lon,
      neighbors: topo.neighbors,
      territories
    };
  });
}

function bp(
  name: string,
  desc: string,
  districtNames: string[],
  cityBases: string[]
): ZoneBlueprint {
  return { name, desc, districtNames, cityBases };
}

const VALKAR_ZONES: ZoneBlueprint[] = [
  bp('Cañón Origen', 'Base de aterrizaje inicial en Valkar-IV (Nv.1 · 3 distritos). Toma las 3 ciudades cercanas y libera sus distritos.', ['Desembarco Alfa', 'Puente Polvo', 'Garganta Solis'], ['Alfa', 'Polvo', 'Solis']),
  bp('Meseta Solar', 'Zona Nv.2 · 3 distritos con colectores solares y fuego cruzado.', ['Colector Norte', 'Altos Helios', 'Mirador Dorado'], ['Helios', 'Vega', 'Dorado']),
  bp('Mar de Dunas', 'Zona Nv.2 · 3 distritos entre refinerías de hierro.', ['Duna Carmesí', 'Paso Siroco', 'Oasis Hierro'], ['Siroco', 'Ksar', 'Hierro']),
  bp('Delta Rojo', 'Zona Nv.2 · 3 distritos sobre el antiguo lecho marino.', ['Ribera Seca', 'Canal Arena', 'Presa Antigua'], ['Ribera', 'Canal', 'Presa']),
  bp('Arco Meridional', 'Zona Nv.2 · 3 distritos unidos por puentes colgantes.', ['Pilar Sur', 'Curva Acero', 'Paso Rojo'], ['Pilar', 'Acero', 'Meridiano']),
  bp('Salares Norte', 'Zona Nv.3 · 4 distritos fortificados sobre el desierto de sal.', ['Salar Cristal', 'Poste Ión', 'Plataforma IX', 'Espejo Norte'], ['Cristal', 'Ión', 'Sal', 'Espejo']),
  bp('Estuario Ceniza', 'Zona Nv.3 · 4 distritos industriales de extracción pesada.', ['Caldera Seca', 'Depósito X', 'Camino Gris', 'Forja Exterior'], ['Caldera', 'Titanio', 'Gris', 'Forja']),
  bp('Valle Centinela', 'Zona Nv.3 · 4 distritos con torres de vigilancia pesadas.', ['Atalaya Uno', 'Paso Vigía', 'Búnker Oeste', 'Fuerte Arena'], ['Atalaya', 'Vigía', 'Oeste', 'Centinela']),
  bp('Roca Partida', 'Zona Nv.4 · 5 distritos fracturados con alta densidad enemiga.', ['Falla Oeste', 'Mina Cobre', 'Torre Polvo', 'Puente Roto', 'Grieta Final'], ['Falla', 'Cobre', 'Polvo', 'Roto', 'Grieta']),
  bp('Cuesta Nómada', 'Zona Nv.4 · 5 distritos de rutas de convoyes blindados.', ['Ruta Oeste', 'Campamento IV', 'Paso Viento', 'Mirador Sur', 'Fuerte Nómada'], ['Oeste', 'Kilo', 'Viento', 'Sur', 'Nómada']),
  bp('Cráter del Mando', 'Zona Nv.4 · 5 distritos defensivos antes de la capital.', ['Trinchera Este', 'Anillo Basalto', 'Fosa Radar', 'Cinturón Norte', 'Núcleo Cráter'], ['Basalto', 'Radar', 'Este', 'Norte', 'Cráter']),
  bp('Bastión Orbital', 'Bastión Final (Nv.5 · 6 distritos). Se abre tras conquistar las 11 regiones previas; tómala y defiéndela para hacer tuyo Valkar-IV.', ['Cinturón Cero', 'Muro Exterior', 'Arsenal Alfa', 'Puerta Hierro', 'Plaza Mando', 'Ciudadela Valkar'], ['Cero', 'Muro', 'Arsenal', 'Hierro', 'Mando', 'Suprema'])
];

const KRYOS_ZONES: ZoneBlueprint[] = [
  bp('Estrecho Origen', 'Base de aterrizaje en Kryos-9 (Nv.1 · 3 distritos). Asegura las 3 ciudades iniciales sobre el glaciar.', ['Desembarco Polar', 'Ventisca Norte', 'Paso Ártico'], ['Grieta', 'Ventisca', 'Ártico']),
  bp('Plataforma Boreal', 'Zona Nv.2 · 3 distritos de extracción criogénica.', ['Torre Escarcha', 'Dique Blanco', 'Reactor Boreal'], ['Escarcha', 'Dique', 'Boreal']),
  bp('Mar de Hielo', 'Zona Nv.2 · 3 distritos sobre océano sólido.', ['Muelle Cero', 'Témpano IV', 'Puerto Glaciar'], ['Muelle', 'Témpano', 'Glaciar']),
  bp('Fiordo Cristal', 'Zona Nv.2 · 3 distritos entre muros de hielo.', ['Canal Cuarzo', 'Puente Claro', 'Roca Hielo'], ['Cuarzo', 'Claro', 'Hielo']),
  bp('Cinturón Nevado', 'Zona Nv.2 · 3 distritos de convoyes árticos.', ['Tramo Blanco', 'Estación K9', 'Paso Helado'], ['Tramo', 'K9', 'Helado']),
  bp('Sima Glacial', 'Zona Nv.3 · 4 distritos en depresión térmica ocupada.', ['Fondo Gris', 'Elevador Cero', 'Tubo Norte', 'Fuerte Sima'], ['Gris', 'Cero', 'Tubo', 'Sima']),
  bp('Archipiélago Azul', 'Zona Nv.3 · 4 distritos sobre islas congeladas.', ['Isla Uno', 'Puente Mar', 'Faro Polar', 'Base Islote'], ['Isla', 'Mar', 'Faro', 'Islote']),
  bp('Cañón Cero', 'Zona Nv.3 · 4 distritos barridos por ventiscas.', ['Boca Norte', 'Senda Viento', 'Salto Sur', 'Torre Cero'], ['Boca', 'Viento', 'Salto', 'Cero']),
  bp('Cuenca Aurora', 'Zona Nv.4 · 5 distritos de energía magnética polar.', ['Domo Verde', 'Bobina Sur', 'Panel Hielo', 'Puente Luz', 'Núcleo Aurora'], ['Domo', 'Bobina', 'Panel', 'Luz', 'Aurora']),
  bp('Costa Escarcha', 'Zona Nv.4 · 5 distritos en los muelles congelados del oeste.', ['Dársena IV', 'Hielo Negro', 'Rompehielos', 'Muro Blanco', 'Fuerte Costa'], ['Dársena', 'Negro', 'Hielo', 'Muro', 'Costa']),
  bp('Cumbre Tundra', 'Zona Nv.4 · 5 distritos con artillería pesada de largo alcance.', ['Ladera Blanca', 'Búnker Nieve', 'Cresta Sur', 'Antena Frost', 'Palacio Tundra'], ['Nieve', 'Frost', 'Cresta', 'Antena', 'Tundra']),
  bp('Corona Kryos', 'Bastión Final (Nv.5 · 6 distritos). Se abre tras conquistar las 11 regiones previas; tómala y defiéndela para hacer tuyo Kryos-9.', ['Anillo Blanco', 'Foso Criogénico', 'Guardia Norte', 'Baluarte Sur', 'Puerta Real', 'Ciudadela Kryos'], ['Blanco', 'Criogenia', 'Guardia', 'Baluarte', 'Real', 'Kryos'])
];

const PYROS_ZONES: ZoneBlueprint[] = [
  bp('Calzada Origen', 'Base de aterrizaje en Pyros-Prime (Nv.1 · 3 distritos). Toma las 3 ciudades iniciales sobre las fallas.', ['Desembarco Magma', 'Calzada Dos', 'Bastión Basalto'], ['Ceniza', 'Calzada', 'Basalto']),
  bp('Fosa Obsidiana', 'Zona Nv.2 · 3 distritos de astilleros de droides.', ['Puerto Escoria', 'Vía Caldera', 'Forja Central'], ['Escoria', 'Caldera', 'Forja']),
  bp('Mar de Lava', 'Zona Nv.2 · 3 distritos rodeados de magma activo.', ['Atalaya Ígnea', 'Anillo Azufre', 'Fuerte Brasa'], ['Ígnea', 'Azufre', 'Brasa']),
  bp('Valle Escoria', 'Zona Nv.2 · 3 distritos metalúrgicos.', ['Mina Carbón', 'Puente Humo', 'Dique Hierro'], ['Carbón', 'Humo', 'Hierro']),
  bp('Cuesta Basalto', 'Zona Nv.2 · 3 distritos sobre ríos incandescentes.', ['Rampa Sur', 'Pilar Negro', 'Fuerte Basalto'], ['Rampa', 'Negro', 'Basalto']),
  bp('Cadena Piroclasto', 'Zona Nv.3 · 4 distritos sobre la cordillera eruptiva.', ['Paso Rojo', 'Cresta Fuego', 'Búnker Lava', 'Cima Pyros'], ['Rojo', 'Fuego', 'Lava', 'Pyros']),
  bp('Grieta Sulfuro', 'Zona Nv.3 · 4 distritos geotérmicos fortificados.', ['Pozo Uno', 'Válvula VII', 'Riel Vapor', 'Central Sulfuro'], ['Pozo', 'Válvula', 'Riel', 'Sulfuro']),
  bp('Forja Oriental', 'Zona Nv.3 · 4 distritos de fundición automatizada.', ['Horno Este', 'Riel Acero', 'Prensa IV', 'Nave Central'], ['Este', 'Acero', 'Prensa', 'Nave']),
  bp('Caldera Brasa', 'Zona Nv.4 · 5 distritos de depósitos blindados.', ['Tanque Alfa', 'Cañón Humo', 'Torre Llama', 'Arco Fuego', 'Depósito Real'], ['Tanque', 'Humo', 'Llama', 'Arco', 'Brasa']),
  bp('Costa Magmática', 'Zona Nv.4 · 5 distritos en acantilados ardientes.', ['Faro Rojo', 'Muelle Vapor', 'Puente Negro', 'Dique Rojo', 'Bastión Sur'], ['Faro', 'Vapor', 'Negro', 'Dique', 'Sur']),
  bp('Volcán Ignis', 'Zona Nv.4 · 5 distritos en el eje industrial principal.', ['Rampa Cráter', 'Chimenea IX', 'Fundición Alfa', 'Escudo Magma', 'Horno Supremo'], ['Cráter', 'Chimenea', 'Fundición', 'Magma', 'Horno']),
  bp('Trono Vulcano', 'Bastión Final (Nv.5 · 6 distritos). Se abre tras conquistar las 11 regiones previas; tómala y defiéndela para hacer tuyo Pyros-Prime.', ['Muralla Fuego', 'Avenida Brasa', 'Batería Omega', 'Altar Hierro', 'Foso Llama', 'Núcleo Pyros'], ['Fuego', 'Brasa', 'Omega', 'Hierro', 'Llama', 'Vulcano'])
];

const NEXO_ZONES: ZoneBlueprint[] = [
  bp('Anillo Origen', 'Base de aterrizaje orbital en Nexo Zero (Nv.1 · 3 distritos). Asegura la cabeza de puente cibernética.', ['Desembarco Neón', 'Pasarela Dos', 'Puerta Orbital'], ['Estelar', 'Neón', 'Orbital']),
  bp('Sector Cuántico', 'Zona Nv.2 · 3 distritos de enlace de datos.', ['Torre Enlace', 'Matriz Azul', 'Núcleo Delta'], ['Enlace', 'Matriz', 'Delta']),
  bp('Puerto Fotónico', 'Zona Nv.2 · 3 distritos de hangares interceptores.', ['Dique Luz', 'Plataforma Z', 'Compuerta Alfa'], ['Luz', 'Zeta', 'Compuerta']),
  bp('Puente Vector', 'Zona Nv.2 · 3 distritos de arterias láser.', ['Vector Norte', 'Cruce Láser', 'Fuerte Vector'], ['Vector', 'Láser', 'Fuerte']),
  bp('Malla Orbital', 'Zona Nv.2 · 3 distritos sobre plataformas suspendidas.', ['Celda A', 'Puente Hexa', 'Base Malla'], ['Celda', 'Hexa', 'Malla']),
  bp('Batería Central', 'Zona Nv.3 · 4 distritos de artillería energética.', ['Búnker Cero', 'Escudo Gamma', 'Torreta Apex', 'Ciudadela Apex'], ['Cero', 'Gamma', 'Torreta', 'Apex']),
  bp('Distrito Silicio', 'Zona Nv.3 · 4 distritos de torres en malla.', ['Bloque Uno', 'Eje Fibra', 'Nodo Sur', 'Central Chips'], ['Bloque', 'Fibra', 'Nodo', 'Silicio']),
  bp('Cinturón Neón', 'Zona Nv.3 · 4 distritos alimentados por reactores.', ['Turbina Azul', 'Línea Pulso', 'Paso Prisma', 'Reactor Neón'], ['Turbina', 'Pulso', 'Prisma', 'Neón']),
  bp('Archivo Omega', 'Zona Nv.4 · 5 distritos de búnkeres tácticos.', ['Banco Datos', 'Muro Cifrado', 'Archivo Sur', 'Nodo Cero', 'Torre Omega'], ['Datos', 'Cifrado', 'Archivo', 'Nodo', 'Omega']),
  bp('Sector Sombra', 'Zona Nv.4 · 5 distritos de ensamblaje profundo.', ['Túnel Sombra', 'Forja Negra', 'Elevador X', 'Muro Oscuro', 'Bastión Sombra'], ['Sombra', 'Negra', 'Elevador', 'Oscuro', 'X']),
  bp('Núcleo Arquitecto', 'Zona Nv.4 · 5 distritos alrededor de la cámara lógica.', ['Puerta Núcleo', 'Salón Acero', 'Cámara Lógica', 'Bastión IA', 'Trono Arquitecto'], ['Núcleo', 'Acero', 'Lógica', 'IA', 'Arquitecto']),
  bp('Cúpula Suprema', 'Bastión Final (Nv.5 · 6 distritos). Se abre tras conquistar las 11 regiones previas; tómala y defiéndela para hacer tuyo Nexo Zero.', ['Cúpula Norte', 'Vía Plasma', 'Escudo Final', 'Cámara Alfa', 'Reactor Cero', 'Corazón Nexo'], ['Norte', 'Plasma', 'Final', 'Cámara', 'Cero', 'Nexo'])
];

export const CAMPAIGN_PLANETS: PlanetDef[] = [
  {
    id: 'valkar',
    order: 1,
    name: 'Valkar-IV',
    subtitle: 'Desierto de los Puentes',
    lore: 'Conquista las 11 regiones Nv.1–Nv.4 para abrir el Bastión Final: Bastión Orbital (Nv.5) y hacer tuyo el planeta.',
    biome: {
      id: 'valkar',
      skyTop: '#7dd3fc',
      skyHorizon: '#fdba74',
      skySand: '#c99663',
      fogColor: 0xe6be8a,
      terrainColor: 0xcfa97a,
      roadColor: 0x4e535c,
      accentColor: 0x38bdf8,
      globePrimary: '#c98e57',
      globeSecondary: '#8c582e',
      globeAtmosphere: 0xfdba74
    },
    regions: buildZonesForPlanet('valkar', 1, VALKAR_ZONES)
  },
  {
    id: 'kryos',
    order: 2,
    name: 'Kryos-9',
    subtitle: 'Cinturón Glacial',
    lore: 'Conquista las 11 regiones Nv.1–Nv.4 sobre el glaciar para abrir el Bastión Final: Corona Kryos (Nv.5).',
    biome: {
      id: 'kryos',
      skyTop: '#38bdf8',
      skyHorizon: '#bae6fd',
      skySand: '#93c5fd',
      fogColor: 0xcbe7fb,
      terrainColor: 0xdbeafe,
      roadColor: 0x475569,
      accentColor: 0x7dd3fc,
      globePrimary: '#a5d8ff',
      globeSecondary: '#4b86b4',
      globeAtmosphere: 0x7dd3fc
    },
    regions: buildZonesForPlanet('kryos', 2, KRYOS_ZONES)
  },
  {
    id: 'pyros',
    order: 3,
    name: 'Pyros-Prime',
    subtitle: 'Forja Volcánica',
    lore: 'Conquista las 11 regiones volcánicas Nv.1–Nv.4 para abrir el Bastión Final: Trono Vulcano (Nv.5).',
    biome: {
      id: 'pyros',
      skyTop: '#451a03',
      skyHorizon: '#f97316',
      skySand: '#9a3412',
      fogColor: 0xd97745,
      terrainColor: 0x7c2d12,
      roadColor: 0x33363f,
      accentColor: 0xf97316,
      globePrimary: '#b45309',
      globeSecondary: '#451a03',
      globeAtmosphere: 0xf97316
    },
    regions: buildZonesForPlanet('pyros', 3, PYROS_ZONES)
  },
  {
    id: 'nexo',
    order: 4,
    name: 'Nexo Zero',
    subtitle: 'Ciudadela Orbital',
    lore: 'Conquista las 11 regiones orbitales Nv.1–Nv.4 para abrir el Bastión Final: Cúpula Suprema (Nv.5).',
    biome: {
      id: 'nexo',
      skyTop: '#0f172a',
      skyHorizon: '#312e81',
      skySand: '#1e1b4b',
      fogColor: 0x3b3678,
      terrainColor: 0x1e293b,
      roadColor: 0x2b303c,
      accentColor: 0xc084fc,
      globePrimary: '#312e81',
      globeSecondary: '#0f172a',
      globeAtmosphere: 0xc084fc
    },
    regions: buildZonesForPlanet('nexo', 4, NEXO_ZONES)
  }
];

export function isPlanetCapitalCity(zone: RegionDef, territoryIdx: number, city: CityDef): boolean {
  return zone.level === 5 && territoryIdx === zone.territories.length - 1 && city.isCitadel;
}
