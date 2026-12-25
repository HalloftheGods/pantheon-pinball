import type { TableDef, Vec, Wall } from '@/core/types';
import { bayer, ramped, RAMPS, type RampName } from './palette';
import { FACES } from './sprites';
import { fillPolygon, Surface } from './surface';

const hash = (x: number, y: number): number => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

function noise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const top = hash(ix, iy) * (1 - u) + hash(ix + 1, iy) * u;
  const bottom = hash(ix, iy + 1) * (1 - u) + hash(ix + 1, iy + 1) * u;
  return top * (1 - v) + bottom * v;
}

/** Distance to the nearest crack between Voronoi cells. */
function crack(x: number, y: number, cell: number): number {
  const gx = Math.floor(x / cell);
  const gy = Math.floor(y / cell);
  let first = 1e9;
  let second = 1e9;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const px = (gx + i + hash(gx + i, gy + j)) * cell;
      const py = (gy + j + hash(gx + i + 57, gy + j + 13)) * cell;
      const d = Math.hypot(x - px, y - py);
      if (d < first) {
        second = first;
        first = d;
      } else second = Math.min(second, d);
    }
  }
  return second - first;
}

interface Tile {
  color: number;
  height: number;
  em: number;
}

/** Paints the parts of the table that never move, then derives surface normals from their height. */
export class TablePainter {
  readonly surface: Surface;
  private readonly height: Float32Array;

  constructor(
    private readonly table: TableDef,
    viewW: number,
    viewH: number,
    private readonly ox: number,
    private readonly oy: number,
  ) {
    this.surface = new Surface(viewW, viewH);
    this.height = new Float32Array(viewW * viewH);
  }

  paint(): Surface {
    const { surface: s, ox, oy } = this;
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) this.set(x, y, this.ground(x - ox, y - oy));
    this.table.solids.forEach((solid) => this.paintSolid(solid.points, solid.style));
    this.table.walls.forEach((wall) => this.paintWall(wall));
    this.paintFace('storm', this.table.emblems.storm);
    this.paintFace('under', this.table.emblems.under);
    this.paintPit();
    this.paintDmdFrame();
    this.deriveNormals();
    return s;
  }

  private set(x: number, y: number, tile: Tile): void {
    const { surface: s } = this;
    if (x < 0 || y < 0 || x >= s.w || y >= s.h) return;
    s.put(x, y, tile.color, { h: tile.height, em: tile.em });
    this.height[y * s.w + x] = tile.height;
  }

  /** How far inside the arch a point is: below 1 is playfield. */
  private archAt(x: number, y: number): number {
    const t = this.table;
    if (y > t.archCy) return x > t.left && x < t.w - 4 ? 0 : 2;
    return Math.hypot((x - t.w / 2) / t.archA, (y - t.archCy) / t.archB);
  }

  private ground(x: number, y: number): Tile {
    const arch = this.archAt(x + 0.5, y + 0.5);
    if (arch < 1) return this.floor(x, y);
    const edge = Math.min(...[this.table.left - x, x - (this.table.w - 4)].map((d) => (y > this.table.archCy ? Math.abs(d) : 99)));
    const rim = y > this.table.archCy ? edge : (arch - 1) * this.table.archB;
    if (rim < 11) return this.rim(x, y, rim);
    return this.sky(x, y);
  }

  /** The gold and marble band that frames the playfield, with a carved key pattern. */
  private rim(x: number, y: number, depth: number): Tile {
    if (depth < 2) return { color: ramped('gold', 0.82 - depth * 0.12, x, y), height: 13, em: 0.06 };
    if (depth > 9.5) return { color: RAMPS.gold[2], height: 11, em: 0 };
    const along = Math.floor(y > this.table.archCy ? y : x) % 12;
    const row = Math.floor(depth - 2);
    const key = ['111111111100', '100000000100', '101111100100', '101000100100', '101011100100', '101000000100', '101111111111', '000000000000'][row] ?? '';
    const isCarved = key[(along + 12) % 12] === '1';
    return { color: ramped('marble', isCarved ? 0.62 : 0.3, x, y), height: isCarved ? 12 : 10, em: 0 };
  }

  private sky(x: number, y: number): Tile {
    const star = hash(x * 1.7, y * 2.3);
    if (star > 0.9955) return { color: 0xdfe8ff, height: 0, em: 0.35 + hash(y, x) * 0.65 };
    const moon = Math.hypot(x - 30, y - 28);
    if (moon < 13) {
      const isShaded = Math.hypot(x - 36, y - 25) < 12;
      const crater = noise(x * 0.4, y * 0.4) > 0.62;
      if (!isShaded) return { color: crater ? 0xc9c4b0 : 0xf7f0d4, height: 0, em: 0.36 };
    }
    const cloud = noise(x * 0.025, y * 0.06 + 9);
    return { color: ramped('sky', 0.2 + cloud * 0.55 - y / (this.table.h * 2), x, y), height: 0, em: 0.35 };
  }

  private realmAt(x: number, y: number): RampName {
    const { cx, w, kind } = this.table;
    const wobble = (noise(x * 0.04, y * 0.04) - 0.5) * 46;
    const reach = kind === 'wide' ? w * 0.19 : w * 0.17;
    const blend = (bayer(x, y) - 0.5) * 30;
    if (x < cx - reach + wobble + blend) return 'storm';
    if (x > cx + reach + wobble + blend) return 'under';
    return 'sun';
  }

  private floor(x: number, y: number): Tile {
    const realm = this.realmAt(x, y);
    if (realm === 'storm') return this.stormFloor(x, y);
    if (realm === 'under') return this.underFloor(x, y);
    return this.sunFloor(x, y);
  }

  private stormFloor(x: number, y: number): Tile {
    const swirl = Math.sin(y * 0.11 + Math.sin(x * 0.045 + noise(x * 0.02, y * 0.02) * 5) * 2.4);
    const isLine = Math.abs(swirl) < 0.09;
    const v = 0.3 + noise(x * 0.03, y * 0.05) * 0.32 + (isLine ? 0.2 : 0);
    const isStar = hash(x + 31, y + 7) > 0.9975;
    return { color: isStar ? 0x9fd8ff : ramped('storm', v, x, y), height: isLine ? 0.5 : 0, em: isStar ? 0.8 : 0 };
  }

  private sunFloor(x: number, y: number): Tile {
    const { shrineSun: sun } = this.table;
    const dx = x + 0.5 - sun.x;
    const dy = y + 0.5 - sun.y;
    const d = Math.hypot(dx, dy);
    const ray = Math.floor(((Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2)) * 32);
    const ringAt = d % 26;
    const isGrout = ringAt < 1;
    const v = (ray % 2 ? 0.5 : 0.32) + noise(x * 0.09, y * 0.09) * 0.16 - d / 1400;
    return { color: ramped('sun', isGrout ? v - 0.2 : v, x, y), height: isGrout ? 0 : 0.4, em: 0 };
  }

  private underFloor(x: number, y: number): Tile {
    const gap = crack(x, y, 34);
    if (gap < 1.1) return { color: 0xc23fc4, height: 0, em: 0.13 };
    const v = 0.24 + noise(x * 0.05, y * 0.05) * 0.4 + Math.min(0.12, gap * 0.02);
    return { color: ramped('under', v, x, y), height: gap < 2.4 ? 0.3 : 0.9, em: 0 };
  }

  private paintSolid(points: Vec[], style: 'stone' | 'temple'): void {
    const isTemple = style === 'temple';
    const xs = points.map((p) => p.x);
    const top = Math.min(...points.map((p) => p.y));
    const left = Math.min(...xs);
    const right = Math.max(...xs);
    fillPolygon(points, (x, y) => {
      const v = 0.42 + noise(x * 0.2, y * 0.2) * 0.2;
      const isJoint = y % 12 === 0 || (x + (Math.floor(y / 12) % 2) * 9) % 18 === 0;
      const tile = isTemple
        ? this.temple(x, y, top, left, right)
        : { color: ramped('stone', isJoint ? v - 0.18 : v, x, y), height: isJoint ? 9 : 10, em: 0 };
      this.set(x + this.ox, y + this.oy, tile);
    });
    if (isTemple) return;
    points.forEach((p, i) => this.stroke(p, points[(i + 1) % points.length]!, 0.8, 'gold', 11, 0.65));
  }

  /** The temple front: pediment, frieze and fluted columns around the score display. */
  private temple(x: number, y: number, top: number, left: number, right: number): Tile {
    const eave = top + 26;
    if (y < eave) {
      const mid = (left + right) / 2;
      const depth = y - (top + (Math.abs(x + 0.5 - mid) / (right - mid)) * 26);
      if (depth < 3) return { color: ramped('gold', 0.75, x, y), height: 18, em: 0.05 };
      const isSunburst = Math.hypot(x - mid, y - eave) < 11 && Math.floor(Math.atan2(y - eave, x - mid) * 5) % 2 === 0;
      return { color: isSunburst ? RAMPS.gold[4] : ramped('marble', 0.45, x, y), height: isSunburst ? 17 : 15, em: 0 };
    }
    if (y < eave + 4) return { color: ramped('marble', 0.85, x, y), height: 18, em: 0 };
    if (y < eave + 9) return { color: Math.floor(x / 4) % 2 ? RAMPS.gold[3] : RAMPS.marble[1], height: 16, em: 0 };
    const pitch = (right - left) / 7;
    const inColumn = (x - left) % pitch;
    const isColumn = inColumn < pitch * 0.52;
    const flute = Math.floor(inColumn) % 3 === 0;
    if (!isColumn) return { color: ramped('marble', 0.06, x, y), height: 11, em: 0 };
    return { color: ramped('marble', flute ? 0.45 : 0.72, x, y), height: flute ? 15 : 16.5, em: 0 };
  }

  private paintWall(wall: Wall): void {
    if (wall.style === 'arch') return;
    const isGuide = wall.style === 'guide';
    for (let i = 1; i < wall.points.length; i++) {
      this.stroke(wall.points[i - 1]!, wall.points[i]!, Math.max(1, wall.r + 0.3), isGuide ? 'gold' : 'marble', 12, isGuide ? 0.8 : 0.6);
    }
  }

  private stroke(a: Vec, b: Vec, r: number, ramp: RampName, height: number, v: number): void {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 2) || 1;
    for (let i = 0; i <= steps; i++) {
      const cx = a.x + ((b.x - a.x) * i) / steps;
      const cy = a.y + ((b.y - a.y) * i) / steps;
      for (let y = Math.floor(cy - r); y <= cy + r; y++) {
        for (let x = Math.floor(cx - r); x <= cx + r; x++) {
          if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > r) continue;
          this.set(x + this.ox, y + this.oy, { color: ramped(ramp, v, x, y), height, em: 0.04 });
        }
      }
    }
  }

  private paintFace(realm: 'storm' | 'under', at: Vec): void {
    const shade = { d: 0, m: 3, l: 4, e: 5 } as const;
    FACES[realm].forEach(({ x, y, tone }) =>
      this.set(Math.round(at.x) + x + this.ox, Math.round(at.y) + y + this.oy, { color: RAMPS[realm][shade[tone]], height: tone === 'l' ? 1.4 : 0.8, em: 0 }),
    );
  }

  private paintPit(): void {
    const { saucer } = this.table;
    const r = saucer.r + 4;
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        const d = Math.hypot(x, y);
        if (d > r) continue;
        const isRim = d > saucer.r;
        const tile = isRim ? { color: ramped('gold', 0.6, x, y), height: 1.5, em: 0 } : { color: 0x06020c, height: 0, em: 0 };
        this.set(Math.round(saucer.x + x) + this.ox, Math.round(saucer.y + y) + this.oy, tile);
      }
    }
  }

  private paintDmdFrame(): void {
    const { x, y, w, h, solid } = this.table.dmd;
    for (let py = -3; py < h + 3; py++) {
      for (let px = -3; px < w + 3; px++) {
        const isInside = px >= 0 && py >= 0 && px < w && py < h;
        const height = solid ? 17 : 0.6;
        const tile = isInside ? { color: 0x07050d, height: solid ? 12 : 0, em: 0 } : { color: ramped('gold', 0.55, px, py), height, em: 0.03 };
        this.set(Math.round(x + px) + this.ox, Math.round(y + py) + this.oy, tile);
      }
    }
  }

  private deriveNormals(): void {
    const { surface: s, height } = this;
    const at = (x: number, y: number): number => height[Math.min(s.h - 1, Math.max(0, y)) * s.w + Math.min(s.w - 1, Math.max(0, x))]!;
    const squash = (d: number): number => Math.max(-0.75, Math.min(0.75, d * 0.3));
    for (let y = 0; y < s.h; y++) {
      for (let x = 0; x < s.w; x++) {
        const i = (y * s.w + x) * 4;
        s.data[i] = 128 + squash(at(x - 1, y) - at(x + 1, y)) * 127;
        s.data[i + 1] = 128 + squash(at(x, y - 1) - at(x, y + 1)) * 127;
      }
    }
  }
}
