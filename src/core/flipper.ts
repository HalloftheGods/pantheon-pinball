import type { FlipperDef } from './types';

const REST = (27 * Math.PI) / 180;
const ACTIVE = (-31 * Math.PI) / 180;
const UP_SPEED = 18.5;
const DOWN_SPEED = 13;
export const FLIPPER_R0 = 5;
export const FLIPPER_R1 = 3;

/** A flipper swinging between two stops. `omega` is the live angular velocity in screen space. */
export class Flipper {
  angle: number;
  omega = 0;
  pressed = false;
  private readonly rest: number;
  private readonly active: number;

  constructor(readonly def: FlipperDef) {
    const isLeft = def.side === 'left';
    this.rest = isLeft ? REST : Math.PI - REST;
    this.active = isLeft ? ACTIVE : Math.PI - ACTIVE;
    this.angle = this.rest;
  }

  get tipX(): number {
    return this.def.x + Math.cos(this.angle) * this.def.len;
  }

  get tipY(): number {
    return this.def.y + Math.sin(this.angle) * this.def.len;
  }

  /** 0 at rest, 1 fully raised. */
  get raised(): number {
    return (this.angle - this.rest) / (this.active - this.rest);
  }

  step(dt: number): void {
    const goal = this.pressed ? this.active : this.rest;
    const gap = goal - this.angle;
    const speed = this.pressed ? UP_SPEED : DOWN_SPEED;
    const isArriving = Math.abs(gap) <= speed * dt;
    if (isArriving) {
      this.angle = goal;
      this.omega = 0;
      return;
    }
    this.omega = Math.sign(gap) * speed;
    this.angle += this.omega * dt;
  }
}
