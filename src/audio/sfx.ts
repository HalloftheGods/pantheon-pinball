import type { SoundName } from '@/game/types';
import type { Synth } from './synth';

/** A minor pentatonic, so rapid hits always sound like a tune. */
const SCALE = [220, 261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3, 784, 880, 1046.5, 1174.7, 1318.5];
const note = (i: number): number => SCALE[Math.max(0, Math.min(SCALE.length - 1, Math.floor(i)))]!;
const REPEAT_GAP = 0.028;

type Patch = (s: Synth, level: number, pan: number) => void;

const arpeggio = (steps: number[], gap: number, dur: number, gain: number, type: OscillatorType = 'square'): Patch => (s, _, pan) =>
  steps.forEach((n, i) => s.tone({ freq: note(n), type, at: i * gap, dur, gain, pan, cutoff: 5200 }));

let bumperStep = 0;

const PATCHES: Record<SoundName, Patch> = {
  flip: (s, _, pan) => {
    s.hiss({ dur: 0.035, gain: 0.22, from: 1900, to: 700, pan });
    s.tone({ freq: 150, to: 62, type: 'triangle', dur: 0.06, gain: 0.28, pan });
  },
  flipHit: (s, level, pan) => {
    s.tone({ freq: 210 + level * 120, to: 90, type: 'triangle', dur: 0.09, gain: 0.32 * level, pan });
    s.hiss({ dur: 0.03, gain: 0.2 * level, from: 3200, to: 1200, pan });
  },
  bumper: (s, _, pan) => {
    bumperStep = (bumperStep + 1 + Math.floor(Math.random() * 3)) % 9;
    const f = note(3 + bumperStep);
    s.tone({ freq: f * 2, to: f, dur: 0.14, gain: 0.15, pan, cutoff: 4200 });
    s.tone({ freq: 190, to: 48, type: 'sine', dur: 0.15, gain: 0.5, pan });
  },
  sling: (s, _, pan) => {
    s.tone({ freq: 620, to: 180, type: 'sawtooth', dur: 0.09, gain: 0.13, pan, cutoff: 3000 });
    s.hiss({ dur: 0.05, gain: 0.2, from: 2600, to: 900, pan });
  },
  target: (s, _, pan) => {
    s.tone({ freq: 880, dur: 0.1, gain: 0.11, pan });
    s.tone({ freq: 1318, dur: 0.16, at: 0.05, gain: 0.1, pan });
    s.hiss({ dur: 0.04, gain: 0.24, from: 1400, to: 600, pan });
  },
  bank: arpeggio([5, 7, 9, 10, 12], 0.055, 0.16, 0.1),
  spin: (s, _, pan) => s.tone({ freq: 1500 + Math.random() * 260, dur: 0.03, gain: 0.05, pan }),
  lane: (s, _, pan) => s.tone({ freq: 1174, to: 1318, type: 'triangle', dur: 0.2, gain: 0.18, pan }),
  ramp: (s, _, pan) => {
    s.hiss({ dur: 0.55, gain: 0.13, from: 500, to: 3800, q: 3, pan });
    s.tone({ freq: 220, to: 880, type: 'triangle', dur: 0.45, gain: 0.1, pan });
  },
  rampDone: (s, level, pan) => [0, 2, 4].forEach((n, i) => s.tone({ freq: note(5 + n + Math.min(level, 5)), at: i * 0.06, dur: 0.2, gain: 0.1, pan })),
  orbit: (s, level, pan) => {
    s.hiss({ dur: 0.4, gain: 0.14, from: 900, to: 5200, q: 2, pan });
    if (level > 1) arpeggio([5, 8, 10, 12], 0.05, 0.2, 0.1)(s, 0, pan);
  },
  shrine: (s, _, pan) => {
    [392, 587, 987].forEach((f, i) => s.tone({ freq: f, type: 'sine', dur: 0.9 - i * 0.2, gain: 0.15 - i * 0.035, pan }));
    s.hiss({ dur: 0.05, gain: 0.2, from: 4200, to: 2000, pan });
  },
  saucer: (s, _, pan) => s.tone({ freq: 420, to: 55, type: 'sine', dur: 0.6, gain: 0.36, pan }),
  eject: (s, _, pan) => {
    s.tone({ freq: 90, to: 360, type: 'sawtooth', dur: 0.14, gain: 0.2, pan, cutoff: 1800 });
    s.hiss({ dur: 0.1, gain: 0.25, from: 700, to: 2600, pan });
  },
  wall: (s, level, pan) => s.hiss({ dur: 0.03, gain: 0.14 * level, from: 1500, to: 700, pan }),
  launch: (s, _, pan) => s.hiss({ dur: 0.7, gain: 0.16, from: 400, to: 5000, q: 2, pan }),
  charge: (s, level, pan) => s.tone({ freq: 160 + level * 500, dur: 0.04, gain: 0.05, pan }),
  drain: (s) => {
    s.tone({ freq: 330, to: 55, type: 'sawtooth', dur: 0.8, gain: 0.16, cutoff: 1100 });
    s.tone({ freq: 165, to: 40, type: 'triangle', dur: 0.9, gain: 0.25 });
  },
  save: arpeggio([4, 6, 8], 0.08, 0.2, 0.12, 'triangle'),
  kickback: (s, _, pan) => {
    s.tone({ freq: 110, to: 880, type: 'sawtooth', dur: 0.2, gain: 0.16, pan, cutoff: 3500 });
    s.hiss({ dur: 0.22, gain: 0.3, from: 500, to: 4000, pan });
  },
  thunder: (s, _, pan) => {
    s.hiss({ dur: 0.08, gain: 0.5, from: 6000, to: 1500, q: 0.4, pan });
    s.hiss({ dur: 1.1, gain: 0.5, at: 0.03, from: 260, to: 50, q: 0.5, type: 'lowpass', pan });
  },
  ready: arpeggio([2, 5, 7, 10], 0.09, 0.32, 0.11, 'sawtooth'),
  mode: (s) => {
    [0, 5, 7, 10].forEach((n, i) => s.tone({ freq: note(n), type: 'sawtooth', at: i * 0.07, dur: 0.9, gain: 0.1, cutoff: 2600 }));
    s.tone({ freq: 82, to: 41, type: 'sine', dur: 1.1, gain: 0.55 });
    s.hiss({ dur: 0.9, gain: 0.2, from: 300, to: 6000, q: 0.8 });
  },
  awake: (s) => {
    [0, 3, 5, 7, 9, 10, 12, 13].forEach((n, i) => s.tone({ freq: note(n), at: i * 0.075, dur: 0.5, gain: 0.11 }));
    [220, 329.6, 440].forEach((f) => s.tone({ freq: f, type: 'sawtooth', at: 0.6, dur: 1.4, gain: 0.08, cutoff: 2400 }));
  },
  jackpot: (s, level) => [0, 2, 4, 6].forEach((n, i) => s.tone({ freq: note(n + 5 + Math.min(3, level % 4)), at: i * 0.05, dur: 0.3, gain: 0.12 })),
  super: (s) => {
    for (let i = 0; i < 14; i++) s.tone({ freq: note(i), at: i * 0.045, dur: 0.35, gain: 0.11 });
    s.tone({ freq: 110, to: 55, type: 'sine', dur: 1.4, gain: 0.5 });
    s.hiss({ dur: 1.3, gain: 0.22, from: 6000, to: 800, q: 0.6 });
  },
  extra: arpeggio([5, 7, 10, 7, 10, 12], 0.09, 0.24, 0.13),
  nudge: (s) => s.tone({ freq: 95, to: 45, type: 'triangle', dur: 0.14, gain: 0.45 }),
  tilt: (s) => s.tone({ freq: 220, to: 36, type: 'sawtooth', dur: 1.5, gain: 0.25, cutoff: 900 }),
  tally: arpeggio([3, 5, 7, 5, 8, 10], 0.13, 0.24, 0.1, 'triangle'),
  over: arpeggio([10, 8, 7, 5, 3, 0], 0.17, 0.5, 0.11, 'triangle'),
};

/** Plays named effects, dropping repeats that land almost on top of each other. */
export class Sfx {
  private readonly last = new Map<SoundName, number>();

  constructor(private readonly synth: Synth) {}

  play(name: SoundName, level: number, pan: number): void {
    const now = this.synth.ctx.currentTime;
    if (now - (this.last.get(name) ?? -1) < REPEAT_GAP) return;
    this.last.set(name, now);
    PATCHES[name](this.synth, level, pan);
  }
}
