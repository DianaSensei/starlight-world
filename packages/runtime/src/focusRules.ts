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

/**
 * When nothing is in front of you, E still reaches a station, node or pond on one of the eight tiles around you: the one closest to the way you face wins,
 * so standing beside a bench and pressing E opens it even if you are looking a little off.
 */
export function neighbourTarget(at: { x: number; y: number }, dir: { x: number; y: number }, interactive: (t: { x: number; y: number }) => boolean): { x: number; y: number } | null {
  const dl = Math.hypot(dir.x, dir.y) || 1;
  let best: { x: number; y: number } | null = null;
  let bestScore = -Infinity;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const t = { x: at.x + dx, y: at.y + dy };
      if (!interactive(t)) continue;
      // facing counts most; straight neighbours beat diagonal ones when it is a tie
      const score = (dx * dir.x + dy * dir.y) / (Math.hypot(dx, dy) * dl) - (dx && dy ? 0.01 : 0);
      if (score > bestScore) (best = t), (bestScore = score);
    }
  return best;
}
