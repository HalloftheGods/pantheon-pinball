import { ellipseArc, mirrorX, spline, vec } from '@/core/math';
import { makeRail } from '@/core/rail';
import type { TableDef, Vec } from '@/core/types';
import { LANE_W, LEFT, TableBuilder } from './builder';
import { bankTargets, rampPosts, splitLine, topLanes } from './shared';

const BASE_W = 640;
const BASE_H = 360;
const ISLAND_HALF = 62;
const MOUTH = 14;
export const WIDE_LIMITS = { minW: 640, maxW: 820, minH: 340, maxH: 470 };

/** The widescreen table: two flipper pairs, a temple between them, realms side by side. */
export function wideTable(w: number, h: number): TableDef {
  const b = new TableBuilder();
  const right = w - LANE_W;
  const cx = (LEFT + right) / 2;
  const sx = (right - LEFT) / (BASE_W - LANE_W - LEFT);
  const sy = (h - 130) / (BASE_H - 130);
  const X = (x: number): number => LEFT + (x - LEFT) * sx;
  const Y = (y: number): number => y * sy;
  const M = (x: number): number => LEFT + right - x;

  const archCy = Y(120);
  const archA = (w - 8) / 2;
  const archB = archCy - 4;
  const outerRight = w - 4;

  const left = b.bottom({ x0: LEFT, x1: cx - ISLAND_HALF, h, outerLeft: true, outerRight: false, idPrefix: 'l' });
  const far = b.bottom({ x0: cx + ISLAND_HALF, x1: right, h, outerLeft: false, outerRight: true, idPrefix: 'r' });
  const tipY = left.top - 25;

  b.wall(ellipseArc(w / 2, archCy, archA, archB, 180, 360, 72), 'arch', 0);
  b.wall([vec(LEFT, archCy), vec(LEFT, h + 24)], 'edge', 0);
  b.wall([vec(outerRight, archCy), vec(outerRight, h + 24)], 'edge', 0);
  const gateY = archCy - 6;
  b.wall([vec(right + 1, gateY), vec(right + 1, h + 24)], 'edge', 1);
  b.line(vec(right + 1, gateY), vec(outerRight - 1, gateY - 13), { oneWay: true, e: 0.2 });
  b.line(vec(right, h - 28), vec(outerRight, h - 28), { e: 0.1, id: 'plunger' });
  b.deflector(LEFT, 1, tipY);
  b.deflector(right, -1, tipY);

  const eave = left.top + 4;
  b.solid(
    [vec(cx - ISLAND_HALF, h + 24), vec(cx - ISLAND_HALF, eave), vec(cx, eave - 26), vec(cx + ISLAND_HALF, eave), vec(cx + ISLAND_HALF, h + 24)],
    'temple',
  );

  const guideEnd = Math.min(Y(172), tipY - 44);
  const inner = ellipseArc(cx, archCy, cx - LEFT - 24, archB - 24, 180, 232, 20);
  const guide: Vec[] = [vec(LEFT + 24, guideEnd), ...inner];
  b.wall(guide, 'guide');
  b.wall(mirrorX(guide, cx), 'guide');
  b.flipper('upper-left', 'left', LEFT + 27, guideEnd + 7, true);
  b.flipper('upper-right', 'right', M(LEFT + 27), guideEnd + 7, true);

  const lanes = topLanes(b, cx, 32);
  const sunY = Y(108);
  const bankY = Y(108) + 38;
  const sunTargets = bankTargets(b, 'sun', [
    [vec(cx - 34, bankY + 9), vec(cx - 14, bankY + 1)],
    [vec(cx - 10, bankY - 1), vec(cx + 10, bankY)],
    [vec(cx + 14, bankY + 1), vec(cx + 34, bankY + 9)],
  ]);
  const soulTargets = bankTargets(b, 'soul', splitLine(vec(M(X(130)), Y(126)), vec(M(X(130)) + 66, Y(126) + 26), 4, 3));

  const mouthY = Y(166);
  // Keeps the ramp on the line a late flip from the near flipper takes, at any table height.
  const mouthX = left.c + (h - 45 - mouthY) * 0.565 + 8 + (h - 360) * 0.07;
  const crossing = (points: Vec[], id: string): void => {
    rampPosts(b, points[0]!.x, points[0]!.y, MOUTH);
    b.rails.push(makeRail(id, 'ramp', spline(points), MOUTH));
  };
  const exitX = far.inlaneLeft;
  const path = [
    vec(mouthX, mouthY),
    vec(mouthX + 2, Y(118)),
    vec(X(236), Y(72)),
    vec(cx, Y(66)),
    vec(X(388), Y(84)),
    vec(X(404), Y(140)),
    vec(exitX + 4, Y(196)),
    vec(exitX, left.top - 2),
  ];
  crossing(path, 'ramp-left');
  crossing(mirrorX(path, cx), 'ramp-right');

  return {
    kind: 'wide',
    w,
    h,
    gravity: 430,
    left: LEFT,
    right,
    cx,
    archCy,
    archA,
    archB,
    segments: b.segments,
    walls: b.walls,
    solids: b.solids,
    rails: b.rails,
    slings: b.slings,
    flippers: b.flippers,
    kickbacks: b.kickbacks,
    targets: [...sunTargets, ...soulTargets],
    bumpers: [
      { id: 'b0', realm: 'storm', x: X(112), y: Y(84), r: 13 },
      { id: 'b1', realm: 'storm', x: X(76), y: Y(124), r: 13 },
      { id: 'b2', realm: 'storm', x: X(150), y: Y(124), r: 13 },
      { id: 'b3', realm: 'under', x: M(X(160)), y: Y(88), r: 10 },
    ],
    shrineSun: { x: cx, y: sunY, r: 18 },
    saucer: { x: M(X(88)), y: Y(104), r: 8, exit: vec(-60, 150) },
    sensors: [
      ...lanes,
      { id: 'spin-left', kind: 'spinner', a: vec(LEFT, archCy + 10), b: vec(LEFT + 24, archCy + 10) },
      { id: 'spin-right', kind: 'spinner', a: vec(right - 24, archCy + 10), b: vec(right, archCy + 10) },
      { id: 'launch', kind: 'launch', a: vec(right, gateY - 14), b: vec(w, gateY - 20) },
    ],
    plunger: vec((right + 2 + outerRight) / 2, h - 34),
    dmd: { x: cx - 54, y: h - 78, w: 108, h: 40, solid: true },
    emblems: { storm: vec(left.c, Y(196)), under: vec(far.c, Y(196)) },
    posts: [],
  };
}
