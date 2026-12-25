import { clamp } from '@/core/math';
import type { RealmId, SimEvent } from '@/core/types';
import type { World } from '@/core/world';
import { flareValue, MODE_REALM, MODES, REALM_MODE, SHRINE_HINT, startMode } from './modes';
import { BALLS_PER_GAME, freshRealms, freshState, MAX_MULT, type GameState } from './state';
import type { Cue, ModeId, SoundName, Tone } from './types';

const COMBO_WINDOW = 5.5;
const SAVE_TIME = 14;
const EXTRA_BALL_SCORE = 1_000_000;
const TILT_LIMIT = 3;
const LANE_INDEX: Record<string, number> = { g: 0, o: 1, d: 2 };

type Handler<T extends SimEvent['type']> = (event: Extract<SimEvent, { type: T }>) => void;

/** Turns what the ball touched into points, modes and cues. */
export class Rules {
  state: GameState = freshState('attract');
  cues: Cue[] = [];
  private bankTimers: Record<'sun' | 'soul', number> = { sun: 0, soul: 0 };
  private lastOrbit = { id: '', age: 99 };
  private autoLaunch = 0;

  constructor(
    public world: World,
    private readonly rng: () => number = Math.random,
  ) {}

  start(phase: 'attract' | 'ready'): void {
    this.state = freshState(phase);
    this.serveBall();
  }

  /** Swaps in a new table after the screen changed shape. Balls in play come back through the lane. */
  adoptWorld(world: World): void {
    const inPlay = Math.max(1, this.world.balls.length);
    this.world = world;
    const needsBalls = this.state.phase === 'live' || this.state.phase === 'ready' || this.state.phase === 'attract';
    if (!needsBalls) return;
    this.world.tilted = this.state.tilted;
    this.lightKickbacks();
    this.world.addBall();
    if (this.state.phase === 'live') {
      this.state.serves += inPlay - 1;
      this.state.save = Math.max(this.state.save, 8);
      this.autoLaunch = 0.6;
    }
  }

  private serveBall(): void {
    const s = this.state;
    this.world.balls = [];
    this.world.tilted = false;
    this.world.raiseBank('sun');
    this.world.raiseBank('soul');
    this.lightKickbacks();
    this.world.addBall();
    s.phase = s.phase === 'attract' ? 'attract' : 'ready';
    s.mult = 1;
    s.lanes = [false, false, false];
    s.skillLane = Math.floor(this.rng() * 3);
    s.skillTimer = 0;
    s.combo = 0;
    s.comboTimer = 0;
    s.bonus = 0;
    s.serves = 0;
    s.save = 0;
    s.tilted = false;
    s.tiltMeter = 0;
    s.tally = null;
    this.autoLaunch = 0;
  }

  private lightKickbacks(): void {
    this.world.table.kickbacks.forEach((k) => this.world.litKickbacks.add(k.id));
  }

  // --- cues -----------------------------------------------------------------

  private sound(name: SoundName, x: number, level = 0): void {
    this.cues.push({ type: 'sound', name, level, x });
  }

  private callout(text: string, sub: string, tone: Tone, big = false): void {
    this.cues.push({ type: 'callout', text, sub, tone, big });
  }

  private burst(x: number, y: number, tone: Tone, power: number): void {
    this.cues.push({ type: 'burst', x, y, tone, power });
  }

  private celebrate(tone: Tone, slow: number): void {
    this.cues.push({ type: 'flash', tone, power: 1 }, { type: 'shake', power: 5 }, { type: 'slow', seconds: slow });
  }

  private award(points: number, x: number, y: number, tone: Tone, isShown = true): void {
    const s = this.state;
    if (s.tilted) return;
    const amount = Math.round(points * s.mult);
    s.score += amount;
    if (isShown) this.cues.push({ type: 'points', amount, x, y, tone });
    if (s.score < EXTRA_BALL_SCORE || s.earned.score) return;
    s.earned.score = true;
    this.giveExtraBall();
  }

  private giveExtraBall(): void {
    if (this.state.phase === 'attract') return;
    this.state.extraBalls++;
    this.callout('EXTRA BALL', '', 'gold', true);
    this.sound('extra', this.world.table.cx);
  }

  // --- events ---------------------------------------------------------------

  private readonly handlers: { [T in SimEvent['type']]: Handler<T> } = {
    flip: ({ side }) => {
      this.rotateLanes(side === 'left' ? -1 : 1);
      this.sound('flip', side === 'left' ? 0 : this.world.table.w);
    },
    flipperHit: ({ x, speed }) => this.sound('flipHit', x, clamp(speed / 900, 0.2, 1)),
    wall: ({ x, speed }) => this.sound('wall', x, clamp(speed / 900, 0, 1)),
    bumper: ({ x, y, realm }) => this.onBumper(x, y, realm),
    sling: ({ x, y }) => {
      this.award(110, x, y, 'gold', false);
      this.burst(x, y, 'gold', 0.5);
      this.sound('sling', x);
    },
    target: ({ x, y, bank }) => this.onTarget(x, y, bank),
    shrine: ({ x, y, speed }) => this.onShrine(x, y, speed),
    saucer: ({ x, y }) => this.onSaucer(x, y),
    eject: ({ x, y }) => {
      this.burst(x, y, 'under', 0.8);
      this.sound('eject', x);
    },
    spin: ({ x, y }) => this.onSpin(x, y),
    orbit: (event) => this.onOrbit(event),
    lane: ({ id, x, y }) => this.onLane(LANE_INDEX[id] ?? 0, x, y),
    launch: ({ x }) => this.onLaunch(x),
    rampEnter: ({ x }) => this.sound('ramp', x),
    rampDone: ({ x, y }) => this.onRamp(x, y),
    kickback: ({ x, y }) => {
      this.callout('HERMES SAVES', '', 'gold');
      this.burst(x, y, 'gold', 1.5);
      this.sound('kickback', x);
    },
    drain: ({ x, y }) => this.onDrain(x, y),
  };

  handle(event: SimEvent): void {
    (this.handlers[event.type] as Handler<typeof event.type>)(event as never);
  }

  private onBumper(x: number, y: number, realm: RealmId): void {
    this.award(500, x, y, realm, false);
    this.burst(x, y, realm, 1);
    this.sound('bumper', x, this.state.realms[realm].charge);
    this.charge(realm, 0.055);
    if (this.state.mode?.id === 'thunder') this.strike(x, y, 1);
  }

  private strike(x: number, y: number, hits: number): void {
    const mode = this.state.mode!;
    this.award(mode.value * hits, x, y, 'storm');
    mode.value += 250 * hits;
    this.cues.push({ type: 'bolt', x, y }, { type: 'shake', power: 2 * hits });
    this.sound('thunder', x, hits);
    this.advanceMode(hits);
  }

  private onSpin(x: number, y: number): void {
    this.award(250, x, y, 'storm', false);
    this.sound('spin', x);
    this.charge('storm', 0.01);
    if (this.state.mode?.id === 'thunder') this.advanceMode(0.25);
  }

  private onTarget(x: number, y: number, bank: 'sun' | 'soul'): void {
    const realm: RealmId = bank === 'sun' ? 'sun' : 'under';
    this.award(1000, x, y, realm);
    this.burst(x, y, realm, 1);
    this.sound('target', x);
    this.charge(realm, bank === 'sun' ? 0.11 : 0.17);
    if (bank === 'soul' && this.state.mode?.id === 'harrow') this.collect(x, y);
    const isDown = this.world.table.targets.filter((t) => t.bank === bank).every((t) => !this.world.isTargetUp(t.id));
    if (!isDown) return;
    this.bankTimers[bank] = 1.2;
    this.award(7500, x, y - 10, realm);
    this.sound('bank', x);
    if (bank === 'sun') return;
    this.lightKickbacks();
    this.callout('KICKBACKS LIT', '', 'under');
  }

  private onShrine(x: number, y: number, speed: number): void {
    const { sun } = this.state.realms;
    this.award(750, x, y, 'sun', false);
    this.burst(x, y, 'sun', clamp(speed / 500, 0.4, 1.4));
    this.sound('shrine', x);
    if (speed < 140) return;
    if (this.beginIfReady('sun') || sun.awake) return this.major(2500, x, y, 'sun');
    this.charge('sun', 0.05);
  }

  private onSaucer(x: number, y: number): void {
    this.sound('saucer', x);
    this.charge('under', 0.4);
    if (this.beginIfReady('under')) return;
    if (this.state.mode?.id === 'harrow') this.collect(x, y);
    this.major(5000, x, y, 'under');
  }

  private onRamp(x: number, y: number): void {
    this.sound('rampDone', x, Math.min(8, this.state.combo));
    this.state.bonus += 1000;
    this.charge('sun', 0.2);
    this.major(5000, x, y, 'sun');
  }

  private onOrbit({ id, up, x, y, speed }: Extract<SimEvent, { type: 'orbit' }>): void {
    const isLoop = !up && this.lastOrbit.id !== id && this.lastOrbit.id !== '' && this.lastOrbit.age < 2.5;
    if (up) this.lastOrbit = { id, age: 0 };
    if (isLoop) {
      this.lastOrbit = { id: '', age: 99 };
      this.callout('FULL LOOP', '', 'storm');
      this.award(20_000, x, y, 'storm');
      this.sound('orbit', x, 2);
      return;
    }
    if (!up || speed < 200) return;
    this.sound('orbit', x, 1);
    this.state.bonus += 1000;
    this.charge('storm', 0.08);
    this.beginIfReady('storm');
    this.major(6000, x, y, 'storm');
  }

  /** Any of the big shots: builds the combo and pays whatever the current mode wants. */
  private major(points: number, x: number, y: number, tone: Tone): void {
    const s = this.state;
    if (s.tilted) return;
    s.combo = s.comboTimer > 0 ? s.combo + 1 : 1;
    s.comboTimer = COMBO_WINDOW;
    s.bestCombo = Math.max(s.bestCombo, s.combo);
    this.award(points * Math.min(s.combo, 10), x, y, tone);
    if (s.combo >= 3) this.callout(`COMBO x${s.combo}`, '', tone);
    if (s.mode?.id === 'flare') this.collect(x, y);
    if (s.mode?.id === 'ascension') return this.jackpot(x, y);
    const isAllAwake = Object.values(s.realms).every((r) => r.awake);
    if (isAllAwake && !s.mode) this.begin('ascension');
  }

  private collect(x: number, y: number): void {
    const mode = this.state.mode!;
    const tone = MODE_REALM[mode.id];
    this.award(mode.value, x, y - 8, tone);
    this.burst(x, y, tone, 2);
    this.sound('jackpot', x, mode.hits);
    if (mode.id === 'flare') mode.value = MODES.flare.value;
    this.advanceMode(1);
  }

  private jackpot(x: number, y: number): void {
    const mode = this.state.mode!;
    mode.hits++;
    const isSuper = mode.hits % mode.goal === 0;
    const value = (isSuper ? MODES.ascension.complete : mode.value) * this.state.level;
    this.award(value, x, y, 'gold');
    this.burst(x, y, 'gold', isSuper ? 4 : 2.5);
    this.callout(isSuper ? 'SUPER JACKPOT' : 'JACKPOT', (value * this.state.mult).toLocaleString('en-US'), 'gold', true);
    this.sound(isSuper ? 'super' : 'jackpot', x, mode.hits);
    this.celebrate('gold', isSuper ? 0.9 : 0.35);
  }

  // --- lanes ----------------------------------------------------------------

  private rotateLanes(by: number): void {
    const { lanes } = this.state;
    this.state.lanes = lanes.map((_, i) => lanes[(i - by + 3) % 3]!);
  }

  private onLane(index: number, x: number, y: number): void {
    const s = this.state;
    const isSkill = s.skillTimer > 0 && index === s.skillLane;
    if (isSkill) {
      this.callout('SKILL SHOT', '', 'gold');
      this.award(25_000, x, y, 'gold');
      this.burst(x, y, 'gold', 2);
      this.sound('jackpot', x, 1);
    }
    s.skillTimer = 0;
    this.award(500, x, y, 'gold', false);
    this.sound('lane', x);
    s.lanes[index] = true;
    if (!s.lanes.every(Boolean)) return;
    s.lanes = [false, false, false];
    s.mult = Math.min(MAX_MULT, s.mult + 1);
    this.callout(`${s.mult}x MULTIPLIER`, '', 'gold');
    this.award(5000, x, y, 'gold');
    this.sound('bank', x);
  }

  // --- realms and modes -----------------------------------------------------

  private charge(realm: RealmId, amount: number): void {
    const r = this.state.realms[realm];
    if (r.awake || r.ready || this.state.tilted || this.state.mode?.id === REALM_MODE[realm]) return;
    r.charge = Math.min(1, r.charge + amount);
    if (r.charge < 1) return;
    r.ready = true;
    this.callout(`${MODES[REALM_MODE[realm]].god} STIRS`, SHRINE_HINT[realm], realm);
    this.sound('ready', this.world.table.cx);
  }

  private beginIfReady(realm: RealmId): boolean {
    const isBlocked = !this.state.realms[realm].ready || this.state.mode !== null || this.state.tilted;
    if (isBlocked) return false;
    this.begin(REALM_MODE[realm]);
    return true;
  }

  private begin(id: ModeId): void {
    const s = this.state;
    const spec = MODES[id];
    s.mode = startMode(id);
    this.callout(spec.title, spec.hint, MODE_REALM[id], true);
    this.sound('mode', this.world.table.cx);
    this.celebrate(MODE_REALM[id], 0.7);
    if (id === 'harrow') this.addBalls(1, 12);
    if (id !== 'ascension') return;
    this.addBalls(3, 20);
    if (s.earned.ascension) return;
    s.earned.ascension = true;
    this.giveExtraBall();
  }

  private addBalls(count: number, save: number): void {
    this.state.serves += count;
    this.state.save = Math.max(this.state.save, save);
    this.autoLaunch = Math.max(this.autoLaunch, 0.8);
  }

  private advanceMode(hits: number): void {
    const { mode } = this.state;
    if (!mode) return;
    mode.hits = Math.min(mode.goal, mode.hits + hits);
    if (mode.hits < mode.goal - 0.001) return;
    const realm = MODE_REALM[mode.id] as RealmId;
    const spec = MODES[mode.id];
    this.state.mode = null;
    this.state.realms[realm] = { charge: 1, ready: false, awake: true };
    this.state.bonus += 10_000;
    this.award(spec.complete * this.state.level, this.world.table.cx, this.world.table.h * 0.45, realm);
    this.callout(`${spec.god} AWAKENS`, (spec.complete * this.state.level * this.state.mult).toLocaleString('en-US'), realm, true);
    this.sound('awake', this.world.table.cx);
    this.celebrate(realm, 0.9);
    const isAllAwake = Object.values(this.state.realms).every((r) => r.awake);
    if (isAllAwake) this.callout('ASCENSION IS LIT', 'ANY RAMP OR ORBIT', 'gold', true);
  }

  private failMode(): void {
    const mode = this.state.mode!;
    const realm = MODE_REALM[mode.id] as RealmId;
    this.state.mode = null;
    this.state.realms[realm] = { charge: 0.6, ready: false, awake: false };
    this.callout(`${MODES[mode.id].god} SLEEPS`, 'CHARGE AGAIN', realm);
  }

  private endAscension(): void {
    const s = this.state;
    s.mode = null;
    s.realms = freshRealms();
    s.level++;
    this.callout(`AGE ${s.level} BEGINS`, 'ALL AWARDS RAISED', 'gold', true);
  }

  // --- balls ----------------------------------------------------------------

  private onLaunch(x: number): void {
    const s = this.state;
    this.sound('launch', x);
    if (s.phase === 'ready') {
      s.phase = 'live';
      s.save = SAVE_TIME;
      s.skillTimer = 4;
    }
    if (s.phase === 'attract') s.save = Math.max(s.save, 5);
  }

  private onDrain(x: number, y: number): void {
    const s = this.state;
    this.burst(x, y - 6, 'under', 1.5);
    this.sound('drain', x);
    const isSaved = s.save > 0 && !s.tilted;
    if (isSaved) {
      s.serves++;
      this.autoLaunch = Math.max(this.autoLaunch, 0.5);
      if (this.world.balls.length > 0) return;
      this.callout('BALL SAVED', '', 'sun');
      this.sound('save', x);
      return;
    }
    const left = this.world.balls.length + s.serves;
    if (left <= 1 && s.mode?.id === 'ascension') this.endAscension();
    if (left > 0) return;
    this.endBall();
  }

  private endBall(): void {
    const s = this.state;
    if (s.phase === 'attract') {
      this.start('attract');
      return;
    }
    if (s.mode) this.failMode();
    const bonus = s.tilted ? 0 : s.bonus + 2500;
    s.phase = 'tally';
    s.tally = { bonus, mult: s.mult, timer: 2.6 };
    this.sound('tally', this.world.table.cx);
  }

  private finishTally(): void {
    const s = this.state;
    s.score += s.tally!.bonus * s.tally!.mult;
    s.tally = null;
    if (s.extraBalls > 0) {
      s.extraBalls--;
      this.callout('SHOOT AGAIN', '', 'gold', true);
      return this.serveBall();
    }
    if (s.ball < BALLS_PER_GAME) {
      s.ball++;
      return this.serveBall();
    }
    s.phase = 'over';
    this.sound('over', this.world.table.cx);
  }

  /** Shoves the table. Returns false when the game was already tilted. */
  nudge(dx: number): boolean {
    const s = this.state;
    if (s.phase !== 'live' || s.tilted) return false;
    this.world.nudge(dx * 95, -70);
    s.tiltMeter += 1;
    this.cues.push({ type: 'shake', power: 4 });
    this.sound('nudge', this.world.table.cx);
    if (s.tiltMeter >= TILT_LIMIT) {
      s.tilted = true;
      s.serves = 0;
      this.world.tilt();
      this.callout('TILT', 'THE GODS ARE DISPLEASED', 'under', true);
      this.sound('tilt', this.world.table.cx);
      return true;
    }
    if (s.tiltMeter >= TILT_LIMIT - 1) this.callout('CAREFUL', '', 'under');
    return true;
  }

  // --- clock ----------------------------------------------------------------

  update(dt: number): void {
    const s = this.state;
    this.lastOrbit.age += dt;
    s.tiltMeter = Math.max(0, s.tiltMeter - dt * 0.45);
    if (s.tally) {
      s.tally.timer -= dt;
      if (s.tally.timer <= 0) this.finishTally();
      return;
    }
    if (s.phase === 'over') return;
    this.updateServes(dt);
    this.updateBanks(dt);
    if (s.phase === 'ready') return;
    s.skillTimer = Math.max(0, s.skillTimer - dt);
    s.save = Math.max(0, s.save - dt);
    s.comboTimer = Math.max(0, s.comboTimer - dt);
    if (s.comboTimer === 0) s.combo = 0;
    this.updateMode(dt);
  }

  private updateMode(dt: number): void {
    const { mode } = this.state;
    if (!mode || mode.id === 'ascension') return;
    if (mode.id === 'flare') mode.value = flareValue(mode.value, dt);
    const isPaused = this.world.balls.every((b) => b.heldFor > 0 || this.world.isInLane(b));
    if (isPaused) return;
    mode.timeLeft -= dt;
    if (mode.timeLeft <= 0) this.failMode();
  }

  private updateServes(dt: number): void {
    const s = this.state;
    this.autoLaunch -= dt;
    if (this.autoLaunch > 0) return;
    const laneBall = this.world.laneBall;
    if (laneBall) {
      if (s.phase === 'ready') return;
      this.world.launch(0.25 + this.rng() * 0.6);
      this.autoLaunch = 0.5;
      return;
    }
    const isLaneBusy = this.world.balls.some((b) => this.world.isInLane(b));
    if (s.serves === 0 || isLaneBusy) return;
    s.serves--;
    this.world.addBall();
    this.autoLaunch = 0.35;
  }

  private updateBanks(dt: number): void {
    (['sun', 'soul'] as const).forEach((bank) => {
      if (this.bankTimers[bank] <= 0) return;
      this.bankTimers[bank] -= dt;
      if (this.bankTimers[bank] > 0) return;
      if (!this.world.raiseBank(bank)) this.bankTimers[bank] = 0.3;
    });
  }
}
