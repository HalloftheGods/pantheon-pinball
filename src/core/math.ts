import type { Vec } from './types';

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const vec = (x: number, y: number): Vec => ({ x, y });
export const dist = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Points along an ellipse. Angles in degrees, 0 = right, 270 = top (screen space, y down). */
export function ellipseArc(cx: number, cy: number, a: number, b: number, from: number, to: number, steps: number): Vec[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = (lerp(from, to, i / steps) * Math.PI) / 180;
    return vec(cx + Math.cos(angle) * a, cy + Math.sin(angle) * b);
  });
}

export function bezier(p0: Vec, p1: Vec, p2: Vec, steps: number): Vec[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const u = 1 - t;
    return vec(u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x, u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y);
  });
}

const catmull = (a: number, b: number, c: number, d: number, t: number): number =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/** Smooth curve through every control point. */
export function spline(points: Vec[], perSpan = 14): Vec[] {
  const at = (i: number): Vec => points[clamp(i, 0, points.length - 1)]!;
  const out: Vec[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    for (let k = 0; k < perSpan; k++) {
      const t = k / perSpan;
      out.push(
        vec(
          catmull(at(i - 1).x, at(i).x, at(i + 1).x, at(i + 2).x, t),
          catmull(at(i - 1).y, at(i).y, at(i + 1).y, at(i + 2).y, t),
        ),
      );
    }
  }
  out.push({ ...at(points.length - 1) });
  return out;
}

export const mirrorX = (points: Vec[], axis: number): Vec[] => points.map((p) => vec(axis * 2 - p.x, p.y));
