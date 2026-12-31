import { getCurrentLang, SUPPORTED_LANGUAGES, tVoice } from './i18n';

const LANG_LOCALE_MAP = new Map<string, string>(
  SUPPORTED_LANGUAGES.map((l) => [l.code, l.numberLocale])
);

export class VoiceController {
  private readonly isMuted: () => boolean;
  private onEndedCb: (() => void) | null = null;
  private watchdogId = 0;
  private activeToken = 0;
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
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;

    const text = tVoice(clipId).trim();
    if (!text) return false;

    const token = ++this.activeToken;
    this.onEndedCb = onEnded ?? null;
    this.playing = true;

    try {
      const synth = window.speechSynthesis;
      const utt = new SpeechSynthesisUtterance(text);
      const targetLocale = LANG_LOCALE_MAP.get(getCurrentLang()) ?? 'en-US';
      const targetPrefix = targetLocale.split('-')[0].toLowerCase();
      utt.lang = targetLocale;
      utt.rate = 1.0;
      utt.pitch = 0.96;
      utt.volume = 0.95;

      const voices = synth.getVoices();
      const match =
        voices.find((v) => v.lang.toLowerCase() === targetLocale.toLowerCase()) ??
        voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix));
      if (match) {
        utt.voice = match;
      }

      const finish = () => {
        if (this.activeToken !== token) return;
        this.clearWatchdog();
        this.playing = false;
        const cb = this.onEndedCb;
        this.onEndedCb = null;
        if (cb) cb();
      };

      utt.onend = finish;
      utt.onerror = finish;

      // Guard against Android WebViews that drop onend events
      const maxMs = Math.max(4500, text.length * 95 + 2500);
      this.watchdogId = window.setTimeout(finish, maxMs);

      synth.speak(utt);
      return true;
    } catch {
      this.clearWatchdog();
      this.playing = false;
      this.onEndedCb = null;
      return false;
    }
  }

  public unlock(): void {
    if (this.isMuted()) return;
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.getVoices();
      }
    } catch {
      // Ignore unsupported environments
    }
  }

  public setMuted(muted: boolean): void {
    if (muted) {
      this.stop();
    }
  }

  public stop(): void {
    this.activeToken += 1;
    this.clearWatchdog();
    this.onEndedCb = null;
    this.playing = false;
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Ignore unsupported environments
    }
  }

  private clearWatchdog(): void {
    if (this.watchdogId) {
      window.clearTimeout(this.watchdogId);
      this.watchdogId = 0;
    }
  }
}
