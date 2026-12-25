import type { Ball, Bumper, Rail, Sling, Vec } from '@/core/types';
import { FLIPPER_R0, FLIPPER_R1, type Flipper } from '@/core/flipper';
import { sampleRail } from '@/core/rail';
import type { World } from '@/core/world';
import type { GameState } from '@/game/state';
import type { Tone } from '@/game/types';
import { drawCentered } from './font';
import type { Fx } from './fx';
import type { Light } from './gl';
import { shotLamps, type Lamp } from './lamps';
import { HOT, RAMPS, ramped, TONES } from './palette';
import { FACES } from './sprites';
import { fillPolygon, mix, type Glow, type Material, type Surface } from './surface';

interface Stamp {
  x: Int16Array;
  y: Int16Array;
  color: Int32Array;
}

export interface Frame {
  world: World;
  state: GameState;
  fx: Fx;
  time: number;
  /** Plunger pull, 0 to 1. */
  pull: number;
}

const RAIL_HALF = 5.5;
const FLOOR: Material = { h: 0.6, em: 0 };

/** Draws everything that moves or changes, every frame. */
export class DynamicPainter {
  readonly lights: Light[] = [];
  private readonly railStamps: Stamp[];
  private readonly ramps: Rail[];

  constructor(
    private readonly dyn: Surface,
    private readonly glow: Glow,
    world: World,
    private readonly ox: number,
    private readonly oy: number,
  ) {
    this.ramps = world.table.rails.filter((r) => r.kind === 'ramp');
    this.railStamps = this.ramps.map((rail) => this.traceRail(rail));
  }

  draw(frame: Frame): void {
    const { world, fx, state, time } = frame;
    this.dyn.clear();
    this.glow.clear();
    this.lights.length = 0;
    const lamps = shotLamps(state, time);
    this.drawInserts(frame, lamps);
    this.drawRealms(frame);
    this.drawTargets(world);
    this.drawSpinners(frame);
    this.drawPlunger(frame);
    fx.drawTrails(this.glow, this.ox, this.oy, state.combo >= 3 ? TONES.sun : TONES.storm, state.combo >= 3 ? 0.55 : 0.3);
    const isRiding = (b: Ball): boolean => b.rail !== null;
    world.balls.filter((b) => !isRiding(b)).forEach((b) => this.drawBall(b));
    world.table.slings.forEach((s) => this.drawSling(s, fx.hit(s.id)));
    world.table.bumpers.forEach((b) => this.drawBumper(b, fx.hit(b.id), time));
    this.drawShrine(frame, lamps.shrine);
    world.flippers.forEach((f) => this.drawFlipper(f));
    this.drawRails(lamps.ramp, time);
    world.balls.filter(isRiding).forEach((b) => this.drawBall(b));
    this.drawDmd(frame);
    fx.drawWorld(this.glow, this.lights, this.ox, this.oy);
    const { table } = world;
    fx.drawText(this.dyn, this.ox, this.oy, table.cx, table.h * (table.kind === 'wide' ? 0.44 : 0.3), Math.min(table.w, this.dyn.w) - 16);
  }

  private light(x: number, y: number, z: number, radius: number, color: number, power: number, shadow = false): void {
    this.lights.push({ x: x + this.ox, y: y + this.oy, z, radius, color, power, shadow });
  }

  // --- floor ----------------------------------------------------------------

  /** A chevron set into the floor. `dir` -1 points up the table. */
  private chevron(x: number, y: number, lamp: Lamp, rows = 2): void {
    const color = mix(0x181320, TONES[lamp.tone], 0.25 + lamp.power * 0.75);
    for (let r = 0; r < rows; r++) {
      for (let i = -4; i <= 4; i++) {
        const py = y + r * 5 + Math.abs(i);
        this.dyn.rect(x + i + this.ox, py + this.oy, 1, 2, color, { h: 0.6, em: lamp.power * 0.9 });
      }
    }
    if (lamp.power > 0.4) this.light(x, y, 8, 46, TONES[lamp.tone], lamp.power * 0.9);
  }

  private drawInserts({ world, state, time }: Frame, lamps: ReturnType<typeof shotLamps>): void {
    const { table } = world;
    this.ramps.forEach((r) => this.chevron(Math.round(r.points[0]!.x), r.points[0]!.y + 12, lamps.ramp, 3));
    table.sensors.filter((s) => s.kind === 'spinner').forEach((s) => this.chevron(Math.round((s.a.x + s.b.x) / 2), s.a.y + 22, lamps.orbit));
    table.kickbacks.forEach((k) => {
      const isLit = world.litKickbacks.has(k.id);
      this.chevron(Math.round(k.x), k.y - 26, { tone: 'gold', power: isLit ? 0.7 + 0.2 * Math.sin(time * 4) : 0 });
    });
    const isSkillLive = state.phase === 'ready' || state.skillTimer > 0;
    table.sensors.filter((s) => s.kind === 'lane').forEach((lane, i) => {
      const isSkill = isSkillLive && i === state.skillLane && Math.floor(time * 7) % 2 === 0;
      const power = state.lanes[i] || isSkill ? 1 : 0.12;
      const x = (lane.a.x + lane.b.x) / 2 + this.ox;
      this.dyn.dome(x, lane.a.y + 1 + this.oy, 4, 0.6, () => mix(0x20182a, TONES.gold, 0.2 + power * 0.8), () => power * 0.9, 0.3);
      if (power > 0.5) this.light(x - this.ox, lane.a.y, 9, 40, TONES.gold, 0.8);
    });
    this.drawPit(world, lamps.saucer, time);
    this.drawSaveLamps(world, state, time);
  }

  private drawPit(world: World, lamp: Lamp, time: number): void {
    const { saucer } = world.table;
    const pulse = lamp.power * (0.6 + 0.4 * Math.sin(time * 5));
    this.glow.ring(saucer.x + this.ox, saucer.y + this.oy, saucer.r + 1.5, TONES[lamp.tone], 0.25 + pulse * 0.7);
    for (let i = 0; i < 10; i++) {
      const a = time * 2.6 + i * 0.63;
      const r = saucer.r * (1 - ((time * 0.6 + i / 10) % 1));
      this.glow.add(saucer.x + Math.cos(a) * r + this.ox, saucer.y + Math.sin(a) * r + this.oy, TONES.under, 0.3 + lamp.power * 0.6);
    }
    this.light(saucer.x, saucer.y, 10, 64, TONES[lamp.tone], 0.4 + lamp.power);
  }

  private drawSaveLamps(world: World, state: GameState, time: number): void {
    const isOn = state.save > 0 && (state.save > 4 || Math.floor(time * 6) % 2 === 0);
    if (!isOn) return;
    world.flippers.filter((f) => !f.def.upper && f.def.side === 'left').forEach((f) => {
      const x = f.def.x + 51 + this.ox;
      drawCentered(this.dyn, 'SAVE', x, world.table.h - 10 + this.oy, { scale: 1, material: { h: 0.6, em: 0.8 }, color: () => TONES.sun });
    });
  }

  private drawRealms({ world, state, time }: Frame): void {
    (['storm', 'under'] as const).forEach((realm) => {
      const at = world.table.emblems[realm];
      const r = state.realms[realm];
      this.chargeRing(at, 25, realm, r.charge, r.ready, r.awake, time);
      const heat = r.awake ? 0.5 + 0.15 * Math.sin(time * 3) : r.charge * 0.3;
      FACES[realm].forEach(({ x, y, tone }) => {
        const px = Math.round(at.x) + x + this.ox;
        const py = Math.round(at.y) + y + this.oy;
        if (tone === 'e') this.glow.add(px, py, HOT[realm], 0.15 + r.charge * 0.85);
        else if (heat > 0.05) this.glow.add(px, py, TONES[realm], tone === 'l' ? heat : heat * 0.4);
      });
      this.light(at.x, at.y, 14, 90, TONES[realm], 0.25 + r.charge * 0.8 + (r.awake ? 0.5 : 0));
    });
    const { sun } = state.realms;
    this.chargeRing(world.table.shrineSun, 27, 'sun', sun.charge, sun.ready, sun.awake, time);
  }

  /** A ring of studs that fills clockwise as a realm charges. */
  private chargeRing(at: Vec, radius: number, tone: Tone, charge: number, isReady: boolean, isAwake: boolean, time: number): void {
    const studs = 28;
    for (let i = 0; i < studs; i++) {
      const isLit = isAwake || i / studs < charge;
      const chase = isReady && Math.floor(time * 18) % studs === i ? 1 : 0;
      const a = (i / studs) * Math.PI * 2 - Math.PI / 2;
      const x = Math.round(at.x + Math.cos(a) * radius) + this.ox;
      const y = Math.round(at.y + Math.sin(a) * radius) + this.oy;
      const color = isLit ? TONES[tone] : 0x2a2138;
      this.dyn.rect(x - 1, y - 1, 2, 2, chase ? 0xffffff : color, { h: 0.8, em: isLit ? 0.7 : 0.05 });
    }
  }

  // --- toys -----------------------------------------------------------------

  private drawTargets(world: World): void {
    world.table.targets.forEach((t) => {
      const isUp = world.isTargetUp(t.id);
      const tone: Tone = t.bank === 'sun' ? 'sun' : 'under';
      const { a, b } = t;
      if (!isUp) {
        this.dyn.capsule(a.x + this.ox, a.y + this.oy, b.x + this.ox, b.y + this.oy, 1, 1, () => 0x1a1322, 0.2);
        return;
      }
      this.dyn.capsule(a.x + this.ox, a.y + 2 + this.oy, b.x + this.ox, b.y + 2 + this.oy, 2.4, 2.4, () => mix(TONES[tone], 0x100818, 0.6), 7);
      this.dyn.capsule(a.x + this.ox, a.y + this.oy, b.x + this.ox, b.y + this.oy, 2.4, 2.4, (_, e) => (e < 0.4 ? HOT[tone] : TONES[tone]), 10, 0.3);
    });
    const mid = (bank: 'sun' | 'soul'): Vec => {
      const list = world.table.targets.filter((t) => t.bank === bank);
      return { x: list.reduce((n, t) => n + t.a.x + t.b.x, 0) / (list.length * 2), y: list.reduce((n, t) => n + t.a.y + t.b.y, 0) / (list.length * 2) };
    };
    const sun = mid('sun');
    const soul = mid('soul');
    this.light(sun.x, sun.y + 10, 12, 60, TONES.sun, 0.6);
    this.light(soul.x, soul.y + 10, 12, 60, TONES.under, 0.7);
  }

  private drawSpinners({ world }: Frame): void {
    world.table.sensors.filter((s) => s.kind === 'spinner').forEach((s) => {
      const spinner = world.spinners.get(s.id)!;
      const tilt = Math.cos(spinner.angle);
      const height = Math.max(1, Math.round(Math.abs(tilt) * 7));
      const left = Math.round(s.a.x) + 3 + this.ox;
      const width = Math.round(s.b.x - s.a.x) - 6;
      const y = Math.round(s.a.y) + this.oy;
      const isFront = tilt > 0;
      this.dyn.rect(left, y - height, width, height * 2, isFront ? TONES.storm : RAMPS.gold[4], { h: 9, em: Math.min(0.8, 0.15 + Math.abs(spinner.omega) / 40), ny: Math.sin(spinner.angle) * 0.7 });
      this.dyn.rect(left - 2, y, width + 4, 1, 0xffffff, { h: 11, em: 0.1 });
      const speed = Math.min(1, Math.abs(spinner.omega) / 30);
      if (speed > 0.05) this.light(s.a.x + 12, s.a.y, 12, 80, TONES.storm, speed * 1.8);
    });
  }

  private drawPlunger({ world, pull }: Frame): void {
    const { plunger, h } = world.table;
    const top = Math.round(plunger.y + 6 + pull * 13) + this.oy;
    const x = Math.round(plunger.x) + this.ox;
    this.dyn.rect(x - 5, top, 11, 3, RAMPS.gold[4], { h: 9, em: pull * 0.6 });
    for (let y = top + 3; y < h + this.oy; y++) this.dyn.rect(x - 3 + (y % 3), y, 5, 1, y % 3 ? 0x8a829b : 0x3a3550, { h: 6, em: 0 });
    if (pull <= 0) return;
    const reach = Math.round(pull * h * 0.5);
    for (let i = 0; i < reach; i += 6) this.glow.line({ x: x - 5, y: top - 14 - i }, { x: x + 5, y: top - 14 - i }, mix(TONES.sun, 0xff3040, i / (h * 0.5)), 0.8);
  }

  private drawBall(ball: Ball): void {
    const x = ball.x + this.ox;
    const y = ball.y + this.oy;
    const lift = ball.rail ? 26 : 9;
    const sink = ball.heldFor > 0 ? 1.4 : 0;
    this.dyn.shade(x + (ball.rail ? 5 : 2), y + (ball.rail ? 9 : 3), ball.r + 0.5, 120);
    const m = ball.spin;
    this.dyn.dome(
      x,
      y,
      ball.r + 0.4 - sink,
      lift,
      (dx, dy, d) => {
        const nx = dx / ball.r;
        const ny = dy / ball.r;
        const nz = Math.sqrt(Math.max(0, 1 - d * d));
        const by = m[1]! * nx + m[4]! * ny + m[7]! * nz;
        const isBand = Math.abs(by) < 0.24;
        if (d > 0.86) return 0x3f4664;
        return isBand ? 0xc98a2c : 0xb9c3dc;
      },
      () => 0.1,
      0.9,
    );
    this.glow.add(x - 2, y - 2, 0xffffff, 0.9);
    this.glow.add(x - 1, y - 2, 0xffffff, 0.4);
    this.light(ball.x, ball.y, lift + 13, 74, 0xcfe4ff, 0.7, true);
  }

  private drawSling(s: Sling, hit: number): void {
    const [a, b, tip] = s.points;
    fillPolygon([a, b, tip], (x, y) => this.dyn.put(x + this.ox, y + this.oy, ramped('stone', 0.45 + hit * 0.4, x, y), { h: 9, em: hit * 0.4 }));
    const mid = { x: (a.x + tip.x) / 2, y: (a.y + tip.y) / 2 };
    const inward = Math.sign(tip.x - a.x);
    const bulge = { x: mid.x + inward * hit * 5, y: mid.y - hit * 3 };
    const band = (_: number, e: number): number => (e < 0.5 ? mix(TONES.sun, 0xffffff, hit) : 0xc4512c);
    const o = this.ox;
    const p = this.oy;
    this.dyn.capsule(a.x + o, a.y + p, bulge.x + o, bulge.y + p, 2, 2, band, 11, 0.2 + hit * 0.8);
    this.dyn.capsule(bulge.x + o, bulge.y + p, tip.x + o, tip.y + p, 2, 2, band, 11, 0.2 + hit * 0.8);
    this.dyn.capsule(a.x + o, a.y + p, b.x + o, b.y + p, 1.6, 1.6, () => RAMPS.gold[3], 11);
    this.dyn.capsule(b.x + o, b.y + p, tip.x + o, tip.y + p, 1.6, 1.6, () => RAMPS.gold[3], 11);
    this.light(mid.x, mid.y, 16, 56, TONES.sun, 0.3 + hit * 3);
  }

  private drawBumper(b: Bumper, hit: number, time: number): void {
    const x = b.x + this.ox;
    const y = b.y + this.oy;
    const tone = TONES[b.realm];
    const r = b.r + hit * 2;
    const ramp = b.realm === 'storm' ? 'storm' : 'under';
    this.dyn.dome(x, y, r, 7, (dx, dy) => ramped('marble', 0.5 - dy / (r * 4), dx + 40, dy + 40), () => 0.03, 0.9);
    this.dyn.dome(x, y, r - 2, 11, () => tone, () => 0.35 + hit * 0.65, 0.7);
    const cap = r - 4;
    this.dyn.dome(x, y - 1, cap, 15, (dx, dy, d) => (d > 0.82 ? RAMPS.gold[4] : ramped(ramp, 0.55 - dy / (cap * 3) + hit * 0.4, dx + 40, dy + 40)), () => 0.08 + hit * 0.7, 0.6);
    this.drawBumperMark(b, x, y - 1, hit);
    const idle = 0.75 + 0.2 * Math.sin(time * 2.2 + b.x);
    this.light(b.x, b.y, 22, 74 + hit * 70, tone, idle + hit * 4, true);
  }

  private drawBumperMark(b: Bumper, x: number, y: number, hit: number): void {
    const mark = b.realm === 'storm' ? ['..xx', '.xx.', 'xxxx', '.xx.', 'xx..'] : ['xxx', 'x.x', 'xxx', '.x.'];
    const color = mix(HOT[b.realm], 0xffffff, hit);
    mark.forEach((row, j) =>
      [...row].forEach((c, i) => {
        if (c === 'x') this.dyn.put(x - row.length / 2 + i + 0.5, y - mark.length / 2 + j + 0.5, color, { h: 16, em: 0.6 + hit * 0.4 });
      }),
    );
  }

  private drawShrine({ world, state, time, fx }: Frame, lamp: Lamp): void {
    const { shrineSun: s } = world.table;
    const x = s.x + this.ox;
    const y = s.y + this.oy;
    const hit = fx.hit('shrine');
    const heat = Math.max(state.realms.sun.charge * 0.5, state.realms.sun.awake ? 0.8 : 0, hit);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + time * (0.35 + heat * 1.2);
      const length = 4 + (i % 2) * 3 + heat * 3;
      const from = { x: x + Math.cos(a) * (s.r + 1), y: y + Math.sin(a) * (s.r + 1) };
      this.glow.line(from, { x: x + Math.cos(a) * (s.r + length), y: y + Math.sin(a) * (s.r + length) }, TONES.sun, 0.35 + heat * 0.5);
    }
    this.dyn.dome(x, y, s.r, 10, (_, __, d) => (d > 0.86 ? RAMPS.gold[4] : RAMPS.gold[2]), () => 0.08 + hit * 0.5, 0.8);
    this.dyn.dome(x, y, s.r - 4, 14, (dx, dy) => ramped('gold', 0.62 - dy / (s.r * 3), dx + 40, dy + 40), () => 0.12 + heat * 0.35, 0.5);
    const tones = { d: RAMPS.gold[0], m: RAMPS.gold[2], l: RAMPS.gold[4], e: 0xffffff };
    FACES.sun.filter((p) => p.tone !== 'l').forEach((p) => this.dyn.put(x + p.x + 0.5, y + p.y, tones[p.tone], { h: 15, em: p.tone === 'e' ? 0.4 + heat * 0.6 : 0.05 }));
    this.light(s.x, s.y, 30, 130 + hit * 60, TONES.sun, 1.1 + heat * 1.1 + lamp.power * 0.7 + hit * 2, true);
  }

  private drawFlipper(f: Flipper): void {
    const { x, y } = f.def;
    const lit = f.raised;
    const paint = (t: number, edge: number): number => {
      if (edge > 0.72) return 0xb9402f;
      if (t > 0.12 && t < 0.86 && edge < 0.3) return mix(RAMPS.gold[3], 0xffffff, lit * 0.6);
      return 0xfff4e2;
    };
    this.dyn.capsule(x + this.ox, y + 2 + this.oy, f.tipX + this.ox, f.tipY + 2 + this.oy, FLIPPER_R0, FLIPPER_R1, () => 0x4a1c24, 6);
    this.dyn.capsule(x + this.ox, y + this.oy, f.tipX + this.ox, f.tipY + this.oy, FLIPPER_R0, FLIPPER_R1, paint, 12, 0.1 + lit * 0.12);
    this.dyn.dome(x + this.ox, y + this.oy, 3, 14, () => RAMPS.gold[4], () => 0.15);
    const mid = { x: (x + f.tipX) / 2, y: (y + f.tipY) / 2 };
    this.light(mid.x, mid.y - 10, 26, 72, 0xffd9a8, 0.28 + lit * 0.5);
  }

  // --- ramps ----------------------------------------------------------------

  /** Works out a ramp's pixels once. Later pixels win, and each spot is kept only once. */
  private traceRail(rail: Rail): Stamp {
    const spots = new Map<string, [number, number, number]>();
    const mark = (x: number, y: number, color: number): void => {
      const spot: [number, number, number] = [Math.floor(x + this.ox), Math.floor(y + this.oy), color];
      spots.set(`${spot[0]},${spot[1]}`, spot);
    };
    for (let s = 0; s < rail.total; s += 0.5) {
      const p = sampleRail(rail, s);
      const isTie = Math.floor(s) % 13 === 0 && s % 1 === 0;
      if (isTie) for (let k = -RAIL_HALF; k <= RAIL_HALF; k++) mark(p.x - p.ty * k, p.y + p.tx * k, 0x5b5a74);
      [-RAIL_HALF, RAIL_HALF].forEach((k) => mark(p.x - p.ty * k, p.y + p.tx * k, k < 0 ? 0xf2f5ff : 0x9fa6c4));
    }
    const all = [...spots.values()];
    return { x: Int16Array.from(all, (s) => s[0]), y: Int16Array.from(all, (s) => s[1]), color: Int32Array.from(all, (s) => s[2]) };
  }

  private drawRails(lamp: Lamp, time: number): void {
    this.railStamps.forEach(({ x, y, color }) => {
      for (let i = 0; i < x.length; i++) this.dyn.write(x[i]!, y[i]!, color[i]!, 21, 0.14, 0, 0);
    });
    this.ramps.forEach((rail) => {
      const gap = 46;
      for (let s = (time * 130) % gap; s < rail.total; s += gap) {
        for (let tail = 0; tail < 12; tail++) {
          if (s - tail < 0) break;
          const p = sampleRail(rail, s - tail);
          const k = (1 - tail / 12) * (0.25 + lamp.power * 0.75);
          [-RAIL_HALF, RAIL_HALF].forEach((side) => this.glow.add(p.x - p.ty * side + this.ox, p.y + p.tx * side + this.oy, TONES[lamp.tone], k));
        }
      }
    });
  }

  // --- score display --------------------------------------------------------

  private drawDmd({ world, state, time }: Frame): void {
    const { x, y, w, h, solid } = world.table.dmd;
    const left = x + this.ox;
    const cx = left + w / 2;
    const top = y + this.oy;
    const material: Material = { h: solid ? 12.5 : FLOOR.h, em: 0.5 };
    const amber = (row: number): number => mix(0xffd27a, 0xff7a2a, row / 7);
    const score = Math.floor(state.score).toLocaleString('en-US');
    const isAttract = state.phase === 'attract';
    const main = state.tally ? `+${(state.tally.bonus * state.tally.mult).toLocaleString('en-US')}` : score;
    const isWide = main.length > 10;
    drawCentered(this.dyn, isAttract ? 'PANTHEON' : main, cx, top + (isWide ? 9 : 5), { scale: isWide ? 1 : 2, material, color: amber });
    const status = this.statusLine(state, time);
    drawCentered(this.dyn, status.text, cx, top + 23, { scale: 1, material, color: () => status.color });
    this.drawMeter(state, left + 4, top + h - 6, w - 8, material);
    this.light(cx - this.ox, y + h / 2, 26, 84, 0xff9a40, 0.55);
  }

  private statusLine(s: GameState, time: number): { text: string; color: number } {
    if (s.phase === 'attract') return { text: Math.floor(time) % 2 ? 'PRESS START' : 'PINBALL', color: TONES.storm };
    if (s.phase === 'over') return { text: 'GAME OVER', color: TONES.under };
    if (s.tally) return { text: `BONUS x${s.tally.mult}`, color: TONES.sun };
    if (s.tilted) return { text: 'TILT', color: 0xff4050 };
    if (s.mode?.id === 'ascension') return { text: `JACKPOTS ${s.mode.hits}`, color: 0xffffff };
    if (s.mode) return { text: `${Math.ceil(s.mode.timeLeft)}  ${Math.floor(s.mode.hits)}/${s.mode.goal}`, color: 0xffffff };
    return { text: `BALL ${s.ball}   x${s.mult}`, color: TONES.storm };
  }

  /** Mode time while a mode runs, otherwise the combo window. */
  private drawMeter(s: GameState, x: number, y: number, w: number, material: Material): void {
    const hasTimer = s.mode && s.mode.duration > 0;
    const fraction = hasTimer ? s.mode!.timeLeft / s.mode!.duration : s.comboTimer / 5.5;
    if (fraction <= 0) return;
    const color = hasTimer && s.mode!.timeLeft < 8 ? 0xff4050 : TONES.gold;
    this.dyn.rect(x, y, Math.max(1, Math.round(w * Math.min(1, fraction))), 2, color, material);
  }
}
