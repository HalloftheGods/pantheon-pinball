/**
 * Balance report: a bot plays a table and prints ball times, shot rates and dead spots, then a
 * fan of flipper shots shows what each release point hits. See docs/tuning.md.
 */
import { writeFileSync } from 'node:fs';
import type { SimEvent, TableDef } from '../src/core/types';
import { STEP, World } from '../src/core/world';
import { Bot } from '../src/game/bot';
import { tallTable } from '../src/table/tall';
import { wideTable } from '../src/table/wide';

const seeded = (start: number) => {
  let seed = start;
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const TABLES: Record<string, () => TableDef> = {
  wide: () => wideTable(640, 360),
  ultra: () => wideTable(780, 360),
  square: () => wideTable(640, 440),
  tall: () => tallTable(320, 640),
};

const label = (e: SimEvent): string => {
  if (e.type === 'orbit') return `orbit:${e.id}:${e.up ? 'up' : 'down'}`;
  if (e.type === 'drain') return `drain@${Math.round(e.x / 20) * 20}`;
  return 'id' in e ? `${e.type}:${e.id}` : e.type;
};

function play(table: TableDef, balls: number): void {
  const rng = seeded(7);
  const counts: Record<string, number> = {};
  const times: number[] = [];
  const stuckAt: string[] = [];
  for (let n = 0; n < balls; n++) {
    const world = new World(table, rng);
    const bot = new Bot(world, rng);
    world.addBall();
    let t = 0;
    let tick = 0;
    let launchAt = 0.3;
    let raiseAt = 0;
    while (world.balls.length > 0 && t < 180) {
      world.step();
      t += STEP;
      if (++tick % 8 === 0) bot.update(STEP * 8);
      if (t > launchAt && world.laneBall) {
        world.launch(rng());
        launchAt = t + 1;
      }
      if (t > raiseAt) {
        world.raiseBank('soul');
        world.raiseBank('sun');
        raiseAt = t + 6;
      }
      const b = world.balls[0];
      if (b && b.stillFor > 2.999) stuckAt.push(`${Math.round(b.x)},${Math.round(b.y)}`);
      world.events.forEach((e) => (counts[label(e)] = (counts[label(e)] ?? 0) + 1));
      world.events.length = 0;
    }
    times.push(t);
  }
  times.sort((a, b) => a - b);
  const total = times.reduce((a, b) => a + b, 0);
  console.log(`mean ${(total / balls).toFixed(0)}s, median ${times[balls >> 1]!.toFixed(0)}s, p10 ${times[Math.floor(balls / 10)]!.toFixed(0)}s, stuck ${stuckAt.length}: ${stuckAt.slice(0, 6).join(' ')}`);
  const rates = Object.entries(counts).filter(([k]) => !k.startsWith('drain') && k !== 'wall').sort();
  console.log('per min:', rates.map(([k, v]) => `${k}=${((v / total) * 60).toFixed(1)}`).join(' '));
  console.log('drains:', Object.entries(counts).filter(([k]) => k.startsWith('drain')).map(([k, v]) => `${k.slice(6)}:${v}`).join(' '));
}

/** Rolls a ball down each lower flipper and flips at each delay. Prints the first thing it hits. */
function fan(table: TableDef): void {
  new World(table).flippers.forEach((flipper, index) => {
    const shots: string[] = [];
    let last = '';
    if (flipper.def.upper || flipper.def.id.startsWith('r-')) return;
    for (let delay = 0.2; delay < 0.62; delay += 0.01) {
      const world = new World(table, () => 0.5);
      const f = world.flippers[index]!;
      const dir = f.def.side === 'left' ? 1 : -1;
      const ball = world.addBall(f.def.x + dir * 2, f.def.y - 12, dir * 30, 20);
      let speed = 0;
      let first = '-';
      for (let t = 0; t < delay + 1.4; t += STEP) {
        if (t >= delay && !f.pressed) world.press(f.def.side, true);
        world.step();
        if (t > delay + 0.05) speed = Math.max(speed, Math.hypot(ball.vx, ball.vy));
        const hit = t < delay + 0.06 ? undefined : world.events.find((e) => !['flip', 'flipperHit', 'wall'].includes(e.type));
        world.events.length = 0;
        if (hit) {
          first = label(hit);
          break;
        }
      }
      if (first !== last) shots.push(`${Math.round(delay * 100)}:${first}(${Math.round(speed)})`);
      last = first;
    }
    console.log(`${flipper.def.id}: ${shots.join(' ')}`);
  });
}

function svg(table: TableDef, file: string): void {
  const line = (x1: number, y1: number, x2: number, y2: number, stroke: string, width: number): string =>
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round"/>`;
  const parts = [
    ...table.segments.map((s) => line(s.ax, s.ay, s.bx, s.by, s.kick > 0 ? '#f55' : '#9bf', Math.max(1, s.r * 2))),
    ...table.rails.map((r) => `<polyline fill="none" stroke="#f6f" points="${r.points.map((p) => `${p.x},${p.y}`).join(' ')}"/>`),
    ...[...table.bumpers, table.shrineSun, table.saucer].map((d) => `<circle cx="${d.x}" cy="${d.y}" r="${d.r}" fill="none" stroke="#fff"/>`),
    ...table.sensors.map((s) => line(s.a.x, s.a.y, s.b.x, s.b.y, '#4f8', 1)),
    ...new World(table).flippers.map((f) => line(f.def.x, f.def.y, f.tipX, f.tipY, '#ff0', 7)),
  ];
  writeFileSync(file, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${table.w} ${table.h}" width="${table.w * 2}" height="${table.h * 2}"><rect width="100%" height="100%" fill="#101018"/>${parts.join('')}</svg>`);
}

const [, , name = 'wide', count = '40', out = ''] = process.argv;
const table = TABLES[name]!();
console.log(`\n== ${name}`);
if (out) svg(table, `${out}/${name}.svg`);
play(table, Number(count));
fan(table);
