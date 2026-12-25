import { clamp } from '@/core/math';
import type { TableDef } from '@/core/types';
import { TALL_LIMITS, tallTable } from './tall';
import { WIDE_LIMITS, wideTable } from './wide';

export interface ViewFit {
  /** Device pixels per table pixel. */
  scale: number;
  viewW: number;
  viewH: number;
  offsetX: number;
  offsetY: number;
  table: TableDef;
}

/** Keeps a table in play while the window changes size around it. */
export function fitAround(table: TableDef, screenW: number, screenH: number): ViewFit {
  const scale = Math.max(0.25, Math.min(screenW / table.w, screenH / table.h));
  const viewW = Math.ceil(screenW / scale);
  const viewH = Math.ceil(screenH / scale);
  return { scale, viewW, viewH, offsetX: Math.max(0, (viewW - table.w) >> 1), offsetY: Math.max(0, (viewH - table.h) >> 1), table };
}

/** Picks the layout, the pixel scale and the table size that fill a screen best. */
export function fitTable(screenW: number, screenH: number): ViewFit {
  const isTall = screenH > screenW * 1.05;
  const limits = isTall ? TALL_LIMITS : WIDE_LIMITS;
  const exact = Math.min(screenW / limits.minW, screenH / limits.minH);
  const whole = Math.floor(exact);
  const canSnap = whole >= 2 && screenW / whole <= limits.maxW * 1.02 && screenH / whole <= limits.maxH * 1.02;
  const scale = canSnap ? whole : Math.max(exact, 0.25);
  const viewW = Math.ceil(screenW / scale);
  const viewH = Math.ceil(screenH / scale);
  const w = Math.round(clamp(viewW, limits.minW, limits.maxW));
  const h = Math.round(clamp(viewH, limits.minH, limits.maxH));
  const table = isTall ? tallTable(w, h) : wideTable(w, h);
  return { scale, viewW, viewH, offsetX: Math.max(0, (viewW - w) >> 1), offsetY: Math.max(0, (viewH - h) >> 1), table };
}
