/** Which standing body (resident or monster) is under the pointer. Bodies are tall: pointing at the head, chest or feet picks them, not the ground behind. */
export interface Pickable<T> {
  item: T;
  x: number;
  y: number;
  /** Half-width and height of the body on screen at zoom 1, in CSS pixels. */
  halfW: number;
  up: number;
}

/** `project` gives a tile's foot as a CSS-pixel point. The body nearest the camera (lowest on screen) wins; `depth` is that foot's screen y, to rank it against other pickable things (trees, rocks). */
export function pickFront<T>(bodies: readonly Pickable<T>[], project: (x: number, y: number) => { x: number; y: number }, mx: number, my: number, zoom: number): { item: T; depth: number } | null {
  let best: { item: T; depth: number } | null = null;
  for (const b of bodies) {
    const v = project(b.x, b.y);
    if (Math.abs(mx - v.x) > b.halfW * zoom || my < v.y - b.up * zoom || my > v.y + 8 * zoom) continue;
    if (!best || v.y > best.depth) best = { item: b.item, depth: v.y };
  }
  return best;
}

export const pickBody = <T>(bodies: readonly Pickable<T>[], project: (x: number, y: number) => { x: number; y: number }, mx: number, my: number, zoom: number): T | null => pickFront(bodies, project, mx, my, zoom)?.item ?? null;

/**
 * Whether a point is on a tree as drawn: its trunk, or the oval of its crown. `dx` and `up` are the pointer's offset from
 * the tree's foot, `h` and `r` the tree's height and half-width, all in the same screen units.
 */
export function onTree(dx: number, up: number, h: number, r: number): boolean {
  if (up >= -0.05 * h && up <= 0.4 * h && Math.abs(dx) <= 0.25 * r) return true;
  return (dx / (0.85 * r)) ** 2 + ((up - 0.6 * h) / (0.4 * h)) ** 2 <= 1;
}

/** A standing thing's outline on screen (convex, corners in turning order) and the screen y of its nearest ground corner. */
export interface Hull<T> {
  item: T;
  pts: readonly { x: number; y: number }[];
  depth: number;
}

/** The thing whose outline holds the pointer; where they overlap, the one nearest the camera. */
export function pickHull<T>(hulls: readonly Hull<T>[], mx: number, my: number): T | null {
  let best: Hull<T> | null = null;
  for (const h of hulls) {
    const inside = h.pts.length > 2 && h.pts.every((a, i) => {
      const b = h.pts[(i + 1) % h.pts.length];
      return (b.x - a.x) * (my - a.y) - (b.y - a.y) * (mx - a.x) >= 0;
    });
    if (inside && (!best || h.depth > best.depth)) best = h;
  }
  return best?.item ?? null;
}
