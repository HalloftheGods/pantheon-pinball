import { ellipseArc, mirrorX, spline, vec } from '@/core/math';
import { makeRail } from '@/core/rail';
import type { TableDef, Vec } from '@/core/types';
import { LANE_W, LEFT, TableBuilder } from './builder';
import { bankTargets, rampPosts, splitLine, topLanes } from './shared';

const BASE_H = 640;
const MOUTH = 14;
export const TALL_LIMITS = { minW: 320, maxW: 360, minH: 540, maxH: 740 };

/** The upright table for phones: one flipper pair, realms stacked. */
export function tallTable(w: number, h: number): TableDef {
  const b = new TableBuilder();
  const right = w - LANE_W;
  const cx = (LEFT + right) / 2;
  const sy = (h - 130) / (BASE_H - 130);
  const Y = (y: number): number => y * sy;
  const M = (x: number): number => LEFT + right - x;

  const archCy = 96;
  const archA = (w - 8) / 2;
  const archB = archCy - 4;
  const outerRight = w - 4;
  const bottom = b.bottom({ x0: LEFT, x1: right, h, outerLeft: true, outerRight: true, idPrefix: 'm' });
  const tipY = bottom.top - 25;

  b.wall(ellipseArc(w / 2, archCy, archA, archB, 180, 360, 56), 'arch', 0);
  b.wall([vec(LEFT, archCy), vec(LEFT, h + 24)], 'edge', 0);
  b.wall([vec(outerRight, archCy), vec(outerRight, h + 24)], 'edge', 0);
  const gateY = archCy - 4;
  b.wall([vec(right + 1, gateY), vec(right + 1, h + 24)], 'edge', 1);
  b.line(vec(right + 1, gateY), vec(outerRight - 1, gateY - 13), { oneWay: true, e: 0.2 });
  b.line(vec(right, h - 28), vec(outerRight, h - 28), { e: 0.1, id: 'plunger' });
  b.deflector(LEFT, 1, tipY);
  b.deflector(right, -1, tipY);

  const guideEnd = Y(226);
  const inner = ellipseArc(cx, archCy, cx - LEFT - 24, archB - 24, 180, 226, 16);
  const guide: Vec[] = [vec(LEFT + 24, guideEnd), ...inner];
  b.wall(guide, 'guide');
  b.wall(mirrorX(guide, cx), 'guide');
  b.flipper('upper-left', 'left', LEFT + 27, guideEnd + 7, true);
  b.flipper('upper-right', 'right', M(LEFT + 27), guideEnd + 7, true);

  const lanes = topLanes(b, cx, 34);
  const sunY = Y(246);
  const bankY = sunY + 38;
  const sunTargets = bankTargets(b, 'sun', [
    [vec(cx - 34, bankY + 9), vec(cx - 14, bankY + 1)],
    [vec(cx - 10, bankY - 1), vec(cx + 10, bankY)],
    [vec(cx + 14, bankY + 1), vec(cx + 34, bankY + 9)],
  ]);
  const soulTargets = bankTargets(b, 'soul', splitLine(vec(M(114), Y(176)), vec(M(50), Y(176) + 26), 4, 3));

  // On the line a late flip takes: low enough that the shot has not reached the wall yet.
  const mouthX = cx - 87;
  const mouthY = h - 185;
  const exitX = bottom.inlaneRight;
  const path = [
    vec(mouthX, mouthY),
    vec(mouthX - 6, Y(390)),
    vec(mouthX - 4, Y(310)),
    vec(mouthX + 12, Y(240)),
    vec(cx, Y(206)),
    vec(M(mouthX) + 6, Y(246)),
    vec(M(LEFT + 34), Y(320)),
    vec(M(LEFT + 40), Y(400)),
    vec(exitX - 2, bottom.top - 40),
    vec(exitX, bottom.top - 2),
  ];
  const crossing = (points: Vec[], id: string): void => {
    rampPosts(b, points[0]!.x, points[0]!.y, MOUTH);
    b.rails.push(makeRail(id, 'ramp', spline(points), MOUTH));
  };
  crossing(path, 'ramp-left');
  crossing(mirrorX(path, cx), 'ramp-right');

  return {
    kind: 'tall',
    w,
    h,
    gravity: 400,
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
      { id: 'b0', realm: 'storm', x: LEFT + 60, y: Y(118), r: 12 },
      { id: 'b1', realm: 'storm', x: LEFT + 112, y: Y(108), r: 12 },
      { id: 'b2', realm: 'storm', x: LEFT + 86, y: Y(160), r: 12 },
      { id: 'b3', realm: 'under', x: M(104), y: Y(118), r: 9 },
    ],
    shrineSun: { x: cx, y: sunY, r: 18 },
    saucer: { x: M(66), y: Y(144), r: 8, exit: vec(-60, 150) },
    sensors: [
      ...lanes,
      { id: 'spin-left', kind: 'spinner', a: vec(LEFT, archCy + 22), b: vec(LEFT + 24, archCy + 22) },
      { id: 'spin-right', kind: 'spinner', a: vec(right - 24, archCy + 22), b: vec(right, archCy + 22) },
      { id: 'launch', kind: 'launch', a: vec(right, gateY - 14), b: vec(w, gateY - 20) },
    ],
    plunger: vec((right + 2 + outerRight) / 2, h - 34),
    dmd: { x: cx - 54, y: Y(398), w: 108, h: 40, solid: false },
    emblems: { storm: vec(cx - 37, Y(398) + 76), under: vec(cx + 37, Y(398) + 76) },
    posts: [],
  };
}
