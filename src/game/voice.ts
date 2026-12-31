export class VoiceController {
  private audio: HTMLAudioElement | null = null;
  private readonly isMuted: () => boolean;
  private onEndedCb: (() => void) | null = null;
  private activeClipId: string | null = null;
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
    this.activeClipId = clipId;
    this.onEndedCb = onEnded ?? null;
    this.playing = true;
    audio.src = `./voice/${clipId}.mp3`;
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
    if (this.isMuted() || !this.pendingBlocked) return;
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
      this.audio.volume = 0.95;
      this.audio.addEventListener('ended', () => {
        this.playing = false;
        const cb = this.onEndedCb;
        this.onEndedCb = null;
        this.activeClipId = null;
        if (cb) cb();
      });
      this.audio.addEventListener('error', () => {
        this.playing = false;
        const cb = this.onEndedCb;
        this.onEndedCb = null;
        this.activeClipId = null;
        if (cb) cb();
      });
    }
    return this.audio;
  }
}
