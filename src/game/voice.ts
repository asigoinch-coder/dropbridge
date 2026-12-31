import { getCurrentLang } from './i18n';

export class VoiceController {
  private audio: HTMLAudioElement | null = null;
  private eqCtx: AudioContext | null = null;
  private eqConnected = false;
  private eqFailed = false;
  private readonly isMuted: () => boolean;
  private onEndedCb: (() => void) | null = null;
  private activeClipId: string | null = null;
  private fallbackTried = false;
  private pendingBlocked: { clipId: string; onEnded?: () => void } | null = null;
  private playing = false;

  constructor(isMuted: () => boolean) {
    this.isMuted = isMuted;
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  public play(clipId: string, onEnded?: () => void): boolean {
    this.stop();
    if (this.isMuted()) return false;

    const audio = this.ensureAudio();
    if (this.eqConnected && this.eqCtx && this.eqCtx.state === 'suspended') {
      void this.eqCtx.resume().catch(() => {});
    }
    this.activeClipId = clipId;
    this.fallbackTried = false;
    this.onEndedCb = onEnded ?? null;
    this.playing = true;
    audio.src = `./voice/${getCurrentLang()}/${clipId}.mp3`;
    audio.currentTime = 0;

    const promise = audio.play();
    if (promise && typeof promise.catch === 'function') {
      promise.catch(() => {
        if (this.activeClipId !== clipId) return;
        this.playing = false;
        this.pendingBlocked = { clipId, onEnded };
      });
    }
    return true;
  }

  public unlock(): void {
    if (this.isMuted()) return;
    this.ensureEqChain();
    if (this.eqCtx && this.eqCtx.state === 'suspended') {
      void this.eqCtx.resume().catch(() => {});
    }
    if (!this.pendingBlocked) return;
    const pending = this.pendingBlocked;
    this.pendingBlocked = null;
    this.play(pending.clipId, pending.onEnded);
  }

  public setMuted(muted: boolean): void {
    if (muted) {
      this.stop();
    }
  }

  public stop(): void {
    this.pendingBlocked = null;
    this.onEndedCb = null;
    this.activeClipId = null;
    this.playing = false;
    if (this.audio) {
      this.audio.pause();
      try {
        this.audio.currentTime = 0;
      } catch {
        // Ignore if not yet seekable
      }
    }
  }

  private ensureAudio(): HTMLAudioElement {
    if (!this.audio) {
      this.audio = new Audio();
      this.audio.preload = 'auto';
      this.audio.crossOrigin = 'anonymous';
      this.audio.volume = 0.96;
      this.audio.addEventListener('ended', () => {
        this.playing = false;
        const cb = this.onEndedCb;
        this.onEndedCb = null;
        this.activeClipId = null;
        if (cb) cb();
      });
      this.audio.addEventListener('error', () => {
        if (this.activeClipId && !this.fallbackTried && getCurrentLang() !== 'en' && this.audio) {
          this.fallbackTried = true;
          this.audio.src = `./voice/en/${this.activeClipId}.mp3`;
          void this.audio.play().catch(() => {
            this.playing = false;
            const cb = this.onEndedCb;
            this.onEndedCb = null;
            this.activeClipId = null;
            if (cb) cb();
          });
          return;
        }
        this.playing = false;
        const cb = this.onEndedCb;
        this.onEndedCb = null;
        this.activeClipId = null;
        if (cb) cb();
      });
    }
    return this.audio;
  }

  private ensureEqChain(): void {
    // Only route HTMLAudioElement through Web Audio once unlocked to avoid muting autoplay fallback
    if (this.eqConnected || this.eqFailed) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        this.eqFailed = true;
        return;
      }
      if (!this.eqCtx) {
        this.eqCtx = new AudioCtx();
      }
      if (this.eqCtx.state !== 'running') {
        void this.eqCtx.resume().catch(() => {});
        return;
      }
      const audio = this.ensureAudio();
      const source = this.eqCtx.createMediaElementSource(audio);
      const lowShelf = this.eqCtx.createBiquadFilter();
      lowShelf.type = 'lowshelf';
      lowShelf.frequency.value = 165;
      lowShelf.gain.value = 2.8;

      const sibilanceCut = this.eqCtx.createBiquadFilter();
      sibilanceCut.type = 'peaking';
      sibilanceCut.frequency.value = 6200;
      sibilanceCut.Q.value = 1.4;
      sibilanceCut.gain.value = -2.5;

      const comp = this.eqCtx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 10;
      comp.ratio.value = 4;
      comp.attack.value = 0.008;
      comp.release.value = 0.16;

      source.connect(lowShelf);
      lowShelf.connect(sibilanceCut);
      sibilanceCut.connect(comp);
      comp.connect(this.eqCtx.destination);
      this.eqConnected = true;
    } catch {
      this.eqFailed = true;
    }
  }
}
