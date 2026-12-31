import {
  getTerritoryConqueredCount,
  isDistrictUnlocked,
  isPlanetCapitalCity,
  isTerritoryConquered,
  ZONE_TIER_STYLES,
  type PlanetDef,
  type RegionDef,
  type TerritoryDef
} from './campaign';
import { t, tPlace } from './i18n';

function hash2(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function noise2(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
}

function fbm2(x: number, y: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x * freq, y * freq, seed + i * 43);
    norm += amp;
    amp *= 0.5;
    freq *= 2.05;
  }
  return sum / norm;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k)
  ];
}

interface CityScreenPos {
  territoryIndex: number;
  cityIndex: number;
  x: number;
  y: number;
  isCitadel: boolean;
  conquered: boolean;
  unlocked: boolean;
  selected: boolean;
  name: string;
}

function getCityNormalizedOffsets(
  territory: TerritoryDef,
  totalDistricts: number,
  hasEntryBase: boolean
): Array<[number, number]> {
  const cx = territory.mapX;
  const cy = territory.mapY;
  if (hasEntryBase && totalDistricts < 6) {
    // Make clean room on the left edge for the Blue Initial Base before City 1
    const dx = totalDistricts === 5 ? 0.068 : 0.078;
    const dy = 0.05;
    return [
      [cx - dx * 0.65, cy + dy],
      [cx + dx * 0.35, cy - 0.015],
      [cx + dx * 1.28, cy + dy]
    ];
  }
  const dx = totalDistricts >= 6 ? 0.065 : totalDistricts === 5 ? 0.078 : 0.09;
  const dy = totalDistricts >= 6 ? 0.045 : 0.055;
  return [
    [cx - dx, cy + dy],
    [cx, cy - 0.012],
    [cx + dx, cy + dy]
  ];
}

export class ZoneTacticalMapView {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly layerCanvas: HTMLCanvasElement;
  private readonly layerW = 640;
  private readonly layerH = 420;

  private ownerMap: Uint8Array;
  private lastSig = '';
  private planet: PlanetDef | null = null;
  private zone: RegionDef | null = null;
  private selectedTerritoryIdx = 0;
  private selectedCityIdx = 0;
  private conqueredCities: string[] = [];
  private defendedZones: string[] = [];
  private underAttackZoneId: string | null = null;
  private cityNodes: CityScreenPos[] = [];

  private visible = false;
  private animRaf = 0;
  private clock = 0;
  private lastTime = 0;

  private readonly onSelectTerritory: (territoryIdx: number) => void;
  private readonly onSelectCity: (cityIdx: number) => void;

  constructor(
    canvas: HTMLCanvasElement,
    onSelectTerritory: (territoryIdx: number) => void,
    onSelectCity: (cityIdx: number) => void
  ) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.onSelectTerritory = onSelectTerritory;
    this.onSelectCity = onSelectCity;

    this.layerCanvas = document.createElement('canvas');
    this.layerCanvas.width = this.layerW;
    this.layerCanvas.height = this.layerH;
    this.ownerMap = new Uint8Array(this.layerW * this.layerH);

    this.bindInput();
    this.lastTime = performance.now();
  }

  private bindInput(): void {
    this.canvas.addEventListener('click', (e) => {
      if (!this.visible || !this.zone) return;
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      // First check clickable city nodes
      let bestCity: CityScreenPos | null = null;
      let bestDist = 19;
      for (const node of this.cityNodes) {
        const d = Math.hypot(node.x - x, node.y - y);
        if (d < bestDist) {
          bestDist = d;
          bestCity = node;
        }
      }
      if (bestCity) {
        if (bestCity.territoryIndex !== this.selectedTerritoryIdx) {
          this.onSelectTerritory(bestCity.territoryIndex);
        }
        if (bestCity.unlocked) {
          this.onSelectCity(bestCity.cityIndex);
        }
        return;
      }

      // Otherwise hit-test the organic Voronoi territory polygon
      const lx = Math.min(this.layerW - 1, Math.max(0, Math.floor((x / rect.width) * this.layerW)));
      const ly = Math.min(this.layerH - 1, Math.max(0, Math.floor((y / rect.height) * this.layerH)));
      const tIdx = this.ownerMap[ly * this.layerW + lx];
      if (tIdx < this.zone.territories.length) {
        this.onSelectTerritory(tIdx);
      }
    });

    window.addEventListener('resize', () => {
      if (this.visible) this.resize();
    });
  }

  public setVisible(visible: boolean): void {
    this.visible = visible;
    if (visible) {
      this.resize();
      if (!this.animRaf) {
        this.lastTime = performance.now();
        this.loop(this.lastTime);
      }
    } else if (this.animRaf) {
      cancelAnimationFrame(this.animRaf);
      this.animRaf = 0;
    }
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    const w = parent ? parent.clientWidth : 380;
    const h = parent ? parent.clientHeight : 280;
    if (w <= 0 || h <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public syncState(
    planet: PlanetDef,
    zone: RegionDef,
    selectedTerritoryIdx: number,
    selectedCityIdx: number,
    conqueredCities: string[],
    defendedZones: string[] = [],
    underAttackZoneId: string | null = null
  ): void {
    this.planet = planet;
    this.zone = zone;
    this.selectedTerritoryIdx = selectedTerritoryIdx;
    this.selectedCityIdx = selectedCityIdx;
    this.conqueredCities = conqueredCities;
    this.defendedZones = defendedZones;
    this.underAttackZoneId = underAttackZoneId;

    const sig = `${planet.id}:${zone.id}:${selectedTerritoryIdx}:${conqueredCities.join(',')}:${defendedZones.join(',')}:${underAttackZoneId ?? ''}`;
    if (sig !== this.lastSig) {
      this.lastSig = sig;
      this.rasterizeZoneTerrainAndTerritories(
        planet,
        zone,
        selectedTerritoryIdx,
        conqueredCities,
        underAttackZoneId
      );
    }
  }

  private rasterizeZoneTerrainAndTerritories(
    planet: PlanetDef,
    zone: RegionDef,
    selectedTerritoryIdx: number,
    conqueredCities: string[],
    underAttackZoneId: string | null
  ): void {
    const w = this.layerW;
    const h = this.layerH;
    const ctx = this.layerCanvas.getContext('2d')!;
    const img = ctx.createImageData(w, h);
    const data = img.data;

    const seed = planet.order * 977 + zone.index * 131 + 19;
    const terrs = zone.territories;
    const terrDone = terrs.map((t) => isTerritoryConquered(t, conqueredCities));
    const terrUnlocked = terrs.map((_, tIdx) => isDistrictUnlocked(zone, tIdx, conqueredCities));

    for (let py = 0; py < h; py++) {
      const ny = py / h;
      for (let px = 0; px < w; px++) {
        const nx = px / w;

        // Topographic terrain shading matching the planet biome
        const elev = fbm2(nx * 4.5, ny * 3.5, seed, 4);
        const detail = fbm2(nx * 11, ny * 9, seed + 409, 3);
        const contour = Math.abs(((elev * 14) % 1) - 0.5) < 0.06;

        let rgb: [number, number, number] = [48, 56, 70];
        if (planet.id === 'valkar') {
          rgb =
            elev < 0.43
              ? mixRgb([58, 42, 34], [116, 78, 52], elev / 0.43)
              : mixRgb([145, 98, 62], [202, 152, 102], (elev - 0.43) / 0.57 + detail * 0.12);
        } else if (planet.id === 'kryos') {
          rgb =
            elev < 0.45
              ? mixRgb([15, 42, 78], [32, 92, 142], elev / 0.45)
              : mixRgb([128, 185, 224], [218, 236, 250], (elev - 0.45) / 0.55);
        } else if (planet.id === 'pyros') {
          const lava = Math.abs(fbm2(nx * 6, ny * 5, seed + 89, 3) - 0.5) < 0.04;
          rgb = lava
            ? [235, 110, 26]
            : mixRgb([28, 24, 28], [88, 56, 44], elev * 0.8 + detail * 0.2);
        } else {
          const gridLine = px % 26 === 0 || py % 26 === 0;
          rgb = gridLine
            ? [56, 130, 210]
            : mixRgb([18, 26, 48], [52, 68, 108], elev * 0.85);
        }

        if (contour) {
          rgb = [Math.min(255, rgb[0] + 18), Math.min(255, rgb[1] + 18), Math.min(255, rgb[2] + 18)];
        }

        // Voronoi territory division (with organic wobble)
        let bestIdx = 0;
        let bestDist = 999;
        let secondDist = 999;

        for (let t = 0; t < terrs.length; t++) {
          const wobbleX = (fbm2(nx * 6 + t * 1.9, ny * 6, seed + t * 53, 2) - 0.5) * 0.095;
          const wobbleY = (fbm2(nx * 6, ny * 6 + t * 2.3, seed + t * 79, 2) - 0.5) * 0.095;
          const d = Math.hypot(nx - (terrs[t].mapX + wobbleX), ny - (terrs[t].mapY + wobbleY));
          if (d < bestDist) {
            secondDist = bestDist;
            bestDist = d;
            bestIdx = t;
          } else if (d < secondDist) {
            secondDist = d;
          }
        }

        const idx = py * w + px;
        this.ownerMap[idx] = bestIdx;

        const isOuterEdge = px < 2 || py < 2 || px >= w - 2 || py >= h - 2;
        const gap = isOuterEdge ? 0 : secondDist - bestDist;
        const done = terrDone[bestIdx];
        const unlocked = terrUnlocked[bestIdx];
        const selected = bestIdx === selectedTerritoryIdx;
        const isCapitalDistrict = bestIdx === terrs.length - 1;
        const underAttack = underAttackZoneId === zone.id && isCapitalDistrict;
        const scan = (py & 3) === 0 ? 0.04 : 0;
        const tier = ZONE_TIER_STYLES[zone.level];

        // Subtle translucent tactical fill so topographic terrain contours read sharply
        if (underAttack) {
          rgb = mixRgb(rgb, [245, 158, 11], 0.28 + scan);
        } else if (done) {
          rgb = mixRgb(rgb, [32, 136, 248], (selected ? 0.28 : 0.18) + scan);
        } else if (!unlocked) {
          const lockDark = Math.max(14, 28 - zone.level * 3);
          rgb = mixRgb(rgb, [lockDark, lockDark + 6, lockDark + 20], 0.44 + scan);
        } else {
          rgb = mixRgb(rgb, tier.fillRgb, (selected ? 0.30 : 0.18) + scan);
        }

        // Anti-aliased glowing province borders (core line + soft halo)
        const core = 1 - smoothstep(0.004, 0.012, gap);
        const halo = (1 - smoothstep(0.01, 0.026, gap)) * 0.45;
        const borderMix = Math.min(1, core + halo);
        if (borderMix > 0.01) {
          const bCol: [number, number, number] = underAttack
            ? [251, 191, 36]
            : done
              ? [96, 225, 255]
              : !unlocked
                ? zone.level === 5
                  ? [190, 152, 82]
                  : [112, 128, 154]
                : selected
                  ? [255, 232, 128]
                  : tier.borderRgb;
          rgb = mixRgb(rgb, bCol, borderMix);
        }

        const o = idx * 4;
        data[o] = rgb[0];
        data[o + 1] = rgb[1];
        data[o + 2] = rgb[2];
        data[o + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);
  }

  private loop = (now: number): void => {
    if (!this.visible || !this.zone || !this.planet) {
      this.animRaf = 0;
      return;
    }
    this.animRaf = requestAnimationFrame(this.loop);

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.clock += dt;

    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (w <= 0 || h <= 0) return;

    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.layerCanvas, 0, 0, w, h);

    // Subtle tactical radar scan grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    const step = 48;
    for (let gx = step; gx < w; gx += step) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let gy = step; gy < h; gy += step) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    const nodes: CityScreenPos[] = [];
    const pulse = 1 + Math.sin(this.clock * 4.5) * 0.18;
    const totalDistricts = this.zone.territories.length;

    const districtCityPts = this.zone.territories.map((terr, tIdx) => {
      const normCoords = getCityNormalizedOffsets(terr, totalDistricts, tIdx === 0);
      return normCoords.map(([nx, ny]) => ({
        x: Math.max(20, Math.min(w - 20, nx * w)),
        y: Math.max(34, Math.min(h - 22, ny * h))
      }));
    });

    // Pass 0: Draw bridge links from source district's Citadel (city 2) to next sector's Ciudad 1 (city 0)
    this.zone.territories.forEach((terr, tIdx) => {
      const aDone = isTerritoryConquered(terr, this.conqueredCities);
      const fromPt = districtCityPts[tIdx][2];
      for (const nIdx of terr.neighbors) {
        if (nIdx <= tIdx) continue;
        const neighbor = this.zone!.territories[nIdx];
        if (!neighbor) continue;
        const toPt = districtCityPts[nIdx][0];
        if (!fromPt || !toPt) continue;

        const bDone = isTerritoryConquered(neighbor, this.conqueredCities);
        const bUnlocked = isDistrictUnlocked(this.zone!, nIdx, this.conqueredCities);

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(fromPt.x, fromPt.y);
        ctx.lineTo(toPt.x, toPt.y);
        const linkActive = aDone && (bDone || bUnlocked);
        if (linkActive) {
          ctx.strokeStyle = bDone ? 'rgba(56, 189, 248, 0.25)' : 'rgba(250, 204, 21, 0.25)';
          ctx.lineWidth = 6;
          ctx.stroke();
        }
        ctx.strokeStyle = aDone && bDone
          ? 'rgba(96, 225, 255, 0.85)'
          : aDone && bUnlocked
            ? 'rgba(250, 204, 21, 0.85)'
            : 'rgba(148, 163, 184, 0.3)';
        ctx.lineWidth = linkActive ? 2.1 : 1.3;
        ctx.setLineDash([6, 5]);
        if (linkActive) ctx.lineDashOffset = -this.clock * 22;
        ctx.stroke();
        ctx.setLineDash([]);
        if (linkActive) {
          const ptT = (this.clock * 0.48 + tIdx * 0.33) % 1;
          const px = lerp(fromPt.x, toPt.x, ptT);
          const py = lerp(fromPt.y, toPt.y, ptT);
          ctx.fillStyle = bDone ? '#bae6fd' : '#fef08a';
          ctx.beginPath();
          ctx.arc(px, py, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    });

    // Pass 1: Draw all supply routes, city pins, and district plates
    this.zone.territories.forEach((terr, tIdx) => {
      const tDone = isTerritoryConquered(terr, this.conqueredCities);
      const tUnlocked = isDistrictUnlocked(this.zone!, tIdx, this.conqueredCities);
      const tSelected = tIdx === this.selectedTerritoryIdx;
      const hasEntryBase = tIdx === 0;
      const pts = districtCityPts[tIdx];

      // Blue Initial Vanguard Base right before City 1 in the landing/entry district
      if (hasEntryBase) {
        const baseX = Math.max(20, pts[0].x - (totalDistricts >= 6 ? 22 : 34));
        const baseY = Math.max(38, pts[0].y - (totalDistricts >= 6 ? 18 : 8));

        // Blue connecting bridge route from Initial Base -> City 1
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(baseX, baseY);
        ctx.lineTo(pts[0].x, pts[0].y);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.6;
        ctx.setLineDash([4, 3]);
        ctx.stroke();
        ctx.restore();

        // Pulsing blue base aura + shield square marker
        ctx.beginPath();
        ctx.arc(baseX, baseY, 10.5 * (0.92 + 0.08 * pulse), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
        ctx.fill();

        ctx.beginPath();
        ctx.roundRect(baseX - 7, baseY - 7, 14, 14, 3.5);
        ctx.fillStyle = '#2563eb';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#7dd3fc';
        ctx.stroke();

        // Tiny bright core dot
        ctx.beginPath();
        ctx.arc(baseX, baseY, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = '#e0f2fe';
        ctx.fill();

        const baseLabel = this.zone!.isBaseOrigin ? t('zone_base_label') : t('tier_1');
        ctx.font = '700 9px "Chakra Petch", "Segoe UI", system-ui, sans-serif';
        const baseHalfW = ctx.measureText(baseLabel).width * 0.5 + 6;
        const baseTextX = Math.max(baseHalfW, Math.min(w - baseHalfW, baseX));
        const baseTextY = totalDistricts >= 6 ? baseY - 12 : baseY + 14;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 2.8;
        ctx.strokeStyle = 'rgba(11, 17, 32, 0.94)';
        ctx.strokeText(baseLabel, baseTextX, baseTextY);
        ctx.fillStyle = '#7dd3fc';
        ctx.fillText(baseLabel, baseTextX, baseTextY);
      }

      // Supply route road connecting Ciudad 1 -> Ciudad 2 -> Ciudadela
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[1].x, pts[1].y);
      ctx.lineTo(pts[2].x, pts[2].y);
      ctx.strokeStyle = tDone
        ? 'rgba(56, 189, 248, 0.72)'
        : !tUnlocked
          ? 'rgba(100, 116, 139, 0.45)'
          : tSelected
            ? 'rgba(250, 204, 21, 0.78)'
            : 'rgba(248, 113, 113, 0.55)';
      ctx.lineWidth = tSelected ? 2.6 : 1.8;
      ctx.setLineDash([4, 4]);
      if (tSelected || tDone) ctx.lineDashOffset = -this.clock * 16;
      ctx.stroke();
      ctx.restore();

      // Draw city pins
      terr.cities.forEach((city, cIdx) => {
        const p = pts[cIdx];
        const conquered = this.conqueredCities.includes(city.id);
        const unlocked =
          tUnlocked &&
          (cIdx === 0 || this.conqueredCities.includes(terr.cities[cIdx - 1].id));
        const selected = tSelected && cIdx === this.selectedCityIdx;

        nodes.push({
          territoryIndex: tIdx,
          cityIndex: cIdx,
          x: p.x,
          y: p.y,
          isCitadel: city.isCitadel,
          conquered,
          unlocked,
          selected,
          name: city.name
        });

        if (selected && unlocked) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(this.clock * 0.8);
          const rr = 13 * (0.94 + 0.06 * pulse);
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.95)';
          ctx.lineWidth = 2;
          for (let q = 0; q < 4; q++) {
            const base = q * (Math.PI / 2);
            ctx.beginPath();
            ctx.arc(0, 0, rr, base + 0.24, base + Math.PI / 2 - 0.24);
            ctx.stroke();
          }
          ctx.restore();
        }

        const isCapital = isPlanetCapitalCity(this.zone!, tIdx, city);
        const isCapitalAttack =
          this.underAttackZoneId === this.zone!.id &&
          tIdx === totalDistricts - 1 &&
          city.isCitadel;

        if (isCapital) {
          // Royal golden Crown marker for the Planet Capital instead of a square
          ctx.save();
          ctx.translate(p.x, p.y);
          const s = isCapitalAttack ? 1.15 : 1.05;
          ctx.scale(s, s);
          ctx.beginPath();
          ctx.moveTo(-8.5, 5.5);
          ctx.lineTo(-9.5, -4.5);
          ctx.lineTo(-4.2, 0.5);
          ctx.lineTo(0, -7.8);
          ctx.lineTo(4.2, 0.5);
          ctx.lineTo(9.5, -4.5);
          ctx.lineTo(8.5, 5.5);
          ctx.closePath();
          ctx.fillStyle = isCapitalAttack
            ? '#f59e0b'
            : conquered
              ? '#38bdf8'
              : '#facc15';
          ctx.fill();
          ctx.lineWidth = selected || isCapitalAttack ? 2.2 : 1.7;
          ctx.strokeStyle = conquered ? '#bae6fd' : '#fef08a';
          ctx.stroke();
          // Crown base jewel bar & tip gems
          ctx.fillStyle = conquered ? '#0284c7' : '#ef4444';
          ctx.beginPath();
          ctx.arc(0, 1.5, 2.0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(0, -7.8, 1.4, 0, Math.PI * 2);
          ctx.arc(-9.5, -4.5, 1.1, 0, Math.PI * 2);
          ctx.arc(9.5, -4.5, 1.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          if (isCapitalAttack) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, 16 * pulse, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.92)';
            ctx.lineWidth = 2.2;
            ctx.stroke();

            ctx.font = '900 9px "Segoe UI", system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#fde047';
            ctx.fillText(t('zone_defend_cap'), p.x, p.y + 18);
          } else {
            ctx.font = '900 8.5px "Segoe UI", system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = conquered ? '#7dd3fc' : '#fde047';
            ctx.fillText(t('map_capital_badge'), p.x, p.y + 15);
          }
        } else {
          ctx.beginPath();
          if (city.isCitadel) {
            // Square Bastion Siege Citadel marker (larger/framed at higher Zone Levels)
            const half = this.zone!.level >= 5 ? 8.5 : this.zone!.level >= 3 ? 7.8 : 7.0;
            ctx.roundRect(p.x - half, p.y - half, half * 2, half * 2, 2);
          } else {
            // Round Boss Duel City marker
            ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
          }
          ctx.fillStyle = isCapitalAttack
            ? '#f59e0b'
            : conquered
              ? '#38bdf8'
              : unlocked
                ? ZONE_TIER_STYLES[this.zone!.level].hex
                : '#334155';
          ctx.fill();
          ctx.lineWidth = selected || isCapitalAttack ? 2.4 : 1.5;
          ctx.strokeStyle = isCapitalAttack
            ? '#fef08a'
            : selected
              ? '#facc15'
              : this.zone!.level === 5 && city.isCitadel
                ? '#fde047'
                : tUnlocked
                  ? '#ffffff'
                  : '#64748b';
          ctx.stroke();

          // Double tactical frame for higher-tier Citadels (Nv.3+) & Urgent Counter-Attack Reticle
          if (city.isCitadel && this.zone!.level >= 3) {
            const outer = this.zone!.level >= 5 ? 11.5 : 10.2;
            ctx.beginPath();
            ctx.roundRect(p.x - outer, p.y - outer, outer * 2, outer * 2, 2.5);
            ctx.lineWidth = 1.2;
            ctx.strokeStyle =
              this.zone!.level === 5 ? 'rgba(250, 204, 21, 0.85)' : 'rgba(248, 113, 113, 0.72)';
            ctx.stroke();
          }
          if (isCapitalAttack) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, 15 * pulse, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.92)';
            ctx.lineWidth = 2.2;
            ctx.stroke();

            ctx.font = '900 9px "Segoe UI", system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#fde047';
            ctx.fillText(t('zone_defend_short'), p.x, p.y + 18);
          }
        }
      });

      // District compact name plate cleanly above the city cluster
      const labelX = Math.max(66, Math.min(w - 66, terr.mapX * w));
      const labelY = Math.max(15, Math.min(h - 52, terr.mapY * h - (totalDistricts >= 6 ? 42 : 38)));
      const cCount = getTerritoryConqueredCount(terr, this.conqueredCities);
      const localTerrName = tPlace(terr.name);
      const pillText = tDone
        ? `${localTerrName} · ✓`
        : !tUnlocked
          ? `🔒 ${localTerrName}`
          : `${localTerrName} · ${cCount}/3`;
      ctx.font = '700 10px "Chakra Petch", "Segoe UI", system-ui, sans-serif';
      const textW = ctx.measureText(pillText).width;
      const boxW = textW + 18;
      const boxH = 20;

      ctx.fillStyle = tDone
        ? 'rgba(9, 28, 48, 0.94)'
        : !tUnlocked
          ? 'rgba(13, 19, 34, 0.9)'
          : tSelected
            ? 'rgba(11, 18, 36, 0.96)'
            : 'rgba(38, 12, 18, 0.92)';
      ctx.beginPath();
      ctx.roundRect(labelX - boxW / 2, labelY - boxH / 2, boxW, boxH, 6);
      ctx.fill();

      ctx.lineWidth = tSelected ? 1.6 : 1;
      ctx.strokeStyle = tDone
        ? '#38bdf8'
        : !tUnlocked
          ? 'rgba(100, 116, 139, 0.6)'
          : tSelected
            ? '#facc15'
            : '#f87171';
      ctx.stroke();

      // Left accent bar matching tactical starmap cards
      ctx.fillStyle = tDone ? '#38bdf8' : !tUnlocked ? '#64748b' : tSelected ? '#facc15' : '#f87171';
      ctx.fillRect(labelX - boxW / 2 + 1, labelY - boxH / 2 + 4, 2.5, boxH - 8);

      ctx.fillStyle = tUnlocked || tDone ? '#f8fafc' : '#94a3b8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pillText, labelX + 1.5, labelY + 0.5);
    });

    // Pass 2: Draw city labels for the active selected territory on top with dark outline
    const activeNodes = nodes.filter((n) => n.territoryIndex === this.selectedTerritoryIdx);
    activeNodes.forEach((n, idx) => {
      const compact = totalDistricts >= 5;
      const ly = idx === 1 ? n.y - 14 : idx === 2 && compact ? n.y + 27 : n.y + 17;
      ctx.font = '700 9.5px "Chakra Petch", "Segoe UI", system-ui, sans-serif';
      const halfTw = ctx.measureText(n.name).width * 0.5 + 6;
      const rawLx = compact ? (idx === 0 ? n.x - 10 : idx === 2 ? n.x + 8 : n.x) : n.x;
      const lx = Math.max(halfTw, Math.min(w - halfTw, rawLx));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = 'rgba(8, 12, 24, 0.95)';
      ctx.strokeText(n.name, lx, ly);
      ctx.fillStyle = n.selected ? '#fef08a' : '#e2e8f0';
      ctx.fillText(n.name, lx, ly);
    });

    // Pass 3: Zone Threat Tier / Defense status banner in upper-right corner
    const tier = ZONE_TIER_STYLES[this.zone.level];
    const isAttacked = this.underAttackZoneId === this.zone.id;
    const isDefended = this.defendedZones.includes(this.zone.id);
    const threatLabel = isAttacked
      ? t('zone_banner_attack')
      : isDefended
        ? t('zone_banner_secured', { lvl: this.zone.level, stars: tier.stars })
        : t('zone_banner_default', { lvl: this.zone.level, stars: tier.stars, label: t(`tier_${this.zone.level}`) });
    ctx.font = '700 9.5px "Chakra Petch", "Segoe UI", system-ui, sans-serif';
    const tw = ctx.measureText(threatLabel).width;
    const bw = tw + 16;
    const bx = w - bw - 8;
    const by = 8;
    ctx.fillStyle = isAttacked
      ? 'rgba(146, 64, 14, 0.92)'
      : isDefended
        ? 'rgba(12, 74, 110, 0.9)'
        : 'rgba(10, 16, 32, 0.9)';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, 19, 6);
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = isAttacked ? '#fbbf24' : isDefended ? '#38bdf8' : tier.hex;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(threatLabel, bx + bw / 2, by + 10);

    this.cityNodes = nodes;
  };

  public dispose(): void {
    cancelAnimationFrame(this.animRaf);
  }
}
