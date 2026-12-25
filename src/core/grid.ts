import type { Segment } from './types';

const CELL = 12;

/** Lists, for every cell, the segments a ball centred in that cell could touch. */
export class SegmentGrid {
  private readonly cols: number;
  private readonly rows: number;
  private readonly cells: Segment[][];
  private readonly empty: Segment[] = [];

  constructor(segments: Segment[], w: number, h: number, reach: number) {
    this.cols = Math.ceil(w / CELL) + 1;
    this.rows = Math.ceil(h / CELL) + 3;
    this.cells = Array.from({ length: this.cols * this.rows }, () => []);
    segments.forEach((segment) => this.insert(segment, reach));
  }

  private insert(s: Segment, reach: number): void {
    const pad = reach + s.r;
    const x0 = Math.max(0, Math.floor((Math.min(s.ax, s.bx) - pad) / CELL));
    const x1 = Math.min(this.cols - 1, Math.floor((Math.max(s.ax, s.bx) + pad) / CELL));
    const y0 = Math.max(0, Math.floor((Math.min(s.ay, s.by) - pad) / CELL));
    const y1 = Math.min(this.rows - 1, Math.floor((Math.max(s.ay, s.by) + pad) / CELL));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) this.cells[y * this.cols + x]!.push(s);
    }
  }

  near(x: number, y: number): Segment[] {
    const col = Math.floor(x / CELL);
    const row = Math.floor(y / CELL);
    const isOutside = col < 0 || row < 0 || col >= this.cols || row >= this.rows;
    return isOutside ? this.empty : this.cells[row * this.cols + col]!;
  }
}
