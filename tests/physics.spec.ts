import { describe, expect, it } from 'vitest';
import { World } from '@/core/world';
import { fitTable } from '@/table';
import { tallTable } from '@/table/tall';
import { wideTable } from '@/table/wide';
import { run, seeded, setTable } from './support';

const SCREENS: [string, number, number][] = [
  ['1080p', 1920, 1080],
  ['laptop', 1366, 768],
  ['ultrawide', 3440, 1440],
  ['4:3', 1024, 768],
  ['phone upright', 390, 844],
  ['phone sideways', 844, 390],
  ['tablet upright', 820, 1180],
];

describe('fitTable', () => {
  it.each(SCREENS)('covers the whole %s screen', (_, w, h) => {
    const fit = fitTable(w, h);
    expect(fit.viewW * fit.scale).toBeGreaterThanOrEqual(w);
    expect(fit.viewH * fit.scale).toBeGreaterThanOrEqual(h);
    expect(fit.offsetX + fit.table.w).toBeLessThanOrEqual(fit.viewW + 1);
    expect(fit.offsetY + fit.table.h).toBeLessThanOrEqual(fit.viewH + 1);
  });
});

describe('ball', () => {
  it.each(SCREENS)('never leaves the table on %s', (_, w, h) => {
    const { table } = fitTable(w, h);
    const { world, rules, play } = setTable(table);
    rules.start('ready');
    for (let i = 0; i < 40; i++) {
      play(0.5, true);
      world.balls.forEach((b) => {
        expect(b.x).toBeGreaterThan(0);
        expect(b.x).toBeLessThan(table.w);
        expect(b.y).toBeGreaterThan(0);
      });
    }
  });

  it('reaches the playfield from the weakest and the strongest launch', () => {
    [0, 1].forEach((power) => {
      [wideTable(640, 360), wideTable(820, 470), tallTable(320, 640), tallTable(360, 740)].forEach((table) => {
        const world = new World(table, seeded(1));
        world.addBall();
        run(world, 0.3);
        expect(world.launch(power)).toBe(true);
        let isIn = false;
        run(world, 3, () => (isIn ||= world.balls.some((b) => b.x < table.right - 6)));
        expect(isIn).toBe(true);
      });
    });
  });
});

describe('flipper', () => {
  it('does not let a fast ball through', () => {
    const table = wideTable(640, 360);
    const world = new World(table, seeded(1));
    const f = world.flippers.find((x) => x.def.id === 'l-left')!;
    world.press('left', true);
    run(world, 0.2);
    const x = f.def.x + 22;
    const ball = world.addBall(x, f.def.y - 80, 0, 1200);
    let lowest = 0;
    run(world, 0.12, () => (lowest = Math.max(lowest, ball.y)));
    expect(lowest).toBeLessThan(f.def.y);
  });

  it('has a late shot from the near flipper that makes the ramp, on every shape', () => {
    SCREENS.forEach(([name, w, h]) => {
      const { table } = fitTable(w, h);
      const id = table.kind === 'wide' ? 'l-left' : 'm-right';
      const side = table.kind === 'wide' ? 'left' : 'right';
      const made = [0.46, 0.48, 0.5, 0.52].filter((delay) => {
        const world = new World(table, () => 0.5);
        const f = world.flippers.find((x) => x.def.id === id)!;
        const dir = side === 'left' ? 1 : -1;
        world.addBall(f.def.x + dir * 2, f.def.y - 12, dir * 30, 20);
        run(world, delay);
        world.press(side, true);
        run(world, 0.5);
        return world.events.some((e) => e.type === 'rampEnter');
      });
      expect(made.length, name).toBeGreaterThanOrEqual(2);
    });
  });
});
