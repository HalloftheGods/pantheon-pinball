import { clamp } from './math';
import { Flipper, FLIPPER_R0, FLIPPER_R1 } from './flipper';
import { SegmentGrid } from './grid';
import { sampleRail } from './rail';
import type { Ball, Segment, SensorLine, Side, SimEvent, TableDef } from './types';

export const STEP = 1 / 960;
export const BALL_R = 5;
const MAX_SPEED = 1250;
const BUMPER_KICK = 330;
const SHRINE_KICK = 190;
const RAMP_MIN_SPEED = 120;
const SAUCER_MAX_SPEED = 620;
const STUCK_AFTER = 3;

export interface SpinnerState {
  angle: number;
  omega: number;
}

const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];

/** The whole physics simulation. Deterministic for a given rng and input sequence. */
export class World {
  balls: Ball[] = [];
  flippers: Flipper[];
  events: SimEvent[] = [];
  spinners = new Map<string, SpinnerState>();
  /** Seconds the saucer keeps a ball. Rules may lengthen it for a mode intro. */
  saucerHold = 0.8;
  litKickbacks = new Set<string>();
  tilted = false;
  private readonly grid: SegmentGrid;
  private readonly targetSegments: Segment[];
  private readonly anchors = new Map<number, { x: number; y: number }>();
  private readonly saucerLocks = new Set<number>();
  private nextId = 1;

  constructor(
    readonly table: TableDef,
    private readonly rng: () => number = Math.random,
  ) {
    this.flippers = table.flippers.map((def) => new Flipper(def));
    this.grid = new SegmentGrid(table.segments, table.w, table.h, BALL_R + 2);
    this.targetSegments = table.segments.filter((s) => s.id.startsWith('target:'));
    table.sensors.filter((s) => s.kind === 'spinner').forEach((s) => this.spinners.set(s.id, { angle: 0, omega: 0 }));
  }

  addBall(x = this.table.plunger.x, y = this.table.plunger.y, vx = 0, vy = 0): Ball {
    const ball: Ball = { id: this.nextId++, x, y, vx, vy, r: BALL_R, spin: [...IDENTITY], rollX: 0, rollY: 0, rail: null, heldFor: 0, stillFor: 0 };
    this.balls.push(ball);
    return ball;
  }

  press(side: Side, down: boolean): void {
    const isDown = down && !this.tilted;
    const wasDown = this.flippers.some((f) => f.def.side === side && f.pressed);
    this.flippers.filter((f) => f.def.side === side).forEach((f) => (f.pressed = isDown));
    if (isDown && !wasDown) this.events.push({ type: 'flip', side });
  }

  tilt(): void {
    this.tilted = true;
    this.flippers.forEach((f) => (f.pressed = false));
  }

  isInLane(ball: Ball): boolean {
    return ball.x > this.table.right && ball.y > this.table.h * 0.5;
  }

  get laneBall(): Ball | undefined {
    return this.balls.find((b) => this.isInLane(b) && Math.abs(b.vy) < 40 && b.y > this.table.plunger.y - 12);
  }

  /** Fires the ball resting on the plunger. `power` is 0 to 1. */
  launch(power: number): boolean {
    const ball = this.laneBall;
    if (!ball) return false;
    const reach = Math.sqrt(2 * this.table.gravity * this.table.h);
    ball.vy = -reach * (0.98 + 0.62 * clamp(power, 0, 1));
    return true;
  }

  nudge(dx: number, dy: number): void {
    this.balls.filter((b) => !b.rail && !b.heldFor && !this.isInLane(b)).forEach((b) => {
      b.vx += dx;
      b.vy += dy;
    });
  }

  isTargetUp(id: string): boolean {
    return this.targetSegments.some((s) => s.id === `target:${id}` && s.active);
  }

  /** Raises a bank. A target under a ball stays down and reports false. */
  raiseBank(bank: 'sun' | 'soul'): boolean {
    let isAllUp = true;
    this.table.targets.filter((t) => t.bank === bank).forEach((t) => {
      const segment = this.targetSegments.find((s) => s.id === `target:${t.id}`)!;
      const isBlocked = this.balls.some((b) => Math.hypot(b.x - (t.a.x + t.b.x) / 2, b.y - (t.a.y + t.b.y) / 2) < 18);
      if (isBlocked) isAllUp = false;
      else segment.active = true;
    });
    return isAllUp;
  }

  step(): void {
    this.flippers.forEach((f) => f.step(STEP));
    this.stepSpinners();
    for (const ball of this.balls) this.stepBall(ball);
    this.collideBalls();
    this.collectDrained();
  }

  private stepSpinners(): void {
    this.spinners.forEach((spinner, id) => {
      if (Math.abs(spinner.omega) < 1.5) return;
      const before = Math.floor(spinner.angle / Math.PI);
      spinner.angle += spinner.omega * STEP;
      spinner.omega *= 1 - 1.3 * STEP;
      if (Math.floor(spinner.angle / Math.PI) === before) return;
      const line = this.table.sensors.find((s) => s.id === id)!;
      this.events.push({ type: 'spin', id, x: (line.a.x + line.b.x) / 2, y: (line.a.y + line.b.y) / 2 });
    });
  }

  private stepBall(ball: Ball): void {
    if (ball.heldFor > 0) return this.stepHeld(ball);
    if (ball.rail) return this.stepRail(ball);
    const px = ball.x;
    const py = ball.y;
    ball.vy += this.table.gravity * STEP;
    const drag = 1 - 0.1 * STEP;
    ball.vx *= drag;
    ball.vy *= drag;
    this.limitSpeed(ball);
    ball.x += ball.vx * STEP;
    ball.y += ball.vy * STEP;
    for (const segment of this.grid.near(ball.x, ball.y)) if (segment.active) this.hitSegment(ball, segment);
    for (const bumper of this.table.bumpers) {
      if (this.hitDisc(ball, bumper.x, bumper.y, bumper.r, BUMPER_KICK)) {
        this.scatter(ball, 0.35);
        this.events.push({ type: 'bumper', id: bumper.id, realm: bumper.realm, x: bumper.x, y: bumper.y });
      }
    }
    for (const post of this.table.posts) this.hitDisc(ball, post.x, post.y, post.r, 0);
    this.hitShrine(ball);
    for (const flipper of this.flippers) this.hitFlipper(ball, flipper);
    for (const sensor of this.table.sensors) this.crossSensor(ball, px, py, sensor);
    this.enterRails(ball, px, py);
    this.enterSaucer(ball);
    ball.rollX += ball.x - px;
    ball.rollY += ball.y - py;
    this.watchStuck(ball);
  }

  private limitSpeed(ball: Ball): void {
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed <= MAX_SPEED) return;
    ball.vx *= MAX_SPEED / speed;
    ball.vy *= MAX_SPEED / speed;
  }

  private stepHeld(ball: Ball): void {
    ball.heldFor -= STEP;
    const { saucer } = this.table;
    ball.x += (saucer.x - ball.x) * 0.03;
    ball.y += (saucer.y - ball.y) * 0.03;
    if (ball.heldFor > 0) return;
    ball.heldFor = 0;
    ball.vx = saucer.exit.x + (this.rng() - 0.5) * 50;
    ball.vy = saucer.exit.y;
    this.saucerLocks.add(ball.id);
    this.events.push({ type: 'eject', x: ball.x, y: ball.y });
  }

  private stepRail(ball: Ball): void {
    const ride = ball.rail!;
    const at = sampleRail(ride.rail, ride.s);
    ride.v += this.table.gravity * at.ty * STEP;
    ride.v *= 1 - 0.12 * STEP;
    ride.s += ride.v * STEP;
    const next = sampleRail(ride.rail, clamp(ride.s, 0, ride.rail.total));
    ball.rollX += next.x - ball.x;
    ball.rollY += next.y - ball.y;
    ball.x = next.x;
    ball.y = next.y;
    ball.vx = next.tx * ride.v;
    ball.vy = next.ty * ride.v;
    if (ride.s < 0) {
      ball.rail = null;
      return;
    }
    if (ride.s < ride.rail.total) return;
    const exitSpeed = clamp(ride.v * 0.6, 70, 230);
    ball.vx = next.tx * exitSpeed;
    ball.vy = next.ty * exitSpeed;
    ball.rail = null;
    if (ride.rail.kind === 'ramp') this.events.push({ type: 'rampDone', id: ride.rail.id, x: ball.x, y: ball.y });
  }

  private hitSegment(ball: Ball, s: Segment): void {
    const dx = s.bx - s.ax;
    const dy = s.by - s.ay;
    const t = clamp(((ball.x - s.ax) * dx + (ball.y - s.ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    const nx = ball.x - (s.ax + dx * t);
    const ny = ball.y - (s.ay + dy * t);
    const reach = ball.r + s.r;
    const d2 = nx * nx + ny * ny;
    if (d2 >= reach * reach || d2 === 0) return;
    if (s.oneWay && (ny > 0 || ball.vy < 0)) return;
    const d = Math.sqrt(d2);
    const impact = this.bounce(ball, nx / d, ny / d, reach - d, s.e, s.kick, 45);
    this.reportSegment(ball, s, impact);
  }

  private reportSegment(ball: Ball, s: Segment, impact: number): void {
    if (impact < 30) return;
    if (s.id.startsWith('target:')) {
      s.active = false;
      const def = this.table.targets.find((t) => `target:${t.id}` === s.id)!;
      this.events.push({ type: 'target', id: def.id, bank: def.bank, x: (s.ax + s.bx) / 2, y: (s.ay + s.by) / 2 });
      return;
    }
    if (s.kick > 0 && impact > 45) {
      this.scatter(ball, 0.22);
      this.events.push({ type: 'sling', id: s.id, x: ball.x, y: ball.y });
      return;
    }
    if (impact > 130) this.events.push({ type: 'wall', speed: impact, x: ball.x, y: ball.y });
  }

  /** Turns the ball a few random degrees, so kickers never lock into a repeating volley. */
  private scatter(ball: Ball, amount: number): void {
    const turn = (this.rng() - 0.5) * amount;
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const { vx, vy } = ball;
    ball.vx = vx * c - vy * s;
    ball.vy = vx * s + vy * c;
  }

  /** Resolves contact along a unit normal. Returns the incoming speed, or 0 when separating. */
  private bounce(ball: Ball, nx: number, ny: number, depth: number, e: number, kick: number, kickFrom: number): number {
    ball.x += nx * depth;
    ball.y += ny * depth;
    const vn = ball.vx * nx + ball.vy * ny;
    if (vn >= 0) return 0;
    const bounce = -vn < 26 ? 0 : e;
    const isKicked = kick > 0 && -vn > kickFrom && !this.tilted;
    const out = isKicked ? Math.max(kick, -vn * e) : -vn * bounce;
    ball.vx += (out - vn) * nx;
    ball.vy += (out - vn) * ny;
    return -vn;
  }

  private hitDisc(ball: Ball, x: number, y: number, r: number, kick: number): boolean {
    const dx = ball.x - x;
    const dy = ball.y - y;
    const d = Math.hypot(dx, dy);
    const reach = r + ball.r;
    if (d >= reach || d === 0) return false;
    return this.bounce(ball, dx / d, dy / d, reach - d, 0.7, kick, 8) > 8;
  }

  private hitShrine(ball: Ball): void {
    const { shrineSun: s } = this.table;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (!this.hitDisc(ball, s.x, s.y, s.r, SHRINE_KICK)) return;
    this.events.push({ type: 'shrine', speed, x: s.x, y: s.y });
  }

  private hitFlipper(ball: Ball, f: Flipper): void {
    const dx = f.tipX - f.def.x;
    const dy = f.tipY - f.def.y;
    const t = clamp(((ball.x - f.def.x) * dx + (ball.y - f.def.y) * dy) / (dx * dx + dy * dy), 0, 1);
    const rx = dx * t;
    const ry = dy * t;
    const nx = ball.x - f.def.x - rx;
    const ny = ball.y - f.def.y - ry;
    const d = Math.hypot(nx, ny);
    const reach = ball.r + FLIPPER_R0 + (FLIPPER_R1 - FLIPPER_R0) * t;
    if (d >= reach || d === 0) return;
    const ux = nx / d;
    const uy = ny / d;
    ball.x += ux * (reach - d);
    ball.y += uy * (reach - d);
    const surfaceX = -f.omega * ry;
    const surfaceY = f.omega * rx;
    const vn = (ball.vx - surfaceX) * ux + (ball.vy - surfaceY) * uy;
    if (vn >= 0) return;
    const isSwinging = f.omega !== 0;
    const passive = -vn < 40 ? 0 : clamp(0.5 - -vn / 1800, 0.18, 0.5);
    const e = isSwinging ? 0.28 : passive;
    ball.vx -= (1 + e) * vn * ux;
    ball.vy -= (1 + e) * vn * uy;
    if (isSwinging && -vn > 160) this.events.push({ type: 'flipperHit', id: f.def.id, speed: -vn, x: ball.x, y: ball.y });
  }

  private crossSensor(ball: Ball, px: number, py: number, s: SensorLine): void {
    const ex = s.b.x - s.a.x;
    const ey = s.b.y - s.a.y;
    const before = (px - s.a.x) * ey - (py - s.a.y) * ex;
    const after = (ball.x - s.a.x) * ey - (ball.y - s.a.y) * ex;
    if (before > 0 === after > 0) return;
    const t = ((ball.x - s.a.x) * ex + (ball.y - s.a.y) * ey) / (ex * ex + ey * ey);
    if (t < 0 || t > 1) return;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (s.kind === 'lane') this.events.push({ type: 'lane', id: s.id, x: ball.x, y: ball.y });
    if (s.kind === 'launch' && ball.vy < 0) this.events.push({ type: 'launch', x: ball.x, y: ball.y });
    if (s.kind !== 'spinner') return;
    this.spinners.get(s.id)!.omega = ball.vy * 0.075;
    this.events.push({ type: 'orbit', id: s.id, up: ball.vy < 0, speed, x: ball.x, y: ball.y });
  }

  private enterRails(ball: Ball, px: number, py: number): void {
    for (const rail of this.table.rails) {
      const mouth = rail.points[0]!;
      if (rail.kind === 'kickback') continue;
      const isCrossing = py >= mouth.y && ball.y < mouth.y && Math.abs(px - mouth.x) < rail.mouthHalf;
      if (!isCrossing || ball.vy > -RAMP_MIN_SPEED) continue;
      const speed = Math.hypot(ball.vx, ball.vy) * 0.96;
      ball.rail = { rail, s: 0.5, v: speed };
      this.events.push({ type: 'rampEnter', id: rail.id, x: mouth.x, y: mouth.y });
      return;
    }
    for (const k of this.table.kickbacks) {
      const isIn = ball.y > k.y && Math.abs(ball.x - k.x) < k.halfWidth && ball.vy > 0;
      if (!isIn || !this.litKickbacks.has(k.id) || this.tilted) continue;
      const rail = this.table.rails.find((r) => r.id === k.railId)!;
      ball.rail = { rail, s: 0.5, v: Math.sqrt(2 * this.table.gravity * 190) + 130 };
      this.litKickbacks.delete(k.id);
      this.events.push({ type: 'kickback', id: k.id, x: ball.x, y: ball.y });
      return;
    }
  }

  private enterSaucer(ball: Ball): void {
    const { saucer } = this.table;
    const d = Math.hypot(ball.x - saucer.x, ball.y - saucer.y);
    if (this.saucerLocks.has(ball.id)) {
      if (d > saucer.r + 10) this.saucerLocks.delete(ball.id);
      return;
    }
    const isCaught = d < saucer.r && Math.hypot(ball.vx, ball.vy) < SAUCER_MAX_SPEED;
    if (!isCaught || this.tilted) return;
    ball.vx = 0;
    ball.vy = 0;
    ball.heldFor = this.saucerHold;
    this.events.push({ type: 'saucer', x: saucer.x, y: saucer.y });
  }

  /** Turns each ball's surface to match the distance it rolled. Call once per frame. */
  settleRolling(): void {
    this.balls.forEach((ball) => {
      this.roll(ball, ball.rollX, ball.rollY);
      ball.rollX = 0;
      ball.rollY = 0;
    });
  }

  private roll(ball: Ball, dx: number, dy: number): void {
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) return;
    const angle = d / ball.r;
    const ax = -dy / d;
    const ay = dx / d;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const k = 1 - c;
    const m = [c + ax * ax * k, ax * ay * k, ay * s, ax * ay * k, c + ay * ay * k, -ax * s, -ay * s, ax * s, c];
    const b = ball.spin;
    ball.spin = [0, 1, 2].flatMap((row) =>
      [0, 1, 2].map((col) => m[row * 3]! * b[col]! + m[row * 3 + 1]! * b[3 + col]! + m[row * 3 + 2]! * b[6 + col]!),
    );
  }

  /** Ball search: a ball wedged somewhere gets a shove, unless the player is cradling it. */
  private watchStuck(ball: Ball): void {
    const anchor = this.anchors.get(ball.id);
    const hasMoved = !anchor || Math.hypot(ball.x - anchor.x, ball.y - anchor.y) > 8;
    if (hasMoved) {
      this.anchors.set(ball.id, { x: ball.x, y: ball.y });
      ball.stillFor = 0;
      return;
    }
    const isCradled = this.flippers.some((f) => f.pressed && Math.hypot(ball.x - f.def.x, ball.y - f.def.y) < f.def.len + 10);
    if (isCradled || this.isInLane(ball)) {
      ball.stillFor = 0;
      return;
    }
    ball.stillFor += STEP;
    if (ball.stillFor < STUCK_AFTER) return;
    ball.stillFor = 0;
    ball.vx = (this.rng() - 0.5) * 320;
    ball.vy = -240;
  }

  private collideBalls(): void {
    for (let i = 0; i < this.balls.length; i++) {
      for (let j = i + 1; j < this.balls.length; j++) this.collidePair(this.balls[i]!, this.balls[j]!);
    }
  }

  private collidePair(a: Ball, b: Ball): void {
    if (a.rail || b.rail || a.heldFor || b.heldFor) return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy);
    const reach = a.r + b.r;
    if (d >= reach || d === 0) return;
    const nx = dx / d;
    const ny = dy / d;
    const push = (reach - d) / 2;
    a.x -= nx * push;
    a.y -= ny * push;
    b.x += nx * push;
    b.y += ny * push;
    const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (vn >= 0) return;
    const impulse = vn * 0.95;
    a.vx += impulse * nx;
    a.vy += impulse * ny;
    b.vx -= impulse * nx;
    b.vy -= impulse * ny;
  }

  private collectDrained(): void {
    const drained = this.balls.filter((b) => b.y > this.table.h + 14);
    if (drained.length === 0) return;
    drained.forEach((b) => {
      this.anchors.delete(b.id);
      this.saucerLocks.delete(b.id);
      this.events.push({ type: 'drain', x: b.x, y: this.table.h });
    });
    this.balls = this.balls.filter((b) => !drained.includes(b));
  }
}
