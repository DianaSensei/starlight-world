/** Which standing body (resident or monster) is under the pointer. Bodies are tall: pointing at the head, chest or feet picks them, not the ground behind. */
export interface Pickable<T> {
  item: T;
  x: number;
  y: number;
  /** Half-width and height of the body on screen at zoom 1, in CSS pixels. */
  halfW: number;
  up: number;
}

/** `project` gives a tile's foot as a CSS-pixel point. The body nearest the camera (lowest on screen) wins. */
export function pickBody<T>(bodies: readonly Pickable<T>[], project: (x: number, y: number) => { x: number; y: number }, mx: number, my: number, zoom: number): T | null {
  let best: T | null = null;
  let bestY = -Infinity;
  for (const b of bodies) {
    const v = project(b.x, b.y);
    if (Math.abs(mx - v.x) > b.halfW * zoom || my < v.y - b.up * zoom || my > v.y + 8 * zoom) continue;
    if (v.y > bestY) (bestY = v.y), (best = b.item);
  }
  return best;
}
