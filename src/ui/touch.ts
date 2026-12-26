import { clamp } from '../core/math.js';
import type { Game } from '../game/game';

const DEAD = 0.16;

let zoomGuardInstalled = false;

function installTouchZoomGuard(): void {
  if (zoomGuardInstalled || typeof document === 'undefined') return;
  zoomGuardInstalled = true;

  // Block iOS Safari / Chrome WebKit browser pinch-to-zoom gestures (in-game canvas camera pinch uses PointerEvents)
  const blockGesture = (e: Event) => { e.preventDefault(); };
  document.addEventListener('gesturestart', blockGesture, { passive: false });
  document.addEventListener('gesturechange', blockGesture, { passive: false });
  document.addEventListener('gestureend', blockGesture, { passive: false });

  // Block residual browser double-tap zoom without swallowing rapid button clicks, text inputs, or #stick (which uses touch-action: none)
  document.addEventListener('dblclick', (e) => { e.preventDefault(); }, { passive: false });
  let lastTouchEnd = 0;
  document.addEventListener('touchend', (e) => {
    const now = performance.now();
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest('body.touch #stick')) {
      lastTouchEnd = now;
      return;
    }
    const interactive = target?.closest('button, a, input, select, textarea, label, [role="button"], [role="tab"], [role="radio"]');
    const touchDirectControl = target?.closest('body.touch .slot:not(.auto-btn)');
    if (e.touches.length === 0 && now - lastTouchEnd <= 350 && (!interactive || touchDirectControl)) {
      e.preventDefault();
    }
    lastTouchEnd = now;
  }, { passive: false });
}

export function watchTouch(game: Game, onChange: () => void): void {
  installTouchZoomGuard();
  const set = () => {
    game.touch = true;
    document.body.classList.add('touch');
    onChange();
  };
  if (game.touch) set();
  else addEventListener('pointerdown', function first(e) {
    if (e.pointerType !== 'touch') return;
    removeEventListener('pointerdown', first, true);
    set();
  }, true);
  addEventListener('touchstart', () => {}, { passive: true });
}

export interface StickOutput {
  nubX: number;
  nubY: number;
  x: number;
  y: number;
}

export function computeStickOutput(dx: number, dy: number, reach: number): StickOutput {
  const safeReach = Math.max(1, reach);
  const l = Math.hypot(dx, dy);
  const k = l > safeReach ? safeReach / l : 1;
  const m = Math.min(1, l / safeReach);
  const out = m < DEAD ? 0 : 0.42 + 0.58 * (m - DEAD) / (1 - DEAD);
  return {
    nubX: dx * k,
    nubY: dy * k,
    x: l ? (dx / l) * out : 0,
    y: l ? (-dy / l) * out : 0,
  };
}

export function attachStick(game: Game, zone: HTMLElement): () => void {
  const base = zone.firstElementChild as HTMLElement;
  const nub = base.firstElementChild as HTMLElement;
  const stick = game.input.stick;
  let id: number | null = null;
  let pointerType: string | null = null;
  let touchId: number | null = null;
  let activeTouchCount = 0;
  let ox = 0;
  let oy = 0;
  let reach = 40;

  const forceRelease = () => {
    const oldId = id;
    id = null;
    pointerType = null;
    touchId = null;
    stick.x = 0;
    stick.y = 0;
    base.style.left = '';
    base.style.top = '';
    base.style.right = '';
    base.style.bottom = '';
    nub.style.transform = '';
    zone.classList.remove('held');
    if (oldId !== null && typeof zone.releasePointerCapture === 'function') {
      try { zone.releasePointerCapture(oldId); } catch {}
    }
  };

  const move = (e: PointerEvent) => {
    if (id === null || e.pointerId !== id) return;
    if (e.pointerType === 'mouse' && (e.buttons & 1) === 0) {
      forceRelease();
      return;
    }
    const res = computeStickOutput(e.clientX - ox, e.clientY - oy, reach);
    nub.style.transform = `translate(${res.nubX.toFixed(1)}px, ${res.nubY.toFixed(1)}px)`;
    stick.x = res.x;
    stick.y = res.y;
  };

  const release = (e?: PointerEvent) => {
    if (e && e.pointerId !== id) return;
    forceRelease();
  };

  const down = (e: PointerEvent) => {
    // Recover seamlessly if a previous pointer was orphaned by iOS/WebKit without firing pointerup
    if (id !== null) {
      const staleSingleTouch = e.pointerType === 'touch' && activeTouchCount <= 1;
      if (e.pointerId === id || e.pointerType !== 'touch' || pointerType !== 'touch' || staleSingleTouch) {
        forceRelease();
      } else {
        return;
      }
    }
    id = e.pointerId;
    pointerType = e.pointerType;
    if (typeof zone.setPointerCapture === 'function') {
      try { zone.setPointerCapture(id); } catch {}
    }
    const z = zone.getBoundingClientRect();
    const half = Math.max(16, (base.offsetWidth || z.width * 0.7) / 2);
    reach = half * 0.62;
    ox = clamp(e.clientX, z.left + half, Math.max(z.left + half, z.right - half));
    oy = clamp(e.clientY, z.top + half, Math.max(z.top + half, z.bottom - half));
    Object.assign(base.style, {
      left: `${ox - z.left - half}px`,
      top: `${oy - z.top - half}px`,
      right: 'auto',
      bottom: 'auto',
    });
    zone.classList.add('held');
    game.input.any = true;
    move(e);
    e.preventDefault();
  };

  // Track native TouchEvent lifecycles so iOS Safari cannot leave the joystick stuck when PointerEvents drop pointerup/cancel
  const onZoneTouchStart = (e: TouchEvent) => {
    activeTouchCount = e.touches.length;
    if (touchId === null && e.changedTouches.length > 0) {
      touchId = e.changedTouches[0].identifier;
    }
  };
  const onWinTouchStart = (e: TouchEvent) => {
    activeTouchCount = e.touches.length;
  };
  const onWinTouchEnd = (e: TouchEvent) => {
    activeTouchCount = e.touches.length;
    if (id === null) {
      touchId = null;
      return;
    }
    if (pointerType !== 'touch') return;
    if (e.touches.length === 0) {
      forceRelease();
      return;
    }
    if (touchId !== null) {
      let stillDown = false;
      for (let i = 0; i < e.touches.length; i++) {
        if (e.touches[i].identifier === touchId) { stillDown = true; break; }
      }
      if (!stillDown) forceRelease();
    }
  };

  const onVis = () => { if (typeof document !== 'undefined' && document.hidden) forceRelease(); };

  zone.addEventListener('pointerdown', down);
  zone.addEventListener('lostpointercapture', release);
  zone.addEventListener('touchstart', onZoneTouchStart, { passive: true });

  // Listen on window in capture phase so dragging outside #stick or over overlapping HUD/skill buttons never loses move/up events
  addEventListener('pointermove', move, true);
  addEventListener('pointerup', release, true);
  addEventListener('pointercancel', release, true);
  addEventListener('touchstart', onWinTouchStart, { passive: true, capture: true });
  addEventListener('touchend', onWinTouchEnd, { passive: true, capture: true });
  addEventListener('touchcancel', onWinTouchEnd, { passive: true, capture: true });
  addEventListener('blur', forceRelease);
  addEventListener('pagehide', forceRelease);
  addEventListener('resize', forceRelease);
  addEventListener('orientationchange', forceRelease);
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);

  // Release whenever one-handed mode / layout settings change, input resets, or zone/character changes
  const offInputRelease = game.input.onRelease(forceRelease);
  const offSettings = game.bus.on('settings:changed', forceRelease);
  const offZone = game.bus.on('zone:enter', forceRelease);
  const offChar = game.bus.on('character:loaded', forceRelease);

  return () => {
    forceRelease();
    zone.removeEventListener('pointerdown', down);
    zone.removeEventListener('lostpointercapture', release);
    zone.removeEventListener('touchstart', onZoneTouchStart);
    removeEventListener('pointermove', move, true);
    removeEventListener('pointerup', release, true);
    removeEventListener('pointercancel', release, true);
    removeEventListener('touchstart', onWinTouchStart, true);
    removeEventListener('touchend', onWinTouchEnd, true);
    removeEventListener('touchcancel', onWinTouchEnd, true);
    removeEventListener('blur', forceRelease);
    removeEventListener('pagehide', forceRelease);
    removeEventListener('resize', forceRelease);
    removeEventListener('orientationchange', forceRelease);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis);
    offInputRelease();
    offSettings();
    offZone();
    offChar();
  };
}
