import type { WeaponKind } from './types';

const STORAGE_MUTED_KEY = 'lastbridge_muted';

export class SoundController {
  private ctx: AudioContext | null = null;
  private muted: boolean;
  private lastShotSoundAt = 0;
  private lastBarrelHitAt = 0;

  constructor() {
    this.muted = localStorage.getItem(STORAGE_MUTED_KEY) === '1';
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    localStorage.setItem(STORAGE_MUTED_KEY, this.muted ? '1' : '0');
    return this.muted;
  }

  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  public playShot(weapon: WeaponKind): void {
    const now = performance.now();
    if (now - this.lastShotSoundAt < 70) return;
    this.lastShotSoundAt = now;

    if (weapon === 'laser') {
      this.tone(920, 320, 0.075, 'sawtooth', 0.045);
    } else if (weapon === 'shotgun') {
      this.tone(280, 95, 0.09, 'square', 0.05);
    } else if (weapon === 'moto' || weapon === 'minigun') {
      this.tone(660, 260, 0.045, 'triangle', 0.035);
    } else {
      this.tone(540, 220, 0.05, 'triangle', 0.035);
    }
  }

  public playBarrelHit(): void {
    const now = performance.now();
    if (now - this.lastBarrelHitAt < 55) return;
    this.lastBarrelHitAt = now;
    this.tone(190, 110, 0.04, 'square', 0.035);
  }

  public playBarrelBreak(): void {
    this.tone(240, 75, 0.16, 'sawtooth', 0.09);
    setTimeout(() => this.tone(520, 780, 0.12, 'triangle', 0.06), 45);
  }

  public playGate(positive: boolean): void {
    if (positive) {
      this.tone(440, 880, 0.14, 'sine', 0.08);
    } else {
      this.tone(280, 120, 0.18, 'sawtooth', 0.075);
    }
  }

  public playEnemyPop(): void {
    this.tone(360, 140, 0.06, 'sine', 0.04);
  }

  public playUpgrade(): void {
    this.tone(523, 659, 0.1, 'triangle', 0.08);
    setTimeout(() => this.tone(659, 1046, 0.18, 'triangle', 0.08), 85);
  }

  public playBossHit(): void {
    const now = performance.now();
    if (now - this.lastBarrelHitAt < 65) return;
    this.lastBarrelHitAt = now;
    this.tone(140, 80, 0.055, 'sawtooth', 0.04);
  }

  public playDamage(): void {
    this.tone(170, 65, 0.14, 'sawtooth', 0.09);
  }

  public playVictory(): void {
    const notes = [523, 659, 784, 1046];
    notes.forEach((freq, idx) => {
      setTimeout(() => this.tone(freq, freq * 1.04, 0.18, 'triangle', 0.09), idx * 95);
    });
  }

  public playGameOver(): void {
    const notes = [330, 262, 196, 130];
    notes.forEach((freq, idx) => {
      setTimeout(() => this.tone(freq, freq * 0.9, 0.2, 'sawtooth', 0.075), idx * 115);
    });
  }
}
