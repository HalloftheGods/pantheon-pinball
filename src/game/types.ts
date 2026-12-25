import type { RealmId } from '@/core/types';

export type Phase = 'attract' | 'ready' | 'live' | 'tally' | 'over';
export type ModeId = 'thunder' | 'flare' | 'harrow' | 'ascension';
export type Tone = RealmId | 'gold';

export type SoundName =
  | 'flip'
  | 'flipHit'
  | 'bumper'
  | 'sling'
  | 'target'
  | 'bank'
  | 'spin'
  | 'lane'
  | 'ramp'
  | 'rampDone'
  | 'orbit'
  | 'shrine'
  | 'saucer'
  | 'eject'
  | 'wall'
  | 'launch'
  | 'charge'
  | 'drain'
  | 'save'
  | 'kickback'
  | 'thunder'
  | 'ready'
  | 'mode'
  | 'awake'
  | 'jackpot'
  | 'super'
  | 'extra'
  | 'nudge'
  | 'tilt'
  | 'tally'
  | 'over';

/** What the rules ask the renderer and the audio to do. */
export type Cue =
  | { type: 'points'; amount: number; x: number; y: number; tone: Tone }
  | { type: 'callout'; text: string; sub: string; tone: Tone; big: boolean }
  | { type: 'sound'; name: SoundName; level: number; x: number }
  | { type: 'burst'; x: number; y: number; tone: Tone; power: number }
  | { type: 'bolt'; x: number; y: number }
  | { type: 'slow'; seconds: number }
  | { type: 'shake'; power: number }
  | { type: 'flash'; tone: Tone; power: number };

export interface RealmState {
  charge: number;
  ready: boolean;
  awake: boolean;
}

export interface ModeState {
  id: ModeId;
  timeLeft: number;
  duration: number;
  hits: number;
  goal: number;
  value: number;
}

export interface Tally {
  bonus: number;
  mult: number;
  timer: number;
}
