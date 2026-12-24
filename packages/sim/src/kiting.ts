import type { Cargo, KiteKind } from './cargo';
import { guarded } from './deeds';
import { fairOf } from './fair';
import type { Game } from './game';
import { windOn, chimes, KITES, lineOf, noteOf, SINGS, type Kite } from './kite';
import { LINE_MAX } from './line';
import { clamp, dist, len, v3, type Vec } from './math';
import type { Player } from './players';
import { bound, farEnd, gripAt, holdRope, TAUT, type Rope } from './rope';
import { FAIR, fairAt, fairOn } from './terrain';
import { dayAt } from './weather';
import type { World } from './world';

/**
 * The rack beside the festival ground, towards the road: anybody takes a kite there and brings it back. From there one runs against the wind
 * across the ground in the afternoon, and over the grass on the other side at night, when it blows out to sea.
 * Where its middle is, in the frame of the ground, and the way it faces; which kind hangs how far to the right of that and how high, m.
 */
export const KITE_RACK = { a: 13.8, b: 4.6, yaw: FAIR.yaw - Math.PI / 2 } as const;
export const RACK_SLOTS: readonly { kind: KiteKind; right: number; up: number }[] = [
  { kind: 'kite_ca', right: -1.4, up: 1.5 },
  { kind: 'kite_sao', right: 0, up: 2.1 },
  { kind: 'kite_den', right: 1.4, up: 1 },
];
/** Its posts, to both sides of the middle, and how high they are, m. */
const POSTS = [-2.2, 2.2] as const;
const POST = 1.6;
/** So many are out at once at most. One that nobody cares for goes back to the rack after so long, s; one that is tied to something, later. */
export const KITES_MOST = 10;
const LOST = 90;
const LEFT = 600;
/** How near one has to be to the rack, and to a line or a kite to take hold of it, m. */
const AT_RACK = 4;
const REACH = 4;
/** A tossed kite has so much line at first, m more than there is way, and hands let it run out by itself where it pulls, until there is so much of it, m: from there on the wind is strong enough to stand in. */
const LOOSE = 2.5;
export const LINE_FREE = 18;
/** High is this far above the hands that hold it, m, for so long, s. */
export const KITE_HIGH = 40;
const HOLDS = 30;
/** Launched by two when it is this high so soon after the one let it go, m and s. */
const RISES = 15;
const SOON = 40;
/** How far the wind has to pull something by the line of a kite, m, and for how long a jump on it lasts, s. */
const TOWS = 15;
const HOP = 1.7;
/** Two flutes are heard together within this, m, and have to sound together for so long, s. */
export const TOGETHER = 90;
const SOUNDS = 2.5;
/** On summer evenings the first kites that stay up high are worth so much, Xu. */
const PRIZE = 20;
const PRIZES = 3;
/** Whoever holds the line of a kite that lightning hits is black in the face for so long, s. */
const SINGED = 90;

/** Where a kind of kite hangs on the rack. */
export function rackAt(kind: KiteKind): Vec {
  const { right, up } = RACK_SLOTS.find((s) => s.kind === kind)!;
  const p = fairAt(KITE_RACK.a, KITE_RACK.b + right);
  return v3(p.x, FAIR.h + up, p.z);
}
/** Whether a place is at the rack or right before it, m to spare. */
export function byRack(x: number, z: number, m = 0): boolean {
  const { a, b } = fairOn(x, z);
  return Math.abs(a - KITE_RACK.a) < 1.3 + m && Math.abs(b - KITE_RACK.b) < 2.7 + m;
}
export function layRack(w: World): void {
  for (const right of POSTS) {
    const p = fairAt(KITE_RACK.a, KITE_RACK.b + right);
    w.addStatic(v3(p.x, FAIR.h + POST / 2, p.z), v3(0.05, POST / 2, 0.05), 0, true);
  }
}
const busy = (p: Player): boolean => !!(p.seat || p.by || p.carry || p.rope || p.haul || p.lift);
const reelOf = (w: World, r: Rope): Cargo | undefined => (r.b?.k === 'item' ? [w.items.get(r.b.id)].find((i) => i?.kind === 'spool') : undefined);
/** The kite whose reel that is. */
export const kiteOn = (w: World, reel: number): number => [...w.kites.values()].find((k) => ((e) => e?.k === 'item' && e.id === reel)(lineOf(w, k.id)?.b))?.id ?? 0;

function wind(w: World, k: Kite, long: number): Rope {
  const { tear, eases } = KITES[k.kind];
  const l = clamp(long, 1.2, LINE_MAX);
  const r: Rope = { id: w.id(), len: l, goal: l, a: { k: 'item', id: k.id, at: v3() }, hands: new Map(), pull: 0, load: 0, slip: 0, line: { tear, eases } };
  w.ropes.set(r.id, r);
  k.rope = r.id;
  w.ropesAt++;
  return r;
}
/** The line is wound up, and its reel with it. */
function unwind(w: World, k: Kite): void {
  const r = lineOf(w, k.id);
  k.rope = 0;
  k.hand = undefined;
  if (!r) return;
  const reel = reelOf(w, r);
  for (const id of r.hands.keys()) {
    const p = w.players.get(id);
    if (p) w.letGo(p);
  }
  w.ropes.delete(r.id);
  w.ropesAt++;
  if (reel) w.removeItem(reel.id);
}
/** Back to the rack. */
function home(w: World, k: Kite): void {
  unwind(w, k);
  w.kites.delete(k.id);
  w.removeItem(k.id);
}

/** Takes a kite from the rack, or hangs the one in the arms there again. */
export function takeKite(g: Game, p: Player, kind: KiteKind): string | undefined {
  const w = g.world;
  const at = rackAt(kind);
  if (p.seat || p.by) return undefined;
  // One reaches up to those that hang high.
  if (!g.near(p, { ...at, y: p.body.translation().y }, AT_RACK)) return 'Xa quá, lại gần giá diều.';
  const had = w.kites.get(p.carry);
  if (had) {
    home(w, had);
    w.emit({ t: 'drop', at });
    if (had.kind === kind) return undefined;
  }
  // One that it left lying about somewhere goes back first.
  for (const k of [...w.kites.values()]) {
    const r = lineOf(w, k.id);
    if (k.of === p.id && !w.items.get(k.id)?.held && !r?.hands.size && (!r?.b || reelOf(w, r))) home(w, k);
  }
  if (w.kites.size >= KITES_MOST) return 'Giá hết diều rồi. Chờ bạn trả lại một con đã.';
  const me = p.body.translation();
  const it = w.spawnItem(kind, v3(me.x, me.y + 0.5, me.z));
  w.kites.set(it.id, { id: it.id, kind, rope: 0, full: 0, still: 0, up: false, by: 0, of: p.id, idle: 0, high: 0, top: 0 });
  w.hold(p, it.id);
  return void w.emit({ t: 'grab', at });
}

/** Takes the line of a kite into the hands: from a friend who has the kite in the arms, from what it is tied to, or its reel off the ground. */
export function takeLine(g: Game, p: Player, id: number): string | undefined {
  const w = g.world;
  const k = w.kites.get(id);
  const it = w.items.get(id);
  if (!k || !it || p.seat || p.by || it.held === p.id) return undefined;
  const r = lineOf(w, id);
  if (r?.hands.has(p.id)) return undefined;
  if (r?.hands.size) return 'Bạn khác đang cầm sợi dây này.';
  const at = r ? farEnd(w, r) : w.itemPos(id);
  if (!at || !g.near(p, at, REACH)) return 'Xa quá, lại gần hơn.';
  if (!r) {
    const n = wind(w, k, dist(at, p.body.translation()) + 0.4);
    holdRope(w, p, n, n.len);
    n.pays = p.id;
    return undefined;
  }
  const con = r.b?.k === 'part' ? w.constructs.get(r.b.c) : undefined;
  const no = con && guarded(g, p, 'haul', con.owner);
  if (no) return no;
  const reel = reelOf(w, r);
  // Caught while the kite still runs away with it.
  if (reel && k.up && len(w.itemBody(reel.id)!.linvel()) > 1) g.discover('kite_run');
  r.b = undefined;
  if (reel) w.removeItem(reel.id);
  holdRope(w, p, r, r.len);
  return undefined;
}

/** Lightning runs down the wet line, as it did for Franklin: into the cells of what that is tied to, or into whoever holds it. Of the kite nothing is left. */
export function struckKite(g: Game, id: number, wh: number): void {
  const w = g.world;
  const k = w.kites.get(id);
  const r = k && lineOf(w, id);
  if (!k || !r) return;
  const m = r.b?.k === 'part' ? w.machines.get(r.b.c) : undefined;
  const got = m ? m.charge(wh) : 0;
  if (got > 1) w.dirty.add(m!.con.id);
  for (const who of [...r.hands.keys()]) {
    const p = w.players.get(who);
    if (!p) continue;
    p.dust = { k: 'soot', s: SINGED };
    const v = p.body.linvel();
    p.body.setLinvel(v3(v.x, 6, v.z), true);
    p.jumpLock = 0.2;
  }
  home(w, k);
  if (!g.discover('kite_bolt', undefined, got > 1 ? `Sét chạy theo dây ướt xuống tận pin và nạp ${Math.round(got)} Wh.` : undefined)) g.note(0, 'bad', 'Sét đánh cháy mất con diều!', got > 1 ? `Pin ở đầu dây được nạp ${Math.round(got)} Wh.` : undefined);
}
/** Whoever had it in the arms has let go: the line stays in the hands, or in those of a friend who has walked off with it. */
function freed(w: World, k: Kite, it: Cargo): void {
  const p = w.players.get(k.by);
  const r = lineOf(w, k.id);
  if (r) {
    const who = r.hands.keys().next().value;
    if (who !== undefined && who !== k.by) k.pair = { at: w.time };
    if (r.pays !== undefined) r.pays = void w.ropesAt++;
    r.line!.until = LINE_FREE;
    return;
  }
  if (!p || it.fixed || busy(p)) return;
  const tossed = !!it.flung && w.time - it.flung.t < 0.4;
  const n = wind(w, k, dist(w.itemPos(k.id), gripAt(p, p.body.translation(), true)) + (tossed ? LOOSE : 0.4));
  holdRope(w, p, n, n.len);
  if (tossed) n.line!.until = LINE_FREE;
  else n.pays = p.id;
}
/** Nobody holds the line any more: its reel falls down where the hands were, and the kite drags it along. */
function letFly(w: World, k: Kite, r: Rope): void {
  const from = farEnd(w, r);
  if (from) {
    k.hand = r.b ? undefined : from;
    return;
  }
  // What it was tied to is gone, reel and all.
  if (!k.hand) return unwind(w, k);
  const it = w.spawnItem('spool', k.hand);
  k.hand = undefined;
  r.b = { k: 'item', id: it.id, at: v3() };
  w.ropesAt++;
}

/** The wind has it now, until it comes down somewhere. */
function tore(g: Game, k: Kite): void {
  k.rope = 0;
  k.hand = undefined;
  if (k.last && g.world.players.has(k.last)) g.note(k.last, 'bad', 'Đứt dây diều!', 'Diều trôi theo gió rồi rơi xuống đâu đó. Chạy theo nhặt lại được.');
}

interface Evening {
  day: number;
  won: number[];
}
const evenings = new WeakMap<Game, Evening>();
const singing = new WeakMap<Game, number>();
/** Up there for long enough. */
function stands(g: Game, k: Kite, p: Player): void {
  g.discover('kite_up');
  const w = g.world;
  const fair = fairOf(w.time, w.wish);
  if (fair?.kind !== 'kite' || !fair.on) return;
  const { day } = dayAt(w.time);
  let e = evenings.get(g);
  if (e?.day !== day) evenings.set(g, (e = { day, won: [] }));
  if (e.won.length >= PRIZES || e.won.includes(p.id)) return;
  e.won.push(p.id);
  g.xu += PRIZE;
  g.changed = true;
  g.note(0, 'good', `Diều của ${p.name} đứng gió trên ${KITE_HIGH} m!`, `Hội thả diều thưởng phố ${PRIZE} Xu.`);
}
/** What a kite does with whoever holds its line, and with what that is tied to. */
function feats(g: Game, k: Kite, r: Rope, dt: number): void {
  const w = g.world;
  const from = farEnd(w, r);
  if (!from) return;
  const rise = k.up ? w.itemPos(k.id).y - from.y : 0;
  const p = w.players.get(r.hands.keys().next().value ?? 0);
  k.last = p?.id ?? k.last;
  k.high = rise > KITE_HIGH && p ? k.high + dt : 0;
  if (p && k.high >= HOLDS && k.high - dt < HOLDS) stands(g, k, p);
  if (p && rise > k.top) k.top = rise;
  if (Math.floor(w.time / 3) !== Math.floor((w.time - dt) / 3) && k.top > (g.stats.kite ?? 0) + 1) {
    g.stats.kite = Math.floor(k.top);
    g.changed = true;
  }
  if (k.pair && w.time - k.pair.at > SOON) k.pair = undefined;
  if (k.pair && rise > RISES) {
    k.pair = undefined;
    g.discover('kite_two');
  }
  if (p && p.air > HOP && bound(p) && !p.swim) g.discover('kite_hop');
  if (r.b?.k !== 'part' || r.pull < TAUT) return void (k.tow = r.b ? k.tow : undefined);
  k.tow ??= { ...from };
  if (Math.hypot(from.x - k.tow.x, from.z - k.tow.z) > TOWS && !w.ridden(r.b.c)) g.discover('kite_tow');
}
/** Two flutes in the sky that go together. */
function chord(g: Game, dt: number): void {
  const w = g.world;
  const all = [...w.kites.values()].flatMap((k) => {
    const r = lineOf(w, k.id);
    const p = w.itemPos(k.id);
    return r && k.kind === 'kite_sao' && k.up && len(windOn(w, p, w.itemBody(k.id)!.linvel())) > SINGS ? [{ p, n: noteOf(r.len) }] : [];
  });
  const on = all.some((x, i) => all.slice(0, i).some((y) => chimes(x.n, y.n) && dist(x.p, y.p) < TOGETHER));
  const t = on ? (singing.get(g) ?? 0) + dt : 0;
  singing.set(g, t);
  if (t > SOUNDS) g.discover('kite_chord');
}

/** Who holds what of every kite. Runs twenty times a second. */
export function stepKiting(g: Game, dt: number): void {
  const w = g.world;
  // A reel whose line has torn is worth nothing.
  for (const it of [...w.items.values()]) if (it.kind === 'spool' && !kiteOn(w, it.id)) w.removeItem(it.id);
  for (const k of [...w.kites.values()]) {
    const it = w.items.get(k.id);
    if (!it) continue;
    if (it.held !== undefined) {
      const r = lineOf(w, k.id);
      if (r && !r.hands.size && (!r.b || reelOf(w, r))) unwind(w, k);
      Object.assign(k, { by: it.held, idle: 0, high: 0, top: 0, pair: undefined });
      continue;
    }
    if (k.by) freed(w, k, it);
    k.by = 0;
    let r = lineOf(w, k.id);
    if (!r && k.rope) tore(g, k);
    if (r) letFly(w, k, r);
    r = lineOf(w, k.id);
    if (r) feats(g, k, r, dt);
    k.idle = r?.hands.size || it.fixed ? 0 : k.idle + dt;
    if (k.idle > (r?.b && !reelOf(w, r) ? LEFT : LOST)) home(w, k);
  }
  chord(g, dt);
}
