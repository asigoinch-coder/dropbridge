const STORAGE_HAPTICS_OFF_KEY = 'lastbridge_haptics_off';

export type HapticKind =
  | 'tap'
  | 'hit'
  | 'gate_good'
  | 'gate_bad'
  | 'explosion'
  | 'victory'
  | 'defeat';

const HAPTIC_PATTERNS: Record<HapticKind, number | number[]> = {
  tap: 12,
  hit: 24,
  gate_good: 18,
  gate_bad: [28, 35, 28],
  explosion: [40, 28, 60],
  victory: [30, 40, 30, 40, 70],
  defeat: [80, 45, 110]
};

export class HapticsController {
  private enabled: boolean;
  private lastPulseAt = 0;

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
    this.vibrateRaw(this.enabled ? 18 : 0);
    return this.enabled;
  }

  public pulse(kind: HapticKind): void {
    if (!this.enabled) return;
    const now = performance.now();
    if (now - this.lastPulseAt < 45 && kind !== 'victory' && kind !== 'defeat') {
      return;
    }
    this.lastPulseAt = now;
    this.vibrateRaw(HAPTIC_PATTERNS[kind]);
  }

  private vibrateRaw(pattern: number | number[]): void {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore unsupported environments or permission blocks
    }
  }
}
