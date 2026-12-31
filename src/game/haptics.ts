import { Capacitor, registerPlugin } from '@capacitor/core';

const STORAGE_HAPTICS_OFF_KEY = 'lastbridge_haptics_off';

interface NativeHapticsPluginApi {
  vibrate(options: { timings: number[]; amplitudes?: number[] }): Promise<void>;
  cancel(): Promise<void>;
}

const NativeHaptics = registerPlugin<NativeHapticsPluginApi>('NativeHaptics');

export type HapticKind =
  | 'ui_tap'
  | 'confirm'
  | 'gate_good'
  | 'gate_bad'
  | 'upgrade'
  | 'error'
  | 'troop_loss'
  | 'hit'
  | 'boss_appear'
  | 'explosion'
  | 'victory'
  | 'defeat';

export interface HapticSpec {
  timings: number[];
  amplitudes: number[];
  priority: number;
  cooldownMs: number;
}

export const HAPTIC_SPECS: Record<HapticKind, HapticSpec> = {
  ui_tap: { timings: [10], amplitudes: [75], priority: 1, cooldownMs: 30 },
  confirm: { timings: [18], amplitudes: [140], priority: 2, cooldownMs: 40 },
  gate_good: { timings: [18], amplitudes: [150], priority: 3, cooldownMs: 45 },
  gate_bad: { timings: [24, 30, 26], amplitudes: [175, 0, 195], priority: 3, cooldownMs: 50 },
  upgrade: { timings: [14, 28, 24], amplitudes: [135, 0, 205], priority: 3, cooldownMs: 55 },
  error: { timings: [18, 28, 18], amplitudes: [155, 0, 155], priority: 3, cooldownMs: 60 },
  troop_loss: { timings: [28], amplitudes: [220], priority: 3, cooldownMs: 30 },
  hit: { timings: [24], amplitudes: [185], priority: 3, cooldownMs: 55 },
  boss_appear: { timings: [36, 44, 58], amplitudes: [165, 0, 240], priority: 4, cooldownMs: 120 },
  explosion: { timings: [38, 26, 62], amplitudes: [215, 0, 255], priority: 4, cooldownMs: 80 },
  victory: {
    timings: [26, 36, 26, 36, 68],
    amplitudes: [155, 0, 190, 0, 250],
    priority: 5,
    cooldownMs: 0
  },
  defeat: { timings: [75, 42, 105], amplitudes: [220, 0, 165], priority: 5, cooldownMs: 0 }
};

export class HapticsController {
  private enabled: boolean;
  private lastPulseAt = 0;
  private lastPriority = 0;

  constructor() {
    try {
      this.enabled = localStorage.getItem(STORAGE_HAPTICS_OFF_KEY) !== '1';
    } catch {
      this.enabled = true;
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public toggle(): boolean {
    this.enabled = !this.enabled;
    try {
      localStorage.setItem(STORAGE_HAPTICS_OFF_KEY, this.enabled ? '0' : '1');
    } catch {
      // Ignore storage errors
    }
    if (this.enabled) {
      this.vibrateRaw([18], [150]);
    } else {
      this.cancelRaw();
    }
    return this.enabled;
  }

  public pulse(kind: HapticKind): void {
    if (!this.enabled) return;
    const spec = HAPTIC_SPECS[kind];
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (
      now - this.lastPulseAt < spec.cooldownMs &&
      spec.priority <= this.lastPriority &&
      spec.priority < 5
    ) {
      return;
    }
    this.lastPulseAt = now;
    this.lastPriority = spec.priority;
    this.vibrateRaw(spec.timings, spec.amplitudes);
  }

  private vibrateRaw(timings: number[], amplitudes?: number[]): void {
    try {
      if (Capacitor.isNativePlatform()) {
        void NativeHaptics.vibrate({ timings, amplitudes }).catch(() => {});
        return;
      }
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(timings.length === 1 ? timings[0] : timings);
      }
    } catch {
      // Ignore unsupported environments or permission blocks
    }
  }

  private cancelRaw(): void {
    try {
      if (Capacitor.isNativePlatform()) {
        void NativeHaptics.cancel().catch(() => {});
        return;
      }
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(0);
      }
    } catch {
      // Ignore unsupported environments or permission blocks
    }
  }
}
