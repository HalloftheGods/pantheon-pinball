import type { Side } from '@/core/types';
import type { Phase } from '@/game/types';

export interface ControlTarget {
  press: (side: Side, down: boolean) => void;
  plunge: (down: boolean) => void;
  nudge: (dx: number) => void;
}

export interface ControlOptions {
  target: ControlTarget;
  canvas: HTMLElement;
  phase: () => Phase;
  onPause: () => void;
  onStart: () => void;
}

const LEFT_KEYS = new Set(['ArrowLeft', 'KeyZ', 'KeyA', 'ShiftLeft']);
const RIGHT_KEYS = new Set(['ArrowRight', 'Slash', 'KeyM', 'KeyD', 'ShiftRight']);
const PLUNGE_KEYS = new Set(['Space', 'ArrowDown', 'Enter']);
const NUDGES: Record<string, number> = { KeyQ: -1, KeyE: 1, ArrowUp: 0, KeyW: 0 };
const SWIPE = 46;

const isTyping = (target: EventTarget | null): boolean => target instanceof HTMLInputElement;
const isButton = (target: EventTarget | null): boolean => target instanceof HTMLButtonElement;

interface Touch {
  side: Side | 'plunge';
  startY: number;
  hasNudged: boolean;
}

/** Keyboard, touch and gamepad, all reduced to flip, plunge and nudge. Returns a cleanup function. */
export function bindControls({ target, canvas, phase, onPause, onStart }: ControlOptions): () => void {
  const touches = new Map<number, Touch>();
  const pad = { left: false, right: false, plunge: false, nudge: false, start: false };
  let frame = 0;

  const isIdle = (): boolean => phase() === 'attract' || phase() === 'over';

  const onKey = (event: KeyboardEvent, down: boolean): void => {
    if (isTyping(event.target)) return;
    const { code } = event;
    if (LEFT_KEYS.has(code) || RIGHT_KEYS.has(code)) {
      if (!event.repeat) target.press(LEFT_KEYS.has(code) ? 'left' : 'right', down);
      return;
    }
    if (PLUNGE_KEYS.has(code)) {
      if (isButton(event.target) && isIdle()) return;
      event.preventDefault();
      if (event.repeat) return;
      if (down && isIdle()) return onStart();
      return target.plunge(down);
    }
    if (!down || event.repeat) return;
    if (code in NUDGES) {
      event.preventDefault();
      target.nudge(NUDGES[code]!);
    }
    if (code === 'Escape' || code === 'KeyP') onPause();
  };

  const zoneAt = (x: number): Touch['side'] => {
    if (phase() === 'ready') return 'plunge';
    return x < window.innerWidth / 2 ? 'left' : 'right';
  };

  const onDown = (event: PointerEvent): void => {
    if (isIdle()) return;
    event.preventDefault();
    const side = zoneAt(event.clientX);
    touches.set(event.pointerId, { side, startY: event.clientY, hasNudged: false });
    if (side === 'plunge') target.plunge(true);
    else target.press(side, true);
  };

  const onMove = (event: PointerEvent): void => {
    const touch = touches.get(event.pointerId);
    if (!touch || touch.hasNudged || touch.side === 'plunge' || event.pointerType === 'mouse') return;
    if (touch.startY - event.clientY < SWIPE) return;
    touch.hasNudged = true;
    target.nudge(touch.side === 'left' ? 1 : -1);
  };

  const onUp = (event: PointerEvent): void => {
    const touch = touches.get(event.pointerId);
    if (!touch) return;
    touches.delete(event.pointerId);
    if (touch.side === 'plunge') return target.plunge(false);
    const isStillHeld = [...touches.values()].some((t) => t.side === touch.side);
    if (!isStillHeld) target.press(touch.side, false);
  };

  const edge = (key: keyof typeof pad, now: boolean, act: (down: boolean) => void): void => {
    if (pad[key] === now) return;
    pad[key] = now;
    act(now);
  };

  const pollPad = (): void => {
    frame = requestAnimationFrame(pollPad);
    const gamepad = navigator.getGamepads?.().find((p) => p?.connected);
    if (!gamepad) return;
    const held = (...ids: number[]): boolean => ids.some((i) => gamepad.buttons[i]?.pressed);
    edge('left', held(4, 6, 14), (d) => target.press('left', d));
    edge('right', held(5, 7, 1), (d) => target.press('right', d));
    edge('plunge', held(0), (d) => (d && isIdle() ? onStart() : target.plunge(d)));
    edge('nudge', held(12, 3), (d) => d && target.nudge(0));
    edge('start', held(9), (d) => d && onPause());
  };

  const keyDown = (e: KeyboardEvent): void => onKey(e, true);
  const keyUp = (e: KeyboardEvent): void => onKey(e, false);
  const stop = (e: Event): void => e.preventDefault();
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  canvas.addEventListener('contextmenu', stop);
  frame = requestAnimationFrame(pollPad);

  return () => {
    window.removeEventListener('keydown', keyDown);
    window.removeEventListener('keyup', keyUp);
    canvas.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    canvas.removeEventListener('contextmenu', stop);
    cancelAnimationFrame(frame);
  };
}
