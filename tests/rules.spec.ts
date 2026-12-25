import { describe, expect, it } from 'vitest';
import type { SimEvent } from '@/core/types';
import { insertScore, isHighScore } from '@/game/scores';
import { wideTable } from '@/table/wide';
import { setTable, type Table } from './support';

const at = { x: 100, y: 100 };
const bumper: SimEvent = { type: 'bumper', id: 'b0', realm: 'storm', ...at };
const ramp: SimEvent = { type: 'rampDone', id: 'ramp-left', ...at };
const orbit: SimEvent = { type: 'orbit', id: 'spin-left', up: true, speed: 500, ...at };
const shrine: SimEvent = { type: 'shrine', speed: 400, ...at };
const saucer: SimEvent = { type: 'saucer', ...at };
const drain: SimEvent = { type: 'drain', ...at };

function live(): Table {
  const table = setTable(wideTable(640, 360));
  table.rules.start('ready');
  table.rules.handle({ type: 'launch', ...at });
  return table;
}

const repeat = (table: Table, event: SimEvent, times: number): void => {
  for (let i = 0; i < times; i++) table.rules.handle(event);
};

describe('waking the gods', () => {
  it('charges Zeus with bumpers, starts on an orbit, wakes him with more bumpers', () => {
    const t = live();
    repeat(t, bumper, 20);
    expect(t.rules.state.realms.storm.ready).toBe(true);
    expect(t.rules.state.mode).toBeNull();
    t.rules.handle(orbit);
    expect(t.rules.state.mode?.id).toBe('thunder');
    repeat(t, bumper, 12);
    expect(t.rules.state.mode).toBeNull();
    expect(t.rules.state.realms.storm.awake).toBe(true);
  });

  it('charges Ra with ramps, starts on the sun disc, wakes him with big shots', () => {
    const t = live();
    repeat(t, ramp, 5);
    t.rules.handle(shrine);
    expect(t.rules.state.mode?.id).toBe('flare');
    repeat(t, ramp, 3);
    expect(t.rules.state.realms.sun.awake).toBe(true);
  });

  it('starts Ascension once all three are awake, with four balls and an extra ball', () => {
    const t = live();
    Object.values(t.rules.state.realms).forEach((r) => Object.assign(r, { charge: 1, awake: true }));
    t.rules.handle(ramp);
    expect(t.rules.state.mode?.id).toBe('ascension');
    expect(t.rules.state.serves).toBe(3);
    expect(t.rules.state.extraBalls).toBe(1);
    const before = t.rules.state.score;
    t.rules.handle(orbit);
    expect(t.rules.state.score - before).toBeGreaterThanOrEqual(60_000);
  });

  it('ends Ascension on the last ball and starts a harder age', () => {
    const t = live();
    t.rules.state.mode = { id: 'ascension', timeLeft: 0, duration: 0, hits: 0, goal: 5, value: 60_000 };
    t.rules.state.save = 0;
    t.rules.handle(drain);
    expect(t.rules.state.level).toBe(2);
    expect(t.rules.state.realms.sun.awake).toBe(false);
  });

  it('puts a god back to sleep with most of the charge when time runs out', () => {
    const t = live();
    repeat(t, saucer, 4);
    t.rules.handle(saucer);
    expect(t.rules.state.mode?.id).toBe('harrow');
    t.rules.state.mode!.timeLeft = 0.01;
    t.world.balls[0]!.x = 300;
    t.world.balls[0]!.y = 150;
    t.play(0.1);
    expect(t.rules.state.mode).toBeNull();
    expect(t.rules.state.realms.under.charge).toBeCloseTo(0.6);
  });
});

describe('scoring', () => {
  it('multiplies big shots made in a row', () => {
    const t = live();
    const gain = (): number => {
      const before = t.rules.state.score;
      t.rules.handle(ramp);
      return t.rules.state.score - before;
    };
    expect([gain(), gain(), gain()]).toEqual([5000, 10_000, 15_000]);
  });

  it('raises the multiplier when all three lanes are lit', () => {
    const t = live();
    ['g', 'o', 'd'].forEach((id) => t.rules.handle({ type: 'lane', id, ...at }));
    expect(t.rules.state.mult).toBe(2);
  });

  it('keeps the best scores in order and knows what qualifies', () => {
    const rows = insertScore([{ name: 'A', score: 10 }], { name: 'B', score: 20 });
    expect(rows.map((r) => r.name)).toEqual(['B', 'A']);
    expect(isHighScore(rows, 0)).toBe(false);
    expect(isHighScore(rows, 5)).toBe(true);
  });
});

describe('losing the ball', () => {
  it('returns a ball lost during ball save', () => {
    const t = live();
    t.world.balls = [];
    t.rules.handle(drain);
    expect(t.rules.state.phase).toBe('live');
    t.play(1.5);
    expect(t.world.balls).toHaveLength(1);
  });

  it('plays three balls, then ends', () => {
    const t = live();
    for (let ball = 1; ball <= 3; ball++) {
      expect(t.rules.state.ball).toBe(ball);
      t.rules.state.save = 0;
      t.world.balls = [];
      t.rules.handle(drain);
      expect(t.rules.state.phase).toBe('tally');
      t.play(2.7);
      if (ball < 3) t.rules.handle({ type: 'launch', ...at });
    }
    expect(t.rules.state.phase).toBe('over');
  });

  it('tilts on the third hard shove and forfeits the bonus', () => {
    const t = live();
    [1, 2, 3].forEach(() => t.rules.nudge(1));
    expect(t.rules.state.tilted).toBe(true);
    const before = t.rules.state.score;
    t.rules.handle(ramp);
    expect(t.rules.state.score).toBe(before);
    t.world.balls = [];
    t.rules.handle(drain);
    expect(t.rules.state.tally?.bonus).toBe(0);
  });

  it('saves an outlane ball once per lit kickback', () => {
    const t = live();
    const k = t.world.table.kickbacks[0]!;
    t.world.balls = [];
    const ball = t.world.addBall(k.x, k.y - 4, 0, 60);
    t.play(1);
    expect(t.world.litKickbacks.has(k.id)).toBe(false);
    expect(ball.y).toBeLessThan(k.y);
  });
});
