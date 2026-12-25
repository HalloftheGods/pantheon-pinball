import { STEP, World } from '@/core/world';
import { Bot } from '@/game/bot';
import { Rules } from '@/game/rules';
import type { TableDef } from '@/core/types';

/** Repeatable random numbers, so a failure can be replayed. */
export function seeded(start: number): () => number {
  let seed = start;
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

export function run(world: World, seconds: number, each?: () => void): void {
  for (let t = 0; t < seconds; t += STEP) {
    world.step();
    each?.();
  }
}

export interface Table {
  world: World;
  rules: Rules;
  /** Runs physics and rules together, with an optional demo player. */
  play: (seconds: number, withBot?: boolean) => void;
}

export function setTable(def: TableDef, seed = 5): Table {
  const rng = seeded(seed);
  const world = new World(def, rng);
  const rules = new Rules(world, rng);
  const bot = new Bot(world, rng);
  const play = (seconds: number, withBot = false): void => {
    const frames = Math.round(seconds * 120);
    for (let i = 0; i < frames; i++) {
      if (withBot) bot.update(1 / 120);
      if (withBot && rules.state.phase === 'ready' && world.laneBall) world.launch(rng());
      for (let k = 0; k < 8; k++) {
        world.step();
        world.events.splice(0).forEach((e) => rules.handle(e));
      }
      rules.update(1 / 120);
    }
  };
  return { world, rules, play };
}
