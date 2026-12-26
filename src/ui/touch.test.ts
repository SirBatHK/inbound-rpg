import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { EventBus } from '../engine/events';
import type { GameEvents } from '../game/events';
import { attachStick, computeStickOutput } from './touch';
import type { Game } from '../game/game';

class FakeElement extends EventTarget {
  style: Record<string, string> = {};
  offsetWidth = 100;
  private classes = new Set<string>();
  classList = {
    add: (c: string) => { this.classes.add(c); },
    remove: (c: string) => { this.classes.delete(c); },
    contains: (c: string) => this.classes.has(c),
  };
  firstElementChild: FakeElement | null = null;
  getBoundingClientRect() {
    return { left: 0, top: 0, right: 200, bottom: 200, width: 200, height: 200 };
  }
  setPointerCapture(_id: number) {}
  releasePointerCapture(_id: number) {}
}

function makePointerEvent(type: string, opts: { pointerId: number; clientX: number; clientY: number; pointerType?: string; buttons?: number }): Event {
  const ev = new Event(type, { cancelable: true }) as Event & Record<string, unknown>;
  ev.pointerId = opts.pointerId;
  ev.clientX = opts.clientX;
  ev.clientY = opts.clientY;
  ev.pointerType = opts.pointerType ?? 'touch';
  ev.buttons = opts.buttons ?? 1;
  return ev;
}

function makeTouchEvent(type: string, touches: { identifier: number }[], changedTouches: { identifier: number }[]): Event {
  const ev = new Event(type) as Event & Record<string, unknown>;
  ev.touches = touches;
  ev.changedTouches = changedTouches;
  return ev;
}

describe('Touch joystick stuck-direction guards', () => {
  const winTarget = new EventTarget();
  const origAdd = globalThis.addEventListener;
  const origRemove = globalThis.removeEventListener;

  beforeEach(() => {
    globalThis.addEventListener = winTarget.addEventListener.bind(winTarget) as typeof addEventListener;
    globalThis.removeEventListener = winTarget.removeEventListener.bind(winTarget) as typeof removeEventListener;
  });

  afterEach(() => {
    globalThis.addEventListener = origAdd;
    globalThis.removeEventListener = origRemove;
  });

  function setup() {
    const zone = new FakeElement();
    const base = new FakeElement();
    const nub = new FakeElement();
    zone.firstElementChild = base;
    base.firstElementChild = nub;

    const bus = new EventBus<GameEvents>();
    const releaseListeners = new Set<() => void>();
    const stick = { x: 0, y: 0 };
    const game = {
      bus,
      input: {
        stick,
        any: false,
        onRelease: (fn: () => void) => {
          releaseListeners.add(fn);
          return () => releaseListeners.delete(fn);
        },
        release: () => {
          stick.x = 0;
          stick.y = 0;
          for (const fn of releaseListeners) fn();
        },
      },
    } as unknown as Game;

    const detach = attachStick(game, zone as unknown as HTMLElement);
    return { zone, base, nub, bus, stick, game, detach };
  }

  it('computes deadzone and normalized top-right vector cleanly', () => {
    expect(computeStickOutput(1, -1, 40)).toMatchObject({ x: 0, y: 0 });
    const tr = computeStickOutput(60, -60, 40);
    expect(tr.x).toBeGreaterThan(0.65);
    expect(tr.y).toBeGreaterThan(0.65);
    expect(Math.hypot(tr.nubX, tr.nubY)).toBeCloseTo(40, 3);
  });

  it('releases cleanly via window pointerup even when finger drifts over overlapping skill buttons', () => {
    const { zone, nub, stick, detach } = setup();
    zone.dispatchEvent(makePointerEvent('pointerdown', { pointerId: 7, clientX: 80, clientY: 120 }));
    winTarget.dispatchEvent(makePointerEvent('pointermove', { pointerId: 7, clientX: 160, clientY: 40 }));
    expect(stick.x).toBeGreaterThan(0.5);
    expect(stick.y).toBeGreaterThan(0.5);
    expect(zone.classList.contains('held')).toBe(true);

    // Pointer lifted outside #stick (only window receives pointerup)
    winTarget.dispatchEvent(makePointerEvent('pointerup', { pointerId: 7, clientX: 160, clientY: 40 }));
    expect(stick.x).toBe(0);
    expect(stick.y).toBe(0);
    expect(nub.style.transform).toBe('');
    expect(zone.classList.contains('held')).toBe(false);
    detach();
  });

  it('releases cleanly via native TouchEvent when iOS Safari drops pointerup completely', () => {
    const { zone, nub, stick, detach } = setup();
    zone.dispatchEvent(makeTouchEvent('touchstart', [{ identifier: 3 }], [{ identifier: 3 }]));
    zone.dispatchEvent(makePointerEvent('pointerdown', { pointerId: 11, clientX: 80, clientY: 120 }));
    winTarget.dispatchEvent(makePointerEvent('pointermove', { pointerId: 11, clientX: 160, clientY: 40 }));
    expect(stick.x).toBeGreaterThan(0.5);
    expect(stick.y).toBeGreaterThan(0.5);

    // Second finger still touching a skill button (identifier 9), joystick finger (3) lifts without pointerup
    winTarget.dispatchEvent(makeTouchEvent('touchend', [{ identifier: 9 }], [{ identifier: 3 }]));
    expect(stick.x).toBe(0);
    expect(stick.y).toBe(0);
    expect(nub.style.transform).toBe('');
    expect(zone.classList.contains('held')).toBe(false);
    detach();
  });

  it('resets stuck joystick immediately when switching left/right/two-hand mode (settings:changed) or calling input.release()', () => {
    const { zone, base, nub, bus, stick, game, detach } = setup();
    zone.dispatchEvent(makePointerEvent('pointerdown', { pointerId: 21, clientX: 80, clientY: 120 }));
    winTarget.dispatchEvent(makePointerEvent('pointermove', { pointerId: 21, clientX: 170, clientY: 30 }));
    expect(stick.x).toBeGreaterThan(0.5);
    expect(stick.y).toBeGreaterThan(0.5);

    // User switches one-handed mode without pointerup having arrived
    bus.emit('settings:changed');
    expect(stick.x).toBe(0);
    expect(stick.y).toBe(0);
    expect(base.style.left).toBe('');
    expect(nub.style.transform).toBe('');
    expect(zone.classList.contains('held')).toBe(false);

    // User can immediately touch and drag again without lockout
    zone.dispatchEvent(makePointerEvent('pointerdown', { pointerId: 22, clientX: 80, clientY: 120 }));
    winTarget.dispatchEvent(makePointerEvent('pointermove', { pointerId: 22, clientX: 20, clientY: 120 }));
    expect(stick.x).toBeLessThan(-0.5);

    // Input release also clears visual & pointer state
    game.input.release();
    expect(stick.x).toBe(0);
    expect(nub.style.transform).toBe('');
    expect(zone.classList.contains('held')).toBe(false);
    detach();
  });

  it('recovers from an orphaned pointerId when the user puts a single finger back on the joystick', () => {
    const { zone, stick, detach } = setup();
    zone.dispatchEvent(makePointerEvent('pointerdown', { pointerId: 30, clientX: 80, clientY: 120 }));
    winTarget.dispatchEvent(makePointerEvent('pointermove', { pointerId: 30, clientX: 160, clientY: 40 }));
    expect(stick.x).toBeGreaterThan(0.5);

    // Old pointer 30 vanished without any up/cancel event; user places a new single finger (pointer 31) on the stick
    winTarget.dispatchEvent(makeTouchEvent('touchstart', [{ identifier: 5 }], [{ identifier: 5 }]));
    zone.dispatchEvent(makePointerEvent('pointerdown', { pointerId: 31, clientX: 80, clientY: 120 }));
    winTarget.dispatchEvent(makePointerEvent('pointermove', { pointerId: 31, clientX: 20, clientY: 120 }));
    expect(stick.x).toBeLessThan(-0.5);
    expect(Math.abs(stick.y)).toBeLessThan(0.2);

    winTarget.dispatchEvent(makePointerEvent('pointerup', { pointerId: 31, clientX: 20, clientY: 120 }));
    expect(stick.x).toBe(0);
    expect(stick.y).toBe(0);
    detach();
  });
});
