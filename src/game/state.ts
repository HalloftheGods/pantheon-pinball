import type { RealmId } from '@/core/types';
import type { ModeState, Phase, RealmState, Tally } from './types';

export const BALLS_PER_GAME = 3;
export const MAX_MULT = 6;

const freshRealm = (): RealmState => ({ charge: 0, ready: false, awake: false });
export const freshRealms = (): Record<RealmId, RealmState> => ({ storm: freshRealm(), sun: freshRealm(), under: freshRealm() });

/** Everything about a game in progress that is not physics. */
export interface GameState {
  phase: Phase;
  score: number;
  ball: number;
  extraBalls: number;
  mult: number;
  lanes: boolean[];
  skillLane: number;
  skillTimer: number;
  combo: number;
  comboTimer: number;
  bestCombo: number;
  realms: Record<RealmId, RealmState>;
  mode: ModeState | null;
  level: number;
  /** Seconds of ball save left, counting only while a ball is on the field. */
  save: number;
  bonus: number;
  /** Balls waiting to be fired into play automatically. */
  serves: number;
  tilted: boolean;
  tiltMeter: number;
  tally: Tally | null;
  earned: { score: boolean; ascension: boolean };
}

export const freshState = (phase: Phase): GameState => ({
  phase,
  score: 0,
  ball: 1,
  extraBalls: 0,
  mult: 1,
  lanes: [false, false, false],
  skillLane: 1,
  skillTimer: 0,
  combo: 0,
  comboTimer: 0,
  bestCombo: 0,
  realms: freshRealms(),
  mode: null,
  level: 1,
  save: 0,
  bonus: 0,
  serves: 0,
  tilted: false,
  tiltMeter: 0,
  tally: null,
  earned: { score: false, ascension: false },
});
