import type { WeaponKind } from './types';

const STORAGE_MUTED_KEY = 'lastbridge_muted';

type SfxKey =
  | 'space_engine'
  | 'space_launch'
  | 'space_whoosh'
  | 'space_boost'
  | 'space_coin'
  | 'space_shield_hit'
  | 'space_arrival'
  | 'orbital_flyby'
  | 'reentry'
  | 'touchdown'
  | 'ramp_door'
  | 'war_horn'
  | 'war_horn_epic'
  | 'boss_braaam'
  | 'boss_final_horn'
  | 'victory_fanfare'
  | 'game_over'
  | 'gun_rifle'
  | 'gun_shotgun'
  | 'gun_laser'
  | 'gun_plasma'
  | 'gun_cannon'
  | 'explosion_short'
  | 'explosion_heavy'
  | 'explosion_debris'
  | 'drop_pod'
  | 'impact_metal'
  | 'impact_hit'
  | 'impact_wood'
  | 'ui_confirm'
  | 'ui_gate_ok'
  | 'ui_gate_bad'
  | 'ui_deploy';

const CORE_PRELOAD_KEYS: SfxKey[] = [
  'gun_rifle',
  'gun_shotgun',
  'gun_laser',
  'gun_plasma',
  'gun_cannon',
  'impact_metal',
  'impact_hit',
  'impact_wood',
  'explosion_short',
  'explosion_heavy',
  'space_shield_hit',
  'ui_confirm',
  'ui_gate_ok',
  'ui_gate_bad',
  'ui_deploy',
  'war_horn'
];

const SECONDARY_PRELOAD_KEYS: SfxKey[] = [
  'space_engine',
  'space_launch',
  'space_whoosh',
  'space_boost',
  'space_coin',
  'space_arrival',
  'orbital_flyby',
  'reentry',
  'touchdown',
  'ramp_door',
  'war_horn_epic',
  'boss_braaam',
  'boss_final_horn',
  'victory_fanfare',
  'game_over',
  'explosion_debris',
  'drop_pod'
];

interface DecodedSfx {
  buffer: AudioBuffer;
  trimStartSec: number;
}

interface PlayOpts {
  volume: number;
  rate?: number;
  rateJitter?: number;
  pan?: number;
  maxDuration?: number;
  fadeOut?: number;
  startOffset?: number;
  playWhenReady?: boolean;
}

export class SoundController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private muted: boolean;
  private preloaded = false;

  private readonly cache = new Map<SfxKey, DecodedSfx>();
  private readonly rawCache = new Map<SfxKey, ArrayBuffer>();
  private readonly rawInFlight = new Map<SfxKey, Promise<ArrayBuffer | null>>();
  private readonly inFlight = new Map<SfxKey, Promise<DecodedSfx | null>>();
  private spaceLoopBuffer: AudioBuffer | null = null;
  private rawPrefetchStarted = false;
  private listenersBound = false;

  private lastShotSoundAt = 0;
  private lastBarrelHitAt = 0;
  private lastBossHitAt = 0;
  private lastEnemyPopAt = 0;
  private lastWhooshAt = 0;
  private lastExplosionAt = 0;
  private lastTdGatlingAt = 0;
  private lastTdCryoAt = 0;
  private lastTdMortarAt = 0;

  // Seamless crossfaded starship engine loop (space_engine.mp3)
  private spaceEngineDesired = false;
  private spaceEngineRunning = false;
  private spaceEngineLoading = false;
  private spaceSrc: AudioBufferSourceNode | null = null;
  private spaceFilter: BiquadFilterNode | null = null;
  private spacePanner: StereoPannerNode | null = null;
  private spaceGain: GainNode | null = null;

  constructor() {
    try {
      this.muted = localStorage.getItem(STORAGE_MUTED_KEY) === '1';
    } catch {
      this.muted = false;
    }
    if (typeof window !== 'undefined') {
      this.bindGlobalUnlock();
      void this.prefetchRawAll();
    }
  }

  private bindGlobalUnlock(): void {
    if (this.listenersBound) return;
    this.listenersBound = true;
    const wake = () => {
      if (!this.muted) this.unlock();
    };
    window.addEventListener('pointerdown', wake, { passive: true });
    window.addEventListener('touchstart', wake, { passive: true });
    window.addEventListener('keydown', wake, { passive: true });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && !this.muted && this.ctx && this.ctx.state === 'suspended') {
          void this.ctx
            .resume()
            .then(() => {
              if (this.spaceEngineDesired && !this.spaceEngineRunning && !this.muted) {
                this.startSpaceEngine();
              }
            })
            .catch(() => {});
        }
      });
    }
  }

  private async prefetchRawAll(): Promise<void> {
    if (this.rawPrefetchStarted) return;
    this.rawPrefetchStarted = true;
    const allKeys: SfxKey[] = [...CORE_PRELOAD_KEYS, ...SECONDARY_PRELOAD_KEYS];
    for (let i = 0; i < allKeys.length; i += 6) {
      await Promise.all(allKeys.slice(i, i + 6).map((k) => this.fetchRawSample(k)));
    }
  }

  private fetchRawSample(key: SfxKey): Promise<ArrayBuffer | null> {
    const existing = this.rawCache.get(key);
    if (existing) return Promise.resolve(existing);
    const pending = this.rawInFlight.get(key);
    if (pending) return pending;

    const p = fetch(`./sfx/${key}.mp3`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((ab) => {
        this.rawCache.set(key, ab);
        return ab;
      })
      .catch(() => null)
      .finally(() => {
        this.rawInFlight.delete(key);
      });

    this.rawInFlight.set(key, p);
    return p;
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
    if (!this.ctx) return;
    this.ensureBus();
    if (this.ctx.state === 'suspended') {
      void this.ctx
        .resume()
        .then(() => {
          if (this.spaceEngineDesired && !this.spaceEngineRunning && !this.muted) {
            this.startSpaceEngine();
          }
        })
        .catch(() => {});
    }
    if (!this.preloaded) {
      this.preloaded = true;
      void this.preloadAll();
    }
  }

  private ensureBus(): AudioNode | null {
    if (!this.ctx) return null;
    if (!this.masterGain || !this.compressor) {
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.95;
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -12;
      this.compressor.knee.value = 10;
      this.compressor.ratio.value = 5;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.14;
      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);
    }
    return this.masterGain;
  }

  private async preloadAll(): Promise<void> {
    // Decode in gentle batches of 4 so Android WebView audio threads never choke
    const allKeys: SfxKey[] = [...CORE_PRELOAD_KEYS, ...SECONDARY_PRELOAD_KEYS];
    for (let i = 0; i < allKeys.length; i += 4) {
      await Promise.all(allKeys.slice(i, i + 4).map((k) => this.loadSample(k)));
    }
  }

  private computeTrimStart(buffer: AudioBuffer): number {
    const ch = buffer.getChannelData(0);
    const maxScan = Math.min(ch.length, Math.floor(buffer.sampleRate * 0.5));
    for (let i = 0; i < maxScan; i++) {
      if (Math.abs(ch[i]) > 0.015) {
        return Math.max(0, i / buffer.sampleRate - 0.003);
      }
    }
    return 0;
  }

  private createSeamlessLoopBuffer(src: AudioBuffer): AudioBuffer {
    if (!this.ctx) return src;
    const sr = src.sampleRate;
    const startSec = Math.min(src.duration * 0.2, 1.2);
    const endSec = Math.max(startSec + 1.6, Math.min(src.duration, src.duration * 0.78));
    const fadeSamples = Math.min(Math.floor(0.35 * sr), Math.floor((endSec - startSec) * sr * 0.25));
    const startSample = Math.floor(startSec * sr);
    const segLen = Math.max(fadeSamples * 2 + 1, Math.floor((endSec - startSec) * sr));
    const outLen = Math.max(1, segLen - fadeSamples);

    const out = this.ctx.createBuffer(src.numberOfChannels, outLen, sr);
    for (let c = 0; c < src.numberOfChannels; c++) {
      const inp = src.getChannelData(c);
      const dst = out.getChannelData(c);
      for (let i = 0; i < outLen; i++) {
        dst[i] = inp[startSample + i] ?? 0;
      }
      // Equal-power crossfade tail into head so looping is click-free
      for (let i = 0; i < fadeSamples; i++) {
        const t = i / fadeSamples;
        const headGain = Math.sin(t * Math.PI * 0.5);
        const tailGain = Math.cos(t * Math.PI * 0.5);
        const headSample = inp[startSample + i] ?? 0;
        const tailSample = inp[startSample + outLen + i] ?? 0;
        dst[i] = headSample * headGain + tailSample * tailGain;
      }
    }
    return out;
  }

  private loadSample(key: SfxKey): Promise<DecodedSfx | null> {
    const existing = this.cache.get(key);
    if (existing) return Promise.resolve(existing);
    const pending = this.inFlight.get(key);
    if (pending) return pending;
    if (!this.ctx) return Promise.resolve(null);

    const p = this.fetchRawSample(key)
      .then((ab) => {
        if (!ab || !this.ctx) throw new Error('No buffer or AudioContext');
        // Slice so cached ArrayBuffer stays reusable if decodeAudioData detaches it
        return this.ctx.decodeAudioData(ab.slice(0));
      })
      .then((buffer) => {
        const entry: DecodedSfx = {
          buffer,
          trimStartSec: this.computeTrimStart(buffer)
        };
        this.cache.set(key, entry);
        if (key === 'space_engine') {
          this.spaceLoopBuffer = this.createSeamlessLoopBuffer(buffer);
        }
        return entry;
      })
      .catch(() => null)
      .finally(() => {
        this.inFlight.delete(key);
      });

    this.inFlight.set(key, p);
    return p;
  }

  private getOutput(): AudioNode | null {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return null;
    return this.ensureBus();
  }

  private playDecoded(entry: DecodedSfx, opts: PlayOpts): void {
    const out = this.getOutput();
    if (!this.ctx || !out) return;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = entry.buffer;
    const jitter = opts.rateJitter ? (Math.random() * 2 - 1) * opts.rateJitter : 0;
    const rate = Math.max(0.25, (opts.rate ?? 1) + jitter);
    src.playbackRate.setValueAtTime(rate, now);

    const gain = this.ctx.createGain();
    const fadeOut = opts.fadeOut ?? 0.06;
    const offset = Math.min(
      Math.max(0, entry.buffer.duration - 0.05),
      entry.trimStartSec + (opts.startOffset ?? 0)
    );
    const availableSec = Math.max(0.05, (entry.buffer.duration - offset) / rate);
    const playDur = opts.maxDuration ? Math.min(availableSec, opts.maxDuration) : availableSec;
    const effectiveFade = Math.min(fadeOut, playDur * 0.45);

    gain.gain.setValueAtTime(opts.volume, now);
    if (playDur > effectiveFade) {
      gain.gain.setValueAtTime(opts.volume, now + playDur - effectiveFade);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + playDur);
    }

    src.connect(gain);
    const pan = opts.pan ?? 0;
    if (Math.abs(pan) > 0.01 && typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      gain.connect(panner);
      panner.connect(out);
    } else {
      gain.connect(out);
    }

    const srcDur = Math.max(0.05, playDur * rate);
    src.start(now, offset, srcDur + 0.02);
  }

  private playSample(key: SfxKey, opts: PlayOpts): void {
    if (this.muted) return;
    if (!this.ctx) {
      this.unlock();
    }
    if (!this.ctx) return;
    const requestedAt = performance.now();

    const triggerWhenReady = () => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const cached = this.cache.get(key);
      if (cached) {
        this.playDecoded(cached, opts);
        return;
      }
      void this.loadSample(key).then((entry) => {
        if (!entry || !opts.playWhenReady) return;
        if (this.muted || performance.now() - requestedAt > 1800) return;
        this.playDecoded(entry, opts);
      });
    };

    if (this.ctx.state === 'suspended') {
      void this.ctx
        .resume()
        .then(() => {
          if (opts.playWhenReady && performance.now() - requestedAt <= 1800) {
            triggerWhenReady();
          }
        })
        .catch(() => {});
      return;
    }

    triggerWhenReady();
  }

  // -------------------------------------------------------------------------
  // Space Travel — Seamless Crossfaded Starship Engine & Spatialized SFX
  // -------------------------------------------------------------------------
  public startSpaceEngine(): void {
    this.spaceEngineDesired = true;
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    if (this.spaceEngineRunning) return;

    if (!this.spaceLoopBuffer) {
      if (this.spaceEngineLoading) return;
      this.spaceEngineLoading = true;
      void this.loadSample('space_engine').then((entry) => {
        this.spaceEngineLoading = false;
        if (!entry || !this.spaceEngineDesired || this.muted || this.spaceEngineRunning) return;
        this.startSpaceEngineNodes();
      });
      return;
    }
    this.startSpaceEngineNodes();
  }

  private startSpaceEngineNodes(): void {
    const out = this.getOutput();
    if (!this.ctx || !out || !this.spaceLoopBuffer) return;
    this.teardownSpaceEngineNodes(true);

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.spaceLoopBuffer;
    src.loop = true;
    src.playbackRate.setValueAtTime(0.94, now);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1500, now);
    filter.Q.value = 0.7;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.26, now + 0.4);

    let panner: StereoPannerNode | null = null;
    src.connect(filter);
    filter.connect(gain);
    if (typeof this.ctx.createStereoPanner === 'function') {
      panner = this.ctx.createStereoPanner();
      panner.pan.value = 0;
      gain.connect(panner);
      panner.connect(out);
    } else {
      gain.connect(out);
    }

    src.start(now);
    this.spaceEngineRunning = true;
    this.spaceSrc = src;
    this.spaceFilter = filter;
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
    this.spaceSrc?.playbackRate.setTargetAtTime(0.94 + p * 0.22 + Math.abs(b) * 0.07, now, 0.08);
    this.spaceFilter?.frequency.setTargetAtTime(1200 + p * 2200 + Math.abs(b) * 700, now, 0.08);
    this.spacePanner?.pan.setTargetAtTime(Math.max(-0.55, Math.min(0.55, b * 0.45)), now, 0.07);
    this.spaceGain?.gain.setTargetAtTime(0.22 + p * 0.08 + Math.abs(b) * 0.03, now, 0.1);
  }

  public stopSpaceEngine(immediate = false): void {
    this.spaceEngineDesired = false;
    this.teardownSpaceEngineNodes(immediate);
  }

  private teardownSpaceEngineNodes(immediate: boolean): void {
    if (!this.spaceEngineRunning) return;
    this.spaceEngineRunning = false;
    const src = this.spaceSrc;
    const filter = this.spaceFilter;
    const panner = this.spacePanner;
    const gain = this.spaceGain;
    this.spaceSrc = null;
    this.spaceFilter = null;
    this.spacePanner = null;
    this.spaceGain = null;

    const cleanup = (): void => {
      if (src) {
        try {
          src.stop();
        } catch {}
        try {
          src.disconnect();
        } catch {}
      }
      for (const node of [filter, gain, panner]) {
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
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    } catch {}
    setTimeout(cleanup, 210);
  }

  public playSpaceLaunch(): void {
    this.playSample('space_launch', { volume: 0.48, maxDuration: 2.2, fadeOut: 0.35, playWhenReady: true });
  }

  public playAsteroidWhoosh(pan = 0): void {
    const now = performance.now();
    if (now - this.lastWhooshAt < 160) return;
    this.lastWhooshAt = now;
    this.playSample('space_whoosh', {
      volume: 0.36,
      rate: 1.08,
      rateJitter: 0.09,
      pan: Math.max(-0.85, Math.min(0.85, pan)),
      maxDuration: 0.85,
      fadeOut: 0.15
    });
  }

  public playSpaceRingBoost(): void {
    this.playSample('space_coin', { volume: 0.34, maxDuration: 0.7, playWhenReady: true });
    this.playSample('space_boost', { volume: 0.3, rate: 1.1, maxDuration: 0.75, playWhenReady: true });
  }

  public playSpaceShieldHit(): void {
    this.playSample('space_shield_hit', { volume: 0.52, maxDuration: 0.95, fadeOut: 0.15, playWhenReady: true });
  }

  public playHyperspaceArrival(): void {
    this.playSample('space_arrival', { volume: 0.48, maxDuration: 1.9, fadeOut: 0.3, playWhenReady: true });
  }

  // -------------------------------------------------------------------------
  // 3D Cinematics & Comic Stingers
  // -------------------------------------------------------------------------
  public playOrbitalApproach(): void {
    this.playSample('orbital_flyby', { volume: 0.46, maxDuration: 2.6, fadeOut: 0.4, playWhenReady: true });
  }

  public playAtmosphericReentry(): void {
    this.playSample('reentry', { volume: 0.48, maxDuration: 2.3, fadeOut: 0.35, playWhenReady: true });
  }

  public playLandingTouchdown(): void {
    this.playSample('touchdown', { volume: 0.52, maxDuration: 1.2, fadeOut: 0.2, playWhenReady: true });
  }

  public playRampDeploy(): void {
    this.playSample('ramp_door', { volume: 0.42, maxDuration: 1.2, fadeOut: 0.2, playWhenReady: true });
  }

  public playBossIntroStinger(isPlanetFinal = false): void {
    if (isPlanetFinal) {
      this.playSample('boss_final_horn', { volume: 0.56, maxDuration: 3.4, fadeOut: 0.45, playWhenReady: true });
    } else {
      this.playSample('boss_braaam', { volume: 0.52, maxDuration: 2.4, fadeOut: 0.35, playWhenReady: true });
    }
  }

  public playGateBreach(): void {
    this.playSample('explosion_debris', { volume: 0.58, maxDuration: 2.6, fadeOut: 0.4, playWhenReady: true });
  }

  public playExplosion(heavy = false): void {
    const now = performance.now();
    if (heavy) {
      this.playSample('explosion_heavy', {
        volume: 0.56,
        rate: 0.96,
        rateJitter: 0.05,
        maxDuration: 2.2,
        fadeOut: 0.35,
        playWhenReady: true
      });
    } else {
      if (now - this.lastExplosionAt < 85) return;
      this.lastExplosionAt = now;
      this.playSample('explosion_short', {
        volume: 0.38,
        rate: 0.95,
        rateJitter: 0.08,
        maxDuration: 0.85,
        fadeOut: 0.12,
        playWhenReady: true
      });
    }
  }

  public playDropPodWhistle(): void {
    this.playSample('drop_pod', { volume: 0.46, maxDuration: 2.0, fadeOut: 0.25, playWhenReady: true });
  }

  // -------------------------------------------------------------------------
  // Minigames — Capital Tower Defense & Siege/Defense Deploy
  // -------------------------------------------------------------------------
  public playTdShot(kind: 'gatling' | 'cryo' | 'mortar'): void {
    const now = performance.now();
    if (kind === 'gatling') {
      if (now - this.lastTdGatlingAt < 80) return;
      this.lastTdGatlingAt = now;
      this.playSample('gun_rifle', { volume: 0.2, rate: 1.24, rateJitter: 0.07, maxDuration: 0.15 });
    } else if (kind === 'cryo') {
      if (now - this.lastTdCryoAt < 140) return;
      this.lastTdCryoAt = now;
      this.playSample('gun_plasma', { volume: 0.24, rate: 1.28, rateJitter: 0.06, maxDuration: 0.28 });
    } else {
      if (now - this.lastTdMortarAt < 200) return;
      this.lastTdMortarAt = now;
      this.playSample('gun_cannon', { volume: 0.34, rate: 0.72, rateJitter: 0.05, maxDuration: 0.45 });
    }
  }

  public playTdBuild(): void {
    this.playSample('ui_deploy', { volume: 0.3, maxDuration: 0.45, playWhenReady: true });
    this.playSample('ui_confirm', { volume: 0.28, maxDuration: 0.5, playWhenReady: true });
  }

  public playDeployUnit(): void {
    this.playSample('ui_deploy', { volume: 0.32, rate: 1.08, rateJitter: 0.05, maxDuration: 0.45, playWhenReady: true });
  }

  // -------------------------------------------------------------------------
  // Core Runner / Boss / UI SFX
  // -------------------------------------------------------------------------
  public playShot(weapon: WeaponKind): void {
    const now = performance.now();
    if (weapon === 'shotgun') {
      if (now - this.lastShotSoundAt < 110) return;
      this.lastShotSoundAt = now;
      this.playSample('gun_shotgun', { volume: 0.34, rate: 0.96, rateJitter: 0.05, maxDuration: 0.44 });
    } else if (weapon === 'laser') {
      if (now - this.lastShotSoundAt < 75) return;
      this.lastShotSoundAt = now;
      this.playSample('gun_laser', { volume: 0.26, rate: 1.04, rateJitter: 0.06, maxDuration: 0.24 });
    } else if (weapon === 'moto' || weapon === 'minigun') {
      if (now - this.lastShotSoundAt < 65) return;
      this.lastShotSoundAt = now;
      this.playSample('gun_rifle', { volume: 0.22, rate: 1.18, rateJitter: 0.07, maxDuration: 0.16 });
    } else {
      if (now - this.lastShotSoundAt < 75) return;
      this.lastShotSoundAt = now;
      this.playSample('gun_rifle', { volume: 0.26, rate: 1.0, rateJitter: 0.06, maxDuration: 0.24 });
    }
  }

  public playBarrelHit(): void {
    const now = performance.now();
    if (now - this.lastBarrelHitAt < 60) return;
    this.lastBarrelHitAt = now;
    this.playSample('impact_wood', { volume: 0.24, rate: 1.05, rateJitter: 0.09, maxDuration: 0.18 });
  }

  public playBarrelBreak(): void {
    this.playSample('explosion_short', { volume: 0.36, rate: 1.15, rateJitter: 0.06, maxDuration: 0.55, playWhenReady: true });
  }

  public playGate(positive: boolean): void {
    this.playSample(positive ? 'ui_gate_ok' : 'ui_gate_bad', { volume: 0.36, maxDuration: 0.65, playWhenReady: true });
  }

  public playEnemyPop(): void {
    const now = performance.now();
    if (now - this.lastEnemyPopAt < 55) return;
    this.lastEnemyPopAt = now;
    this.playSample('impact_hit', { volume: 0.24, rate: 1.08, rateJitter: 0.1, maxDuration: 0.2 });
  }

  public playUpgrade(): void {
    this.playSample('ui_confirm', { volume: 0.36, maxDuration: 0.65, playWhenReady: true });
  }

  public playBossHit(): void {
    const now = performance.now();
    if (now - this.lastBossHitAt < 70) return;
    this.lastBossHitAt = now;
    this.playSample('impact_metal', { volume: 0.26, rate: 1.18, rateJitter: 0.1, maxDuration: 0.2 });
  }

  public playDamage(): void {
    this.playSample('space_shield_hit', { volume: 0.38, rate: 1.05, maxDuration: 0.55, playWhenReady: true });
  }

  public playVictory(): void {
    this.playSample('victory_fanfare', { volume: 0.46, maxDuration: 3.8, fadeOut: 0.35, playWhenReady: true });
  }

  public playGameOver(): void {
    this.playSample('game_over', { volume: 0.46, maxDuration: 2.4, fadeOut: 0.3, playWhenReady: true });
  }

  public playWarTrumpet(epic = false): void {
    if (epic) {
      this.playSample('war_horn_epic', { volume: 0.5, maxDuration: 3.8, fadeOut: 0.4, playWhenReady: true });
    } else {
      this.playSample('war_horn', { volume: 0.46, maxDuration: 3.2, fadeOut: 0.35, playWhenReady: true });
    }
  }
}
