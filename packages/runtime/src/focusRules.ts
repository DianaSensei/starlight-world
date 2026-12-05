/** Which resident the keyboard target (E) means. */
export interface Near {
  x: number;
  y: number;
  hidden?: boolean;
}

/**
 * The nearest resident within `reach` that you could mean: one standing behind you is skipped unless they are very close, and when there is something to work on in front
 * of you (a tree, ore, a plot), a resident who is not roughly ahead does not take the key from it.
 */
export function chooseNpc<T extends Near>(npcs: readonly T[], player: { x: number; y: number }, dir: { x: number; y: number }, workAhead: boolean, reach = 1.6): T | null {
  const dl = Math.hypot(dir.x, dir.y) || 1;
  let best: T | null = null;
  let bestD = reach;
  let bestCos = 1;
  for (const n of npcs) {
    if (n.hidden) continue;
    const dx = n.x - player.x;
    const dy = n.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d >= bestD) continue;
    const cos = d < 0.01 ? 1 : (dx * dir.x + dy * dir.y) / (d * dl);
    if (d > 1 && cos < -0.2) continue;
    (best = n), (bestD = d), (bestCos = cos);
  }
  if (best && workAhead && bestD > 1 && bestCos < 0.4) return null;
  return best;
}
