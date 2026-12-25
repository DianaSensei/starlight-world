import type RAPIER from '@dimforge/rapier3d-compat';
import { sizeOf } from './cargo';
import { pass } from './brace';
import { cuts, over, wayLong } from './edge';
import { liftLimit } from './food';
import { LINE_LASTS, LINE_MAX, LINE_OUT, letting, lineSpring, windsIn, type Line } from './line';
import { add, addScaled, clamp, dist, dot, len, qConj, rotate, scale, sub, v3, type Vec } from './math';
import { isGear } from './parts';
import { PLAYER_KG, PLAYER_STAND, type Player } from './players';
import { ease, meets, WINCH_PULL, winds, yields, type Via } from './tackle';
import type { World } from './world';

/** What one end of a rope is tied to. Offsets are in the frame of the body they are on. */
export type End =
  | { k: 'part'; c: number; id: number; at: Vec }
  | { k: 'item'; id: number; at: Vec }
  | { k: 'bean'; id: number }
  /** A peg in the ground, a rock, a wall. */
  | { k: 'still'; at: Vec };

export interface Rope {
  id: number;
  /** Length, metres, and the length it is being pulled in or let out to. */
  len: number;
  goal: number;
  /** How fast it gets shorter, m/s: by a winch at either end, and by itself. */
  flow?: { a: number; b: number; all: number };
  /** Ends that hang loose are left out. */
  a?: End;
  b?: End;
  /** Pulleys it runs through, from the first end on. */
  via?: Via[];
  /** Beans who hold on, and how far along the rope from its first end, metres. */
  hands: Map<number, number>;
  /** Bean who still pays it out on the way to the place for the other end. */
  pays?: number;
  /** Pull in the rope, N, and as players last heard of it: the weight of so many kg, in steps of five, or of a line the share of what tears it, percent. */
  pull: number;
  load: number;
  /** For how long it has been more than hands can hold, or the line of a kite, s. */
  slip: number;
  /** It has run through a winch or a pulley since friends last heard of it. */
  ran?: boolean;
  /** When somebody last took hold of it, or it came to pull on other places, and which places those are. */
  caught?: number;
  shape?: string;
  /** It is a thin line, and its first end is tied to a kite, or to a hook. */
  line?: Line;
  /** Where it bends over edges, by piece, and between which places and when that was looked up. `give`: so much longer all at once was that way than the one before. */
  bends?: Map<string, { at: number; a: Vec; b: Vec; by: Vec[]; give: number }>;
}

export const ROPE_MAX = 40;
export const ROPE_MIN = 0.8;
/** Twisted bamboo: N for each metre and share of stretch, and the pull that tears it. A long rope gives more, so it takes a harder jerk. */
const STIFF = 60_000;
export const ROPE_BREAK = 6000;
export const longest = (r: Pick<Rope, 'line'>): number => (r.line ? LINE_MAX : ROPE_MAX);
/** N for each metre that a piece of such a length is stretched. */
const springOf = (r: Rope, l: number): number => (r.line ? lineSpring(l) : STIFF / Math.max(1, l));
const DAMPING = 0.3;
/** How often all ropes are looked at in one step, and how fast a rope takes in hands that have just caught it, m/s, for this long, s. */
const ROUNDS = 6;
const TAKE_UP = 3.5;
/** It draws tight round an edge that it has just met at this speed, m/s. */
const DRAWS = 1.2;
const CATCH = 0.7;
/** A pull that means towing, N. */
const TOWS = 60;
/** Two hands hold on to this much, N. More than that runs through them, and after so long they let go, s. */
const HANDS = 900;
const SLIP = 0.4;
/** Up a rope, down a rope, and hand over hand from firm ground, in with nothing on it and with all that arms can do, and out, m/s. */
const CLIMB = 1.7;
const DOWN = 3;
const HAUL_IN: readonly [number, number] = [2.2, 1];
const PAY_OUT = 1.6;
/** A swinging bean gathers way with its legs, m/s², until it nearly comes level with the upper end. */
const PUMP = 3.6;
/** Hands on a rope that runs through them: share of the weight on them, and air in the way. */
const RUB = 0.03;
const BRAKE = 1.3;
const DRAG = 0.012;
/** They hold back by themselves before a knot, m/s², and stop this far from it, m. */
const STOP = 14;
const KNOT = 0.5;
/** The knot at a loose end, and hands, come up to a pulley no closer than this, m of rope. */
export const TAIL = 0.6;
/** A winch lets out no more rope once so much of it is slack, m: the load stands, or the loose end lies on the ground. */
const SLACK = 0.8;
/** A loose end runs down through the pulleys this fast, m/s, as long as there is slack behind them. */
const RUNS = 3;
/** Air slows a swing: share of the speed lost in a second. */
const CALM = 0.08;

interface Node {
  p: Vec;
  s: number;
  body?: RAPIER.RigidBody;
  /** Beans do not turn. */
  bean?: Player;
  slides: boolean;
  /** Tied round the waist of the bean. */
  waist?: boolean;
  /** Part that carries it, by collider, and its machine. */
  handle?: number;
  con?: number;
  /** A pulley, and a place in the middle of a machine, which its own blocks do not keep the rope from. */
  via?: Via;
  gear?: boolean;
  /** How deep goods, or a bean that hangs, reach down, m above the sea. */
  low?: number;
}
/** A piece of rope between two places that cannot slide along it. */
interface Run {
  r: Rope;
  nodes: Node[];
  /** One of several who stand and pull at the loose end: their strength adds up. */
  crew: boolean;
  /** Which way each node has to move to make the piece longer. */
  g: Vec[];
  /** How easily the places it pulls on give way to it, how far it is stretched, and what it has pulled so far in this step. */
  inv: number;
  over: number;
  sum: number;
  /** The pull of a spring with a damper, as the solver wants it: speed it asks for, and how much less for every N s it pulls. */
  ask: number;
  soft: number;
  /** The most it can pull before it runs through somebody's hands, N s. */
  most: number;
  /** Hands that let the line of a kite run out: what they hold of its pull, N s, and how much less than that asks for they get with every N s above it. */
  lets?: { n: Node; holds: number; more: number };
}

type Place = Pick<Node, 'p' | 'body' | 'bean' | 'handle' | 'con' | 'gear' | 'low'>;
/** A part by its number. Pieces that broke off, or were joined to something else, keep the numbers of their parts. */
export function onPart(w: World, e: { c: number; id: number }, off?: Vec): Place | undefined {
  let m = w.machines.get(e.c);
  if (!m?.byId.has(e.id)) {
    m = [...w.machines.values()].find((x) => x.byId.has(e.id));
    if (!m) return undefined;
    e.c = m.con.id;
  }
  const part = m.byId.get(e.id)!;
  const body = m.bodyOf(part);
  return { p: off ? add(m.posOf(part), rotate(body.rotation(), off)) : m.posOf(part), body, handle: m.handle(part), con: e.c, gear: isGear(part.kind) };
}
/** Where an end is right now; nothing when what it was tied to is gone. */
export function endAt(w: World, e: End): Place | undefined {
  if (e.k === 'still') return { p: e.at };
  if (e.k === 'item') {
    const body = w.itemBody(e.id);
    const at = body?.translation();
    return body && at && { p: add(at, rotate(body.rotation(), e.at)), body, low: at.y - sizeOf(w.items.get(e.id)!) };
  }
  if (e.k === 'bean') {
    const bean = w.players.get(e.id);
    return bean && held(w, bean, false);
  }
  return onPart(w, e, e.at);
}
/** The tip of a rod, from the middle of whoever holds it, m, and how much line is always left below it. */
export const TIP = { ahead: 1.45, up: 1 } as const;
export const DANGLES = 1;
/** Hands in front of a standing bean, above one that hangs; round the waist of one that is tied on. The line of a rod begins at its tip. */
export function gripAt(bean: Pick<Player, 'grounded' | 'swim' | 'face'> & { angles?: boolean }, at: Vec, holds: boolean, up = 0): Vec {
  if (!holds) return add(at, v3(0, -0.05, 0));
  if (bean.angles) return add(at, v3(Math.sin(bean.face) * TIP.ahead, TIP.up + up * 0.6, Math.cos(bean.face) * TIP.ahead));
  return bean.grounded || bean.swim ? add(at, v3(Math.sin(bean.face) * 0.42, 0.02 + up, Math.cos(bean.face) * 0.42)) : add(at, v3(0, 0.44, 0));
}
/** Pulls a rope in from firm ground. */
export const pulls = (p: Player): boolean => !!p.rope && p.grounded && p.input.roll;
/** How far hands go up when what they pull in is this close, metres: that brings it over an edge. */
export const raised = (left: number): number => 0.9 * clamp((3.2 - left) / 1.6, 0, 1);
/** A bean pulls with its whole body, or with whatever has hold of it: a seat, a clamp, a friend. */
function held(w: World, bean: Player, holds: boolean, depth = 0): Pick<Node, 'p' | 'body' | 'bean' | 'low'> {
  const at = bean.body.translation();
  const p = gripAt(bean, at, holds, bean.up);
  const by = bean.seat ?? bean.by;
  if (by && 'c' in by) {
    const m = w.machines.get(by.c);
    const part = m?.byId.get(by.p);
    if (m && part) return { p, body: m.bodyOf(part) };
  }
  const friend = by && 'who' in by ? w.players.get(by.who) : undefined;
  return friend && depth < 8 ? { ...held(w, friend, holds, depth + 1), p } : { p, body: bean.body, bean, low: hangs(bean) ? at.y - PLAYER_STAND : undefined };
}
/** The offset that keeps a point of the world where it is on a body. */
export const offsetOn = (body: RAPIER.RigidBody, from: Vec, at: Vec): Vec => rotate(qConj(body.rotation()), sub(at, from));

/** From this pull on a bean feels the rope that is tied to it, N. */
export const TAUT = 20;
export const ropeOf = (w: World, p: Player): Rope | undefined => (p.rope ? w.ropes.get(p.rope) : undefined);
/** Hangs on a rope with nothing underfoot. Nobody hangs on the line of a kite. */
export const hangs = (p: Player): boolean => !!p.rope && !p.line && !p.grounded && !p.swim && !p.by && !p.seat;
/** What a bean has in its hands or round its waist moves it. The line of a kite does only while it pulls. */
export const bound = (p: Player): boolean => p.leash > TAUT || (!!p.rope && (!p.line || Math.max(...(p.tug ?? [0])) > TAUT));
/** Goods with a rope tied to them. */
export const tied = (w: World, item: number): boolean => [...w.ropes.values()].some((r) => [r.a, r.b].some((e) => e?.k === 'item' && e.id === item));
/**
 * How hard the feet of a bean with a rope in its hands can push off, m/s². Legs that already run the way they push have
 * less left to give, and those dragged backwards give a little more, so two sides of equal strength come to a stop.
 */
export const pullOff = (p: Player, pace = 0): number => ((liftLimit(p) * 9.81 * 1.2) / PLAYER_KG) * clamp(1 - 0.75 * pace, 0.25, 1.2);

export function holdRope(w: World, p: Player, r: Rope, s: number): void {
  w.letGo(p);
  p.rope = r.id;
  p.line = !!r.line;
  p.angles = !!r.line?.drag;
  p.flow = 0;
  p.flown = undefined;
  r.hands.set(p.id, clamp(s, 0, r.len));
  r.slip = 0;
  r.caught = w.time;
  w.ropesAt++;
  w.emit({ t: 'grab', at: { ...p.body.translation() } });
}
/** A bean that has come down a rope to the ground lets go by itself. */
export function arrive(w: World, p: Player): void {
  const from = p.slid;
  p.slid = undefined;
  if (p.rope && from !== undefined && w.time - from > 0.5) dropRope(w, p);
}
/** Opens the hands. Whoever hangs jumps off, higher near the top, and keeps the speed of the swing. */
export function dropRope(w: World, p: Player, leap = false): void {
  const r = ropeOf(w, p);
  p.rope = p.up = p.flow = 0;
  p.line = p.angles = false;
  p.tug = undefined;
  if (!r) return;
  if (r.line && p.input.roll) p.winds = true;
  const s = r.hands.get(p.id) ?? 0;
  r.hands.delete(p.id);
  if (r.pays === p.id) r.pays = undefined;
  w.ropesAt++;
  if (!leap || p.grounded || p.swim) return;
  const v = p.body.linvel();
  const top = nodesOf(w, r).some((n) => Math.abs(n.s - s) < 1.4);
  p.body.setLinvel(v3(v.x, Math.max(v.y, 0) + (top ? 6.4 : 3.2), v.z), true);
  p.jumpLock = 0.2;
  if (Math.hypot(v.x, v.z) > 5) {
    const at = p.body.translation();
    p.flown = { x: at.x, z: at.z, at: w.time, by: '' };
  }
}

/** How far somebody on foot may walk away from a line that is tight between two firm places, metres. */
const STRAY = 2.4;
/** On foot the hands only rest on such a line, unless it runs above them and lifts the bean. */
function rests(w: World, r: Rope, p: Player, a: Node, b: Node, hand: Vec): boolean {
  const way = sub(b.p, a.p);
  const t = clamp(dot(sub(hand, a.p), way) / Math.max(1e-6, dot(way, way)), 0, 1);
  const on = addScaled(a.p, way, t);
  if (on.y > hand.y + 0.2) return false;
  r.hands.set(p.id, clamp(a.s + t * (b.s - a.s), a.s + 0.35, Math.max(a.s + 0.35, b.s - 0.35)));
  r.caught = w.time;
  if (Math.hypot(on.x - hand.x, on.z - hand.z) > STRAY) dropRope(w, p);
  return true;
}
function nodesOf(w: World, r: Rope): Node[] {
  const a = r.a && endAt(w, r.a);
  const b = r.b && endAt(w, r.b);
  /** Ends and pulleys, in order. */
  const firm: Node[] = [];
  if (a) firm.push({ ...a, s: 0, slides: false, waist: r.a!.k === 'bean' });
  for (const via of r.via ?? []) {
    const at = onPart(w, via);
    if (at) firm.push({ ...at, s: via.s, slides: true, via });
  }
  if (b) firm.push({ ...b, s: r.len, slides: false, waist: r.b!.k === 'bean' });
  const out: Node[] = [];
  let k = 0;
  for (const [id, s] of [...r.hands].sort((x, y) => x[1] - y[1])) {
    const bean = w.players.get(id);
    if (!bean) continue;
    while (k < firm.length && firm[k].s <= s && (firm[k].slides || firm[k].s < r.len || !b)) out.push(firm[k++]);
    const n = { ...held(w, bean, true), s, slides: !!a && !!b && hangs(bean) && !bean.input.roll };
    if (a && b && bean.grounded && !a.body?.isDynamic() && !b.body?.isDynamic() && k > 0 && k < firm.length && rests(w, r, bean, firm[k - 1], firm[k], n.p)) continue;
    out.push(n);
  }
  out.push(...firm.slice(k));
  // Nothing holds the rope beyond the last pulley: there it runs freely.
  while (out[out.length - 1]?.via) out.pop();
  return out;
}

/** Takes up rope at one end, or lets it out there. */
function wind(w: World, r: Rope, at: 'a' | 'b', by: number): void {
  const d = r.len - clamp(r.len - by, ROPE_MIN, longest(r));
  if (!d) return;
  r.len -= d;
  r.goal = r.len;
  const moved = (s: number): number => clamp(at === 'a' ? s - d : s, 0, r.len);
  for (const [id, s] of r.hands) r.hands.set(id, Math.max(0.35, moved(s)));
  for (const v of r.via ?? []) v.s = moved(v.s);
  r.ran = true;
}
/** The places that hold a rope, from its first end on, and how far along it each of them is. */
export function wayOf(w: World, r: Rope): { p: Vec; s: number }[] {
  const at = (p: Vec | undefined, s: number): { p: Vec; s: number }[] => (p ? [{ p, s }] : []);
  return [...at(r.a && endAt(w, r.a)?.p, 0), ...(r.via ?? []).flatMap((v) => at(onPart(w, v)?.p, v.s)), ...at(r.b && endAt(w, r.b)?.p, r.len)];
}
/** Where a line leads to from its kite: what it is tied to, or the hands that hold it. */
export function farEnd(w: World, r: Rope): Vec | undefined {
  const p = w.players.get(r.hands.keys().next().value ?? 0);
  return p ? held(w, p, true).p : r.b && endAt(w, r.b)?.p;
}
/** Way of the rope from its first end through all its pulleys to a place, metres. */
export function through(w: World, r: Rope, to: Place): number {
  const list = [r.a && endAt(w, r.a), ...(r.via ?? []).map((v) => onPart(w, v)), to].filter((x): x is Place => !!x);
  return list.slice(1).reduce((sum, n, k) => sum + wayLong(list[k].p, bendsOf(w, r, `way${k}`, list[k], n), n.p), 0);
}
/** A loose end that nobody holds is pulled out through the pulleys, or runs down by its own weight when there is slack behind them. */
function runsOut(w: World, r: Rope, dt: number): void {
  if (r.b || r.pays !== undefined) return;
  const last = Math.max(0, ...r.hands.values());
  const from = r.a && endAt(w, r.a);
  let [at, gone] = [from?.p, 0];
  for (const v of r.via ?? []) {
    const p = onPart(w, v)!.p;
    if (at) gone += dist(at, p);
    at = p;
    if (v.s < last) continue;
    const was = v.s;
    v.s = Math.max(gone, r.hands.size ? was : was - RUNS * dt);
    if (Math.abs(v.s - was) > 1e-3) r.ran = true;
    if (v.s < r.len) continue;
    r.via = r.via!.filter((x) => x.s < r.len);
    w.ropesAt++;
    return w.emit({ t: 'drop', at: p });
  }
}
/** Nothing pulls what hangs on the rope any further. */
const jammed = (w: World, r: Rope): boolean => !!r.via?.length && meets([r.a && endAt(w, r.a), ...r.via.map((v) => onPart(w, v)), r.b && endAt(w, r.b)].filter((x): x is Place => !!x));
/** The winch at this end has pulled the loose end, or somebody who holds on, up to a pulley. */
function stuck(r: Rope, at: 'a' | 'b'): boolean {
  const near = (s: number): boolean => !!r.via?.some((v) => ((d) => d >= 0 && d < TAIL)(at === 'a' ? s - v.s : v.s - s));
  return r.hands.size ? [...r.hands.values()].some(near) : at === 'a' && !r.b && near(r.len);
}
/** So much rope is out at this end already that nothing pulls on it. */
function slack(w: World, r: Rope, at: 'a' | 'b'): boolean {
  if (r.pull > TAUT) return false;
  if (!r.b && !r.hands.size) {
    const v = r.via?.at(-1);
    const p = (v ? onPart(w, v) : endAt(w, r.a!))!.p;
    return r.len - (v?.s ?? 0) > p.y - w.terrain.ground(p.x, p.y, p.z) + SLACK;
  }
  const nodes = nodesOf(w, r);
  if (at === 'b') nodes.reverse();
  // Up to the next place that has hold of it.
  const k = nodes.findIndex((n, i) => i > 0 && !n.slides);
  const way = nodes.slice(1, k + 1).reduce((sum, n, i) => sum + dist(nodes[i].p, n.p), 0);
  return k > 0 && Math.abs(nodes[k].s - nodes[0].s) > way + SLACK;
}
/** Its second end becomes the first one. */
export function turnRound(r: Rope): void {
  [r.a, r.b] = [r.b, r.a];
  for (const [id, s] of r.hands) r.hands.set(id, r.len - s);
  r.via = r.via?.reverse().map((v) => ({ ...v, s: r.len - v.s }));
}

/** Looks after ends, hands and length. False when the rope is no more. */
function tend(w: World, r: Rope, dt: number): boolean {
  for (const k of ['a', 'b'] as const) {
    const e = r[k];
    if (!e || endAt(w, e)) continue;
    r[k] = undefined;
    w.ropesAt++;
  }
  if (r.via?.some((v) => !onPart(w, v))) {
    r.via = r.via.filter((v) => onPart(w, v));
    w.ropesAt++;
  }
  // Without its kite a line is nothing.
  if (r.line && !r.a) r.b = release(w, r);
  if (!r.a && r.b) turnRound(r);
  if (!r.a) r.via = undefined;
  for (const id of [...r.hands.keys()]) {
    if (w.players.get(id)?.rope === r.id) continue;
    r.hands.delete(id);
    w.ropesAt++;
  }
  if (r.pays !== undefined && !r.hands.has(r.pays)) r.pays = undefined;
  if (!r.a && !r.hands.size) {
    w.ropes.delete(r.id);
    w.ropesAt++;
    return false;
  }
  if (r.via?.length) runsOut(w, r, dt);
  const flow = (r.flow ??= { a: 0, b: 0, all: 0 });
  for (const k of ['a', 'b'] as const) {
    const e = r[k];
    const reels = e?.k === 'part' ? winds(w, e.c, e.id, r.pull) : 0;
    const want = r.line ? Math.min(reels, windsIn(r.line, r.pull)) : reels;
    // Whatever is caught somewhere stops the drum at once.
    if (flow[k] > 0 && r.pull > WINCH_PULL) flow[k] = 0;
    flow[k] = (want > 0 && (jammed(w, r) || stuck(r, k))) || (want < 0 && slack(w, r, k)) ? 0 : ease(flow[k], want, dt);
    if (flow[k]) wind(w, r, k, flow[k] * dt);
  }
  if (r.ran && w.tick % 6 === 0) {
    r.ran = false;
    w.ropesAt++;
  }
  const by = r.pays === undefined ? undefined : w.players.get(r.pays);
  if (r.line && by?.input.roll) r.pays = undefined;
  if (by && r.a && r.pays !== undefined) {
    const l = clamp(through(w, r, held(w, by, true)) + 0.4, 1.2, longest(r));
    if (Math.abs(l - r.len) > 0.02) {
      r.len = r.goal = l;
      r.hands.set(by.id, l);
      if (w.tick % 6 === 0) w.ropesAt++;
    }
  } else if (r.goal !== r.len && (r.goal > r.len || r.pull < HANDS)) {
    const old = r.len;
    const less = r.len - r.goal;
    flow.all = ease(flow.all, clamp(less * 5, -PAY_OUT, 0.9), dt);
    r.len = Math.abs(less) < 0.01 ? r.goal : r.len - flow.all * dt;
    for (const [id, s] of r.hands) if (s > r.len || s === old) r.hands.set(id, r.len);
    if (w.tick % 6 === 0 || r.len === r.goal) w.ropesAt++;
  } else flow.all = 0;
  return true;
}

/** From these hands to a knot there is at least this much rope, m, and to the hands of a friend room for both. */
const apart = (n: Node): number => (n.bean && !n.waist ? 1 : 0.35);
/** One step up a rope that hangs, or down: up is where the higher one of the holds next to these hands is. */
function climb(nodes: readonly Node[], i: number, r: Rope, by: number): number {
  const [back, ahead] = [nodes[i - 1], nodes[i + 1]];
  const { s, p } = nodes[i];
  const way = back && (!ahead || back.p.y >= ahead.p.y) ? -1 : 1;
  if (by > 0 && ((way < 0 ? back : ahead)?.p.y ?? -99) < p.y) return s;
  const lo = back ? Math.min(s, back.s + apart(back)) : 0;
  const hi = ahead ? Math.max(s, ahead.s - apart(ahead)) : r.len;
  return clamp(s + way * by, lo, hi);
}
/** Legs help a swing up to here: 1 for a low one, 0 for one that comes level with the hold above it. */
function swings(p: Player, up: Vec): number {
  const at = p.body.translation();
  const v = p.body.linvel();
  const l = Math.max(0.5, dist(up, at));
  const high = ((v.x * v.x + v.y * v.y + v.z * v.z) / 19.62 + at.y - up.y + l) / l;
  return clamp((0.95 - high) / 0.25, 0, 1);
}
/** Where a piece of rope bends over an edge. Looked up again when its ends have moved, or now and then. */
function bendsOf(w: World, r: Rope, key: string, a: Place, b: Place): Vec[] {
  // Inside a machine it goes its own way.
  if (a.con !== undefined && a.con === b.con) return [];
  const was = r.bends?.get(key);
  const age = was ? w.tick - was.at : 99;
  if (was && age < 60 && (age < 5 || (dist(was.a, a.p) < 0.05 && dist(was.b, b.p) < 0.05))) return was.by;
  const own = [a, b].flatMap((n) => (n.gear && n.handle !== undefined ? [n.handle] : []));
  let by = over(w, a.p, b.p, a.low, b.low, own);
  // A load that swings in under a floor still hangs over its edge.
  if (was?.by.length && cuts(w, by, a.p, b.p, own)) by = was.by;
  const give = was ? gives(w, r, key) + Math.max(0, wayLong(a.p, by, b.p) - wayLong(a.p, was.by, b.p) - 0.02) : 0;
  (r.bends ??= new Map()).set(key, { at: w.tick, a: { ...a.p }, b: { ...b.p }, by, give });
  return by;
}
/** A rope that gets round something does not jerk: it is as much longer for a moment as its way is, and draws in from there. */
const gives = (w: World, r: Rope, key: string): number => {
  const e = r.bends?.get(key);
  return e ? Math.max(0, e.give - (DRAWS * (w.tick - e.at)) / 60) : 0;
};
/** Index of the first of those who stand and pull at the loose end. Each has hold of the load itself, so that it does not matter how they stand. */
function crewAt(r: Rope, nodes: readonly Node[]): number {
  let i = nodes.length;
  // A hop does not take anybody out of it.
  const stands = (n: Node): boolean => !!n.bean && !n.waist && !n.bean.swim && n.bean.air < 0.35;
  if (r.a && !r.b) while (i > 1 && stands(nodes[i - 1])) i--;
  return i;
}
/** For every place that cannot slide after the first: its number, and the nodes of the piece of rope that leads to it. */
function piecesOf(r: Rope, nodes: readonly Node[]): [number, Node[]][] {
  const crew = crewAt(r, nodes);
  const out: [number, Node[]][] = [];
  let first = 0;
  for (let i = 1; i < nodes.length; i++) {
    if (nodes[i].slides) continue;
    // Each of a crew has hold of the load itself.
    out.push([i, i > crew ? [...nodes.slice(first, crew), nodes[i]] : nodes.slice(first, i + 1)]);
    if (i < crew) first = i;
  }
  return out;
}
/** Hands that take hold, or come to pull on another place than before, have as much rope on either side as there is way to go. */
function fit(w: World, r: Rope, nodes: readonly Node[]): void {
  const all = piecesOf(r, nodes);
  const way = all.map(([, list]) => list.slice(1).reduce((sum, n, k) => sum + wayLong(list[k].p, bendsOf(w, r, keyOf(list[k], n), list[k], n), n.p), 0));
  all.forEach(([, list], k) => {
    const n = list[list.length - 1];
    if (k < all.length - 1 || !r.b) n.s = Math.max(n.s, list[0].s + way[k]);
  });
  if (r.b) {
    for (let k = all.length - 1; k > 0; k--) all[k][1][0].s = Math.min(all[k][1][0].s, nodes[all[k][0]].s - way[k]);
    if (r.a && all.length > 1 && nodes[all[0][0]].s < way[0]) {
      // Too short for that: every piece is stretched alike.
      const whole = way.reduce((sum, l) => sum + l, 0);
      let gone = 0;
      for (let k = 0; k < all.length - 1; k++) nodes[all[k][0]].s = (r.len * (gone += way[k])) / whole;
    }
  } else r.len = r.goal = clamp(Math.max(r.len, ...nodes.map((n) => n.s)), ROPE_MIN, longest(r));
  for (const n of nodes) if (n.bean && !n.waist) r.hands.set(n.bean.id, Math.min(n.s, r.len));
  r.caught = w.time;
  w.ropesAt++;
}
const keyOf = (a: Node, b: Node): string => [a, b].map((n) => (n.via ? `v${n.via.id}` : (n.bean?.id ?? 0))).join();
/** After every pull a bell takes its rope back through the hands, or it could not swing. */
const rings = (w: World, r: Rope): boolean => [r.a, r.b].some((e) => e?.k === 'part' && w.partAt(onPart(w, e)?.handle ?? -1)?.kind === 'bell');
/** Hands move along the rope: up, down, or pulling something in from firm ground. */
function work(w: World, r: Rope, p: Player, nodes: readonly Node[], dt: number): void {
  const s = r.hands.get(p.id)!;
  let next = s;
  const both = !!r.a && !!r.b;
  const i = nodes.findIndex((n) => n.bean === p && !n.waist);
  const hold = nodes[Math.min(i, crewAt(r, nodes)) - 1];
  const [back, ahead] = p.tug ?? [0, 0];
  // Share of what arms can do that is on them.
  const load = Math.abs(back - ahead) / (liftLimit(p) * 9.81 * 1.15);
  const strong = load < 1;
  p.up += clamp((hold && !hold.via && !r.b && pulls(p) ? raised(s - hold.s) : 0) - p.up, -2.5 * dt, strong ? 1.2 * dt : 0);
  if (hangs(p)) {
    // Arms get slower the harder the rope pulls on them, in a fast swing or against a wall.
    const arms = clamp((4.5 - Math.abs(back - ahead) / (PLAYER_KG * 9.81)) / 2.3, 0, 1);
    if (!both && r.pays !== p.id && (p.input.jump || p.input.roll)) next = climb(nodes, i, r, p.input.jump ? CLIMB * arms * dt : -DOWN * dt);
    const inp = p.input;
    const l = Math.hypot(inp.mx, inp.mz);
    if (!both) p.body.setLinvel(scale(p.body.linvel(), 1 - CALM * dt), true);
    const [one, two] = [nodes[i - 1], nodes[i + 1]];
    const top = one && (!two || one.p.y >= two.p.y) ? one : two;
    if (l > 0.1 && top && !(both && !inp.roll)) p.body.applyImpulse(scale(v3(inp.mx, 0, inp.mz), (PUMP * PLAYER_KG * dt * swings(p, top.p)) / Math.max(1, l)), true);
  } else if (r.pays !== p.id) {
    // The rest of the rope runs out through the hands, or it comes in towards them as fast as arms can.
    const hauls = p.input.roll && (!p.swim || !!r.line);
    const stops = hauls && (!strong || jammed(w, r));
    // Nobody pushes the line of a kite out: it runs by itself as soon as hands let it.
    const out = !r.line && (p.input.slow || (load > 0.08 && rings(w, r)));
    const pace = r.line ? windsIn(r.line, Math.abs(back - ahead)) * (p.angles && hold ? clamp((s - hold.s) / 3, 0.35, 1) : 1) : HAUL_IN[0] + (HAUL_IN[1] - HAUL_IN[0]) * load;
    p.flow = ease(p.flow, stops ? 0 : hauls ? -pace : out ? PAY_OUT : 0, dt);
    if (p.flow > 0) {
      next = Math.min(both ? Math.max(s, r.len) : longest(r), s + p.flow * dt);
      // At its end more is taken from the coil.
      if (next > r.len) r.len = r.goal = next;
    } else if (p.flow < 0 && !stops) {
      // Towards the side that pulls harder.
      const up = i > 0 && (back >= ahead || i === nodes.length - 1);
      next = up ? Math.max(hold.s + (p.angles ? DANGLES : 0.6), s + p.flow * dt) : i < nodes.length - 1 ? Math.min(nodes[i + 1].s - 0.6, s - p.flow * dt) : s;
    }
  }
  if (next === s) return;
  // What comes in of a line is wound on its reel, and from now on hands decide what goes out.
  if (r.line) [r.len, r.goal, r.line.until] = [next, next, undefined];
  r.hands.set(p.id, next);
  if (w.tick % 6 === 0) w.ropesAt++;
}

const speed = (n: Node): Vec => (!n.body?.isDynamic() ? v3() : n.bean ? n.body.linvel() : n.body.velocityAtPoint(n.p));
/** A rope that is stretched by more than hands can hold runs through them, as fast as its ends part. How much of it does in one step. */
function runThrough(r: Rope, n: Node, way: number, over: number, l: number, parts: number, dt: number): number {
  // The line of a kite they never let slip, unless they mean to.
  const by = r.line ? 0 : Math.min(over - (HANDS * Math.max(1, l)) / STIFF, parts * dt);
  if (by <= 0) return 0;
  n.s = clamp(n.s + way * by, 0, ROPE_MAX);
  r.hands.set(n.bean!.id, n.s);
  // The coil gives more, unless its other end is tied to something.
  if (!r.b && n.s > r.len) r.len = r.goal = n.s;
  return by;
}
function letsOut(w: World, r: Rope, n: Node, by: number): void {
  n.s = Math.min(longest(r), n.s + by);
  if (n.bean) r.hands.set(n.bean.id, n.s);
  if (n.s > r.len) r.len = r.goal = n.s;
  if (w.tick % 6 === 0 && by > 1e-4) w.ropesAt++;
}
function runsOf(w: World, r: Rope, nodes: Node[], fresh: boolean, dt: number): Run[] {
  const out: Run[] = [];
  const crew = crewAt(r, nodes);
  for (const [i, list] of piecesOf(r, nodes)) {
    let l = Math.max(0.3, list[list.length - 1].s - list[0].s);
    let more = 0;
    // Over an edge it is longer than straight through the ground. A slack rope does not need to know.
    if (list.some((n) => n.body) && !list.some((n) => n.slides && n.bean) && list.slice(1).reduce((sum, n, k) => sum + dist(list[k].p, n.p), 0) > l * 0.45)
      for (let k = list.length - 1; k > 0; k--) {
        const key = keyOf(list[k - 1], list[k]);
        const by = bendsOf(w, r, key, list[k - 1], list[k]);
        if (by.length) more += gives(w, r, key);
        list.splice(k, 0, ...by.map((p): Node => ({ p, s: 0, slides: true })));
      }
    const legs = list.slice(1).map((n, k) => sub(n.p, list[k].p));
    const total = legs.reduce((sum, d) => sum + len(d), 0);
    const units = legs.map((d) => scale(d, 1 / Math.max(len(d), 1e-6)));
    // Beads stay in order and know how far along they are.
    let gone = 0;
    for (let k = 1; k < list.length - 1; k++) {
      gone += len(legs[k - 1]);
      const { bean, via } = list[k];
      const even = list[0].s + (l * gone) / Math.max(total, 1e-6);
      // Slack stays on the side of a pulley where it is, as long as there is rope enough on the other one.
      list[k].s = via && total <= l ? clamp(via.s, list[0].s + gone, list[0].s + l - total + gone) : even;
      if (bean) r.hands.set(bean.id, list[k].s);
      if (!via) continue;
      if (Math.abs(via.s - list[k].s) > 0.004 && w.tick % 6 === 0) w.ropesAt++;
      via.s = list[k].s;
    }
    l += more;
    if (total <= l) continue;
    const g = list.map((_, k) => sub(units[k - 1] ?? v3(), units[k] ?? v3()));
    const hands = [list[list.length - 1], list[0]].find((n) => n.bean && !n.waist);
    if (hands) l += runThrough(r, hands, hands === list[0] ? -1 : 1, total - l, l, list.reduce((sum, n, k) => sum + dot(g[k], speed(n)), 0), dt);
    const inv = yields(list, g);
    const over = total - l;
    const k = springOf(r, l);
    const c = inv > 0 ? 2 * DAMPING * Math.sqrt(k / inv) : 0;
    const back = (over * k) / (c + dt * k);
    // A line that is let out is longer at the end of this very step, by as much as it pulls: that keeps it from jerking.
    const reel = hands ?? (r.line?.drag && r.b ? list[list.length - 1] : undefined);
    const holds = r.line && reel && letting(r.line, l, hands?.bean!.input);
    const lets = holds === undefined ? undefined : { n: reel!, holds: holds * dt, more: 1 / (r.line!.eases * dt) };
    out.push({ r, nodes: list, crew: i >= crew, g, inv, over, sum: 0, ask: !r.line && (fresh || hands) ? Math.min(TAKE_UP, back) : back, soft: 1 / (dt * (c + dt * k)), most: hands && !r.line ? HANDS * dt : Infinity, lets });
  }
  return out;
}

/** Ropes pull what they are tied to, never push. A light load is held as by a stiff rope, a heavy or a fast one stretches it. */
export function stepRopes(w: World, dt: number): void {
  if (!w.ropes.size) return;
  const runs: Run[] = [];
  const all: [Rope, Node[]][] = [];
  for (const r of [...w.ropes.values()]) {
    if (!tend(w, r, dt)) continue;
    const nodes = nodesOf(w, r);
    const shape = r.pays === undefined && !nodes.some((n) => n.slides && n.bean) ? `${crewAt(r, nodes)} ${nodes.map((n) => (n.via ? `v${n.via.id}` : (n.bean?.id ?? 0))).join()}` : undefined;
    if (shape && nodes.length > 1 && r.shape !== shape && r.hands.size) fit(w, r, nodes);
    r.shape = shape;
    // A bean may hold a rope that is tied round its own waist.
    const hands = nodes.filter((n) => n.bean && !n.waist && r.hands.has(n.bean.id));
    for (const n of hands) work(w, r, n.bean!, nodes, dt);
    for (const n of hands) n.s = r.hands.get(n.bean!.id)!;
    all.push([r, nodes]);
    runs.push(...runsOf(w, r, nodes, r.caught !== undefined && w.time - r.caught < CATCH, dt));
  }
  for (const p of w.players.values()) p.yank = undefined;
  const parting = (run: Run): number => run.nodes.reduce((sum, n, k) => sum + dot(run.g[k], speed(n)), 0);
  for (let i = 0; i < ROUNDS; i++)
    for (const run of runs) {
      if (run.inv <= 0) continue;
      const by = parting(run) + run.ask - run.soft * run.sum;
      let next = clamp(run.sum + by / (run.inv + run.soft), 0, run.most);
      const { holds, more } = run.lets ?? { holds: Infinity, more: 0 };
      if (next > holds) next = run.sum + (by + more * (holds - run.sum)) / (run.inv + run.soft + more);
      const j = next - run.sum;
      run.sum = next;
      if (Math.abs(j) < 1e-7) continue;
      run.nodes.forEach((n, k) => {
        if (!n.body?.isDynamic()) return;
        const imp = scale(run.g[k], -j);
        if (n.bean) {
          n.body.applyImpulse(imp, true);
          n.bean.yank = addScaled(n.bean.yank ?? v3(), imp, 1 / PLAYER_KG);
        } else n.body.applyImpulseAtPoint(imp, n.p, true);
      });
    }
  for (const p of w.players.values()) {
    if (p.rope) p.tug = [0, 0];
    p.leash = p.leash > 1 ? p.leash * 0.9 : 0;
  }
  const peak = new Map<Rope, number>();
  const crews = new Map<Rope, number>();
  for (const run of runs) {
    const pull = run.inv > 0 ? run.sum / dt : springOf(run.r, run.nodes[run.nodes.length - 1].s - run.nodes[0].s) * run.over;
    if (run.lets) letsOut(w, run.r, run.lets.n, clamp((pull - run.lets.holds / dt) / run.r.line!.eases, 0, run.r.line!.runs ?? LINE_OUT) * dt);
    if (run.crew) crews.set(run.r, (crews.get(run.r) ?? 0) + pull);
    peak.set(run.r, Math.max(peak.get(run.r) ?? 0, run.crew ? crews.get(run.r)! : pull));
    if (pull > TOWS) unbrake(w, run);
    run.nodes.forEach((n, k) => {
      // What hangs from a block weighs on it: scales feel it and beams bend.
      if (n.handle !== undefined && run.g[k].y > 0) w.addWeight(n.handle, (run.g[k].y * pull) / 9.81);
      if (n.handle !== undefined) pluck(w, run, k, pull);
      if (!n.bean) return;
      if (n.waist) n.bean.leash = Math.max(n.bean.leash, pull);
      pass(w, n.bean, scale(run.g[k], -pull * dt));
      // Hands that slide carry the bean, not the pull along the rope.
      if (n.bean.tug && !n.waist) n.bean.tug[k ? 0 : 1] = n.slides ? len(run.g[k]) * pull : pull;
      // Feet leave the ground when the rope carries more than the bean weighs. They dig in as hard as its hands can pull.
      if (-run.g[k].y * pull > (PLAYER_KG * 1.05 + (n.waist ? 0 : liftLimit(n.bean))) * 9.81 && n.bean.grounded) n.bean.jumpLock = Math.max(n.bean.jumpLock, 0.08);
      if (n.slides && hangs(n.bean)) rub(w, n.bean, run, k, pull, dt);
    });
  }
  for (const [r, nodes] of all) {
    r.pull += ((peak.get(r) ?? 0) - r.pull) * 0.35;
    if (r.pull < 1) r.pull = 0;
    if (r.line) r.slip = r.pull > r.line.tear ? r.slip + dt * (r.pull / r.line.tear) ** 2 : Math.max(0, r.slip - dt);
    if (r.line ? r.slip > (r.line.lasts ?? LINE_LASTS) : r.pull > ROPE_BREAK) snap(w, r, nodes);
    else if (r.line) continue;
    else if (r.hands.size) grips(w, r, dt);
  }
  // Loads are told in steps, so that a still rope sends nothing.
  if (w.tick % 6 === 0)
    for (const [r] of all) {
      // Of a line everybody hears what share of its strength is used, in percent.
      const much = r.line ? (r.pull / r.line.tear) * 100 : r.pull / 9.81;
      if (Math.abs(much - r.load) < (r.line ? 2 : 3.5)) continue;
      r.load = r.line ? Math.round(much) : Math.round(much / 5) * 5;
      w.ropesAt++;
    }
}

/** A bell with a rope tied to it swings. Whoever pulls hardest at the other end rings it. */
function pluck(w: World, run: Run, k: number, pull: number): void {
  const n = run.nodes[k];
  const p = w.partAt(n.handle!);
  const m = p?.kind === 'bell' && !n.via ? w.machines.get(n.con!) : undefined;
  if (!p || !m) return;
  const by = run.nodes.find((x) => x.bean && !x.waist);
  m.bells.tug(m.rotOf(p), p, scale(run.g[k], -pull), by?.bean!.id, by && dist(by.p, n.p));
}
/** A parked machine holds on to the ground, unless somebody on foot or at the wheel of another one tows it. */
function unbrake(w: World, run: Run): void {
  const { nodes } = run;
  const [a, b] = [nodes[0], nodes[nodes.length - 1]];
  for (const [n, o] of [[a, b], [b, a]]) {
    const m = n.con === undefined ? undefined : w.machines.get(n.con);
    if (!m || o.con === n.con || w.ridden(m.con.id)) continue;
    if ((o.bean?.grounded && !o.waist) || (o.con !== undefined && (w.ridden(o.con) || (o.gear && !m.anchored)))) m.towed = w.time + 0.5;
  }
}
/** A bean on a rope between two places runs down it; hands hold back a little, or pull towards the higher end. */
function rub(w: World, p: Player, run: Run, k: number, pull: number, dt: number): void {
  p.slid ??= w.time;
  const along = sub(run.nodes[k + 1].p, run.nodes[k - 1].p);
  const t = scale(along, 1 / Math.max(len(along), 1e-6));
  const v = dot(p.body.linvel(), t);
  const rise = Math.sign(t.y) || 1;
  if (p.input.jump) {
    const want = rise * CLIMB;
    p.body.applyImpulse(scale(t, clamp((want - v) * PLAYER_KG, -260 * dt, 260 * dt)), true);
    return;
  }
  const { nodes } = run;
  const next = (by: number): Node => {
    let i = k + by;
    while (nodes[i].bean && nodes[i].slides) i += by;
    return nodes[i];
  };
  const left = (v > 0 ? next(1).s - nodes[k].s : nodes[k].s - next(-1).s) - KNOT;
  const most = Math.sqrt(2 * STOP * Math.max(0, left));
  const rubs = ((RUB * len(run.g[k]) * pull) / PLAYER_KG + DRAG * v * v) * dt;
  const back = Math.min(Math.abs(v), Math.max(rubs, Math.min(Math.abs(v) - most, STOP * 3 * dt)));
  p.body.applyImpulse(scale(t, -Math.sign(v) * back * PLAYER_KG), true);
}
/** Hands that hold more than they can open after a moment. */
function grips(w: World, r: Rope, dt: number): void {
  let most = 0;
  let who: Player | undefined;
  for (const id of r.hands.keys()) {
    const p = w.players.get(id);
    const f = p?.tug ? Math.abs(p.tug[0] - p.tug[1]) : 0;
    if (p && f > most) [most, who] = [f, p];
    // Holding fast on a slope takes grip, not strength.
    if (p && hangs(p) && p.input.roll && r.a && r.b) p.body.setLinvel(scale(p.body.linvel(), 1 - clamp(BRAKE * dt, 0, 1)), true);
  }
  r.slip = most > HANDS * 0.98 ? r.slip + dt : 0;
  if (r.slip < SLIP || !who) return;
  w.emit({ t: 'drop', at: { ...who.body.translation() } });
  dropRope(w, who);
}
/** Out of all hands. */
function release(w: World, r: Rope): undefined {
  for (const id of [...r.hands.keys()]) {
    const p = w.players.get(id);
    if (p?.rope === r.id) dropRope(w, p);
  }
  r.hands.clear();
}
function snap(w: World, r: Rope, nodes: readonly Node[]): void {
  const mid = nodes.length > 1 ? addScaled(nodes[0].p, sub(nodes[nodes.length - 1].p, nodes[0].p), 0.5) : nodes[0].p;
  release(w, r);
  w.ropes.delete(r.id);
  w.ropesAt++;
  w.emit({ t: 'snap', at: mid, rope: r.id });
}
/** A bean who is somewhere else at once takes no rope along. */
export function loosen(w: World, p: Player): void {
  dropRope(w, p);
  for (const r of w.ropes.values())
    for (const k of ['a', 'b'] as const) {
      const e = r[k];
      if (e?.k !== 'bean' || e.id !== p.id) continue;
      r[k] = undefined;
      w.ropesAt++;
    }
}
