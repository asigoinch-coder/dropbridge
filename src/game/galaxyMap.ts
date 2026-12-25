import {
  CAMPAIGN_PLANETS,
  getPlanetConqueredZonesCount,
  isPlanetConquered,
  isPlanetUnlocked,
  type PlanetId
} from './campaign';

interface StarSpec {
  nx: number;
  ny: number;
  r: number;
  phase: number;
  speed: number;
}

const PLANET_LAYOUT: Array<[number, number]> = [
  [0.17, 0.65],
  [0.39, 0.38],
  [0.62, 0.63],
  [0.83, 0.35]
];

export class GalaxyMapView {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly stars: StarSpec[] = [];

  private visible = false;
  private animRaf = 0;
  private clock = 0;
  private lastTime = 0;

  private activePlanetIdx = 0;
  private targetPlanetIdx = 0;
  private conqueredCities: string[] = [];
  private defendedZones: string[] = [];
  private previewPlanet: PlanetId | null = null;
  private previewGalaxy = false;
  private planetPendingCoins: number[] = [];
  private nodePositions: Array<{ x: number; y: number; r: number }> = [];

  private readonly onSelectPlanetNode: (planetIdx: number) => void;

  constructor(canvas: HTMLCanvasElement, onSelectPlanetNode: (planetIdx: number) => void) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.onSelectPlanetNode = onSelectPlanetNode;

    for (let i = 0; i < 95; i++) {
      this.stars.push({
        nx: ((i * 73 + 19) % 101) / 101,
        ny: ((i * 137 + 41) % 97) / 97,
        r: (i % 3 === 0 ? 1.7 : 0.95),
        phase: i * 0.7,
        speed: 1.2 + (i % 4) * 0.55
      });
    }

    this.bindInput();
    this.lastTime = performance.now();
  }

  private bindInput(): void {
    this.canvas.addEventListener('click', (e) => {
      if (!this.visible) return;
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      let hitIdx = -1;
      let bestDist = 42;
      for (let i = 0; i < this.nodePositions.length; i++) {
        const node = this.nodePositions[i];
        const d = Math.hypot(node.x - x, node.y - y);
        if (d < bestDist) {
          bestDist = d;
          hitIdx = i;
        }
      }
      if (hitIdx >= 0) {
        this.onSelectPlanetNode(hitIdx);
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
    activePlanetIdx: number,
    targetPlanetIdx: number,
    conqueredCities: string[],
    defendedZones: string[],
    previewPlanet: PlanetId | null,
    previewGalaxy: boolean,
    planetPendingCoins: number[] = []
  ): void {
    this.activePlanetIdx = activePlanetIdx;
    this.targetPlanetIdx = targetPlanetIdx;
    this.conqueredCities = conqueredCities;
    this.defendedZones = defendedZones;
    this.previewPlanet = previewPlanet;
    this.previewGalaxy = previewGalaxy;
    this.planetPendingCoins = planetPendingCoins;
  }

  private isNodeUnlocked(idx: number): boolean {
    if (this.previewGalaxy) return true;
    const p = CAMPAIGN_PLANETS[idx];
    if (!p) return false;
    return (
      isPlanetUnlocked(idx, this.conqueredCities, this.defendedZones) ||
      this.previewPlanet === p.id
    );
  }

  private loop = (now: number): void => {
    if (!this.visible) {
      this.animRaf = 0;
      return;
    }
    this.animRaf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.clock += dt;

    this.render();
  };

  private render(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.width / dpr;
    const h = this.canvas.height / dpr;
    if (w <= 0 || h <= 0) return;

    const ctx = this.ctx;
    const bgGrad = ctx.createRadialGradient(w * 0.52, h * 0.48, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
    bgGrad.addColorStop(0, '#131d3b');
    bgGrad.addColorStop(0.55, '#090f24');
    bgGrad.addColorStop(1, '#030612');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle galactic nebula haze
    const neb = ctx.createLinearGradient(0, h * 0.85, w, h * 0.15);
    neb.addColorStop(0, 'rgba(56, 189, 248, 0.08)');
    neb.addColorStop(0.5, 'rgba(139, 92, 246, 0.10)');
    neb.addColorStop(1, 'rgba(249, 115, 22, 0.07)');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, w, h);

    // Twinkling stars
    for (const s of this.stars) {
      const alpha = 0.3 + 0.55 * (0.5 + 0.5 * Math.sin(this.clock * s.speed + s.phase));
      ctx.fillStyle = `rgba(226, 232, 240, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(s.nx * w, s.ny * h, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const nodes = CAMPAIGN_PLANETS.map((planet, idx) => {
      const [nx, ny] = PLANET_LAYOUT[idx] ?? [0.2 + idx * 0.2, 0.5];
      return {
        planet,
        idx,
        x: nx * w,
        y: ny * h,
        r: idx === 3 ? 25 : 22
      };
    });
    this.nodePositions = nodes.map((n) => ({ x: n.x, y: n.y, r: n.r }));

    // Hyperspace lanes between planets
    for (let i = 0; i < nodes.length - 1; i++) {
      const a = nodes[i];
      const b = nodes[i + 1];
      const routeOpen = this.isNodeUnlocked(i + 1);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      const midX = (a.x + b.x) * 0.5;
      const midY = (a.y + b.y) * 0.5 + (i % 2 === 0 ? -24 : 24);
      ctx.quadraticCurveTo(midX, midY, b.x, b.y);
      ctx.setLineDash([7, 5]);
      ctx.lineDashOffset = routeOpen ? -this.clock * 22 : 0;
      ctx.lineWidth = routeOpen ? 2.4 : 1.5;
      ctx.strokeStyle = routeOpen ? 'rgba(56, 189, 248, 0.72)' : 'rgba(100, 116, 139, 0.42)';
      ctx.stroke();
      ctx.restore();
    }

    // Planet spheres + rings + labels
    const pulse = 1 + Math.sin(this.clock * 4) * 0.06;
    for (const n of nodes) {
      const unlocked = this.isNodeUnlocked(n.idx);
      const owned = isPlanetConquered(n.planet, this.conqueredCities, this.defendedZones);
      const isCurrent = n.idx === this.activePlanetIdx;
      const isSelected = n.idx === this.targetPlanetIdx;
      const zonesDone = getPlanetConqueredZonesCount(n.planet, this.conqueredCities);

      // Atmosphere halo
      const haloColor =
        '#' + n.planet.biome.globeAtmosphere.toString(16).padStart(6, '0');
      const halo = ctx.createRadialGradient(n.x, n.y, n.r * 0.5, n.x, n.y, n.r * 1.9);
      halo.addColorStop(0, unlocked ? `${haloColor}66` : 'rgba(51, 65, 85, 0.25)');
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r * 1.9, 0, Math.PI * 2);
      ctx.fill();

      // Target reticle if selected
      if (isSelected) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(n.x, n.y, (n.r + 8) * pulse, 0, Math.PI * 2);
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.restore();
      } else if (isCurrent) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 5, 0, Math.PI * 2);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      // Shaded sphere body
      const sphereGrad = ctx.createRadialGradient(
        n.x - n.r * 0.35,
        n.y - n.r * 0.35,
        n.r * 0.15,
        n.x,
        n.y,
        n.r
      );
      if (unlocked) {
        sphereGrad.addColorStop(0, '#ffffff');
        sphereGrad.addColorStop(0.25, n.planet.biome.globePrimary);
        sphereGrad.addColorStop(0.85, n.planet.biome.globeSecondary);
        sphereGrad.addColorStop(1, '#090d1a');
      } else {
        sphereGrad.addColorStop(0, '#64748b');
        sphereGrad.addColorStop(0.45, '#334155');
        sphereGrad.addColorStop(1, '#0f172a');
      }

      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fillStyle = sphereGrad;
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = unlocked ? 'rgba(255,255,255,0.45)' : 'rgba(100,116,139,0.5)';
      ctx.stroke();

      // Signature orbital ring on Nexo Zero
      if (n.planet.id === 'nexo') {
        ctx.save();
        ctx.translate(n.x, n.y);
        ctx.rotate(-0.35);
        ctx.beginPath();
        ctx.ellipse(0, 0, n.r * 1.55, n.r * 0.42, 0, 0, Math.PI * 2);
        ctx.strokeStyle = unlocked ? 'rgba(192, 132, 252, 0.85)' : 'rgba(100, 116, 139, 0.45)';
        ctx.lineWidth = 2.1;
        ctx.stroke();
        ctx.restore();
      }

      // Planet name & status pill
      const label = `${n.idx + 1}. ${n.planet.name}`;
      const subLabel = owned
        ? `👑 TUYO · 12/12`
        : isCurrent
          ? `📍 AQUÍ · ${zonesDone}/12`
          : unlocked
            ? `🚀 LISTO · ${zonesDone}/12`
            : `🔒 BLOQUEADO`;
      ctx.font = '800 10.5px "Segoe UI", system-ui, sans-serif';
      const titleW = ctx.measureText(label).width;
      ctx.font = '700 9px "Segoe UI", system-ui, sans-serif';
      const subW = ctx.measureText(subLabel).width;
      const boxW = Math.max(titleW, subW) + 16;
      const boxH = 30;
      const labelY = Math.min(h - 22, n.y + n.r + 22);

      ctx.fillStyle = isSelected
        ? 'rgba(15, 23, 42, 0.96)'
        : 'rgba(15, 23, 42, 0.85)';
      ctx.beginPath();
      ctx.roundRect(n.x - boxW / 2, labelY - boxH / 2, boxW, boxH, 8);
      ctx.fill();
      ctx.lineWidth = isSelected ? 1.8 : 1.1;
      ctx.strokeStyle = isSelected ? '#facc15' : owned ? '#38bdf8' : unlocked ? '#64748b' : '#334155';
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 10.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = unlocked ? '#f8fafc' : '#94a3b8';
      ctx.fillText(label, n.x, labelY - 5.5);

      ctx.font = '700 9px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = owned ? '#fde047' : isCurrent ? '#7dd3fc' : unlocked ? '#86efac' : '#64748b';
      ctx.fillText(subLabel, n.x, labelY + 6.5);

      const pending = this.planetPendingCoins[n.idx] ?? 0;
      if (unlocked && pending > 0) {
        const badgeText = `🏦 +${pending}$`;
        ctx.font = '800 9.5px "Segoe UI", system-ui, sans-serif';
        const bw = ctx.measureText(badgeText).width + 12;
        const bh = 18;
        const by = Math.max(16, n.y - n.r - 18);
        ctx.fillStyle = 'rgba(113, 63, 18, 0.94)';
        ctx.beginPath();
        ctx.roundRect(n.x - bw / 2, by - bh / 2, bw, bh, 9);
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = '#facc15';
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.fillText(badgeText, n.x, by + 0.5);
      }
    }
  }

  public dispose(): void {
    cancelAnimationFrame(this.animRaf);
  }
}
