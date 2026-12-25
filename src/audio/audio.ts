import type { Cue } from '@/game/types';
import type { GameState } from '@/game/state';
import { Music } from './music';
import { Sfx } from './sfx';
import { Synth } from './synth';

export interface Volumes {
  sfx: number;
  music: number;
}

/** Owns the audio context, which browsers only allow after the first tap or key. */
export class GameAudio {
  private synth: Synth | null = null;
  private sfx: Sfx | null = null;
  private music: Music | null = null;
  private volumes: Volumes = { sfx: 0.8, music: 0.6 };
  private isPaused = false;

  unlock(): void {
    if (!this.synth) {
      this.synth = new Synth();
      this.sfx = new Sfx(this.synth);
      this.music = new Music(this.synth);
      this.setVolumes(this.volumes);
    }
    if (!this.isPaused) void this.synth.ctx.resume();
  }

  setVolumes(volumes: Volumes): void {
    this.volumes = volumes;
    if (!this.synth) return;
    const now = this.synth.ctx.currentTime;
    this.synth.sfx.gain.setTargetAtTime(volumes.sfx, now, 0.02);
    this.synth.music.gain.setTargetAtTime(volumes.music * 0.75, now, 0.05);
  }

  setPaused(isPaused: boolean): void {
    this.isPaused = isPaused;
    if (!this.synth) return;
    void (isPaused ? this.synth.ctx.suspend() : this.synth.ctx.resume());
  }

  play(cue: Cue, width: number): void {
    if (cue.type === 'sound') this.sfx?.play(cue.name, cue.level, (cue.x / width) * 1.4 - 0.7);
  }

  update(state: GameState): void {
    if (!this.music || this.isPaused) return;
    const awake = Object.values(state.realms).filter((r) => r.awake).length;
    this.music.heat = Math.min(1, (state.phase === 'live' ? 0.3 : 0) + awake * 0.12 + state.combo * 0.12 + (state.mode ? 0.45 : 0));
    this.music.setSong(state.mode?.id ?? 'main');
    this.music.update();
  }
}
