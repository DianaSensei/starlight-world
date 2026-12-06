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
