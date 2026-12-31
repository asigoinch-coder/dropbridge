import '@fontsource/chakra-petch/600.css';
import '@fontsource/chakra-petch/700.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import { LastBridgeEngine } from '../src/game/engine';
import { initI18n, setLanguage } from '../src/game/i18n';
import { SkinShowcase } from '../src/game/skinShowcase';
import { MARINE_SKINS, type HudSnapshot, type MarineSkinDef } from '../src/game/types';

type TrailerLang = 'es' | 'en';

const W = 1080;
const H = 1920;
const DURATION = 30.0;
const FONT_DISPLAY = '"Chakra Petch", "Segoe UI", system-ui, sans-serif';
const FONT_BODY = '"Inter", "Segoe UI", system-ui, sans-serif';

const stageCanvas = document.getElementById('stage') as HTMLCanvasElement;
const stageCtx = stageCanvas.getContext('2d')!;
const engineCanvas = document.getElementById('engine-canvas') as HTMLCanvasElement;
const showcaseHost = document.getElementById('showcase-host') as HTMLDivElement;
const selectLang = document.getElementById('select-lang') as HTMLSelectElement;
const btnPlay = document.getElementById('btn-play-trailer') as HTMLButtonElement;
const btnRecord = document.getElementById('btn-record-trailer') as HTMLButtonElement;
const statusEl = document.getElementById('status')!;

btnPlay.disabled = true;
btnRecord.disabled = true;

let latestHud: HudSnapshot | null = null;
let engineReady = false;
let iconImg: HTMLImageElement | null = null;
let comicsImg: HTMLImageElement | null = null;
let galaxyImg: HTMLImageElement | null = null;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// ---------------------------------------------------------------------------
// 128 BPM Sci-Fi Action Soundtrack (WebAudio -> MediaStreamDestination)
// ---------------------------------------------------------------------------
interface TrailerAudio {
  stream: MediaStream;
  resume: () => Promise<void>;
  tick: (elapsed: number, isOutro: boolean) => void;
  whoosh: () => void;
  outroChord: () => void;
  stop: () => void;
}

function createTrailerAudio(monitorSpeakers: boolean): TrailerAudio {
  const ctx = new AudioContext();
  const dest = ctx.createMediaStreamDestination();
  const master = ctx.createGain();
  master.gain.value = 0.28;
  master.connect(dest);
  if (monitorSpeakers) master.connect(ctx.destination);

  const noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.35), ctx.sampleRate);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  // Driving D minor sci-fi bass & heroic arpeggio notes (Hz)
  const bassSeq = [73.42, 73.42, 87.31, 73.42, 58.27, 58.27, 65.41, 65.41];
  const arpSeq = [293.66, 349.23, 440.0, 523.25, 440.0, 349.23, 392.0, 466.16, 293.66, 440.0, 587.33, 523.25, 466.16, 440.0, 349.23, 329.63];
  let lastStep = -1;

  const playTone = (
    freq: number,
    dur: number,
    vol: number,
    type: OscillatorType,
    filterHz = 1800
  ) => {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterHz, now);
    gain.gain.setValueAtTime(0.0008, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  };

  const kick = () => {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    gain.gain.setValueAtTime(0.65, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + 0.18);
  };

  const hat = (vol: number, dur: number) => {
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6200, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(master);
    src.start(now);
    src.stop(now + dur + 0.01);
  };

  const whoosh = () => {
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(280, now);
    bp.frequency.exponentialRampToValueAtTime(3200, now + 0.2);
    bp.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.32, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(master);
    src.start(now);
    src.stop(now + 0.3);
    playTone(110, 0.26, 0.28, 'sawtooth', 420);
  };

  const outroChord = () => {
    [146.83, 220.0, 293.66, 369.99, 440.0].forEach((f) => {
      playTone(f, 2.2, 0.16, 'sawtooth', 1650);
      playTone(f * 0.5, 2.2, 0.12, 'triangle', 600);
    });
  };

  const tick = (elapsed: number, isOutro: boolean) => {
    const step = Math.floor(elapsed * (128 / 60) * 4); // 16th notes @ 128 BPM
    if (step === lastStep || isOutro) return;
    lastStep = step;

    if (step % 4 === 0) kick();
    if (step % 8 === 4) hat(0.18, 0.11);
    else if (step % 2 === 1) hat(0.055, 0.045);

    if (step % 2 === 0) {
      const bFreq = bassSeq[Math.floor(step / 4) % bassSeq.length];
      playTone(bFreq, 0.18, 0.22, 'sawtooth', 520);
    }
    const aFreq = arpSeq[step % arpSeq.length];
    playTone(aFreq, 0.14, 0.095, 'triangle', 2600);
  };

  return {
    stream: dest.stream,
    resume: () => ctx.resume(),
    tick,
    whoosh,
    outroChord,
    stop: () => {
      void ctx.close();
    }
  };
}

// ---------------------------------------------------------------------------
// Localized Copy & Segment Schedule (30.0s total)
// ---------------------------------------------------------------------------
interface SegCopy {
  badge: string;
  h1: string;
  h2: string;
  foot: string;
}

interface TrailerSeg {
  start: number;
  end: number;
  kind: 'runner' | 'boss' | 'siege' | 'td' | 'space' | 'skins' | 'story_trust' | 'outro';
  top: string;
  mid: string;
  bot: string;
  accent: string;
  glow: string;
  es: SegCopy;
  en: SegCopy;
}

const SEGMENTS: TrailerSeg[] = [
  {
    start: 0.0,
    end: 4.5,
    kind: 'runner',
    top: '#0a1428',
    mid: '#151c2e',
    bot: '#2b180a',
    accent: '#fbbf24',
    glow: 'rgba(245, 158, 11, 0.34)',
    es: { badge: '◆ ACCIÓN 3D A UNA MANO ◆', h1: 'DROPBRIDGE', h2: 'MULTIPLICA TU ESCUADRÓN', foot: 'Puertas tácticas · Armas evolutivas · Acción sin freno' },
    en: { badge: '◆ ONE-HAND 3D ACTION ◆', h1: 'DROPBRIDGE', h2: 'MULTIPLY YOUR SQUAD', foot: 'Tactical gates · Weapon upgrades · Non-stop action' }
  },
  {
    start: 4.5,
    end: 8.5,
    kind: 'boss',
    top: '#1a0a16',
    mid: '#280d14',
    bot: '#380f12',
    accent: '#fb923c',
    glow: 'rgba(239, 68, 68, 0.38)',
    es: { badge: '◆ DUELOS CONTRA COLOSOS ◆', h1: 'DERROTA A', h2: 'JEFES ÉPICOS', foot: 'Titán Infernal · Patrones únicos · 4 planetas' },
    en: { badge: '◆ COLOSSAL SHOWDOWNS ◆', h1: 'DEFEAT EPIC', h2: 'BOSSES', foot: 'Infernal Titan · Unique attacks · 4 planets' }
  },
  {
    start: 8.5,
    end: 12.0,
    kind: 'siege',
    top: '#0e1424',
    mid: '#181c2c',
    bot: '#2a1610',
    accent: '#60a5fa',
    glow: 'rgba(59, 130, 246, 0.36)',
    es: { badge: '◆ BATALLA TÁCTICA ◆', h1: 'ASEDIA', h2: 'CIUDADELAS', foot: 'Marines · Escopeteros · Motos · Artilleros' },
    en: { badge: '◆ TACTICAL ASSAULT ◆', h1: 'SIEGE ENEMY', h2: 'CITADELS', foot: 'Marines · Shotgunners · Bikes · Gunners' }
  },
  {
    start: 12.0,
    end: 15.5,
    kind: 'td',
    top: '#07172b',
    mid: '#0a2038',
    bot: '#0c2944',
    accent: '#38bdf8',
    glow: 'rgba(14, 165, 233, 0.38)',
    es: { badge: '◆ DEFENSA DE CAPITALES ◆', h1: 'CONSTRUYE', h2: 'TORRETAS 3D', foot: 'Gatling · Criogénicas · Morteros · Barricadas' },
    en: { badge: '◆ CAPITAL DEFENSE ◆', h1: 'BUILD 3D', h2: 'TURRETS', foot: 'Gatling · Cryo · Mortars · Barricades' }
  },
  {
    start: 15.5,
    end: 19.0,
    kind: 'space',
    top: '#050819',
    mid: '#140c2d',
    bot: '#260d1c',
    accent: '#facc15',
    glow: 'rgba(99, 102, 241, 0.38)',
    es: { badge: '◆ 4 PLANETAS · 48 SECTORES ◆', h1: 'PILOTA EN EL', h2: 'HIPERESPACIO', foot: 'Valkar-IV · Kryos-9 · Pyros-Prime · Nexo Zero' },
    en: { badge: '◆ 4 PLANETS · 48 SECTORS ◆', h1: 'FLY THROUGH', h2: 'HYPERSPACE', foot: 'Valkar-IV · Kryos-9 · Pyros-Prime · Nexo Zero' }
  },
  {
    start: 19.0,
    end: 23.2,
    kind: 'skins',
    top: '#140d28',
    mid: '#1f1635',
    bot: '#2d1f09',
    accent: '#fcd34d',
    glow: 'rgba(234, 179, 8, 0.36)',
    es: { badge: '◆ PERSONALIZA TU ESCUADRÓN ◆', h1: 'SKINS 3D', h2: 'SIN PAGAR', foot: 'Vitrina 360° · Gánalas jugando con monedas' },
    en: { badge: '◆ CUSTOMIZE YOUR SQUAD ◆', h1: '3D SKINS', h2: '100% FREE', foot: '360° showcase · Unlock purely with coins' }
  },
  {
    start: 23.2,
    end: 26.4,
    kind: 'story_trust',
    top: '#071b1c',
    mid: '#0b222a',
    bot: '#06131c',
    accent: '#34d399',
    glow: 'rgba(52, 211, 153, 0.34)',
    es: { badge: '◆ TODO INCLUIDO · GRATIS ◆', h1: 'HISTORIA Y', h2: 'CERO TRAMPAS', foot: '12 capítulos de cómic · 20 idiomas · Offline' },
    en: { badge: '◆ ALL INCLUDED · FREE ◆', h1: 'STORY &', h2: 'ZERO TRICKS', foot: '12 comic chapters · 20 languages · Offline' }
  },
  {
    start: 26.4,
    end: 30.0,
    kind: 'outro',
    top: '#071022',
    mid: '#0e2040',
    bot: '#1a120a',
    accent: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.42)',
    es: { badge: '', h1: '', h2: '', foot: '' },
    en: { badge: '', h1: '', h2: '', foot: '' }
  }
];

const SHOWCASE_SKINS: MarineSkinDef[] = MARINE_SKINS.filter((s) => s.id !== 'vanguard');
const SKIN_LABELS: Record<string, { esName: string; enName: string; esBonus: string; enBonus: string; esRarity: string; enRarity: string }> = {
  desert_commando: { esName: 'COMANDO DUNA', enName: 'DUNE COMMANDO', esBonus: '+20% DAÑO EN VALKAR-IV', enBonus: '+20% DMG ON VALKAR-IV', esRarity: 'RARA', enRarity: 'RARE' },
  arctic_ghost: { esName: 'ESPECTRO GLACIAL', enName: 'GLACIAL SPECTER', esBonus: '+20% DAÑO EN KRYOS-9', enBonus: '+20% DMG ON KRYOS-9', esRarity: 'RARA', enRarity: 'RARE' },
  crimson_ops: { esName: 'OPERACIONES CARMESÍ', enName: 'CRIMSON OPS', esBonus: '+20% DAÑO EN PYROS-PRIME', enBonus: '+20% DMG ON PYROS-PRIME', esRarity: 'ÉPICA', enRarity: 'EPIC' },
  cyber_ronin: { esName: 'RONIN CUÁNTICO', enName: 'QUANTUM RONIN', esBonus: '+20% DAÑO EN NEXO ZERO', enBonus: '+20% DMG ON NEXO ZERO', esRarity: 'ÉPICA', enRarity: 'EPIC' },
  golden_commander: { esName: 'COMANDANTE DORADO', enName: 'GOLDEN COMMANDER', esBonus: '+50% DAÑO EN TODOS LOS MAPAS', enBonus: '+50% DMG ON ALL MAPS', esRarity: 'LEGENDARIA', enRarity: 'LEGENDARY' }
};

// ---------------------------------------------------------------------------
// Drawing Helpers
// ---------------------------------------------------------------------------
const bgCache = new Map<TrailerSeg['kind'], HTMLCanvasElement>();

function getCachedBackdrop(seg: TrailerSeg): HTMLCanvasElement {
  const existing = bgCache.get(seg.kind);
  if (existing) return existing;

  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const cx = c.getContext('2d')!;
  const g = cx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, seg.top);
  g.addColorStop(0.52, seg.mid);
  g.addColorStop(1, seg.bot);
  cx.fillStyle = g;
  cx.fillRect(0, 0, W, H);

  const rg = cx.createRadialGradient(W / 2, H * 0.54, 40, W / 2, H * 0.54, 720);
  rg.addColorStop(0, seg.glow);
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  cx.fillStyle = rg;
  cx.fillRect(0, 0, W, H);

  cx.strokeStyle = `${seg.accent}1a`;
  cx.lineWidth = 2;
  for (let x = 96; x < W; x += 96) {
    cx.beginPath();
    cx.moveTo(x, 0);
    cx.lineTo(x, 540);
    cx.stroke();
  }
  for (let y = 96; y < 540; y += 96) {
    cx.beginPath();
    cx.moveTo(0, y);
    cx.lineTo(W, y);
    cx.stroke();
  }
  cx.strokeStyle = `${seg.accent}2e`;
  cx.lineWidth = 3;
  cx.beginPath();
  cx.ellipse(W / 2, 180, 740, 340, 0, 0, Math.PI * 2);
  cx.stroke();
  cx.beginPath();
  cx.ellipse(W / 2, 1860, 680, 300, 0, 0, Math.PI * 2);
  cx.stroke();

  bgCache.set(seg.kind, c);
  return c;
}

function drawBackdrop(seg: TrailerSeg, _elapsed: number): void {
  stageCtx.drawImage(getCachedBackdrop(seg), 0, 0);
}

function drawHeader(copy: SegCopy, accent: string, localT: number): void {
  const enter = Math.min(1, localT * 4.5);
  const scale = 0.88 + enter * 0.12;
  const slideY = (1 - enter) * -28;

  stageCtx.save();
  stageCtx.translate(W / 2, 195 + slideY);
  stageCtx.scale(scale, scale);

  // Pill badge
  stageCtx.font = `700 26px ${FONT_DISPLAY}`;
  const bw = Math.min(940, stageCtx.measureText(copy.badge).width + 76);
  stageCtx.fillStyle = 'rgba(6, 12, 26, 0.85)';
  stageCtx.beginPath();
  stageCtx.roundRect(-bw / 2, -124, bw, 58, 29);
  stageCtx.fill();
  stageCtx.strokeStyle = accent;
  stageCtx.lineWidth = 3;
  stageCtx.stroke();
  stageCtx.fillStyle = accent;
  stageCtx.textAlign = 'center';
  stageCtx.textBaseline = 'middle';
  stageCtx.fillText(copy.badge, 0, -95);

  // Two-line heroic headline
  stageCtx.font = `700 84px ${FONT_DISPLAY}`;
  stageCtx.fillStyle = 'rgba(2, 6, 23, 0.78)';
  stageCtx.fillText(copy.h1, 0, -10, 990);
  stageCtx.fillStyle = '#f8fafc';
  stageCtx.fillText(copy.h1, 0, -16, 990);

  const h2Size = copy.h2.length > 18 ? 62 : 76;
  stageCtx.font = `700 ${h2Size}px ${FONT_DISPLAY}`;
  stageCtx.fillStyle = 'rgba(2, 6, 23, 0.78)';
  stageCtx.fillText(copy.h2, 0, 74, 990);
  stageCtx.fillStyle = accent;
  stageCtx.fillText(copy.h2, 0, 68, 990);

  stageCtx.restore();
}

function drawFooter(text: string, accent: string): void {
  stageCtx.save();
  stageCtx.font = `700 26px ${FONT_BODY}`;
  const fw = Math.min(990, stageCtx.measureText(text).width + 78);
  const fx = (W - fw) / 2;
  const fy = 1796;
  stageCtx.fillStyle = 'rgba(6, 12, 26, 0.86)';
  stageCtx.beginPath();
  stageCtx.roundRect(fx, fy, fw, 66, 33);
  stageCtx.fill();
  stageCtx.strokeStyle = `${accent}b0`;
  stageCtx.lineWidth = 3;
  stageCtx.stroke();
  stageCtx.fillStyle = '#f1f5f9';
  stageCtx.textAlign = 'center';
  stageCtx.textBaseline = 'middle';
  stageCtx.fillText(text, W / 2, fy + 34, 940);
  stageCtx.restore();
}

function drawHudOverlayInsidePhone(ix: number, iy: number, iw: number, snap: HudSnapshot, kind: TrailerSeg['kind'], lang: TrailerLang): void {
  stageCtx.save();
  // Compact sleek top status pill matching Dropbridge HUD
  const barY = iy + 18;
  stageCtx.fillStyle = 'rgba(7, 13, 27, 0.84)';
  stageCtx.beginPath();
  stageCtx.roundRect(ix + 18, barY, iw - 36, 56, 28);
  stageCtx.fill();
  stageCtx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  stageCtx.lineWidth = 2;
  stageCtx.stroke();

  stageCtx.font = `700 22px ${FONT_DISPLAY}`;
  stageCtx.textBaseline = 'middle';
  stageCtx.textAlign = 'left';
  stageCtx.fillStyle = '#facc15';
  const leftLabel =
    kind === 'space'
      ? (lang === 'es' ? 'HIPERESPACIO' : 'HYPERSPACE')
      : kind === 'td'
        ? `KRYOS-9 · TD ${snap.tdWave}/${snap.tdMaxWaves}`
        : snap.planetName.toUpperCase();
  stageCtx.fillText(leftLabel, ix + 40, barY + 29, 290);

  // Progress bar in center
  const pX = ix + iw * 0.42;
  const pW = iw * 0.34;
  stageCtx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  stageCtx.beginPath();
  stageCtx.roundRect(pX, barY + 19, pW, 18, 9);
  stageCtx.fill();
  const fillRatio = Math.max(0.12, Math.min(1, snap.progress || 0.45));
  const pg = stageCtx.createLinearGradient(pX, 0, pX + pW, 0);
  pg.addColorStop(0, '#0284c7');
  pg.addColorStop(1, '#facc15');
  stageCtx.fillStyle = pg;
  stageCtx.beginPath();
  stageCtx.roundRect(pX, barY + 19, pW * fillRatio, 18, 9);
  stageCtx.fill();

  // Right metric
  stageCtx.textAlign = 'right';
  stageCtx.fillStyle = '#fde047';
  const rightTxt =
    kind === 'space'
      ? `🛡 ${snap.spaceHull}/${snap.spaceMaxHull}`
      : kind === 'runner' || kind === 'boss'
        ? `👥 ${snap.squadCount}`
        : `★ ${snap.score}`;
  stageCtx.fillText(rightTxt, ix + iw - 40, barY + 29);

  // Secondary live combat bars
  if (kind === 'boss' && snap.bossActive) {
    const by = barY + 70;
    stageCtx.fillStyle = 'rgba(20, 8, 12, 0.86)';
    stageCtx.beginPath();
    stageCtx.roundRect(ix + 24, by, iw - 48, 42, 14);
    stageCtx.fill();
    const r = Math.max(0.05, Math.min(1, snap.bossHp / Math.max(1, snap.bossMaxHp)));
    stageCtx.fillStyle = '#ef4444';
    stageCtx.beginPath();
    stageCtx.roundRect(ix + 28, by + 4, (iw - 56) * r, 34, 11);
    stageCtx.fill();
    stageCtx.fillStyle = '#fff';
    stageCtx.font = `700 20px ${FONT_DISPLAY}`;
    stageCtx.textAlign = 'left';
    stageCtx.fillText((snap.bossIntroName || 'TITÁN INFERNAL').toUpperCase(), ix + 44, by + 22);
    stageCtx.textAlign = 'right';
    stageCtx.fillText(String(Math.max(0, Math.round(snap.bossHp))), ix + iw - 44, by + 22);
  } else if (kind === 'siege') {
    const by = barY + 70;
    const hw = (iw - 62) / 2;
    const vr = Math.max(0.05, Math.min(1, snap.vanguardHp / Math.max(1, snap.vanguardMaxHp)));
    const br = Math.max(0.05, Math.min(1, snap.bastionHp / Math.max(1, snap.bastionMaxHp)));
    stageCtx.fillStyle = 'rgba(10, 18, 32, 0.85)';
    stageCtx.beginPath();
    stageCtx.roundRect(ix + 24, by, hw, 36, 10);
    stageCtx.fill();
    stageCtx.fillStyle = '#38bdf8';
    stageCtx.beginPath();
    stageCtx.roundRect(ix + 26, by + 2, (hw - 4) * vr, 32, 8);
    stageCtx.fill();
    stageCtx.fillStyle = 'rgba(28, 10, 14, 0.85)';
    stageCtx.beginPath();
    stageCtx.roundRect(ix + 38 + hw, by, hw, 36, 10);
    stageCtx.fill();
    stageCtx.fillStyle = '#ef4444';
    stageCtx.beginPath();
    stageCtx.roundRect(ix + 40 + hw, by + 2, (hw - 4) * br, 32, 8);
    stageCtx.fill();
  }
  stageCtx.restore();
}

function drawPhoneFrame(
  accent: string,
  zoom: number,
  drawContent: (ix: number, iy: number, iw: number, ih: number) => void
): { fx: number; fy: number; fw: number; fh: number } {
  const fw = 770;
  const fh = 1352;
  const pad = 14;
  const cx = W / 2;
  const cy = 1044;

  stageCtx.save();
  stageCtx.translate(cx, cy);
  stageCtx.scale(zoom, zoom);

  // Fast fake outer shadow layers (avoids expensive per-frame 46px shadowBlur readback)
  stageCtx.fillStyle = 'rgba(0, 0, 0, 0.24)';
  stageCtx.beginPath();
  stageCtx.roundRect(-fw / 2 - 14, -fh / 2 - 2, fw + 28, fh + 28, 58);
  stageCtx.fill();
  stageCtx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  stageCtx.beginPath();
  stageCtx.roundRect(-fw / 2 - 6, -fh / 2 + 4, fw + 12, fh + 12, 50);
  stageCtx.fill();

  stageCtx.fillStyle = '#050914';
  stageCtx.beginPath();
  stageCtx.roundRect(-fw / 2, -fh / 2, fw, fh, 46);
  stageCtx.fill();
  stageCtx.strokeStyle = accent;
  stageCtx.lineWidth = 5;
  stageCtx.stroke();

  const ix = -fw / 2 + pad;
  const iy = -fh / 2 + pad;
  const iw = fw - pad * 2;
  const ih = fh - pad * 2;
  stageCtx.save();
  stageCtx.beginPath();
  stageCtx.roundRect(ix, iy, iw, ih, 34);
  stageCtx.clip();
  drawContent(ix, iy, iw, ih);
  stageCtx.restore();

  stageCtx.restore();
  return { fx: cx - fw / 2, fy: cy - fh / 2, fw, fh };
}

function drawImageCover(img: HTMLImageElement, x: number, y: number, w: number, h: number, scale = 1): void {
  const sr = img.width / img.height;
  const dr = w / h;
  let dw = w;
  let dh = h;
  if (sr > dr) {
    dh = h;
    dw = dh * sr;
  } else {
    dw = w;
    dh = dw / sr;
  }
  dw *= scale;
  dh *= scale;
  stageCtx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

// ---------------------------------------------------------------------------
// Init Engine & Showcase
// ---------------------------------------------------------------------------
const engine = new LastBridgeEngine(
  engineCanvas,
  (snap) => {
    latestHud = snap;
    if (snap.assetsReady && !engineReady) {
      engineReady = true;
      engine.resize();
      btnPlay.disabled = false;
      btnRecord.disabled = false;
      statusEl.textContent = '✅ Estudio listo. Pulsa "Grabar y guardar MP4" para generar el tráiler.';
    }
  },
  () => {}
);

const showcase = new SkinShowcase(showcaseHost, true);

void (async () => {
  await initI18n();
  await document.fonts.ready;
  [iconImg, comicsImg, galaxyImg] = await Promise.all([
    loadImage('/store-assets/play-store-icon-512.png'),
    loadImage('/store-assets/raw/08.png'),
    loadImage('/store-assets/raw/05.png')
  ]);
  drawBackdrop(SEGMENTS[0], 0);
  drawHeader(SEGMENTS[0].es, SEGMENTS[0].accent, 1);
  drawFooter(SEGMENTS[0].es.foot, SEGMENTS[0].accent);
})();

function waitRafs(n: number): Promise<void> {
  return new Promise((resolve) => {
    let left = n;
    const step = () => {
      left -= 1;
      if (left <= 0) resolve();
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

let scenesWarmed = false;

async function prewarmAllScenes(): Promise<void> {
  if (scenesWarmed) return;
  statusEl.textContent = '⚙️ Precalentando shaders 3D y skins para 60 FPS sin tirones...';
  engine.resize();
  const warmOrder: Array<'boss' | 'siege' | 'td' | 'space' | 'runner'> = ['boss', 'siege', 'td', 'space', 'runner'];
  for (const m of warmOrder) {
    engine.studioSwitchScene(m);
    await waitRafs(3);
  }
  showcase.open(SHOWCASE_SKINS[0], SHOWCASE_SKINS[0].id);
  await waitRafs(3);
  for (const sk of SHOWCASE_SKINS) {
    showcase.setSkin(sk);
    await waitRafs(2);
  }
  showcase.close();
  engine.studioSwitchScene('runner');
  await new Promise((r) => setTimeout(r, 450));
  for (const seg of SEGMENTS) {
    getCachedBackdrop(seg);
  }
  scenesWarmed = true;
}

// ---------------------------------------------------------------------------
// Main Trailer Runner & Recorder
// ---------------------------------------------------------------------------
async function runTrailer(recordToDisk: boolean): Promise<void> {
  if (!engineReady) return;
  btnPlay.disabled = true;
  btnRecord.disabled = true;

  const lang = selectLang.value as TrailerLang;
  await setLanguage(lang);
  await document.fonts.ready;

  // Pre-warm all 5 scenes, all 5 3D skins & cached backdrops before recording starts
  await prewarmAllScenes();
  engine.studioSwitchScene('runner');
  await new Promise((r) => setTimeout(r, 550));

  const audio = createTrailerAudio(!recordToDisk);
  await audio.resume();

  let recorder: MediaRecorder | null = null;
  const chunks: Blob[] = [];
  let ext: 'mp4' | 'webm' = 'mp4';

  if (recordToDisk) {
    const vStream = stageCanvas.captureStream(30);
    const combined = new MediaStream([
      ...vStream.getVideoTracks(),
      ...audio.stream.getAudioTracks()
    ]);
    const candidates: Array<{ mime: string; ext: 'mp4' | 'webm' }> = [
      { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
      { mime: 'video/mp4', ext: 'mp4' },
      { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
      { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
      { mime: 'video/webm', ext: 'webm' }
    ];
    const picked = candidates.find((c) => MediaRecorder.isTypeSupported(c.mime)) ?? candidates[candidates.length - 1];
    ext = picked.ext;
    recorder = new MediaRecorder(combined, {
      mimeType: picked.mime,
      videoBitsPerSecond: 6_500_000
    });
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.start(250);
    statusEl.textContent = `🎬 Grabando [${lang.toUpperCase()}] (${picked.mime}) — 0 / ${DURATION}s`;
  } else {
    statusEl.textContent = `▶️ Vista previa [${lang.toUpperCase()}]...`;
  }

  let activeSegIdx = 0;
  let activeSkinIdx = -1;
  let flashAlpha = 0.28;
  let zoomPunch = 0.03;
  let outroChordPlayed = false;
  let pausedTotalMs = 0;
  let switching = false;

  const startMs = performance.now();
  let prevMs = startMs;

  await new Promise<void>((resolve) => {
    const frame = (nowMs: number) => {
      if (switching) return;
      const elapsed = (nowMs - startMs - pausedTotalMs) / 1000;
      const dt = Math.min(0.05, Math.max(0.008, (nowMs - prevMs) / 1000));
      prevMs = nowMs;

      if (elapsed >= DURATION) {
        resolve();
        return;
      }

      const segIdx = Math.max(0, SEGMENTS.findIndex((s) => elapsed >= s.start && elapsed < s.end));
      const seg = SEGMENTS[segIdx];
      const localT = elapsed - seg.start;
      const copy = lang === 'es' ? seg.es : seg.en;

      if (segIdx !== activeSegIdx) {
        activeSegIdx = segIdx;
        flashAlpha = segIdx === 0 ? 0.35 : 0.72;
        zoomPunch = 0.04;
        if (segIdx > 0 && seg.kind !== 'outro') audio.whoosh();

        if (seg.kind === 'runner' || seg.kind === 'boss' || seg.kind === 'siege' || seg.kind === 'td' || seg.kind === 'space' || seg.kind === 'skins') {
          switching = true;
          const pauseStart = performance.now();
          if (recorder && recorder.state === 'recording') {
            try { recorder.pause(); } catch {}
          }
          if (seg.kind === 'skins') {
            activeSkinIdx = 0;
            showcase.open(SHOWCASE_SKINS[0], SHOWCASE_SKINS[0].id);
          } else {
            showcase.close();
            engine.studioSwitchScene(seg.kind);
          }
          void waitRafs(2).then(() => {
            pausedTotalMs += performance.now() - pauseStart;
            prevMs = performance.now();
            if (recorder && recorder.state === 'paused') {
              try { recorder.resume(); } catch {}
            }
            switching = false;
            requestAnimationFrame(frame);
          });
          return;
        }
        if (seg.kind === 'outro' && !outroChordPlayed) {
          outroChordPlayed = true;
          showcase.close();
          audio.outroChord();
        }
      }

      audio.tick(elapsed, seg.kind === 'outro');

      flashAlpha = Math.max(0, flashAlpha - dt * 2.4);
      zoomPunch = Math.max(0, zoomPunch - dt * 0.14);

      drawBackdrop(seg, elapsed);

      if (seg.kind === 'runner' || seg.kind === 'boss' || seg.kind === 'siege' || seg.kind === 'td' || seg.kind === 'space') {
        drawHeader(copy, seg.accent, localT);
        drawPhoneFrame(seg.accent, 1 + zoomPunch, (ix, iy, iw, ih) => {
          stageCtx.drawImage(engineCanvas, ix, iy, iw, ih);
          if (latestHud) {
            drawHudOverlayInsidePhone(ix, iy, iw, latestHud, seg.kind, lang);
          }
        });
        drawFooter(copy.foot, seg.accent);
      } else if (seg.kind === 'skins') {
        const skinSlice = (seg.end - seg.start) / SHOWCASE_SKINS.length;
        const sIdx = Math.min(SHOWCASE_SKINS.length - 1, Math.floor(localT / skinSlice));
        if (sIdx !== activeSkinIdx) {
          activeSkinIdx = sIdx;
          showcase.setSkin(SHOWCASE_SKINS[sIdx]);
          flashAlpha = 0.35;
          zoomPunch = 0.03;
          audio.whoosh();
        }
        const skin = SHOWCASE_SKINS[sIdx];
        const sl = SKIN_LABELS[skin.id];

        drawHeader(copy, skin.accentHex, localT);
        drawPhoneFrame(skin.accentHex, 1 + zoomPunch, (ix, iy, iw, ih) => {
          const cardBg = stageCtx.createRadialGradient(0, -140, 40, 0, -140, 560);
          cardBg.addColorStop(0, `${skin.accentHex}44`);
          cardBg.addColorStop(0.55, '#0c1428');
          cardBg.addColorStop(1, '#050914');
          stageCtx.fillStyle = cardBg;
          stageCtx.fillRect(ix, iy, iw, ih);

          // Live 360° 3D SkinShowcase render
          const sc = showcase.getCanvas();
          if (sc) {
            stageCtx.drawImage(sc, ix + 18, iy + 110, iw - 36, 740);
          }

          // Rarity pill
          stageCtx.fillStyle = `${skin.accentHex}26`;
          stageCtx.strokeStyle = skin.accentHex;
          stageCtx.lineWidth = 3;
          stageCtx.beginPath();
          stageCtx.roundRect(-160, iy + 58, 320, 52, 26);
          stageCtx.fill();
          stageCtx.stroke();
          stageCtx.fillStyle = skin.accentHex;
          stageCtx.font = `700 26px ${FONT_DISPLAY}`;
          stageCtx.textAlign = 'center';
          stageCtx.textBaseline = 'middle';
          stageCtx.fillText(lang === 'es' ? sl.esRarity : sl.enRarity, 0, iy + 85);

          // Skin Name & Damage Bonus
          stageCtx.fillStyle = '#ffffff';
          stageCtx.font = `700 54px ${FONT_DISPLAY}`;
          stageCtx.fillText(lang === 'es' ? sl.esName : sl.enName, 0, iy + 930, iw - 64);

          stageCtx.fillStyle = '#fde047';
          stageCtx.font = `700 30px ${FONT_BODY}`;
          stageCtx.fillText(lang === 'es' ? sl.esBonus : sl.enBonus, 0, iy + 1004, iw - 64);

          // 5 skin selector dots
          const gap = 36;
          const startX = -((SHOWCASE_SKINS.length - 1) * gap) / 2;
          SHOWCASE_SKINS.forEach((sk, i) => {
            stageCtx.fillStyle = i === sIdx ? sk.accentHex : 'rgba(148,163,184,0.35)';
            stageCtx.beginPath();
            stageCtx.arc(startX + i * gap, iy + 1110, i === sIdx ? 11 : 7, 0, Math.PI * 2);
            stageCtx.fill();
          });

          // Coin unlock badge (100% honest, free)
          stageCtx.fillStyle = 'rgba(16, 185, 129, 0.2)';
          stageCtx.strokeStyle = '#34d399';
          stageCtx.lineWidth = 3;
          stageCtx.beginPath();
          stageCtx.roundRect(-240, iy + 1168, 480, 68, 34);
          stageCtx.fill();
          stageCtx.stroke();
          stageCtx.fillStyle = '#ecfdf5';
          stageCtx.font = `700 26px ${FONT_DISPLAY}`;
          stageCtx.fillText(
            lang === 'es' ? '✓ DESBLOQUÉALA CON MONEDAS' : '✓ UNLOCK WITH IN-GAME COINS',
            0,
            iy + 1203
          );
        });
        drawFooter(copy.foot, skin.accentHex);
      } else if (seg.kind === 'story_trust') {
        drawHeader(copy, seg.accent, localT);
        drawPhoneFrame(seg.accent, 1 + zoomPunch, (ix, iy, iw, ih) => {
          const half = (seg.end - seg.start) / 2;
          const kb = 1.0 + (localT / (seg.end - seg.start)) * 0.08;
          if (localT < half && comicsImg) {
            drawImageCover(comicsImg, ix, iy, iw, ih, kb);
          } else if (galaxyImg) {
            drawImageCover(galaxyImg, ix, iy, iw, ih, kb);
          }
          // Subtle dark veil for crisp trust pills
          stageCtx.fillStyle = 'rgba(4, 10, 22, 0.42)';
          stageCtx.fillRect(ix, iy, iw, ih);

          const checks =
            lang === 'es'
              ? ['✓ 12 capítulos de cómic con voz', '✓ 0 anuncios forzados · 0 compras', '✓ 20 idiomas · 100 % offline']
              : ['✓ 12 voiced story comic chapters', '✓ 0 forced ads · 0 paywalls', '✓ 20 languages · 100% offline'];
          checks.forEach((txt, i) => {
            const a = Math.max(0, Math.min(1, (localT - i * 0.45 - 0.15) * 3.0));
            const cy = iy + 360 + i * 168 + (1 - a) * 30;
            stageCtx.save();
            stageCtx.globalAlpha = a;
            stageCtx.fillStyle = 'rgba(6, 28, 24, 0.92)';
            stageCtx.strokeStyle = '#34d399';
            stageCtx.lineWidth = 4;
            stageCtx.beginPath();
            stageCtx.roundRect(ix + 44, cy, iw - 88, 114, 28);
            stageCtx.fill();
            stageCtx.stroke();
            stageCtx.fillStyle = '#ecfdf5';
            stageCtx.font = `700 32px ${FONT_DISPLAY}`;
            stageCtx.textAlign = 'center';
            stageCtx.textBaseline = 'middle';
            stageCtx.fillText(txt, 0, cy + 58, iw - 120);
            stageCtx.restore();
          });
        });
        drawFooter(copy.foot, seg.accent);
      } else {
        // Outro
        const bounce = Math.min(1, localT * 3.5);
        const s = 0.65 + bounce * 0.35 + Math.sin(elapsed * 4.5) * 0.025;
        stageCtx.save();
        stageCtx.translate(W / 2, 650);
        stageCtx.scale(s, s);
        if (iconImg) {
          stageCtx.fillStyle = 'rgba(56, 189, 248, 0.22)';
          stageCtx.beginPath();
          stageCtx.roundRect(-224, -224, 448, 448, 102);
          stageCtx.fill();
          stageCtx.beginPath();
          stageCtx.roundRect(-210, -210, 420, 420, 92);
          stageCtx.clip();
          stageCtx.drawImage(iconImg, -210, -210, 420, 420);
        }
        stageCtx.restore();

        stageCtx.save();
        stageCtx.textAlign = 'center';
        stageCtx.font = `700 112px ${FONT_DISPLAY}`;
        stageCtx.fillStyle = 'rgba(2, 6, 23, 0.65)';
        stageCtx.fillText('DROPBRIDGE', W / 2, 1028);
        stageCtx.fillStyle = '#f8fafc';
        stageCtx.fillText('DROPBRIDGE', W / 2, 1020);

        stageCtx.font = `700 34px ${FONT_BODY}`;
        stageCtx.fillStyle = '#fde047';
        stageCtx.fillText(
          lang === 'es' ? '4 PLANETAS · 48 SECTORES · JEFES Y ASEDIOS' : '4 PLANETS · 48 SECTORS · BOSSES & SIEGES',
          W / 2,
          1112,
          940
        );

        const ctaW = 740;
        const ctaH = 128;
        const ctaBg = stageCtx.createLinearGradient(0, 1230, 0, 1230 + ctaH);
        ctaBg.addColorStop(0, '#38bdf8');
        ctaBg.addColorStop(1, '#2563eb');
        stageCtx.fillStyle = ctaBg;
        stageCtx.beginPath();
        stageCtx.roundRect((W - ctaW) / 2, 1230, ctaW, ctaH, 64);
        stageCtx.fill();
        stageCtx.strokeStyle = '#fde047';
        stageCtx.lineWidth = 5;
        stageCtx.stroke();

        stageCtx.fillStyle = '#ffffff';
        stageCtx.font = `700 46px ${FONT_DISPLAY}`;
        stageCtx.fillText(lang === 'es' ? '¡DESCARGA GRATIS!' : 'PLAY FREE NOW!', W / 2, 1308);

        stageCtx.fillStyle = '#6ee7b7';
        stageCtx.font = `700 32px ${FONT_BODY}`;
        stageCtx.fillText(
          lang === 'es' ? 'SIN ANUNCIOS · SIN COMPRAS · 100 % OFFLINE' : 'NO ADS · NO IAP · 100% OFFLINE',
          W / 2,
          1455
        );
        stageCtx.restore();
      }

      if (flashAlpha > 0.01) {
        stageCtx.fillStyle = `rgba(255,255,255,${flashAlpha * 0.55})`;
        stageCtx.fillRect(0, 0, W, H);
      }

      if (recordToDisk) {
        statusEl.textContent = `🎬 Grabando [${lang.toUpperCase()}] (30 FPS) — ${elapsed.toFixed(1)} / ${DURATION.toFixed(0)} s`;
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });

  if (recorder) {
    const blob = await new Promise<Blob>((resolve) => {
      recorder!.onstop = () => resolve(new Blob(chunks, { type: recorder!.mimeType }));
      recorder!.stop();
    });
    audio.stop();
    const filename = `dropbridge-trailer-${lang}-1080x1920.${ext}`;
    statusEl.textContent = `💾 Guardando ${filename}...`;
    const res = await fetch(`/__save_marketing_asset?folder=video&name=${encodeURIComponent(filename)}`, {
      method: 'POST',
      body: blob
    });
    if (!res.ok) {
      statusEl.textContent = `❌ Error guardando ${filename}: HTTP ${res.status}`;
    } else {
      const json = (await res.json()) as { bytes: number };
      statusEl.textContent = `✅ Guardado store-assets/video/${filename} (${(json.bytes / 1024 / 1024).toFixed(2)} MB)`;
    }
  } else {
    audio.stop();
    statusEl.textContent = `✅ Vista previa [${lang.toUpperCase()}] terminada.`;
  }

  btnPlay.disabled = false;
  btnRecord.disabled = false;
}

btnPlay.addEventListener('click', () => void runTrailer(false));
btnRecord.addEventListener('click', () => void runTrailer(true));
