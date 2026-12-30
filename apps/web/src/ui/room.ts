/** A rectangle on the screen, px. */
export interface Box {
  l: number;
  t: number;
  r: number;
  b: number;
}
/** Air between two of them, px. */
const GAP = 5;

export const boxOf = (r: DOMRect): Box => ({ l: r.left, t: r.top, r: r.right, b: r.bottom });
const meets = (a: Box, b: Box, gap = GAP): boolean => a.l < b.r + gap && a.r > b.l - gap && a.t < b.b + gap && a.b > b.t - gap;
export const isClear = (a: Box, walls: readonly Box[]): boolean => !walls.some((w) => meets(a, w, GAP - 0.5));
/** Really over or under one of them, not only close to it. */
export const lies = (a: Box, walls: readonly Box[]): boolean => walls.some((w) => meets(a, w, -3));
const shifted = (a: Box, dx: number, dy: number): Box => ({ l: a.l + dx, t: a.t + dy, r: a.r + dx, b: a.b + dy });

/**
 * How far words have to move up or down to lie over nothing, px. The nearest free place wins; `was` is how far they have been moved
 * until now, so that they do not jump from one side to the other. Null where there is no room between `top` and `bottom`.
 */
export function dodge(a: Box, walls: readonly Box[], top: number, bottom: number, was = 0): number | null {
  const side = walls.filter((w) => a.l < w.r + GAP && a.r > w.l - GAP);
  let best: number | null = null;
  for (const dy of [0, ...side.flatMap((w) => [w.t - GAP - a.b, w.b + GAP - a.t])]) {
    const to = shifted(a, 0, dy);
    if (dy && (to.t < top || to.b > bottom)) continue;
    if (!isClear(to, side)) continue;
    if (best === null || cost(dy, was) < cost(best, was)) best = dy;
  }
  return best;
}
const cost = (dy: number, was: number): number => Math.abs(dy) + (dy && Math.sign(dy) !== Math.sign(was) ? 14 : 0);

/** The same for the card beside a thing: above or below what is in its way, else to the left of it. Null where it has no room. */
export function beside(a: Box, walls: readonly Box[], top: number, bottom: number, was = 0): { x: number; y: number } | null {
  const y = dodge(a, walls, top, bottom, was);
  // Far away from its thing nobody knows what it belongs to.
  if (y !== null && Math.abs(y) < 110) return { x: 0, y };
  const hit = walls.filter((w) => meets(a, w));
  const x = Math.min(0, ...hit.map((w) => w.l - GAP - a.r));
  const on = shifted(a, x, 0);
  const more = on.l > 0 ? dodge(on, walls, top, bottom, was) : null;
  return more === null || Math.abs(more) >= 110 ? null : { x, y: more };
}
