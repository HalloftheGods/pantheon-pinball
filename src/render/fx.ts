import type { Vec } from '@/core/types';
import type { World } from '@/core/world';
import type { Cue, Tone } from '@/game/types';
import { drawCentered, textWidth } from './font';
import type { Camera, Light } from './gl';
import { HOT, TONES } from './palette';
import { blue, green, red, type Glow, type Surface } from './surface';

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  span: number;
  color: number;
}

interface Pop {
  text: string;
  x: number;
  y: number;
  life: number;
  color: number;
}

interface Banner {
  text: string;
  sub: string;
  tone: Tone;
  age: number;
  span: number;
}

interface Ring {
  x: number;
  y: number;
  age: number;
  power: number;
  tone: Tone;
}

interface Bolt {
  points: Vec[];
  life: number;
}

const TRAIL = 16;
const MAX_SPARKS = 420;

/** Everything that flies, flashes or shakes. Driven by cues, never by the rules directly. */
export class Fx {
  slow = 0;
  calm = false;
  private sparks: Spark[] = [];
  private pops: Pop[] = [];
  private rings: Ring[] = [];
  private bolts: Bolt[] = [];
  private big: Banner | null = null;
  private small: Banner | null = null;
  private shake = 0;
  private flash = { power: 0, tone: 'gold' as Tone };
  private readonly trails = new Map<number, Vec[]>();
  private readonly hits = new Map<string, number>();
  private time = 0;

  markHit(id: string): void {
    this.hits.set(id, 1);
  }

  /** 1 right after a hit, fading to 0. */
  hit(id: string): number {
    return this.hits.get(id) ?? 0;
  }

  play(cue: Cue): void {
    if (cue.type === 'points') this.addPop(cue.amount, cue.x, cue.y, cue.tone);
    if (cue.type === 'callout') this.announce(cue.text, cue.sub, cue.tone, cue.big);
    if (cue.type === 'burst') this.burst(cue.x, cue.y, cue.tone, cue.power);
    if (cue.type === 'bolt') this.strike(cue.x, cue.y);
    if (cue.type === 'slow') this.slow = Math.max(this.slow, cue.seconds);
    if (cue.type === 'shake') this.shake = Math.min(9, this.shake + cue.power);
    if (cue.type === 'flash') this.flash = { power: cue.power, tone: cue.tone };
  }

  private addPop(amount: number, x: number, y: number, tone: Tone): void {
    this.pops.push({ text: amount.toLocaleString('en-US'), x, y: y - 12, life: 1, color: TONES[tone] });
    if (this.pops.length > 14) this.pops.shift();
  }

  private announce(text: string, sub: string, tone: Tone, isBig: boolean): void {
    const banner: Banner = { text, sub, tone, age: 0, span: isBig ? 2.2 : 1.3 };
    if (isBig) this.big = banner;
    else this.small = banner;
  }

  private burst(x: number, y: number, tone: Tone, power: number): void {
    const count = Math.round(12 * power + 4);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (40 + Math.random() * 150) * Math.sqrt(power);
      const span = 0.3 + Math.random() * 0.55;
      const color = Math.random() < 0.35 ? HOT[tone] : TONES[tone];
      this.sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 30, life: span, span, color });
    }
    if (this.sparks.length > MAX_SPARKS) this.sparks.splice(0, this.sparks.length - MAX_SPARKS);
    if (power >= 0.8) this.rings.push({ x, y, age: 0, power, tone });
  }

  /** Lightning from the top of the table to a point, with one fork. */
  private strike(x: number, y: number): void {
    const from = { x: x + (Math.random() - 0.5) * 90, y: 0 };
    const jagged = (a: Vec, b: Vec, steps: number): Vec[] =>
      Array.from({ length: steps + 1 }, (_, i) => {
        const t = i / steps;
        const sway = i === 0 || i === steps ? 0 : (Math.random() - 0.5) * 22;
        return { x: a.x + (b.x - a.x) * t + sway, y: a.y + (b.y - a.y) * t };
      });
    const main = jagged(from, { x, y }, 9);
    const fork = main[4]!;
    this.bolts.push({ points: main, life: 1 }, { points: jagged(fork, { x: fork.x + (Math.random() - 0.5) * 110, y: fork.y + 46 }, 5), life: 0.8 });
  }

  update(dt: number, world: World): void {
    this.time += dt;
    this.slow = Math.max(0, this.slow - dt);
    this.shake = Math.max(0, this.shake - dt * (8 + this.shake * 5));
    this.flash.power = Math.max(0, this.flash.power - dt * 3.2);
    this.hits.forEach((value, key) => this.hits.set(key, Math.max(0, value - dt * 5)));
    this.sparks.forEach((s) => {
      s.life -= dt;
      s.vx *= 1 - 1.8 * dt;
      s.vy = s.vy * (1 - 1.8 * dt) + 210 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    });
    this.sparks = this.sparks.filter((s) => s.life > 0);
    this.pops.forEach((p) => {
      p.life -= dt * 1.05;
      p.y -= dt * 20;
    });
    this.pops = this.pops.filter((p) => p.life > 0);
    this.rings.forEach((r) => (r.age += dt * 2.6));
    this.rings = this.rings.filter((r) => r.age < 1);
    this.bolts.forEach((b) => (b.life -= dt * 4.5));
    this.bolts = this.bolts.filter((b) => b.life > 0);
    this.big = this.ageBanner(this.big, dt);
    this.small = this.ageBanner(this.small, dt);
    this.updateTrails(world);
  }

  private ageBanner(banner: Banner | null, dt: number): Banner | null {
    if (!banner) return null;
    banner.age += dt;
    return banner.age < banner.span ? banner : null;
  }

  private updateTrails(world: World): void {
    const live = new Set(world.balls.map((b) => b.id));
    [...this.trails.keys()].filter((id) => !live.has(id)).forEach((id) => this.trails.delete(id));
    world.balls.forEach((b) => {
      const trail = this.trails.get(b.id) ?? [];
      trail.unshift({ x: b.x, y: b.y });
      trail.length = Math.min(trail.length, TRAIL);
      this.trails.set(b.id, trail);
    });
  }

  drawTrails(glow: Glow, ox: number, oy: number, color: number, power: number): void {
    this.trails.forEach((trail) => {
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1]!;
        const b = trail[i]!;
        const length = Math.hypot(a.x - b.x, a.y - b.y);
        if (length > 60) return;
        const fade = (1 - i / TRAIL) ** 1.6 * power * Math.min(1, length / 7);
        const steps = Math.max(1, Math.ceil(length / 3.2));
        for (let k = 0; k < steps; k++) {
          const t = k / steps;
          glow.soft(a.x + (b.x - a.x) * t + ox, a.y + (b.y - a.y) * t + oy, 4.6 * (1 - i / TRAIL) + 1, color, fade / Math.sqrt(steps));
        }
      }
    });
  }

  drawWorld(glow: Glow, lights: Light[], ox: number, oy: number): void {
    this.sparks.forEach((s) => {
      const k = Math.min(1, (s.life / s.span) * 1.4);
      glow.add(s.x + ox, s.y + oy, s.color, k);
      glow.add(s.x - s.vx * 0.012 + ox, s.y - s.vy * 0.012 + oy, s.color, k * 0.5);
    });
    this.rings.forEach((r) => {
      const size = 8 + r.age * 34 * Math.sqrt(r.power);
      glow.ring(r.x + ox, r.y + oy, size, TONES[r.tone], (1 - r.age) * 0.7);
      lights.push({ x: r.x + ox, y: r.y + oy, z: 20, radius: 90 + r.power * 40, color: TONES[r.tone], power: (1 - r.age) * 2.4, shadow: false });
    });
    this.bolts.forEach((b) => {
      const flicker = b.life * (0.6 + Math.random() * 0.4);
      for (let i = 1; i < b.points.length; i++) {
        const from = { x: b.points[i - 1]!.x + ox, y: b.points[i - 1]!.y + oy };
        const to = { x: b.points[i]!.x + ox, y: b.points[i]!.y + oy };
        glow.line(from, to, 0xffffff, flicker);
        glow.line({ x: from.x + 1, y: from.y }, { x: to.x + 1, y: to.y }, TONES.storm, flicker);
        glow.line({ x: from.x - 1, y: from.y }, { x: to.x - 1, y: to.y }, TONES.storm, flicker);
      }
      const end = b.points[b.points.length - 1]!;
      lights.push({ x: end.x + ox, y: end.y + oy, z: 34, radius: 260, color: TONES.storm, power: flicker * 3, shadow: true });
    });
  }

  drawText(surface: Surface, ox: number, oy: number, cx: number, cy: number, room: number): void {
    this.pops.forEach((p) => {
      const half = textWidth(p.text) / 2;
      const x = Math.min(surface.w - half - 3, Math.max(half + 3, p.x + ox));
      const isFading = p.life < 0.25 && Math.floor(p.life * 60) % 2 === 0;
      if (!isFading) drawCentered(surface, p.text, x, p.y + oy, { scale: 1, material: { h: 40, em: 0.4 }, color: () => p.color, outline: 0x05030a });
    });
    if (this.big) this.drawBanner(surface, this.big, cx + ox, cy + oy, 3, room);
    if (this.small) this.drawBanner(surface, this.small, cx + ox, cy + oy + 38, 2, room);
  }

  private drawBanner(surface: Surface, b: Banner, cx: number, cy: number, wanted: number, room: number): void {
    const fits = textWidth(b.text, wanted) <= room;
    const scale = fits ? wanted : wanted - 1;
    const enter = Math.min(1, b.age / 0.14);
    const isLeaving = b.span - b.age < 0.22;
    if (isLeaving && Math.floor(b.age * 40) % 2 === 0) return;
    const drop = (1 - enter) * -26;
    const isBlinking = b.age < 0.45 && Math.floor(b.age * 22) % 2 === 1;
    const tint = isBlinking ? 0xffffff : TONES[b.tone];
    const lift = (i: number): number => (this.calm ? 0 : Math.sin(this.time * 9 - i * 0.55) * scale * 0.7);
    drawCentered(surface, b.text, cx, cy + drop, { scale, material: { h: 44, em: 0.42 }, color: (row) => (row < 3 ? HOT[b.tone] : tint), outline: 0x07040f, lift });
    if (!b.sub) return;
    drawCentered(surface, b.sub, cx, cy + drop + 7 * scale + 8, { scale: 1, material: { h: 44, em: 0.36 }, color: () => 0xffffff, outline: 0x07040f });
  }

  camera(focus: Vec, viewW: number, viewH: number): Camera {
    const still = this.calm ? 0.15 : 1;
    const sway = this.shake * still;
    const slow = Math.min(1, this.slow * 3) * still;
    const color = TONES[this.flash.tone];
    const k = this.flash.power ** 2 * 0.22 * (this.calm ? 0.35 : 1);
    const channel = (value: number): number => (value / 255) ** 2 * k;
    return {
      shakeX: Math.sin(this.time * 71) * sway * 0.6,
      shakeY: Math.cos(this.time * 87) * sway * 0.6,
      zoom: 1 + slow * 0.045,
      focusX: viewW / 2 + (focus.x - viewW / 2) * 0.6,
      focusY: viewH / 2 + (focus.y - viewH / 2) * 0.6,
      aberration: (this.shake * 0.4 + slow * 1.6) * still,
      flash: [channel(red(color)), channel(green(color)), channel(blue(color))],
    };
  }
}
