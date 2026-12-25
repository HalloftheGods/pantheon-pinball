import { dist, lerp } from './math';
import type { Rail, Vec } from './types';

export function makeRail(id: string, kind: Rail['kind'], points: Vec[], mouthHalf: number): Rail {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1]! + dist(points[i - 1]!, points[i]!));
  return { id, kind, points, lengths, total: lengths[lengths.length - 1]!, mouthHalf };
}

export interface RailSample extends Vec {
  tx: number;
  ty: number;
}

export function sampleRail(rail: Rail, s: number): RailSample {
  let i = 1;
  while (i < rail.lengths.length - 1 && rail.lengths[i]! < s) i++;
  const a = rail.points[i - 1]!;
  const b = rail.points[i]!;
  const span = rail.lengths[i]! - rail.lengths[i - 1]! || 1;
  const t = (s - rail.lengths[i - 1]!) / span;
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), tx: (b.x - a.x) / span, ty: (b.y - a.y) / span };
}
