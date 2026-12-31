import type { Mind } from './critters';
import type { Game } from './game';
import { dist, v3, type Vec } from './math';
import { DAY_SECONDS, hourAt, isletById, START_HOUR } from './terrain';
import { NEST } from './town';
import type { World } from './world';

/*
 * Turtles hatch on their sandbar at night and crawl to where it is brightest. That used to be the sea under the moon. Now the
 * lights of the town are brighter, and they end up against the stakes on that side. Whoever carries them, or shows them a
 * lamp by the water, sees them off.
 */

/** So many in a nest, how long after each other they come up, s, and from how near they are heard, m. */
export const HATCH = 8;
const EVERY = 2.4;
const HEARD = 45;
/** They come up after dark, and whoever is still on the sand at first light digs in again, h. */
const [FROM, TILL] = [19.4, 4.8];
/**
 * The lights of the market weigh as much as a lamp so far away, m; from farther than that no lamp draws anybody. Enough for one that floats off
 * the south shore to call back those at the stakes: at 17 m it did nothing for whoever put it up after the first had hatched.
 */
const TOWN_LIKE = 24;
const TOWN = { x: 15, z: 45 };
/** What shines without a machine, as a share of a lamp. */
const GLOWS: Partial<Record<string, number>> = { star: 1, fish_den: 0.5, kite_den: 0.5 };
/** Sea deep enough to float a turtle, m, and how long one is still seen then, s. */
const DEEP = -0.14;
const LEAVES = 7;
/** What the town gives for each of them, Xu. */
const PAY = 6;

export interface Clutch {
  /** The night it belongs to, counted from noon to noon. */
  night: number;
  /** Those that have come up and are still about. */
  ids: number[];
  /** Those that swim away, and since when. */
  free: Map<number, number>;
  up: number;
  safe: number;
  next: number;
}
/** What everybody can see of it, while the night lasts. */
export interface Brood {
  /** Out of the sand, in the sea, and how many there are. */
  up: number;
  safe: number;
  of: number;
}
export const newClutch = (night = -1): Clutch => ({ night, ids: [], free: new Map(), up: 0, safe: 0, next: 0 });
export const broodOf = (c: Clutch): Brood | undefined => (c.up ? { up: c.up, safe: c.safe, of: HATCH } : undefined);

const nightOf = (time: number): number => Math.floor(time / DAY_SECONDS + START_HOUR / 24 - 0.5);
const dark = (time: number): boolean => hourAt(time) >= FROM || hourAt(time) < TILL;

/** What a turtle at `p` takes for the sea: the brightest light it can see, seen from there. */
export function brightest(w: World, p: Vec): { x: number; z: number } {
  let best = 1 / (TOWN_LIKE * TOWN_LIKE);
  let at: { x: number; z: number } = TOWN;
  const see = (o: Vec, k: number): void => {
    const d = Math.max(0.3, dist(o, p));
    if (k / (d * d) <= best) return;
    best = k / (d * d);
    at = { x: o.x, z: o.z };
  };
  for (const m of w.machines.values()) {
    if (dist(m.con.pos, p) > 60) continue;
    for (const l of m.con.parts) if (l.kind === 'lamp') see(m.posOf(l), Math.max(0, m.effort.get(l.id) ?? 0) * m.served);
  }
  for (const it of w.items.values()) {
    const k = GLOWS[it.kind];
    if (k && !it.fixed) see(w.itemPos(it.id), k);
  }
  for (const [id, l] of w.lamps) if (l.fire > 0) see(w.players.get(id)?.body.translation() ?? v3(0, 99), 0.5);
  return at;
}

const LAND = isletById('dune');
/** Where one crawls to now, with a wobble, and a rest every few steps. */
export function crawl(g: Game, id: number, m: Mind, p: Vec, swim: boolean, dt: number): { yaw: number; speed: number } | undefined {
  const w = g.world;
  if (swim || g.clutch.free.has(id)) return { yaw: Math.atan2(p.x - LAND.x, p.z - LAND.z), speed: 1.1 };
  m.wait -= dt;
  if (m.wait <= 0 || !m.goal) {
    m.wait = 0.5;
    m.goal = brightest(w, p);
  }
  const t = w.time + id * 1.7;
  if (t % 5 < 0.9 || Math.hypot(m.goal.x - p.x, m.goal.z - p.z) < 0.35) return undefined;
  return { yaw: Math.atan2(m.goal.x - p.x, m.goal.z - p.z) + 0.3 * Math.sin(t * 1.3), speed: 0.55 };
}

/** Twice a second: brings them up, counts those that reach the sea, and puts the others to sleep at dawn. */
export function stepTurtles(g: Game): void {
  const w = g.world;
  const c = g.clutch;
  const night = nightOf(w.time);
  if (!dark(w.time)) {
    if (c.up) sleep(g);
    return;
  }
  const near = [...w.players.values()].filter((p) => dist(p.body.translation(), NEST) < HEARD);
  if (c.night !== night) {
    if (c.up) return sleep(g);
    if (!near.length) return;
    g.clutch = { ...newClutch(night), next: w.time + 3 };
    for (const p of near) g.note(p.id, 'info', 'Cát trên Cồn Rùa động đậy: rùa con sắp nở!');
    return;
  }
  if (c.up < HATCH && w.time >= c.next) {
    const a = c.up * 2.4;
    const at = v3(NEST.x + Math.sin(a) * 0.35, 0, NEST.z + Math.cos(a) * 0.35);
    at.y = w.terrain.at(at.x, at.z) + 0.16;
    c.ids.push(w.spawnItem('turtle', at).id);
    c.up++;
    c.next = w.time + EVERY;
    w.emit({ t: 'dig', at });
    g.changed = true;
  }
  c.ids = c.ids.filter((id) => w.items.has(id));
  for (const id of c.ids) {
    const p = w.itemPos(id);
    const since = c.free.get(id);
    if (since !== undefined) {
      if (w.time - since < LEAVES) continue;
      w.emit({ t: 'plop', at: p, who: 0 });
      w.removeItem(id);
      c.free.delete(id);
    } else if (!w.items.get(id)!.held && !w.items.get(id)!.fixed && p.y < 0.25 && w.terrain.at(p.x, p.z) < DEEP) {
      c.free.set(id, w.time);
      c.safe++;
      g.stats.turtles = (g.stats.turtles ?? 0) + 1;
      g.changed = true;
      w.emit({ t: 'plop', at: p, who: 0 });
      g.discover('turtles');
      if (c.safe === HATCH) settle(g);
    }
  }
}

/** The town pays for those that made it. */
function settle(g: Game): void {
  const { safe } = g.clutch;
  if (safe) g.xu += safe * PAY;
  if (safe === HATCH) {
    g.discover('turtles2');
    g.note(0, 'good', `Cả ${HATCH} rùa con đã ra tới biển!`, `Nhận ${safe * PAY} Xu.`);
  } else if (safe) g.note(0, 'info', `Đêm qua ${safe} trong ${HATCH} rùa con ra tới biển. Mấy con còn lại chui vào cát chờ đêm sau.`, `Nhận ${safe * PAY} Xu.`);
  g.changed = true;
}
/** First light: whoever is left digs in where it is. */
function sleep(g: Game): void {
  const w = g.world;
  if (g.clutch.safe < HATCH) settle(g);
  for (const id of g.clutch.ids) {
    if (!w.items.has(id)) continue;
    if (!g.clutch.free.has(id)) w.emit({ t: 'dig', at: w.itemPos(id) });
    w.removeItem(id);
  }
  g.clutch = newClutch(g.clutch.night);
  g.changed = true;
}
