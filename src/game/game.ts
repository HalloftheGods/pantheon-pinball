import { GameAudio, type Volumes } from '@/audio/audio';
import type { Side, SimEvent } from '@/core/types';
import { STEP, World } from '@/core/world';
import { Fx } from '@/render/fx';
import { Renderer } from '@/render/renderer';
import { fitAround, fitTable, type ViewFit } from '@/table';
import { Bot } from './bot';
import { Rules } from './rules';
import type { GameState } from './state';
import type { Phase } from './types';

const SLOW_RATE = 0.32;
const MAX_FRAME = 0.05;
const PULL_TIME = 0.95;
const BOT_EVERY = 8;

export interface GameHooks {
  onPhase: (phase: Phase, state: GameState) => void;
}

/** Runs the table: input in, physics and rules in the middle, picture and sound out. */
export class Game {
  readonly fx = new Fx();
  readonly audio = new GameAudio();
  rules: Rules;
  world: World;
  isPaused = false;
  private readonly renderer: Renderer;
  private bot: Bot;
  private fit: ViewFit;
  private screen = { w: 1, h: 1 };
  private pull = 0;
  private isPulling = false;
  private carry = 0;
  private ticks = 0;
  private time = 0;
  private lastFrame = 0;
  private lastPhase: Phase = 'attract';
  private request = 0;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly hooks: GameHooks,
  ) {
    this.renderer = new Renderer(canvas);
    this.screen = this.measure();
    this.fit = fitTable(this.screen.w, this.screen.h);
    this.world = new World(this.fit.table);
    this.rules = new Rules(this.world);
    this.bot = new Bot(this.world);
    this.showTable();
    this.rules.start('attract');
    this.request = requestAnimationFrame(this.frame);
  }

  get state(): GameState {
    return this.rules.state;
  }

  destroy(): void {
    cancelAnimationFrame(this.request);
    this.audio.setPaused(true);
  }

  private measure(): { w: number; h: number } {
    const ratio = window.devicePixelRatio || 1;
    return { w: Math.max(1, Math.round(window.innerWidth * ratio)), h: Math.max(1, Math.round(window.innerHeight * ratio)) };
  }

  private showTable(): void {
    this.renderer.sizeCanvas(this.screen.w, this.screen.h);
    this.renderer.setTable(this.fit, this.world);
  }

  /** A turned phone gets the other table at once. Smaller changes wait until no ball is in play. */
  resize(): void {
    this.screen = this.measure();
    const wanted = fitTable(this.screen.w, this.screen.h);
    const isSameKind = wanted.table.kind === this.fit.table.kind;
    if (this.state.phase === 'live' && isSameKind) {
      this.fit = fitAround(this.fit.table, this.screen.w, this.screen.h);
      this.showTable();
      return;
    }
    this.adopt(wanted);
  }

  private adopt(fit: ViewFit): void {
    const isSameTable = fit.table.kind === this.fit.table.kind && fit.table.w === this.fit.table.w && fit.table.h === this.fit.table.h;
    this.fit = isSameTable ? { ...fit, table: this.fit.table } : fit;
    if (!isSameTable) {
      this.world = new World(fit.table);
      this.bot = new Bot(this.world);
      this.rules.adoptWorld(this.world);
    }
    this.showTable();
  }

  start(): void {
    this.audio.unlock();
    this.releaseAll();
    this.adopt(fitTable(this.screen.w, this.screen.h));
    this.rules.start('ready');
    this.setPaused(false);
  }

  toAttract(): void {
    this.releaseAll();
    this.rules.start('attract');
    this.setPaused(false);
  }

  setPaused(isPaused: boolean): void {
    this.isPaused = isPaused;
    this.audio.setPaused(isPaused);
    if (isPaused) this.releaseAll();
  }

  setVolumes(volumes: Volumes): void {
    this.audio.setVolumes(volumes);
  }

  // --- controls -------------------------------------------------------------

  private get isPlayable(): boolean {
    return !this.isPaused && (this.state.phase === 'ready' || this.state.phase === 'live');
  }

  press(side: Side, down: boolean): void {
    if (this.isPlayable || !down) this.world.press(side, down);
  }

  plunge(down: boolean): void {
    if (down) {
      this.isPulling = this.isPlayable;
      return;
    }
    if (this.isPulling && this.isPlayable) this.world.launch(this.pull);
    this.isPulling = false;
    this.pull = 0;
  }

  nudge(dx: number): void {
    if (this.isPlayable) this.rules.nudge(dx);
  }

  private releaseAll(): void {
    this.world.press('left', false);
    this.world.press('right', false);
    this.isPulling = false;
    this.pull = 0;
  }

  // --- loop -----------------------------------------------------------------

  private readonly frame = (now: number): void => {
    this.request = requestAnimationFrame(this.frame);
    const dt = Math.min(MAX_FRAME, Math.max(0, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    if (!this.isPaused) this.advance(dt);
    this.renderer.draw({ world: this.world, state: this.state, fx: this.fx, time: this.time, pull: this.pull });
  };

  /** Moves the game forward. Public so tests can drive it without a clock. */
  advance(dt: number): void {
    this.time += dt;
    const rate = this.fx.slow > 0 ? SLOW_RATE : 1;
    const gameDt = dt * rate;
    if (this.isPulling) this.pull = Math.min(1, this.pull + dt / PULL_TIME);
    this.carry += gameDt;
    while (this.carry >= STEP) {
      this.carry -= STEP;
      if (this.state.phase === 'attract' && ++this.ticks % BOT_EVERY === 0) this.bot.update(STEP * BOT_EVERY);
      this.world.step();
      if (this.world.events.length > 0) this.dispatch();
    }
    this.world.settleRolling();
    this.rules.update(gameDt);
    this.playCues();
    this.fx.update(dt, this.world);
    if (this.state.phase !== 'attract') this.audio.update(this.state);
    this.reportPhase();
  }

  private dispatch(): void {
    const events = this.world.events.splice(0);
    events.forEach((event) => {
      this.markHit(event);
      this.rules.handle(event);
    });
  }

  private markHit(event: SimEvent): void {
    if (event.type === 'bumper' || event.type === 'sling') this.fx.markHit(event.id);
    if (event.type === 'shrine') this.fx.markHit('shrine');
  }

  private playCues(): void {
    const cues = this.rules.cues.splice(0);
    const isDemo = this.state.phase === 'attract';
    cues.forEach((cue) => {
      if (isDemo && ['callout', 'slow', 'sound', 'shake'].includes(cue.type)) return;
      this.fx.play(cue);
      this.audio.play(cue, this.world.table.w);
    });
  }

  private reportPhase(): void {
    const { phase } = this.state;
    if (phase === this.lastPhase) return;
    this.lastPhase = phase;
    this.hooks.onPhase(phase, this.state);
    // A window resized mid-ball kept its old table. Between balls is the time to change it.
    const wanted = fitTable(this.screen.w, this.screen.h);
    const isStale = wanted.table.w !== this.fit.table.w || wanted.table.h !== this.fit.table.h;
    if (phase === 'ready' && isStale) this.adopt(wanted);
  }
}
