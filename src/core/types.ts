export interface Vec {
  x: number;
  y: number;
}

export type Side = 'left' | 'right';
export type RealmId = 'storm' | 'sun' | 'under';

/** A line collider with thickness. `kick` pushes the ball away along the contact normal. */
export interface Segment {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  r: number;
  e: number;
  kick: number;
  id: string;
  /** One-way gate: only solid for balls coming down from above. */
  oneWay: boolean;
  active: boolean;
}

export interface Bumper {
  id: string;
  realm: RealmId;
  x: number;
  y: number;
  r: number;
}

export interface Sling {
  id: string;
  points: [Vec, Vec, Vec];
  /** Index pair of the edge that kicks. */
  kickA: Vec;
  kickB: Vec;
}

export interface TargetDef {
  id: string;
  bank: 'sun' | 'soul';
  a: Vec;
  b: Vec;
}

export interface Disc {
  x: number;
  y: number;
  r: number;
}

export interface Saucer extends Disc {
  exit: Vec;
}

/** An elevated wire path. The ball rides it as a bead under gravity. */
export interface Rail {
  id: string;
  kind: 'ramp' | 'kickback';
  points: Vec[];
  /** Cumulative length at each point. */
  lengths: number[];
  total: number;
  mouthHalf: number;
}

export interface SensorLine {
  id: string;
  kind: 'spinner' | 'lane' | 'launch';
  a: Vec;
  b: Vec;
}

export interface FlipperDef {
  id: string;
  side: Side;
  x: number;
  y: number;
  len: number;
  upper: boolean;
}

export interface Solid {
  points: Vec[];
  style: 'stone' | 'temple';
}

export interface Wall {
  points: Vec[];
  style: 'arch' | 'guide' | 'edge';
  r: number;
}

export interface KickbackDef {
  id: string;
  side: Side;
  x: number;
  y: number;
  halfWidth: number;
  railId: string;
}

export interface TableDef {
  kind: 'wide' | 'tall';
  w: number;
  h: number;
  gravity: number;
  left: number;
  right: number;
  cx: number;
  archCy: number;
  archA: number;
  archB: number;
  segments: Segment[];
  walls: Wall[];
  solids: Solid[];
  bumpers: Bumper[];
  slings: Sling[];
  targets: TargetDef[];
  shrineSun: Disc;
  saucer: Saucer;
  rails: Rail[];
  sensors: SensorLine[];
  flippers: FlipperDef[];
  kickbacks: KickbackDef[];
  plunger: Vec;
  dmd: { x: number; y: number; w: number; h: number; solid: boolean };
  emblems: Record<'storm' | 'under', Vec>;
  posts: Disc[];
}

export interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  /** Rolling orientation as a row-major 3x3 matrix, used for shading only. */
  spin: number[];
  /** Distance rolled since the last frame. */
  rollX: number;
  rollY: number;
  rail: { rail: Rail; s: number; v: number } | null;
  heldFor: number;
  stillFor: number;
}

export type SimEvent =
  | { type: 'bumper'; id: string; realm: RealmId; x: number; y: number }
  | { type: 'sling'; id: string; x: number; y: number }
  | { type: 'target'; id: string; bank: 'sun' | 'soul'; x: number; y: number }
  | { type: 'shrine'; speed: number; x: number; y: number }
  | { type: 'saucer'; x: number; y: number }
  | { type: 'eject'; x: number; y: number }
  | { type: 'spin'; id: string; x: number; y: number }
  | { type: 'orbit'; id: string; up: boolean; speed: number; x: number; y: number }
  | { type: 'lane'; id: string; x: number; y: number }
  | { type: 'launch'; x: number; y: number }
  | { type: 'rampEnter'; id: string; x: number; y: number }
  | { type: 'rampDone'; id: string; x: number; y: number }
  | { type: 'kickback'; id: string; x: number; y: number }
  | { type: 'wall'; speed: number; x: number; y: number }
  | { type: 'flipperHit'; id: string; speed: number; x: number; y: number }
  | { type: 'drain'; x: number; y: number }
  | { type: 'flip'; side: Side };
