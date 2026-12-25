import { bezier, vec } from '@/core/math';
import { makeRail } from '@/core/rail';
import type { Rail, Segment, Side, Solid, TableDef, Vec, Wall } from '@/core/types';

export const LEFT = 4;
export const LANE_W = 22;
const FLIPPER_LEN = 44;
const PIVOT_GAP = 51;
const OUTLANE_W = 17;
const SLOPE = Math.tan((27 * Math.PI) / 180);
const WALL_E = 0.42;
const RUBBER_E = 0.7;

export interface BottomSpec {
  x0: number;
  x1: number;
  h: number;
  outerLeft: boolean;
  outerRight: boolean;
  idPrefix: string;
}

export interface BottomResult {
  c: number;
  inlaneLeft: number;
  inlaneRight: number;
  /** Highest point of the separators: everything above is open playfield. */
  top: number;
}

/** Collects geometry shared by both table layouts. */
export class TableBuilder {
  readonly segments: Segment[] = [];
  readonly walls: Wall[] = [];
  readonly solids: Solid[] = [];
  readonly rails: Rail[] = [];
  readonly slings: TableDef['slings'] = [];
  readonly flippers: TableDef['flippers'] = [];
  readonly kickbacks: TableDef['kickbacks'] = [];

  line(a: Vec, b: Vec, over: Partial<Segment> = {}): void {
    this.segments.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, r: 0, e: WALL_E, kick: 0, id: '', oneWay: false, active: true, ...over });
  }

  wall(points: Vec[], style: Wall['style'], r = 2): void {
    this.walls.push({ points, style, r });
    for (let i = 1; i < points.length; i++) this.line(points[i - 1]!, points[i]!, { r });
  }

  solid(points: Vec[], style: Solid['style']): void {
    this.solids.push({ points, style });
    points.forEach((p, i) => this.line(p, points[(i + 1) % points.length]!));
  }

  /** The bump that sends orbit returns to the inlane, curved so shots slide up it. */
  deflector(edge: number, dir: 1 | -1, tipY: number): void {
    const tip = vec(edge + dir * 19, tipY);
    const face = bezier(tip, vec(edge + dir * 2, tipY - 22), vec(edge, tipY - 52), 10);
    this.solid([...face, vec(edge, tipY + 20)], 'stone');
  }

  flipper(id: string, side: Side, x: number, y: number, upper: boolean): void {
    this.flippers.push({ id, side, x, y, len: upper ? 36 : FLIPPER_LEN, upper });
  }

  /** One flipper pair with slings, inlanes and, on outer sides, outlanes with a kickback. */
  bottom(spec: BottomSpec): BottomResult {
    const { x0, x1, h, outerLeft, outerRight } = spec;
    const gx0 = outerLeft ? x0 + OUTLANE_W : x0;
    const gx1 = outerRight ? x1 - OUTLANE_W : x1;
    const c = (gx0 + gx1) / 2;
    const top = this.bottomSide(spec, c, gx0, x0, 1, outerLeft, h);
    this.bottomSide(spec, c, gx1, x1, -1, outerRight, h);
    return { c, inlaneLeft: gx0 + 10, inlaneRight: gx1 - 10, top };
  }

  private bottomSide(spec: BottomSpec, c: number, gx: number, edge: number, dir: 1 | -1, isOuter: boolean, h: number): number {
    const side: Side = dir === 1 ? 'left' : 'right';
    const pivotX = c - dir * PIVOT_GAP;
    const pivotY = h - 45;
    const guideEnd = vec(pivotX - dir * 3, pivotY - 5);
    const gy = guideEnd.y - Math.abs(guideEnd.x - gx) * SLOPE;
    this.solid([vec(gx, gy), guideEnd, vec(pivotX - dir * 6, h + 24), vec(gx, h + 24)], 'stone');
    this.flipper(`${spec.idPrefix}-${side}`, side, pivotX, pivotY, false);

    const slingX = gx + dir * 18;
    const a = vec(slingX, gy - 54);
    const b = vec(slingX, gy - 13);
    // Steep faces kick across the table. Shallow ones would trampoline the ball forever.
    const reach = Math.min(28, Math.abs(pivotX - dir * 5 - slingX));
    const tip = vec(slingX + dir * reach, b.y + reach * SLOPE);
    this.sling(`sling:${spec.idPrefix}-${side}`, a, b, tip);

    const top = gy - 42;
    if (!isOuter) return top;
    this.wall([vec(gx, gy + 1), vec(gx, top)], 'guide');
    this.outlane(spec, edge, dir, side, h, top);
    return top;
  }

  private sling(id: string, a: Vec, b: Vec, tip: Vec): void {
    this.slings.push({ id, points: [a, b, tip], kickA: a, kickB: tip });
    this.line(a, b, { e: RUBBER_E, r: 1 });
    this.line(b, tip, { e: RUBBER_E, r: 1 });
    this.line(a, tip, { e: RUBBER_E, r: 1, kick: 245, id });
  }

  private outlane(spec: BottomSpec, edge: number, dir: 1 | -1, side: Side, h: number, top: number): void {
    const x = edge + dir * (OUTLANE_W / 2);
    const id = `kick:${spec.idPrefix}-${side}`;
    const points = bezier(vec(x, h - 26), vec(x, top - 74), vec(edge + dir * 58, top - 62), 24);
    this.rails.push(makeRail(id, 'kickback', points, 0));
    this.kickbacks.push({ id, side, x, y: h - 26, halfWidth: OUTLANE_W / 2, railId: id });
  }
}
