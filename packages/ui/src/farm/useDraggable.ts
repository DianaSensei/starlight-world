import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';

interface Offset {
  x: number;
  y: number;
}

const KEY = (id: string): string => `starlight-world:hud:${id}`;
const MARGIN = 4;
/** Pixels of movement before a press becomes a drag (below it, it is still a click). */
const THRESHOLD = 4;

const RESET_EVENT = 'starlight-world:hud-reset';

/** Puts every dragged HUD panel back in its normal place and forgets the saved places (the server copy follows). */
export function resetHudPlaces(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(KEY(''))) keys.push(k);
    }
    for (const k of keys) localStorage.removeItem(k);
  } catch {
    // storage blocked: the panels still go back for this visit
  }
  window.dispatchEvent(new Event(RESET_EVENT));
}

function load(id: string): Offset {
  try {
    const o = JSON.parse(localStorage.getItem(KEY(id)) ?? 'null') as Partial<Offset> | null;
    if (o && Number.isFinite(o.x) && Number.isFinite(o.y)) return { x: o.x as number, y: o.y as number };
  } catch {
    // storage blocked or not JSON: start from the default place
  }
  return { x: 0, y: 0 };
}

function save(id: string, o: Offset): void {
  try {
    if (o.x === 0 && o.y === 0) localStorage.removeItem(KEY(id));
    else localStorage.setItem(KEY(id), JSON.stringify(o));
  } catch {
    // storage blocked: the panel just keeps its place for this visit
  }
}

/**
 * Lets a HUD panel be dragged by a handle and remembers where it was left, in this browser, so the
 * place survives leaving the game, a dropped connection and a reload. The panel keeps its normal
 * place in the layout; the saved value is only an offset from it. Double-click the handle to put it back.
 */
export function useDraggable(id: string): {
  ref: (el: HTMLElement | null) => void;
  /** Put on the panel's root. */
  style: CSSProperties;
  /** Spread on the part that is grabbed (the whole panel or its title bar). */
  handle: {
    onPointerDown(e: ReactPointerEvent<HTMLElement>): void;
    onPointerMove(e: ReactPointerEvent<HTMLElement>): void;
    onPointerUp(e: ReactPointerEvent<HTMLElement>): void;
    onPointerCancel(e: ReactPointerEvent<HTMLElement>): void;
    onClickCapture(e: { stopPropagation(): void; preventDefault(): void }): void;
    onDoubleClick(): void;
    style: CSSProperties;
  };
} {
  const [off, setOff] = useState<Offset>(() => load(id));
  const el = useRef<HTMLElement | null>(null);
  const drag = useRef<{ sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);
  const swallowClick = useRef(false);
  const offRef = useRef(off);
  offRef.current = off;

  /** Keeps the whole panel on screen: the offset that puts it nearest to `want` inside the window. */
  const clamp = useCallback((want: Offset): Offset => {
    const node = el.current;
    if (!node) return want;
    const r = node.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return want; // not laid out (hidden): nothing to measure
    const baseLeft = r.left - offRef.current.x;
    const baseTop = r.top - offRef.current.y;
    const maxX = window.innerWidth - r.width - MARGIN;
    const maxY = window.innerHeight - r.height - MARGIN;
    return {
      x: Math.round(Math.min(Math.max(want.x, MARGIN - baseLeft), Math.max(MARGIN - baseLeft, maxX - baseLeft))),
      y: Math.round(Math.min(Math.max(want.y, MARGIN - baseTop), Math.max(MARGIN - baseTop, maxY - baseTop))),
    };
  }, []);

  // A smaller window must not leave the panel out of reach.
  useEffect(() => {
    const fit = () => {
      if (!offRef.current.x && !offRef.current.y) return;
      const c = clamp(offRef.current);
      if (c.x !== offRef.current.x || c.y !== offRef.current.y) {
        setOff(c);
        save(id, c);
      }
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [id, clamp]);

  useEffect(() => {
    const back = () => setOff({ x: 0, y: 0 });
    window.addEventListener(RESET_EVENT, back);
    return () => window.removeEventListener(RESET_EVENT, back);
  }, []);

  const ref = useCallback((n: HTMLElement | null) => {
    el.current = n;
  }, []);

  return {
    ref,
    style: { position: 'relative', transform: off.x || off.y ? `translate(${off.x}px, ${off.y}px)` : undefined },
    handle: {
      style: { touchAction: 'none', cursor: 'grab', pointerEvents: 'auto' },
      onPointerDown(e) {
        if (e.button !== 0) return;
        drag.current = { sx: e.clientX, sy: e.clientY, ox: offRef.current.x, oy: offRef.current.y, moved: false };
        e.currentTarget.setPointerCapture?.(e.pointerId);
      },
      onPointerMove(e) {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.sx;
        const dy = e.clientY - d.sy;
        if (!d.moved && Math.hypot(dx, dy) < THRESHOLD) return;
        d.moved = true;
        setOff(clamp({ x: d.ox + dx, y: d.oy + dy }));
      },
      onPointerUp(e) {
        const d = drag.current;
        drag.current = null;
        e.currentTarget.releasePointerCapture?.(e.pointerId);
        if (d?.moved) {
          swallowClick.current = true;
          save(id, offRef.current);
        }
      },
      onPointerCancel() {
        if (drag.current?.moved) save(id, offRef.current);
        drag.current = null;
      },
      onClickCapture(e) {
        // The click that ends a drag must not also open or close the panel.
        if (swallowClick.current) {
          swallowClick.current = false;
          e.stopPropagation();
          e.preventDefault();
        }
      },
      onDoubleClick() {
        setOff({ x: 0, y: 0 });
        save(id, { x: 0, y: 0 });
      },
    },
  };
}
