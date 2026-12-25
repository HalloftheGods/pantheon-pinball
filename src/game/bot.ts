import type { Flipper } from '@/core/flipper';
import type { Ball, Side } from '@/core/types';
import type { World } from '@/core/world';

const HOLD = 0.16;
const REST_AFTER = 0.12;

interface SideState {
  holdFor: number;
  waitFor: number;
}

/** Plays the attract mode, and stands in for a person in balance tests. */
export class Bot {
  private readonly sides: Record<Side, SideState> = { left: { holdFor: 0, waitFor: 0 }, right: { holdFor: 0, waitFor: 0 } };
  private aim = 0.6;

  constructor(
    private readonly world: World,
    private readonly rng: () => number = Math.random,
  ) {}

  update(dt: number): void {
    this.updateSide('left', dt);
    this.updateSide('right', dt);
  }

  private updateSide(side: Side, dt: number): void {
    const state = this.sides[side];
    if (state.holdFor > 0) {
      state.holdFor -= dt;
      if (state.holdFor > 0) return;
      this.world.press(side, false);
      state.waitFor = REST_AFTER;
      return;
    }
    state.waitFor -= dt;
    if (state.waitFor > 0) return;
    const flippers = this.world.flippers.filter((f) => f.def.side === side);
    const isTime = flippers.some((f) => this.world.balls.some((b) => this.shouldHit(f, b)));
    if (!isTime) return;
    this.world.press(side, true);
    state.holdFor = HOLD;
    this.aim = 0.45 + this.rng() * 0.5;
  }

  private shouldHit(f: Flipper, ball: Ball): boolean {
    if (ball.rail || ball.heldFor > 0 || ball.vy < -60) return false;
    const dx = Math.cos(f.angle);
    const dy = Math.sin(f.angle);
    const rx = ball.x - f.def.x;
    const ry = ball.y - f.def.y;
    const along = (rx * dx + ry * dy) / f.def.len;
    const outward = f.def.side === 'left' ? -1 : 1;
    const above = (rx * dy - ry * dx) * -outward;
    const lead = 11 + Math.max(0, ball.vy) * 0.016;
    return along > this.aim && along < 1.12 && above > -4 && above < lead;
  }
}
