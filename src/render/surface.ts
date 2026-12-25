import type { Vec } from '@/core/types';

export interface Material {
  /** Height above the floor in table pixels. Drives shadows. */
  h: number;
  /** Self-light, 0 to 1. */
  em: number;
  nx?: number;
  ny?: number;
  a?: number;
}

export const FLAT: Material = { h: 0, em: 0 };
const HEIGHT_MAX = 64;

export const red = (c: number): number => (c >> 16) & 255;
export const green = (c: number): number => (c >> 8) & 255;
export const blue = (c: number): number => c & 255;

export function mix(a: number, b: number, t: number): number {
  const at = (s: number): number => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (at(16) << 16) | (at(8) << 8) | at(0);
}

/** A software canvas the GPU can light: colour plus normal, height and self-light per pixel. */
export class Surface {
  readonly color: Uint8Array;
  readonly data: Uint8Array;

  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.color = new Uint8Array(w * h * 4);
    this.data = new Uint8Array(w * h * 4);
  }

  clear(): void {
    this.color.fill(0);
    this.data.fill(0);
  }

  put(x: number, y: number, color: number, m: Material): void {
    this.write(Math.floor(x), Math.floor(y), color, m.h, m.em, m.nx ?? 0, m.ny ?? 0);
  }

  /** The hot path: whole coordinates, plain numbers, no allocation. */
  write(px: number, py: number, color: number, h: number, em: number, nx: number, ny: number): void {
    if (px < 0 || py < 0 || px >= this.w || py >= this.h) return;
    const i = (py * this.w + px) * 4;
    const { color: c, data: d } = this;
    c[i] = color >> 16;
    c[i + 1] = color >> 8;
    c[i + 2] = color;
    c[i + 3] = 255;
    d[i] = 128 + nx * 127;
    d[i + 1] = 128 + ny * 127;
    d[i + 2] = h > HEIGHT_MAX ? 255 : (h / HEIGHT_MAX) * 255;
    d[i + 3] = em > 1 ? 255 : em * 255;
  }

  rect(x: number, y: number, w: number, h: number, color: number, m: Material): void {
    const right = Math.floor(x + w);
    const bottom = Math.floor(y + h);
    for (let py = Math.floor(y); py < bottom; py++) {
      for (let px = Math.floor(x); px < right; px++) this.write(px, py, color, m.h, m.em, m.nx ?? 0, m.ny ?? 0);
    }
  }

  /** A tapered capsule with a rounded, lit top. */
  capsule(ax: number, ay: number, bx: number, by: number, r0: number, r1: number, paint: (t: number, edge: number) => number, h: number, em = 0): void {
    const pad = Math.max(r0, r1) + 1;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy || 1;
    for (let y = Math.floor(Math.min(ay, by) - pad); y <= Math.max(ay, by) + pad; y++) {
      for (let x = Math.floor(Math.min(ax, bx) - pad); x <= Math.max(ax, bx) + pad; x++) {
        const cx = x + 0.5;
        const cy = y + 0.5;
        const t = Math.min(1, Math.max(0, ((cx - ax) * dx + (cy - ay) * dy) / len2));
        const ox = cx - ax - dx * t;
        const oy = cy - ay - dy * t;
        const r = r0 + (r1 - r0) * t;
        const square = (ox * ox + oy * oy) / (r * r);
        if (square > 1) continue;
        const bend = (square * 0.9) / r;
        this.write(x, y, paint(t, Math.sqrt(square)), h, em, ox * bend, oy * bend);
      }
    }
  }

  /** A dome: normals curve from the centre out. */
  dome(cx: number, cy: number, r: number, h: number, paint: (dx: number, dy: number, d: number) => number, em: (d: number) => number, curve = 1): void {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) {
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const square = (dx * dx + dy * dy) / (r * r);
        if (square > 1) continue;
        const d = Math.sqrt(square);
        this.write(x, y, paint(dx, dy, d), h, em(d), (dx / r) * curve, (dy / r) * curve);
      }
    }
  }

  /** Darkens what is underneath. Never adds shape. */
  shade(cx: number, cy: number, r: number, alpha: number): void {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) {
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const isInside = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r;
        if (!isInside || x < 0 || y < 0 || x >= this.w || y >= this.h) continue;
        const i = (y * this.w + x) * 4 + 3;
        if (this.color[i]! > 0) continue;
        this.color[i] = alpha;
      }
    }
  }
}

/** Additive light drawn straight onto the picture: trails, sparks, bolts. */
export class Glow {
  readonly rgb: Uint8ClampedArray;

  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.rgb = new Uint8ClampedArray(w * h * 4);
  }

  clear(): void {
    this.rgb.fill(0);
  }

  add(x: number, y: number, color: number, k: number): void {
    const px = Math.floor(x);
    const py = Math.floor(y);
    if (px < 0 || py < 0 || px >= this.w || py >= this.h) return;
    const i = (py * this.w + px) * 4;
    this.rgb[i] = this.rgb[i]! + red(color) * k;
    this.rgb[i + 1] = this.rgb[i + 1]! + green(color) * k;
    this.rgb[i + 2] = this.rgb[i + 2]! + blue(color) * k;
  }

  soft(cx: number, cy: number, r: number, color: number, k: number): void {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) {
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const square = (dx * dx + dy * dy) / (r * r);
        if (square < 1) this.add(x, y, color, k * (1 - Math.sqrt(square)));
      }
    }
  }

  ring(cx: number, cy: number, r: number, color: number, k: number): void {
    const steps = Math.ceil(r * 6.3);
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      this.add(cx + Math.cos(a) * r, cy + Math.sin(a) * r, color, k);
    }
  }

  line(a: Vec, b: Vec, color: number, k: number): void {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y))));
    for (let i = 0; i <= steps; i++) this.add(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps, color, k);
  }
}

/** Visits each pixel inside a polygon. */
export function fillPolygon(points: Vec[], visit: (x: number, y: number) => void): void {
  const ys = points.map((p) => p.y);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
    const hits: number[] = [];
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length]!;
      const isSpanning = a.y <= y + 0.5 !== b.y <= y + 0.5;
      if (isSpanning) hits.push(a.x + ((y + 0.5 - a.y) / (b.y - a.y)) * (b.x - a.x));
    });
    hits.sort((p, q) => p - q);
    for (let i = 0; i + 1 < hits.length; i += 2) {
      for (let x = Math.round(hits[i]!); x < Math.round(hits[i + 1]!); x++) visit(x, y);
    }
  }
}
