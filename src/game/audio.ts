import type { WeaponKind } from './types';

const STORAGE_MUTED_KEY = 'lastbridge_muted';

export class SoundController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean;

  private lastShotSoundAt = 0;
  private lastBarrelHitAt = 0;
  private lastBossHitAt = 0;
  private lastWhooshAt = 0;
  private lastExplosionAt = 0;
  private lastTdGatlingAt = 0;
  private lastTdCryoAt = 0;
  private lastTdMortarAt = 0;

  // Continuous starship engine graph (space travel)
  private spaceEngineDesired = false;
  private spaceEngineRunning = false;
  private spaceSubOsc: OscillatorNode | null = null;
  private spaceTurbineOsc: OscillatorNode | null = null;
  private spaceTurbineFilter: BiquadFilterNode | null = null;
  private spaceNoiseSrc: AudioBufferSourceNode | null = null;
  private spaceNoiseFilter: BiquadFilterNode | null = null;
  private spacePanner: StereoPannerNode | null = null;
  private spaceGain: GainNode | null = null;

  constructor() {
    try {
      this.muted = localStorage.getItem(STORAGE_MUTED_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(STORAGE_MUTED_KEY, this.muted ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
    if (this.muted) {
      this.stopSpaceEngine(true);
    } else {
      this.unlock();
      if (this.spaceEngineDesired) {
        this.startSpaceEngine();
      }
    }
    return this.muted;
  }

  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx) {
      this.ensureBus();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().then(() => {
          if (this.spaceEngineDesired && !this.spaceEngineRunning && !this.muted) {
            this.startSpaceEngine();
          }
        }).catch(() => {});
      }
    }
  }

  private ensureBus(): AudioNode | null {
    if (!this.ctx) return null;
    if (!this.masterGain || !this.compressor) {
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.9;
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 12;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.005;
      this.compressor.release.value = 0.14;
      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);
    }
    if (!this.noiseBuffer) {
      const len = Math.floor(this.ctx.sampleRate * 2);
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.masterGain;
  }

  private getOutput(): AudioNode | null {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return null;
    return this.ensureBus();
  }

  private routeWithPan(node: AudioNode, out: AudioNode, pan = 0): void {
    if (this.ctx && Math.abs(pan) > 0.01 && typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(panner);
      panner.connect(out);
    } else {
      node.connect(out);
    }
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    startDelay = 0,
    pan = 0
  ): void {
    const out = this.getOutput();
    if (!this.ctx || !out) return;
    const now = this.ctx.currentTime + startDelay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + Math.max(0.01, duration));
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.012, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    this.routeWithPan(gain, out, pan);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q: number,
    volume: number,
    startDelay = 0,
    pan = 0
  ): void {
    const out = this.getOutput();
    if (!this.ctx || !out || !this.noiseBuffer) return;
    const now = this.ctx.currentTime + startDelay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = duration > 1.8;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, now);
    filter.frequency.setValueAtTime(Math.max(40, freqStart), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + Math.max(0.02, duration));

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.025, duration * 0.22));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    this.routeWithPan(gain, out, pan);
    src.start(now, Math.random() * 0.9);
    src.stop(now + duration + 0.04);
  }

  // -------------------------------------------------------------------------
  // Space Travel — Continuous Twin-Ion Engine & Spatialized SFX
  // -------------------------------------------------------------------------
  public startSpaceEngine(): void {
    this.spaceEngineDesired = true;
    const out = this.getOutput();
    if (!this.ctx || !out || !this.noiseBuffer) return;
    this.teardownSpaceEngineNodes(true);

    const now = this.ctx.currentTime;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.35);

    let dest: AudioNode = out;
    let panner: StereoPannerNode | null = null;
    if (typeof this.ctx.createStereoPanner === 'function') {
      panner = this.ctx.createStereoPanner();
      panner.pan.value = 0;
      gain.connect(panner);
      panner.connect(out);
      dest = out;
    } else {
      gain.connect(dest);
    }

    const subOsc = this.ctx.createOscillator();
    subOsc.type = 'triangle';
    subOsc.frequency.setValueAtTime(58, now);
    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.55;
    subOsc.connect(subGain);
    subGain.connect(gain);

    const turbineOsc = this.ctx.createOscillator();
    turbineOsc.type = 'sawtooth';
    turbineOsc.frequency.setValueAtTime(117, now);
    const turbineFilter = this.ctx.createBiquadFilter();
    turbineFilter.type = 'lowpass';
    turbineFilter.frequency.setValueAtTime(280, now);
    turbineFilter.Q.value = 2.2;
    const turbineGain = this.ctx.createGain();
    turbineGain.gain.value = 0.22;
    turbineOsc.connect(turbineFilter);
    turbineFilter.connect(turbineGain);
    turbineGain.connect(gain);

    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = this.noiseBuffer;
    noiseSrc.loop = true;
    const noiseFilter = this.ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(420, now);
    noiseFilter.Q.value = 1.4;
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.value = 0.48;
    noiseSrc.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(gain);

    subOsc.start(now);
    turbineOsc.start(now);
    noiseSrc.start(now);

    this.spaceEngineRunning = true;
    this.spaceSubOsc = subOsc;
    this.spaceTurbineOsc = turbineOsc;
    this.spaceTurbineFilter = turbineFilter;
    this.spaceNoiseSrc = noiseSrc;
    this.spaceNoiseFilter = noiseFilter;
    this.spacePanner = panner;
    this.spaceGain = gain;
  }

  public updateSpaceEngine(progress: number, bankNorm: number): void {
    if (this.muted) {
      if (this.spaceEngineRunning) this.teardownSpaceEngineNodes(true);
      return;
    }
    this.spaceEngineDesired = true;
    if (!this.spaceEngineRunning) {
      if (this.ctx && this.ctx.state === 'running') {
        this.startSpaceEngine();
      }
      return;
    }
    if (!this.ctx || this.ctx.state !== 'running') return;
    const p = Math.max(0, Math.min(1, progress));
    const b = Math.max(-1, Math.min(1, bankNorm));
    const now = this.ctx.currentTime;
    const subFreq = 58 + p * 26 + Math.abs(b) * 9;
    this.spaceSubOsc?.frequency.setTargetAtTime(subFreq, now, 0.06);
    this.spaceTurbineOsc?.frequency.setTargetAtTime(subFreq * 2.02, now, 0.06);
    this.spaceTurbineFilter?.frequency.setTargetAtTime(280 + p * 220 + Math.abs(b) * 140, now, 0.06);
    this.spaceNoiseFilter?.frequency.setTargetAtTime(360 + p * 540 + Math.abs(b) * 260, now, 0.06);
    this.spacePanner?.pan.setTargetAtTime(Math.max(-0.55, Math.min(0.55, b * 0.45)), now, 0.06);
    this.spaceGain?.gain.setTargetAtTime(0.1 + p * 0.035 + Math.abs(b) * 0.015, now, 0.08);
  }

  public stopSpaceEngine(immediate = false): void {
    this.spaceEngineDesired = false;
    this.teardownSpaceEngineNodes(immediate);
  }

  private teardownSpaceEngineNodes(immediate: boolean): void {
    if (!this.spaceEngineRunning) return;
    this.spaceEngineRunning = false;
    const sub = this.spaceSubOsc;
    const turb = this.spaceTurbineOsc;
    const noise = this.spaceNoiseSrc;
    const gain = this.spaceGain;
    const panner = this.spacePanner;
    const turbFilter = this.spaceTurbineFilter;
    const noiseFilter = this.spaceNoiseFilter;
    this.spaceSubOsc = null;
    this.spaceTurbineOsc = null;
    this.spaceTurbineFilter = null;
    this.spaceNoiseSrc = null;
    this.spaceNoiseFilter = null;
    this.spacePanner = null;
    this.spaceGain = null;

    const cleanup = (): void => {
      for (const src of [sub, turb, noise]) {
        if (src) {
          try {
            src.stop();
          } catch {}
          try {
            src.disconnect();
          } catch {}
        }
      }
      for (const node of [turbFilter, noiseFilter, gain, panner]) {
        if (node) {
          try {
            node.disconnect();
          } catch {}
        }
      }
    };

    if (immediate || !this.ctx || !gain || this.ctx.state !== 'running') {
      cleanup();
      return;
    }
    const now = this.ctx.currentTime;
    try {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    } catch {}
    setTimeout(cleanup, 150);
  }

  public playSpaceLaunch(): void {
    this.tone(55, 220, 0.68, 'sawtooth', 0.08);
    this.tone(44, 110, 0.72, 'triangle', 0.09);
    this.playNoise(0.75, 'bandpass', 240, 2600, 1.3, 0.09);
  }

  public playAsteroidWhoosh(pan = 0): void {
    const now = performance.now();
    if (now - this.lastWhooshAt < 110) return;
    this.lastWhooshAt = now;
    const p = Math.max(-0.85, Math.min(0.85, pan));
    this.playNoise(0.26, 'bandpass', 1700, 220, 1.8, 0.085, 0, p);
    this.tone(110, 48, 0.18, 'sine', 0.04, 0.03, p);
  }

  public playSpaceRingBoost(): void {
    this.tone(587.33, 620, 0.11, 'triangle', 0.08, 0);
    this.tone(880, 920, 0.12, 'triangle', 0.08, 0.06);
    this.tone(1174.66, 1280, 0.2, 'sine', 0.085, 0.12);
    this.playNoise(0.28, 'bandpass', 520, 2200, 1.5, 0.055, 0.02);
  }

  public playSpaceShieldHit(): void {
    this.tone(125, 32, 0.28, 'triangle', 0.14);
    this.tone(720, 190, 0.18, 'square', 0.055, 0.02);
    this.playNoise(0.32, 'bandpass', 950, 260, 1.4, 0.11);
  }

  public playHyperspaceArrival(): void {
    this.tone(420, 55, 0.72, 'sawtooth', 0.075);
    this.playNoise(0.65, 'lowpass', 1900, 210, 1.1, 0.08);
    this.tone(261.63, 261.63, 0.55, 'triangle', 0.055, 0.18);
    this.tone(392.0, 392.0, 0.55, 'triangle', 0.05, 0.22);
    this.tone(523.25, 523.25, 0.65, 'sine', 0.05, 0.28);
  }

  // -------------------------------------------------------------------------
  // 3D Cinematics & Comic Stingers
  // -------------------------------------------------------------------------
  public playOrbitalApproach(): void {
    this.playNoise(1.3, 'bandpass', 1200, 260, 1.5, 0.085);
    this.tone(62, 92, 0.52, 'triangle', 0.075, 0);
    this.tone(92, 48, 0.78, 'triangle', 0.075, 0.5);
  }

  public playAtmosphericReentry(): void {
    this.playNoise(1.2, 'lowpass', 480, 1450, 0.9, 0.105, 0);
    this.playNoise(0.75, 'lowpass', 1350, 520, 1.0, 0.075, 0.55);
    this.tone(240, 95, 1.05, 'sawtooth', 0.045, 0.08);
  }

  public playLandingTouchdown(): void {
    this.tone(110, 30, 0.32, 'triangle', 0.15);
    this.playNoise(0.24, 'lowpass', 420, 120, 0.8, 0.11);
    this.playNoise(0.45, 'highpass', 2400, 1100, 1.1, 0.065, 0.08);
  }

  public playRampDeploy(): void {
    this.tone(190, 95, 0.14, 'square', 0.065);
    this.playNoise(0.22, 'bandpass', 880, 340, 2.1, 0.055, 0.03);
    this.tone(523.25, 523.25, 0.09, 'triangle', 0.065, 0.16);
    this.tone(659.25, 659.25, 0.14, 'triangle', 0.07, 0.25);
  }

  public playBossIntroStinger(isPlanetFinal = false): void {
    const out = this.getOutput();
    if (!this.ctx || !out) return;
    const dur = isPlanetFinal ? 1.35 : 0.95;
    const now = this.ctx.currentTime;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(2.8, now);
    filter.frequency.setValueAtTime(180, now);
    filter.frequency.exponentialRampToValueAtTime(isPlanetFinal ? 1080 : 920, now + 0.14);
    filter.frequency.exponentialRampToValueAtTime(240, now + dur);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(isPlanetFinal ? 0.16 : 0.125, now + 0.07);
    gain.gain.setValueAtTime(isPlanetFinal ? 0.13 : 0.1, now + dur * 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const freqs = isPlanetFinal ? [36.71, 55, 55.6, 82.41] : [55, 55.6, 82.41];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = f < 40 ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    }
    filter.connect(gain);
    gain.connect(out);

    // Metallic clang accent on impact
    this.playNoise(0.28, 'bandpass', 1800, 620, 4.5, isPlanetFinal ? 0.075 : 0.055, 0.01);
  }

  public playGateBreach(): void {
    this.tone(140, 28, 0.72, 'triangle', 0.18);
    this.playNoise(0.85, 'lowpass', 920, 140, 1.0, 0.15);
    this.playNoise(0.5, 'bandpass', 1600, 320, 2.0, 0.08, 0.1);
  }

  public playExplosion(heavy = false): void {
    const now = performance.now();
    if (!heavy && now - this.lastExplosionAt < 75) return;
    this.lastExplosionAt = now;
    if (heavy) {
      this.tone(115, 24, 0.56, 'triangle', 0.17);
      this.playNoise(0.64, 'lowpass', 880, 120, 0.9, 0.15);
      this.playNoise(0.38, 'bandpass', 1500, 380, 1.8, 0.07, 0.05);
    } else {
      this.tone(145, 36, 0.28, 'triangle', 0.11);
      this.playNoise(0.32, 'lowpass', 780, 180, 0.9, 0.095);
    }
  }

  public playDropPodWhistle(): void {
    this.tone(1100, 240, 0.55, 'sine', 0.055);
    this.playNoise(0.5, 'bandpass', 1800, 450, 2.2, 0.045);
    this.tone(95, 32, 0.22, 'triangle', 0.08, 0.52);
  }

  // -------------------------------------------------------------------------
  // Minigames — Capital Tower Defense & Siege/Defense Deploy
  // -------------------------------------------------------------------------
  public playTdShot(kind: 'gatling' | 'cryo' | 'mortar'): void {
    const now = performance.now();
    if (kind === 'gatling') {
      if (now - this.lastTdGatlingAt < 70) return;
      this.lastTdGatlingAt = now;
      this.tone(520, 190, 0.042, 'triangle', 0.032);
      this.playNoise(0.03, 'highpass', 1800, 900, 1.0, 0.022);
    } else if (kind === 'cryo') {
      if (now - this.lastTdCryoAt < 130) return;
      this.lastTdCryoAt = now;
      this.tone(1400, 900, 0.11, 'sine', 0.034);
      this.playNoise(0.1, 'bandpass', 2200, 1200, 3.8, 0.032);
    } else {
      if (now - this.lastTdMortarAt < 180) return;
      this.lastTdMortarAt = now;
      this.tone(160, 55, 0.16, 'triangle', 0.075);
      this.playNoise(0.14, 'lowpass', 580, 160, 1.2, 0.048);
    }
  }

  public playTdBuild(): void {
    this.tone(165, 82, 0.09, 'square', 0.05);
    this.tone(523.25, 659.25, 0.09, 'triangle', 0.065, 0.05);
    this.tone(783.99, 1046.5, 0.14, 'triangle', 0.065, 0.12);
  }

  public playDeployUnit(): void {
    this.tone(680, 680, 0.045, 'sine', 0.048, 0);
    this.tone(920, 920, 0.055, 'sine', 0.048, 0.055);
    this.tone(140, 58, 0.1, 'triangle', 0.065, 0.03);
  }

  // -------------------------------------------------------------------------
  // Core Runner / Boss / UI SFX (master-bus routed & layered)
  // -------------------------------------------------------------------------
  public playShot(weapon: WeaponKind): void {
    const now = performance.now();
    if (now - this.lastShotSoundAt < 70) return;
    this.lastShotSoundAt = now;

    if (weapon === 'laser') {
      this.tone(920, 300, 0.078, 'sawtooth', 0.044);
    } else if (weapon === 'shotgun') {
      this.tone(260, 78, 0.095, 'square', 0.048);
      this.playNoise(0.08, 'lowpass', 1100, 280, 0.9, 0.048);
    } else if (weapon === 'moto' || weapon === 'minigun') {
      this.tone(640, 240, 0.045, 'triangle', 0.034);
      this.playNoise(0.03, 'highpass', 1700, 800, 1.0, 0.018);
    } else {
      this.tone(540, 210, 0.05, 'triangle', 0.034);
    }
  }

  public playBarrelHit(): void {
    const now = performance.now();
    if (now - this.lastBarrelHitAt < 55) return;
    this.lastBarrelHitAt = now;
    this.tone(190, 105, 0.042, 'square', 0.034);
  }

  public playBarrelBreak(): void {
    this.tone(220, 62, 0.17, 'sawtooth', 0.085);
    this.playNoise(0.18, 'lowpass', 950, 200, 1.0, 0.07);
    this.tone(520, 780, 0.12, 'triangle', 0.058, 0.045);
  }

  public playGate(positive: boolean): void {
    if (positive) {
      this.tone(440, 880, 0.14, 'sine', 0.08);
    } else {
      this.tone(280, 120, 0.18, 'sawtooth', 0.075);
    }
  }

  public playEnemyPop(): void {
    this.tone(360, 130, 0.065, 'sine', 0.042);
    this.playNoise(0.04, 'bandpass', 1200, 480, 1.4, 0.022);
  }

  public playUpgrade(): void {
    this.tone(523, 659, 0.1, 'triangle', 0.078, 0);
    this.tone(659, 1046, 0.18, 'triangle', 0.08, 0.085);
  }

  public playBossHit(): void {
    const now = performance.now();
    if (now - this.lastBossHitAt < 65) return;
    this.lastBossHitAt = now;
    this.tone(140, 75, 0.058, 'sawtooth', 0.044);
  }

  public playDamage(): void {
    this.tone(165, 58, 0.16, 'sawtooth', 0.092);
    this.playNoise(0.14, 'lowpass', 720, 180, 1.0, 0.06);
  }

  public playVictory(): void {
    const notes = [523, 659, 784, 1046];
    notes.forEach((freq, idx) => {
      this.tone(freq, freq * 1.04, 0.2, 'triangle', 0.088, idx * 0.095);
    });
  }

  public playGameOver(): void {
    const notes = [330, 262, 196, 130];
    notes.forEach((freq, idx) => {
      this.tone(freq, freq * 0.9, 0.22, 'sawtooth', 0.072, idx * 0.115);
    });
  }

  public playWarTrumpet(epic = false): void {
    const out = this.getOutput();
    if (!this.ctx || !out) return;
    const playBrassNote = (freq: number, startDelay: number, duration: number, vol: number): void => {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime + startDelay;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.setValueAtTime(2.6, now);
      filter.frequency.setValueAtTime(850, now);
      filter.frequency.exponentialRampToValueAtTime(2300, now + 0.14);
      filter.frequency.exponentialRampToValueAtTime(1250, now + duration);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.06);
      gain.gain.setValueAtTime(vol * 0.85, now + Math.max(0.08, duration - 0.16));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      const saw = this.ctx.createOscillator();
      saw.type = 'sawtooth';
      saw.frequency.setValueAtTime(freq, now);
      const tri = this.ctx.createOscillator();
      tri.type = 'triangle';
      tri.frequency.setValueAtTime(freq * 1.004, now);

      saw.connect(filter);
      tri.connect(filter);
      filter.connect(gain);
      gain.connect(out);

      saw.start(now);
      tri.start(now);
      saw.stop(now + duration + 0.02);
      tri.stop(now + duration + 0.02);
    };

    if (epic) {
      playBrassNote(196, 0, 0.52, 0.065);
      playBrassNote(293.66, 0, 0.42, 0.08);
      playBrassNote(349.23, 0.34, 0.36, 0.082);
      playBrassNote(440, 0.64, 0.38, 0.088);
      playBrassNote(587.33, 0.96, 0.62, 0.095);
    } else {
      playBrassNote(293.66, 0, 0.32, 0.08);
      playBrassNote(349.23, 0.28, 0.3, 0.085);
      playBrassNote(440, 0.54, 0.52, 0.09);
    }
  }
}
