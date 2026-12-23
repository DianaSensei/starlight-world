import { CRATER } from './air';
import { isCritter } from './cargo';
import type { Game } from './game';
import { dist, v3, type Vec } from './math';
import type { Player } from './players';
import { hourAt, REEFS } from './terrain';

const reef = (at: Vec): boolean => at.y < 1.5 && REEFS.some((r) => Math.hypot(at.x - r.x, at.z - r.z) < r.r + 30);
const dark = (g: Game): boolean => {
  const h = hourAt(g.world.time);
  return h > 18.2 || h < 6;
};
/**
 * Pictures worth taking. Only the page knows what was in its frame, and most of the wildlife lives there,
 * so the rules just refuse what cannot be true.
 */
export const SNAPS = {
  pals: (g, at, p) => [...g.world.players.values()].some((o) => o !== p && dist(o.body.translation(), at) < 14),
  folk: () => true,
  pet: (g, at) => [...g.world.items.values()].some((i) => isCritter(i.kind) && dist(g.world.itemPos(i.id), at) < 16),
  gull: () => true,
  turtle: (_, at) => reef(at),
  clown: (_, at) => reef(at),
  jelly: (_, at) => reef(at),
  // They swim from reef to reef, so most of their way lies between.
  koi: (g, at) => at.y < 1.5 && g.world.terrain.at(at.x, at.z) < -3 && dark(g),
  sunset: (g) => {
    const h = hourAt(g.world.time);
    return ((h > 5.5 && h < 7.2) || (h > 16.8 && h < 18.6)) && g.world.sky.cloud < 0.85;
  },
  moon: (g) => dark(g) && g.world.sky.cloud < 0.85,
  lava: (g, at) => dark(g) && Math.hypot(at.x - CRATER.x, at.z - CRATER.z) < 170,
  town: (_, at) => at.y > 22,
} satisfies Record<string, (g: Game, at: Vec, p: Player) => boolean>;
export type Snap = keyof typeof SNAPS;
export const isSnap = (v: unknown): v is Snap => typeof v === 'string' && Object.hasOwn(SNAPS, v);

/** Seconds between two flashes of one bean: nobody has to put up with flicker. */
const PAUSE = 0.5;
const last = new WeakMap<Player, number>();
/** Somebody pressed the shutter: friends see the flash, and the town keeps what was worth it. */
export function photo(g: Game, p: Player, of: readonly Snap[]): void {
  const { time } = g.world;
  if (Math.abs(time - (last.get(p) ?? -9)) < PAUSE) return;
  last.set(p, time);
  const at = p.body.translation();
  g.world.emit({ t: 'photo', at: v3(at.x, at.y + 0.3, at.z), who: p.id });
  g.discover('snap');
  for (const k of new Set(of)) if (SNAPS[k](g, at, p) && g.discover(`snap_${k}`)) g.taken[`snap_${k}`] = p.name;
}
