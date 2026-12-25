import type { RealmId } from '@/core/types';
import type { ModeId, ModeState } from './types';

interface ModeSpec {
  id: ModeId;
  title: string;
  hint: string;
  god: string;
  duration: number;
  goal: number;
  value: number;
  complete: number;
}

export const MODES: Record<ModeId, ModeSpec> = {
  thunder: { id: 'thunder', title: 'THUNDERHEAD', hint: 'HIT THE BUMPERS', god: 'ZEUS', duration: 45, goal: 8, value: 4000, complete: 75_000 },
  flare: { id: 'flare', title: 'SOLAR FLARE', hint: 'RAMPS AND ORBITS', god: 'RA', duration: 45, goal: 3, value: 40_000, complete: 100_000 },
  harrow: { id: 'harrow', title: 'THE HARROWING', hint: 'FREE THE SOULS', god: 'HADES', duration: 50, goal: 6, value: 10_000, complete: 100_000 },
  ascension: { id: 'ascension', title: 'ASCENSION', hint: 'JACKPOTS EVERYWHERE', god: 'PANTHEON', duration: 0, goal: 5, value: 60_000, complete: 300_000 },
};

export const REALM_MODE: Record<RealmId, ModeId> = { storm: 'thunder', sun: 'flare', under: 'harrow' };
export const MODE_REALM: Record<ModeId, RealmId | 'gold'> = { thunder: 'storm', flare: 'sun', harrow: 'under', ascension: 'gold' };
export const SHRINE_HINT: Record<RealmId, string> = { storm: 'SHOOT AN ORBIT', sun: 'HIT THE SUN DISC', under: 'SINK THE PIT' };

export const startMode = (id: ModeId): ModeState => {
  const spec = MODES[id];
  return { id, timeLeft: spec.duration, duration: spec.duration, hits: 0, goal: spec.goal, value: spec.value };
};

/** Solar Flare's shot value falls from full to a quarter over twelve seconds. */
export const flareValue = (value: number, dt: number): number => Math.max(MODES.flare.value / 4, value - (MODES.flare.value * 0.75 * dt) / 12);
