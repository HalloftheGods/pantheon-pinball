import type { World } from '@/core/world';
import type { ViewFit } from '@/table';
import { DynamicPainter, type Frame } from './dynamic';
import { Pipeline } from './gl';
import { TablePainter } from './paintTable';
import { Glow, Surface } from './surface';

/** Joins the painters to the GPU. Rebuilt surfaces follow every change of screen shape. */
export class Renderer {
  private readonly pipeline: Pipeline;
  private painter: DynamicPainter | null = null;
  private dyn: Surface | null = null;
  private glow: Glow | null = null;
  private fit: ViewFit | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.pipeline = new Pipeline(canvas);
  }

  setTable(fit: ViewFit, world: World): void {
    this.fit = fit;
    this.dyn = new Surface(fit.viewW, fit.viewH);
    this.glow = new Glow(fit.viewW, fit.viewH);
    this.pipeline.resize(fit.viewW, fit.viewH);
    this.pipeline.setStatic(new TablePainter(fit.table, fit.viewW, fit.viewH, fit.offsetX, fit.offsetY).paint());
    this.painter = new DynamicPainter(this.dyn, this.glow, world, fit.offsetX, fit.offsetY);
  }

  sizeCanvas(w: number, h: number): void {
    this.canvas.width = w;
    this.canvas.height = h;
  }

  draw(frame: Frame): void {
    const { fit, painter, dyn, glow } = this;
    if (!fit || !painter || !dyn || !glow) return;
    painter.draw(frame);
    const lead = frame.world.balls[0];
    const focus = lead ? { x: lead.x + fit.offsetX, y: lead.y + fit.offsetY } : { x: fit.viewW / 2, y: fit.viewH / 2 };
    this.pipeline.render(dyn, glow, painter.lights, fit.scale, frame.fx.camera(focus, fit.viewW, fit.viewH), 0.55);
  }
}
