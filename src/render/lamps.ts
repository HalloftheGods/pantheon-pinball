import type { RealmId } from '@/core/types';
import type { GameState } from '@/game/state';
import type { Tone } from '@/game/types';

export interface Lamp {
  tone: Tone;
  /** 0 off, 1 fully lit. */
  power: number;
}

export interface ShotLamps {
  orbit: Lamp;
  ramp: Lamp;
  shrine: Lamp;
  saucer: Lamp;
}

const OFF = 0.12;

/** Decides which shots glow, so the table itself tells the player what to aim for. */
export function shotLamps(s: GameState, time: number): ShotLamps {
  const blink = 0.55 + 0.45 * Math.sin(time * 9);
  const isAscension = s.mode?.id === 'ascension';
  const isAllAwake = Object.values(s.realms).every((r) => r.awake);
  const isFinale = isAscension || (isAllAwake && !s.mode);
  const isFlare = s.mode?.id === 'flare';
  const isHarrow = s.mode?.id === 'harrow';
  const isCombo = s.comboTimer > 0;

  const lamp = (realm: RealmId, isModeShot: boolean, comboShot: boolean): Lamp => {
    if (isFinale) return { tone: 'gold', power: blink };
    if (isModeShot) return { tone: isFlare ? 'sun' : 'under', power: blink };
    if (s.realms[realm].ready && !s.mode) return { tone: realm, power: blink };
    if (comboShot && isCombo) return { tone: 'gold', power: 0.55 };
    return { tone: realm, power: OFF };
  };

  const ramp = lamp('sun', isFlare, true);
  const isRampIdle = !isFinale && !isFlare;
  return {
    orbit: lamp('storm', isFlare, true),
    ramp: isRampIdle ? { tone: isCombo ? 'gold' : 'sun', power: isCombo ? 0.55 : 0.3 } : ramp,
    shrine: lamp('sun', isFlare, false),
    saucer: lamp('under', isHarrow, false),
  };
}
