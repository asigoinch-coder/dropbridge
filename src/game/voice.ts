import { getCurrentLang, SUPPORTED_LANGUAGES, tVoice } from './i18n';

const LANG_LOCALE_MAP = new Map<string, string>(
  SUPPORTED_LANGUAGES.map((l) => [l.code, l.numberLocale])
);

interface NativeTtsPluginApi {
  speak(opts: {
    text: string;
    lang: string;
    rate?: number;
    pitch?: number;
    id: string;
  }): Promise<{ started?: boolean }>;
  stop(): Promise<void>;
  addListener(
    eventName: 'done',
    cb: (data: { id?: string }) => void
  ): Promise<{ remove: () => void }>;
}

function getNativeTts(): NativeTtsPluginApi | null {
  try {
    const cap = (window as unknown as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        Plugins?: { NativeTts?: NativeTtsPluginApi };
      };
    }).Capacitor;
    const plugin = cap?.Plugins?.NativeTts;
    if (plugin && typeof plugin.speak === 'function') {
      return plugin;
    }
  } catch {
    // Ignore
  }
  return null;
}

export class VoiceController {
  private readonly isMuted: () => boolean;
  private onEndedCb: (() => void) | null = null;
  private watchdogId = 0;
  private activeToken = 0;
  private playing = false;
  private nativeListenerBound = false;

  constructor(isMuted: () => boolean) {
    this.isMuted = isMuted;
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  private bindNativeListener(native: NativeTtsPluginApi): void {
    if (this.nativeListenerBound) return;
    this.nativeListenerBound = true;
    void native.addListener('done', (data) => {
      if (data?.id && Number(data.id) !== this.activeToken) return;
      this.finishCurrent(this.activeToken);
    });
  }

  private finishCurrent(token: number): void {
    if (this.activeToken !== token) return;
    this.clearWatchdog();
    this.playing = false;
    const cb = this.onEndedCb;
    this.onEndedCb = null;
    if (cb) cb();
  }

  public play(clipId: string, onEnded?: () => void): boolean {
    this.stop();
    if (this.isMuted()) return false;
    if (typeof window === 'undefined') return false;

    const text = tVoice(clipId).trim();
    if (!text) return false;

    const token = ++this.activeToken;
    this.onEndedCb = onEnded ?? null;
    this.playing = true;
    const targetLocale = LANG_LOCALE_MAP.get(getCurrentLang()) ?? 'en-US';
    const maxMs = Math.max(4500, text.length * 105 + 2800);

    // 1. Native Android TTS (works reliably inside Capacitor WebView where speechSynthesis is silent)
    const native = getNativeTts();
    if (native) {
      this.bindNativeListener(native);
      this.watchdogId = window.setTimeout(() => this.finishCurrent(token), maxMs);
      void native
        .speak({ text, lang: targetLocale, rate: 1.0, pitch: 0.96, id: String(token) })
        .then((res) => {
          if (res && res.started === false) {
            this.finishCurrent(token);
          }
        })
        .catch(() => this.finishCurrent(token));
      return true;
    }

    // 2. Browser Web Speech API fallback
    if (!('speechSynthesis' in window)) {
      this.playing = false;
      this.onEndedCb = null;
      return false;
    }

    try {
      const synth = window.speechSynthesis;
      const utt = new SpeechSynthesisUtterance(text);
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

      const finish = () => this.finishCurrent(token);
      utt.onend = finish;
      utt.onerror = finish;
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
    const native = getNativeTts();
    if (native) {
      this.bindNativeListener(native);
      return;
    }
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
    const native = getNativeTts();
    if (native) {
      void native.stop().catch(() => {});
      return;
    }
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
