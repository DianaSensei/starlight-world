import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { panel } from '../ItemTooltip';

/**
 * Last kind of input: a dialog opened from the keyboard takes keyboard focus
 * (so arrows move between its buttons); one opened by a click leaves focus on
 * the game, so the mouse player keeps walking with WASD as before.
 */
export const inputMode: { kind: 'keyboard' | 'mouse' } = { kind: 'mouse' };

/** Tracks inputMode while the game screen is mounted. */
export function useInputModeTracking(): void {
  useEffect(() => {
    const kb = () => (inputMode.kind = 'keyboard');
    const mouse = () => (inputMode.kind = 'mouse');
    window.addEventListener('keydown', kb, true);
    window.addEventListener('pointerdown', mouse, true);
    return () => {
      window.removeEventListener('keydown', kb, true);
      window.removeEventListener('pointerdown', mouse, true);
    };
  }, []);
}

const buttonsIn = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled])')];
/** Text fields and selects handle their own keys (typing, arrows to change a value). */
export const isFormField = (t: EventTarget | null) => t instanceof HTMLInputElement || t instanceof HTMLSelectElement || t instanceof HTMLTextAreaElement;

export function focusFirst(root: HTMLElement | null): void {
  if (!root) return;
  // The primary action, if marked, else the first enabled button.
  // Never the title bar's ✕ while there is anything else: Enter on a fresh window must not shut it.
  const b = root.querySelector<HTMLElement>('button[data-primary]:not([disabled])') ?? root.querySelector<HTMLElement>('button:not([disabled]):not([data-close])') ?? buttonsIn(root)[0];
  b?.focus({ preventScroll: true });
}

type Dir = 'up' | 'down' | 'left' | 'right' | 'next' | 'prev';

/** Moves focus to the button in that direction (by on-screen position), or linearly for next/prev. */
export function moveFocus(root: HTMLElement, dir: Dir): void {
  const items = buttonsIn(root);
  if (!items.length) return;
  const cur = document.activeElement as HTMLElement | null;
  const i = cur ? items.indexOf(cur) : -1;
  if (i < 0) return items[0].focus();
  const n = items.length;
  if (dir === 'next') return items[(i + 1) % n].focus();
  if (dir === 'prev') return items[(i - 1 + n) % n].focus();
  const r = cur!.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const b of items) {
    if (b === cur) continue;
    const rb = b.getBoundingClientRect();
    const dx = rb.left + rb.width / 2 - cx;
    const dy = rb.top + rb.height / 2 - cy;
    const along = dir === 'down' ? dy : dir === 'up' ? -dy : dir === 'right' ? dx : -dx;
    const across = dir === 'up' || dir === 'down' ? Math.abs(dx) : Math.abs(dy);
    if (along < 4) continue;
    // Left/right stay on the same row.
    if ((dir === 'left' || dir === 'right') && across > r.height) continue;
    const score = along + across * 2;
    if (score < bestScore) (bestScore = score), (best = b);
  }
  if (best) best.focus();
  else if (dir === 'left' || dir === 'up') items[(i - 1 + n) % n].focus();
  else items[(i + 1) % n].focus();
}

const NAV: Record<string, Dir> = { arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right' };

/**
 * The open dialogs, the one on screen last. Only that one is drawn: two windows at once were read through each other.
 * The rest stay mounted underneath and come back when it closes.
 */
const stack: symbol[] = [];
const watchers = new Set<() => void>();
const watch = (f: () => void) => {
  watchers.add(f);
  return () => void watchers.delete(f);
};

/** Puts a dialog on the stack; `later` ones wait at the bottom until nothing else is open. Returns its removal. */
export function stackDialog(id: symbol, later: boolean): () => void {
  if (later) stack.unshift(id);
  else stack.push(id);
  watchers.forEach((f) => f());
  return () => {
    stack.splice(stack.indexOf(id), 1);
    watchers.forEach((f) => f());
  };
}
export const isTopDialog = (id: symbol): boolean => stack[stack.length - 1] === id;

/**
 * Frame for every in-game dialog. Keyboard: arrows / WASD move between
 * buttons, Tab cycles (kept inside), Enter / Space / E press, Esc closes,
 * Alt + arrows move the dialog. Mouse: drag it anywhere that is not a button.
 */
export function DialogShell({
  width,
  onClose,
  children,
  center = false,
  later = false,
  label,
  style,
}: {
  width: number;
  onClose(): void;
  children: ReactNode;
  /** Centered over a dark backdrop (modal) instead of near the top. */
  center?: boolean;
  /** News that can wait (a chapter ending): shown only once no other dialog is open. */
  later?: boolean;
  label?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [off, setOff] = useState({ x: 0, y: 0 });
  const dragFrom = useRef<{ px: number; py: number; ox: number; oy: number } | null>(null);
  const owned = useRef(false);

  const [id] = useState(() => Symbol('dialog'));
  useLayoutEffect(() => stackDialog(id, later), [id, later]);
  const shown = useSyncExternalStore(watch, () => isTopDialog(id), () => true);

  useLayoutEffect(() => {
    if (shown && (center || inputMode.kind === 'keyboard')) {
      focusFirst(ref.current);
      owned.current = true;
    }
  }, [center, shown]);
  // A pressed button can disappear or turn disabled (sold out, queue full),
  // dropping focus to the page; hand it to another button so keys keep working.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.contains(document.activeElement)) owned.current = true;
    const id = requestAnimationFrame(() => {
      const a = document.activeElement;
      if (owned.current && (!a || a === document.body || (a instanceof HTMLButtonElement && a.disabled))) focusFirst(el);
    });
    return () => cancelAnimationFrame(id);
  });

  const onKeyDown = (e: KeyboardEvent) => {
    const el = ref.current!;
    const k = e.key.toLowerCase();
    if (isFormField(e.target) && k !== 'escape' && k !== 'tab') {
      // Typing, arrows and Enter belong to the field; only keep them from the game.
      e.stopPropagation();
      return;
    }
    if (e.altKey && k.startsWith('arrow')) {
      const d = 24;
      setOff((o) => ({ x: o.x + (k === 'arrowleft' ? -d : k === 'arrowright' ? d : 0), y: o.y + (k === 'arrowup' ? -d : k === 'arrowdown' ? d : 0) }));
    } else if (NAV[k] && !e.ctrlKey && !e.metaKey && !e.altKey) {
      moveFocus(el, NAV[k]);
    } else if (k === 'tab') {
      moveFocus(el, e.shiftKey ? 'prev' : 'next');
    } else if (k === 'e') {
      if (document.activeElement instanceof HTMLButtonElement && el.contains(document.activeElement)) document.activeElement.click();
    } else if (k === 'escape') {
      onClose();
    } else if (k === 'enter' || k === ' ') {
      // Native button activation; just keep it from reaching the game.
      e.stopPropagation();
      return;
    } else {
      return; // game keys (Q, F, J, H…) still work with a dialog open
    }
    owned.current = true;
    e.preventDefault();
    e.stopPropagation();
  };

  const onPointerDown = (e: PointerEvent) => {
    // Buttons and draggable things (skills, items) keep their own mouse: capturing the pointer here would cancel their drag.
    if (e.button !== 0 || (e.target as HTMLElement).closest('button, [draggable="true"], input, select, textarea')) return;
    dragFrom.current = { px: e.clientX, py: e.clientY, ox: off.x, oy: off.y };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent) => {
    const d = dragFrom.current;
    if (d) setOff({ x: d.ox + e.clientX - d.px, y: d.oy + e.clientY - d.py });
  };
  const onPointerUp = () => (dragFrom.current = null);

  const box = (
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      data-dialog=""
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      style={{
        ...panel,
        position: center ? 'relative' : 'absolute',
        left: center ? undefined : '50%',
        top: center ? undefined : 70,
        transform: center ? `translate(${off.x}px, ${off.y}px)` : `translate(calc(-50% + ${off.x}px), ${off.y}px)`,
        padding: 14,
        width,
        maxWidth: 'calc(100% - 32px)',
        // On a wide window a dialog stops above the skill bar and the toolbar.
        maxHeight: center ? 'calc(100% - 48px)' : window.innerWidth < 1220 ? 'calc(100% - 84px)' : 'calc(100% - 170px)',
        overflowY: 'auto',
        overflowX: 'hidden',
        overflowWrap: 'anywhere',
        // Above every HUD panel, with the rest dimmed, so it reads as one layer. The shadow takes no clicks.
        zIndex: 30,
        boxShadow: center ? undefined : '0 0 0 200vmax rgba(0,0,0,0.45)',
        cursor: dragFrom.current ? 'grabbing' : 'grab',
        ...style,
        ...(shown ? null : { display: 'none' }),
      }}
    >
      {/* One focus ring for every dialog, instead of the browser's blue one. */}
      <style>{'[data-dialog] button:focus-visible{outline:2px solid #ffd166;outline-offset:1px}[data-dialog] button:focus:not(:focus-visible){outline:none}[data-dialog] [role=tab]:focus-visible{outline:1px dashed #ffd16699;outline-offset:-4px}'}</style>
      {children}
    </div>
  );
  if (!center) return box;
  return (
    <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.55)', display: shown ? 'flex' : 'none', alignItems: 'center', justifyContent: 'center', zIndex: 30 }}>{box}</div>
  );
}
