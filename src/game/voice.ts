import { Capacitor, registerPlugin } from '@capacitor/core';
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

const NativeTts = registerPlugin<NativeTtsPluginApi>('NativeTts');
const IS_NATIVE_APP = Capacitor.isNativePlatform();

export class VoiceController {
  private readonly isMuted: () => boolean;
  private onEndedCb: (() => void) | null = null;
  private watchdogId = 0;
  private speakDelayId = 0;
  private activeToken = 0;
  private playing = false;
  private nativeListenerBound = false;
  private browserListenersBound = false;
  // Retain active utterance reference so Chromium GC cannot kill speech mid-sentence
  private currentUtt: SpeechSynthesisUtterance | null = null;
  private pendingBlocked: { clipId: string; onEnded?: () => void } | null = null;

  constructor(isMuted: () => boolean) {
    this.isMuted = isMuted;
    if (typeof window !== 'undefined') {
      this.bindListeners();
    }
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  private bindListeners(): void {
    if (this.browserListenersBound) return;
    this.browserListenersBound = true;
    const wake = () => {
      if (!this.isMuted()) this.unlock();
    };
    window.addEventListener('pointerdown', wake, { passive: true });
    window.addEventListener('touchstart', wake, { passive: true });
    if (!IS_NATIVE_APP && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.addEventListener('voiceschanged', () => {
          window.speechSynthesis.getVoices();
        });
      } catch {
        // Ignore unsupported listener
      }
    }
  }

  private bindNativeListener(): void {
    if (!IS_NATIVE_APP || this.nativeListenerBound) return;
    this.nativeListenerBound = true;
    void NativeTts.addListener('done', (data) => {
      if (data?.id && Number(data.id) !== this.activeToken) return;
      this.finishCurrent(this.activeToken);
    }).catch(() => {
      this.nativeListenerBound = false;
    });
  }

  private finishCurrent(token: number): void {
    if (this.activeToken !== token) return;
    this.clearTimers();
    this.currentUtt = null;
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

    // 1. Native Android TTS via Capacitor 7 registerPlugin()
    if (IS_NATIVE_APP) {
      this.bindNativeListener();
      this.watchdogId = window.setTimeout(() => this.finishCurrent(token), maxMs);
      void NativeTts.speak({ text, lang: targetLocale, rate: 1.0, pitch: 0.96, id: String(token) })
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

      this.currentUtt = utt;
      utt.onend = () => this.finishCurrent(token);
      utt.onerror = (ev) => {
        if (ev.error === 'not-allowed' && this.activeToken === token) {
          this.clearTimers();
          this.currentUtt = null;
          this.playing = false;
          this.onEndedCb = null;
          this.pendingBlocked = { clipId, onEnded };
          return;
        }
        this.finishCurrent(token);
      };

      const speakNow = () => {
        if (this.activeToken !== token || this.isMuted() || this.currentUtt !== utt) return;
        this.watchdogId = window.setTimeout(() => this.finishCurrent(token), maxMs);
        try {
          synth.speak(utt);
        } catch {
          this.finishCurrent(token);
        }
      };

      // Avoid Chromium silently dropping speak() called in the same tick as cancel()
      if (synth.speaking || synth.pending) {
        synth.cancel();
        this.speakDelayId = window.setTimeout(speakNow, 45);
      } else {
        speakNow();
      }
      return true;
    } catch {
      this.clearTimers();
      this.currentUtt = null;
      this.playing = false;
      this.onEndedCb = null;
      return false;
    }
  }

  public unlock(): void {
    if (this.isMuted()) return;
    if (IS_NATIVE_APP) {
      this.bindNativeListener();
    } else {
      try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.getVoices();
        }
      } catch {
        // Ignore unsupported environments
      }
    }
    if (this.pendingBlocked) {
      const pending = this.pendingBlocked;
      this.pendingBlocked = null;
      this.play(pending.clipId, pending.onEnded);
    }
  }

  public setMuted(muted: boolean): void {
    if (muted) {
      this.stop();
    }
  }

  public stop(): void {
    this.activeToken += 1;
    this.pendingBlocked = null;
    this.clearTimers();
    this.currentUtt = null;
    this.onEndedCb = null;
    this.playing = false;
    if (IS_NATIVE_APP) {
      void NativeTts.stop().catch(() => {});
      return;
    }
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
        }
      }
    } catch {
      // Ignore unsupported environments
    }
  }

  private clearTimers(): void {
    if (this.watchdogId) {
      window.clearTimeout(this.watchdogId);
      this.watchdogId = 0;
    }
    if (this.speakDelayId) {
      window.clearTimeout(this.speakDelayId);
      this.speakDelayId = 0;
    }
  }
}
