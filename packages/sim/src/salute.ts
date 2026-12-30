import type { World } from './world';

/** A tube that is about to go off, and when, s. */
interface Shot {
  con: number;
  part: number;
  at: number;
}
/** The film turns from the great lantern to the islands so long after it was lit, s; from then on the town fires, one tube after the other, and is through after that. */
const FIRST = 5.5;
const EACH = 0.7;
const LONGEST = 20;

/** Every loaded tube of fireworks in the town, wired or not: once the great lantern burns they all go off by themselves. */
export function cheer(w: World): Shot[] {
  const all = [...w.machines].flatMap(([con, m]) => m.con.parts.filter((p) => p.kind === 'firework' && !p.used).map((p) => ({ con, part: p.id, h: (p.id * 0.618) % 1 })));
  // Neighbours do not go off in a row: it sparkles all over the town.
  all.sort((a, b) => a.h - b.h);
  const every = Math.min(EACH, LONGEST / Math.max(1, all.length));
  return all.map(({ con, part }, i) => ({ con, part, at: w.time + FIRST + i * every }));
}
/** Fires those whose turn has come. */
export function stepSalute(w: World, shots: Shot[]): void {
  while (shots.length && shots[0].at <= w.time) {
    const { con, part } = shots.shift()!;
    const m = w.machines.get(con);
    const p = m?.byId.get(part);
    if (m && p?.kind === 'firework') m.burst(p);
  }
}
