import type { ModeId } from '@/game/types';
import type { Synth } from './synth';

const LOOKAHEAD = 0.14;
const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

interface Song {
  bpm: number;
  /** Root and chord tones per bar, as midi notes. */
  bars: number[][];
  bass: number[];
}

const PULSE = [0, -1, 0, 12, -1, 0, 7, -1, 0, -1, 12, 0, -1, 7, 10, -1];
const DRIVE = [0, 0, 12, 0, 0, 12, 0, 7, 0, 0, 12, 0, 10, 0, 7, 12];

const SONGS: Record<ModeId | 'main', Song> = {
  main: { bpm: 112, bass: PULSE, bars: [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]] },
  thunder: { bpm: 138, bass: DRIVE, bars: [[40, 55, 59, 64], [40, 55, 59, 64], [36, 55, 60, 64], [38, 54, 57, 62]] },
  flare: { bpm: 126, bass: DRIVE, bars: [[43, 59, 62, 67], [41, 57, 60, 65], [48, 60, 64, 67], [38, 57, 62, 66]] },
  harrow: { bpm: 120, bass: PULSE, bars: [[38, 53, 57, 62], [39, 55, 58, 63], [38, 53, 57, 62], [37, 52, 56, 61]] },
  ascension: { bpm: 146, bass: DRIVE, bars: [[45, 57, 61, 64], [47, 59, 62, 66], [49, 61, 64, 68], [50, 62, 66, 69]] },
};

/** A sixteen-step sequencer whose layers open up as the play heats up. */
export class Music {
  /** 0 calm, 1 full. */
  heat = 0;
  private song: Song = SONGS.main;
  private next: ModeId | 'main' = 'main';
  private step = 0;
  private time = 0;

  constructor(private readonly synth: Synth) {}

  setSong(id: ModeId | 'main'): void {
    this.next = id;
  }

  update(): void {
    const now = this.synth.ctx.currentTime;
    if (this.time < now - 0.3) this.time = now + 0.05;
    while (this.time < now + LOOKAHEAD) {
      if (this.step % 4 === 0 && this.song !== SONGS[this.next]) {
        this.song = SONGS[this.next];
        this.step = 0;
      }
      this.playStep(this.time);
      this.time += 60 / this.song.bpm / 4;
      this.step = (this.step + 1) % 64;
    }
  }

  private playStep(at: number): void {
    const { synth, song, heat } = this;
    const beat = this.step % 16;
    const bar = song.bars[Math.floor(this.step / 16)]!;
    const [root, ...chord] = bar as [number, ...number[]];
    const bus = synth.music;
    const offset = song.bass[beat]!;
    if (offset >= 0) synth.tone({ freq: hz(root + offset - 12), type: 'sawtooth', dur: 0.17, gain: 0.17, cutoff: 420 + heat * 900 }, bus, at);
    if (beat === 0) chord.forEach((n) => synth.tone({ freq: hz(n), type: 'triangle', dur: (60 / song.bpm) * 3.8, gain: 0.045, cutoff: 1500 }, bus, at));
    this.playDrums(at, beat);
    if (heat < 0.25) return;
    const arp = chord[(beat * 2 + Math.floor(this.step / 16)) % chord.length]! + (beat % 8 < 4 ? 12 : 24);
    synth.tone({ freq: hz(arp), dur: 0.1, gain: 0.022 + heat * 0.022, cutoff: 1800 + heat * 2600, pan: beat % 2 ? 0.4 : -0.4 }, bus, at);
  }

  private playDrums(at: number, beat: number): void {
    const { synth, heat } = this;
    const bus = synth.music;
    const isKick = beat % 4 === 0 || (heat > 0.6 && beat === 14);
    if (isKick) synth.tone({ freq: 135, to: 42, type: 'sine', dur: 0.17, gain: 0.42 }, bus, at);
    if (beat % 8 === 4) synth.hiss({ dur: 0.13, gain: 0.13 + heat * 0.06, from: 2200, to: 1100, q: 0.6 }, bus, at);
    const isHat = heat > 0.45 ? true : beat % 4 === 2;
    if (isHat) synth.hiss({ dur: beat % 4 === 2 ? 0.07 : 0.025, gain: 0.05, from: 9000, to: 8000, type: 'highpass' }, bus, at);
  }
}
