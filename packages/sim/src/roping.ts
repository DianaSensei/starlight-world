import { cargoDef, isCritter, isFish, sizeOf } from './cargo';
import { guarded } from './deeds';
import type { Game } from './game';
import { add, clamp, dist, len, sub, v3, type Vec } from './math';
import { bagText, type Bag } from './materials';
import type { Player } from './players';
import { dropRope, endAt, gripAt, hangs, holdRope, longest, onPart, ROPE_MAX, ROPE_MIN, ropeOf, TAIL, TAUT, through, turnRound, wayOf, type End, type Rope } from './rope';
import { mouthOf } from './swim';
import { VIAS } from './tackle';
import type { World } from './world';

/** Bamboo to twist one rope from; untying gives it back. */
export const ROPE_COST: Bag = { bamboo: 3 };
/** Ropes in one town, and how far away a knot can be thrown, metres. */
export const ROPES_MOST = 40;
export const ROPE_THROW = 10.5;
/** Ropes are lengthened and pulled in from this near. */
const NEAR = 12;

/** Two ends on one thing. */
export const sameEnd = (a: End, b: End): boolean => a.k === b.k && (a.k === 'still' ? dist(a.at, (b as typeof a).at) < 0.4 : a.id === (b as typeof a).id);
/** Something firm within reach of a peg: nobody hangs a rope on thin air. */
function firm(w: World, at: Vec): boolean {
  const { R, phys } = w;
  const hit = phys.projectPoint(at, true, R.QueryFilterFlags.EXCLUDE_DYNAMIC | R.QueryFilterFlags.EXCLUDE_SENSORS);
  return (!!hit && dist(hit.point, at) < 0.6) || Math.abs(w.terrain.ground(at.x, at.y + 0.5, at.z) - at.y) < 0.6;
}
/** Why a rope cannot be tied there, if so. */
function unfit(g: Game, p: Player, e: End): string | undefined {
  const w = g.world;
  if (e.k === 'still') return firm(w, e.at) ? undefined : 'Chỗ này không có gì để buộc.';
  if (e.k === 'bean') return w.players.has(e.id) ? undefined : 'Không thấy bạn ấy đâu.';
  if (len(e.at) > 0.9) return 'Không buộc vào đó được.';
  if (e.k === 'item') return w.items.has(e.id) && w.items.get(e.id)!.kind !== 'bob' ? undefined : 'Không buộc vào đó được.';
  const con = w.constructs.get(e.c);
  if (!con || !w.machines.get(e.c)?.byId.has(e.id)) return 'Linh kiện này không còn ở đây.';
  // A rope can drag a thing away.
  return guarded(g, p, 'haul', con.owner);
}
const fast = (e: ReturnType<typeof endAt>): boolean => !e?.body?.isDynamic();
/** How long a rope gets when its free end is tied there: tight between two firm places, else with a little slack; from the hands on when they hold it at a length. */
function spanTo(w: World, r: Rope, p: Player, to: End): number {
  const b = endAt(w, to)!;
  const a = r.a && endAt(w, r.a);
  if (!a) return r.len;
  const d = through(w, r, b);
  if (r.pays === p.id) return fast(a) && fast(b) ? d * 0.995 : d * 1.01 + 0.08;
  return Math.max(d * 0.995, (r.hands.get(p.id) ?? r.len) + dist(gripAt(p, p.body.translation(), true), b.p));
}
const kindAt = (w: World, e: End): string | undefined => (e.k === 'part' ? w.machines.get(e.c)?.byId.get(e.id)?.kind : undefined);
/** Puts the end in hand through a pulley. It stays in the hands. */
function thread(w: World, p: Player, r: Rope, to: End & { k: 'part' }): string | undefined {
  const via = (r.via ??= []);
  if (via.some((v) => v.id === to.id)) return 'Dây đã chạy qua ròng rọc này rồi.';
  if (via.length >= VIAS) return `Một sợi dây chỉ luồn qua được ${VIAS} ròng rọc.`;
  const at = endAt(w, to)!;
  const s = through(w, r, at);
  const l = s + dist(at.p, gripAt(p, p.body.translation(), true)) + 0.3;
  if (l > ROPE_MAX) return `Dây dài nhất ${ROPE_MAX} m, chỗ này cách ${Math.round(l)} m.`;
  via.push({ c: to.c, id: to.id, s });
  if (l > r.len) r.len = r.goal = l;
  r.hands.set(p.id, Math.max(l, r.hands.get(p.id) ?? 0));
  w.ropesAt++;
  return void w.emit({ t: 'tie', at: at.p });
}

/** Ties the end in hand, or starts a new rope and leaves its other end in the hands. */
export function tie(g: Game, p: Player, to: End): string | undefined {
  const w = g.world;
  if (p.seat || p.by) return 'Tay đang bận, chưa buộc được.';
  const no = unfit(g, p, to);
  if (no) return no;
  // Rope is wound up round the middle of a drum.
  if (to.k === 'part' && kindAt(w, to) === 'winch') to = { ...to, at: v3() };
  // And a fish hangs by its mouth.
  if (to.k === 'item') {
    const it = w.items.get(to.id);
    if (it && isFish(it.kind)) to = { ...to, at: mouthOf(sizeOf(it)) };
  }
  const at = endAt(w, to)!.p;
  if (!g.near(p, at, ROPE_THROW)) return 'Xa quá, lại gần hơn.';
  const r = ropeOf(w, p);
  if (!r) {
    if (w.ropes.size >= ROPES_MOST) return `Phố đã có ${ROPES_MOST} sợi dây rồi. Gỡ bớt đã.`;
    if (!g.take(ROPE_COST)) return `Bện một sợi dây cần ${bagText(ROPE_COST)}.`;
    const l = clamp(dist(at, p.body.translation()) + 0.4, 1.2, ROPE_MAX);
    const n: Rope = { id: w.id(), len: l, goal: l, a: to, hands: new Map(), pull: 0, load: 0, slip: 0 };
    w.ropes.set(n.id, n);
    holdRope(w, p, n, l);
    n.pays = p.id;
    return void w.emit({ t: 'tie', at });
  }
  if (r.a && r.b) return 'Hai đầu dây đã buộc cả rồi.';
  if (to.k === 'part' && r.a && !r.line && kindAt(w, to) === 'pulley') return thread(w, p, r, to);
  if (r.a && sameEnd(r.a, to)) return 'Hai đầu phải buộc vào hai chỗ khác nhau.';
  const l = spanTo(w, r, p, to);
  if (l > longest(r)) return `Dây dài nhất ${longest(r)} m, chỗ này cách ${Math.round(l)} m.`;
  r.len = r.goal = Math.max(ROPE_MIN, l);
  if (r.a) r.b = to;
  else r.a = to;
  dropRope(w, p);
  w.emit({ t: 'tie', at });
}

/** Takes hold of a rope that hangs or lies within reach. */
export function grabRope(g: Game, p: Player, id: number, s: number): string | undefined {
  const w = g.world;
  const r = w.ropes.get(id);
  if (!r || r.line || p.seat || p.by || p.rope === id) return undefined;
  const me = p.body.translation();
  // Slack swings about, so the places that hold it and the length say whether hands can be there at all.
  const reach = 4;
  if (!g.near(p, me) || wayOf(w, r).some(({ p: at, s: k }) => dist(at, me) > Math.abs(k - s) + reach)) return 'Xa quá, lại gần hơn.';
  holdRope(w, p, r, clamp(s, 0.35, Math.max(0.35, r.len - (r.b ? 0.35 : 0))));
  return undefined;
}
/** Throws the loose end in hand to a friend, who catches it. */
export function passRope(g: Game, p: Player, who: number): string | undefined {
  const w = g.world;
  const r = ropeOf(w, p);
  const q = w.players.get(who);
  if (!r || !q || q === p) return undefined;
  if (r.a && r.b) return 'Hai đầu dây đã buộc cả rồi.';
  const at = q.body.translation();
  if (!g.near(p, at, ROPE_THROW)) return 'Xa quá, lại gần hơn.';
  if (q.seat || q.by || q.carry || q.haul || q.lift || q.rope) return `${q.name || 'Bạn ấy'} đang bận tay.`;
  const l = Math.max(r.len, r.a ? through(w, r, { p: at }) + 0.4 : 0);
  if (l > longest(r)) return `Dây dài nhất ${longest(r)} m, chỗ này cách ${Math.round(l)} m.`;
  const paying = r.pays === p.id;
  dropRope(w, p);
  r.len = r.goal = l;
  holdRope(w, q, r, l);
  if (paying) r.pays = q.id;
  // The rod goes along with its line, and so does the fish: whoever gave it away has both hands free for the gaff.
  const c = w.casts.get(r.id);
  if (c) {
    p.rod = false;
    q.rod = true;
    c.by = q.id;
    w.castsAt++;
  }
  return undefined;
}
/** The rope in hand keeps its length from now on, so that whatever hangs on it comes along. */
export function fixLength(g: Game, p: Player): void {
  const r = ropeOf(g.world, p);
  if (r?.pays !== p.id) return;
  r.pays = undefined;
  g.world.ropesAt++;
}
const inReach = (g: Game, p: Player, r: Rope): boolean => {
  const me = p.body.translation();
  const list = wayOf(g.world, r);
  if (r.hands.has(p.id) || !list.length) return true;
  return list.some(({ p: b }, k) => {
    const a = list[Math.max(0, k - 1)].p;
    const way = sub(b, a);
    const t = clamp(((me.x - a.x) * way.x + (me.y - a.y) * way.y + (me.z - a.z) * way.z) / Math.max(1e-6, len(way) ** 2), 0, 1);
    return g.near(p, add(a, { x: way.x * t, y: way.y * t, z: way.z * t }), NEAR + (r.b ? 0 : r.len));
  });
};
const round = (e: End | undefined, p: Player): boolean => e?.k === 'bean' && e.id === p.id;
/** Ropes on something that belongs to others are theirs to change. */
function theirs(g: Game, p: Player, r: Rope): string | undefined {
  for (const e of [r.a, r.b]) {
    const con = e?.k === 'part' ? g.world.constructs.get(e.c) : undefined;
    const no = con && guarded(g, p, 'haul', con.owner);
    if (no) return no;
  }
  return undefined;
}
/** Makes a rope shorter or longer; it is pulled in by hand, so a heavy load has to come off first. */
export function reel(g: Game, p: Player, id: number, by: number): string | undefined {
  const r = g.world.ropes.get(id);
  if (!r || r.line) return undefined;
  const no = inReach(g, p, r) ? theirs(g, p, r) : 'Xa quá, lại gần hơn.';
  if (no) return no;
  // It never gets so short that its loose end slips out of the last pulley.
  const least = r.b ? 0 : (r.via?.at(-1)?.s ?? 0) + TAIL;
  r.goal = clamp(r.goal + by, Math.max(ROPE_MIN, Math.min(r.goal, least)), ROPE_MAX);
  g.world.ropesAt++;
  return undefined;
}
/** Takes one end of a rope off what it is tied to. It is in the hands then, unless those have something else to hold. */
function loosen(g: Game, p: Player, r: Rope, end: 'a' | 'b'): string | undefined {
  const w = g.world;
  const at = endAt(w, r[end]!)?.p;
  if (!at) return undefined;
  const no = round(r[end], p) ? undefined : g.near(p, at, 4.5) ? theirs(g, p, r) : 'Xa quá, lại gần hơn.';
  if (no) return no;
  if (end === 'a') turnRound(r);
  r.b = undefined;
  w.ropesAt++;
  w.emit({ t: 'drop', at });
  if (p.seat || p.by || p.carry || p.haul || p.lift || p.rope) return undefined;
  holdRope(w, p, r, r.len);
  r.pays = p.id;
  return undefined;
}
/** Takes a rope away, or only one end of it off what that is tied to. */
export function untie(g: Game, p: Player, id: number, end?: 'a' | 'b'): string | undefined {
  const w = g.world;
  const r = w.ropes.get(id);
  if (!r || r.line) return undefined;
  // Pressed twice, it does not take the rest of the rope away.
  if (end) return r.a && r.b ? loosen(g, p, r, end) : undefined;
  // Nobody is kept on a rope: from around the own waist it always comes off.
  const no = round(r.a, p) || round(r.b, p) ? undefined : inReach(g, p, r) ? theirs(g, p, r) : 'Xa quá, lại gần hơn.';
  if (no) return no;
  for (const who of [...r.hands.keys()]) {
    const b = w.players.get(who);
    if (b) dropRope(w, b);
  }
  w.ropes.delete(id);
  w.ropesAt++;
  if (!g.sandbox) g.give(ROPE_COST);
  w.emit({ t: 'drop', at: { ...p.body.translation() } });
  return undefined;
}
/** Parts are taken away: a rope that is tied to nothing else goes back into the bag. */
export function foldRopes(g: Game, gone: ReadonlySet<number>): void {
  const w = g.world;
  for (const r of [...w.ropes.values()]) {
    const ends = [r.a, r.b].filter((e): e is End => !!e);
    if (r.hands.size || !ends.length || !ends.every((e) => e.k === 'part' && gone.has(e.id))) continue;
    w.ropes.delete(r.id);
    w.ropesAt++;
    if (!g.sandbox) g.give(ROPE_COST);
  }
}

/** What beans and loads have done with a rope so far, for the things worth finding out. */
interface Feats {
  /** Where a slide began, by bean. */
  slide: Map<number, Vec>;
  /** For how long two sides have been pulling, s. */
  tug: number;
  /** Lowest place of the load, and where a towed thing or an animal set out from. */
  low?: number;
  tow?: Vec;
  lead?: Vec;
  /** By pulley: its machine, where it was first, and how low it has been. */
  wheels: Map<number, { c: number; from: Vec; low: number }>;
  /** Heights of a bean and of what hangs on the other side while its feet were on the ground. */
  feet: Map<number, [me: number, load: number]>;
}
const feats = new WeakMap<Rope, Feats>();
/** Metres of a slide, a hoist, a tow and a walk that count, height of a kite above the ground, seconds of a tug of war. */
const SLIDE = 8;
const HOIST = 4;
const TOW = 20;
const WALK = 10;
const KITE = 4;
const TUG = 3;
/** Metres along a cable, up on its own pulley, and up while something heavier goes down. */
const CABLE = 10;
const HALF = 2;
const RISE = 2.5;

/** Notices what is done with ropes. Runs every sixth tick. */
export function stepRoping(g: Game, dt: number): void {
  const w = g.world;
  for (const r of w.ropes.values()) {
    if (r.line) continue;
    let f = feats.get(r);
    if (!f) feats.set(r, (f = { slide: new Map(), tug: 0, wheels: new Map(), feet: new Map() }));
    slides(g, r, f);
    pulls(g, r, f, dt);
    for (const e of [r.a, r.b]) if (e) loads(g, r, f, e);
    if (r.via?.length) geared(g, r, f);
  }
}
/** What only pulleys can do. */
function geared(g: Game, r: Rope, f: Feats): void {
  const w = g.world;
  const ends = [r.a, r.b].map((e) => e && endAt(w, e));
  const line = ends.every((e) => e && fast(e)) && ![r.a, r.b].some((e) => e && kindAt(w, e) === 'winch');
  for (const v of r.via!) {
    // Its machine may have broken in this very tick.
    const at = onPart(w, v)?.p;
    const m = w.machines.get(v.c);
    if (!at || !m || m.anchored) continue;
    let was = f.wheels.get(v.id);
    if (was?.c !== v.c) f.wheels.set(v.id, (was = { c: v.c, from: { ...at }, low: at.y }));
    if (line && Math.hypot(at.x - was.from.x, at.z - was.from.z) > CABLE) g.discover('cable');
    was.low = Math.min(was.low, at.y);
    if (!line && at.y - was.low > HALF && r.pull > TAUT && r.pull < m.bodyOf(m.byId.get(v.id)!).mass() * 9.81 * 0.75) g.discover('half');
  }
  for (const [k, e] of [r.a, r.b].entries()) {
    const load = ends[k];
    if (!e || !load?.body?.isDynamic() || e.k === 'bean') continue;
    for (const id of [...r.hands.keys(), ...[r.a, r.b].flatMap((o) => (o?.k === 'bean' ? [o.id] : []))]) {
      const p = w.players.get(id);
      const y = p?.body.translation().y ?? 0;
      const was = f.feet.get(id);
      if (p?.grounded || !was) f.feet.set(id, [y, load.p.y]);
      else if (y - was[0] > RISE && was[1] - load.p.y > RISE * 0.6) g.discover('weight');
    }
  }
}
function slides(g: Game, r: Rope, f: Feats): void {
  for (const id of [...f.slide.keys()]) if (!r.hands.has(id)) f.slide.delete(id);
  if (!r.a || !r.b) return;
  for (const id of r.hands.keys()) {
    const p = g.world.players.get(id);
    if (!p || !hangs(p)) {
      f.slide.delete(id);
      continue;
    }
    const at = p.body.translation();
    const from = f.slide.get(id);
    if (!from) f.slide.set(id, { ...at });
    else if (dist(from, at) > SLIDE) g.discover('zipline');
  }
}
function pulls(g: Game, r: Rope, f: Feats, dt: number): void {
  const beans = [...r.hands.keys(), ...[r.a, r.b].flatMap((e) => (e?.k === 'bean' ? [e.id] : []))].flatMap((id) => g.world.players.get(id) ?? []);
  const against = (p: Player, q: Player): boolean => p.input.mx * q.input.mx + p.input.mz * q.input.mz < -0.3;
  const tugs = beans.length > 1 && r.pull > 150 && beans.every((p) => p.grounded && beans.some((q) => against(p, q)));
  f.tug = tugs ? f.tug + dt : 0;
  if (f.tug > TUG) g.discover('tug');
}
function loads(g: Game, r: Rope, f: Feats, e: End): void {
  const w = g.world;
  if (e.k === 'item') {
    const it = w.items.get(e.id);
    if (!it || !r.hands.size || it.held) return;
    const p = w.itemPos(e.id);
    f.low = Math.min(f.low ?? p.y, p.y);
    if (p.y - f.low > HOIST) g.discover('hoist');
    if (!isCritter(it.kind)) return;
    f.lead ??= { ...p };
    if (dist(f.lead, p) > WALK) g.discover('lead', undefined, `${cargoDef(it.kind).name} đi theo dây, dù không chắc nó có đồng ý không.`);
  } else if (e.k === 'part') {
    const o = e === r.a ? r.b : r.a;
    // It may have burst in this very tick.
    const p = endAt(w, e)?.p;
    if (!p || o?.k !== 'part' || o.c === e.c || w.ridden(e.c)) return;
    f.tow ??= { ...p };
    if (dist(f.tow, p) > TOW) g.discover('tow');
  } else if (e.k === 'bean') {
    const p = w.players.get(e.id);
    if (!p?.glide || p.leash < TAUT) return;
    const at = p.body.translation();
    if (at.y - Math.max(0, w.terrain.at(at.x, at.z)) > KITE) g.discover('kite');
  }
}

/** What a saved town remembers of a rope: ends on goods and beans come loose. */
export interface RopeSave {
  len: number;
  a: End;
  b?: End;
  via?: { c: number; id: number }[];
}
const lasts = (e?: End): e is End => e?.k === 'part' || e?.k === 'still';
export function saveRopes(w: World): RopeSave[] {
  return [...w.ropes.values()].flatMap((r) => {
    // Kites hang on their rack again by the next visit.
    if (r.line) return [];
    const via = (r.via ?? []).map(({ c, id }) => ({ c, id }));
    const [a, b] = lasts(r.a) ? [r.a, lasts(r.b) ? r.b : undefined] : [lasts(r.b) ? r.b : undefined, undefined];
    if (a !== r.a) via.reverse();
    return a ? [{ len: r.len, a, b, ...(via.length && { via }) }] : [];
  });
}
/** Machines get new numbers when a town is loaded; their parts keep theirs, and ropes find them by that. */
export function loadRopes(w: World, list: readonly RopeSave[]): void {
  for (const s of list) {
    const r: Rope = { id: w.id(), len: s.len, goal: s.len, a: s.a, b: s.b, via: [], hands: new Map(), pull: 0, load: 0, slip: 0 };
    if (!endAt(w, s.a)) continue;
    for (const v of s.via ?? []) {
      const at = endAt(w, { k: 'part', ...v, at: v3() });
      if (at) r.via!.push({ ...v, s: Math.min(s.len, through(w, r, at)) });
    }
    w.ropes.set(r.id, r);
  }
  w.ropesAt++;
}
