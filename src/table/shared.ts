import { vec } from '@/core/math';
import type { SensorLine, TargetDef, Vec } from '@/core/types';
import type { TableBuilder } from './builder';

export const LANE_IDS = ['g', 'o', 'd'];

/** Three rollover lanes between four short posts, centred on `cx`. */
export function topLanes(b: TableBuilder, cx: number, y: number): SensorLine[] {
  const pitch = 21;
  for (let i = 0; i < 4; i++) {
    const x = cx + (i - 1.5) * pitch;
    b.wall([vec(x, y), vec(x, y + 17)], 'guide', 1.5);
  }
  return LANE_IDS.map((id, i) => {
    const x = cx + (i - 1) * pitch;
    return { id, kind: 'lane' as const, a: vec(x - pitch / 2, y + 9), b: vec(x + pitch / 2, y + 9) };
  });
}

export function bankTargets(b: TableBuilder, bank: 'sun' | 'soul', faces: [Vec, Vec][]): TargetDef[] {
  return faces.map(([a, c], i) => {
    const id = `${bank}${i}`;
    b.line(a, c, { id: `target:${id}`, r: 2, e: 0.5 });
    return { id, bank, a, b: c };
  });
}

/** Splits a line into `count` target faces with small gaps. */
export function splitLine(a: Vec, c: Vec, count: number, gap: number): [Vec, Vec][] {
  const len = Math.hypot(c.x - a.x, c.y - a.y);
  const ux = (c.x - a.x) / len;
  const uy = (c.y - a.y) / len;
  const face = (len - gap * (count - 1)) / count;
  return Array.from({ length: count }, (_, i) => {
    const s = i * (face + gap);
    return [vec(a.x + ux * s, a.y + uy * s), vec(a.x + ux * (s + face), a.y + uy * (s + face))];
  });
}

/** Two short posts either side of a ramp mouth. */
export function rampPosts(b: TableBuilder, x: number, y: number, half: number): void {
  b.wall([vec(x - half - 2, y + 4), vec(x - half - 2, y - 12)], 'guide', 1.5);
  b.wall([vec(x + half + 2, y + 4), vec(x + half + 2, y - 12)], 'guide', 1.5);
}
