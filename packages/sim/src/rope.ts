import type RAPIER from '@dimforge/rapier3d-compat';
import { givesWay } from './afloat';
import { sizeOf } from './cargo';
import { pass } from './brace';
import { over, wayLong } from './edge';
import { liftLimit } from './food';
import { add, addScaled, clamp, dist, dot, len, qConj, rotate, scale, sub, v3, type Vec } from './math';
import { PLAYER_KG, PLAYER_STAND, type Player } from './players';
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
  /** Ends that hang loose are left out. */
  a?: End;
  b?: End;
  /** Beans who hold on, and how far along the rope from its first end, metres. */
  hands: Map<number, number>;
  /** Bean who still pays it out on the way to the place for the other end. */
  pays?: number;
  /** Pull in the rope, N, and as players last heard of it: the weight of so many kg, in steps of five. */
  pull: number;
  load: number;
  /** For how long it has been more than hands can hold, s. */
  slip: number;
  /** When somebody last took hold of it, or it came to pull on other places, and which places those are. */
  caught?: number;
  shape?: string;
  /** Where it bends over edges, by piece, and between which places and when that was looked up. */
  bends?: Map<string, { at: number; a: Vec; b: Vec; by: Vec[] }>;
}

export const ROPE_MAX = 40;
export const ROPE_MIN = 0.8;
/** Twisted bamboo: N for each metre and share of stretch, and the pull that tears it. A long rope gives more, so it takes a harder jerk. */
const STIFF = 60_000;
export const ROPE_BREAK = 6000;
const DAMPING = 0.3;
/** How often all ropes are looked at in one step, and how fast a rope takes in hands that have just caught it, m/s, for this long, s. */
const ROUNDS = 6;
const TAKE_UP = 3.5;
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
  /** How easily the ends give way to it, how far it is stretched, and what it has pulled so far in this step. */
  inv: number;
  over: number;
  sum: number;
  /** The pull of a spring with a damper, as the solver wants it: speed it asks for, and how much less for every N s it pulls. */
  ask: number;
  soft: number;
  /** The most it can pull before it runs through somebody's hands, N s. */
  most: number;
}

/** Where an end is right now; nothing when what it was tied to is gone. */
export function endAt(w: World, e: End): Pick<Node, 'p' | 'body' | 'bean' | 'handle' | 'con' | 'low'> | undefined {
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
  let m = w.machines.get(e.c);
  if (!m?.byId.has(e.id)) {
    // Pieces that broke off, or were joined to something else, keep their numbers.
    m = [...w.machines.values()].find((x) => x.byId.has(e.id));
    if (!m) return undefined;
    e.c = m.con.id;
  }
  const part = m.byId.get(e.id)!;
  const body = m.bodyOf(part);
  return { p: add(m.posOf(part), rotate(body.rotation(), e.at)), body, handle: m.handle(part), con: e.c };
}
/** Hands in front of a standing bean, above one that hangs; round the waist of one that is tied on. */
export function gripAt(bean: Pick<Player, 'grounded' | 'swim' | 'face'>, at: Vec, holds: boolean, up = 0): Vec {
  if (!holds) return add(at, v3(0, -0.05, 0));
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
/** Hangs on a rope with nothing underfoot. */
export const hangs = (p: Player): boolean => !!p.rope && !p.grounded && !p.swim && !p.by && !p.seat;
/** Goods with a rope tied to them. */
export const tied = (w: World, item: number): boolean => [...w.ropes.values()].some((r) => [r.a, r.b].some((e) => e?.k === 'item' && e.id === item));
/** How hard the feet of a bean with a rope in its hands can push off, m/s². */
export const pullOff = (p: Player): number => (liftLimit(p) * 9.81 * 1.2) / PLAYER_KG;

export function holdRope(w: World, p: Player, r: Rope, s: number): void {
  w.letGo(p);
  p.rope = r.id;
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
  p.rope = p.up = 0;
  p.tug = undefined;
  if (!r) return;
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
function rests(w: World, r: Rope, p: Player, a: Vec, b: Vec, hand: Vec): boolean {
  const way = sub(b, a);
  const t = clamp(dot(sub(hand, a), way) / Math.max(1e-6, dot(way, way)), 0, 1);
  const on = addScaled(a, way, t);
  if (on.y > hand.y + 0.2) return false;
  r.hands.set(p.id, clamp(t * r.len, 0.35, r.len - 0.35));
  r.caught = w.time;
  if (Math.hypot(on.x - hand.x, on.z - hand.z) > STRAY) dropRope(w, p);
  return true;
}
function nodesOf(w: World, r: Rope): Node[] {
  const out: Node[] = [];
  const a = r.a && endAt(w, r.a);
  const b = r.b && endAt(w, r.b);
  if (a) out.push({ ...a, s: 0, slides: false, waist: r.a!.k === 'bean' });
  for (const [id, s] of [...r.hands].sort((x, y) => x[1] - y[1])) {
    const bean = w.players.get(id);
    if (!bean) continue;
    const n = { ...held(w, bean, true), s, slides: !!a && !!b && hangs(bean) && !bean.input.roll };
    if (a && b && bean.grounded && !a.body?.isDynamic() && !b.body?.isDynamic() && rests(w, r, bean, a.p, b.p, n.p)) continue;
    out.push(n);
  }
  if (b) out.push({ ...b, s: r.len, slides: false, waist: r.b!.k === 'bean' });
  return out;
}

/** Looks after ends, hands and length. False when the rope is no more. */
function tend(w: World, r: Rope, dt: number): boolean {
  for (const k of ['a', 'b'] as const) {
    const e = r[k];
    if (!e || endAt(w, e)) continue;
    r[k] = undefined;
    w.ropesAt++;
  }
  if (!r.a && r.b) {
    [r.a, r.b] = [r.b, undefined];
    for (const [id, s] of r.hands) r.hands.set(id, r.len - s);
  }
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
  const by = r.pays === undefined ? undefined : w.players.get(r.pays);
  const from = by && r.a && endAt(w, r.a);
  if (by && from) {
    const to = held(w, by, true);
    const l = clamp(wayLong(from.p, bendsOf(w, r, 'pays', from, to), to.p) + 0.4, 1.2, ROPE_MAX);
    if (Math.abs(l - r.len) > 0.02) {
      r.len = r.goal = l;
      r.hands.set(by.id, l);
      if (w.tick % 6 === 0) w.ropesAt++;
    }
  } else if (r.goal !== r.len && (r.goal > r.len || r.pull < HANDS)) {
    const old = r.len;
    r.len += clamp(r.goal - r.len, -0.9 * dt, 1.6 * dt);
    for (const [id, s] of r.hands) if (s > r.len || s === old) r.hands.set(id, r.len);
    if (w.tick % 6 === 0 || r.len === r.goal) w.ropesAt++;
  }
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
function bendsOf(w: World, r: Rope, key: string, a: Pick<Node, 'p' | 'low'>, b: Pick<Node, 'p' | 'low'>): Vec[] {
  const was = r.bends?.get(key);
  const age = was ? w.tick - was.at : 99;
  if (was && age < 60 && (age < 5 || (dist(was.a, a.p) < 0.05 && dist(was.b, b.p) < 0.05))) return was.by;
  const by = over(w, a.p, b.p, a.low, b.low);
  (r.bends ??= new Map()).set(key, { at: w.tick, a: { ...a.p }, b: { ...b.p }, by });
  return by;
}
/** Index of the first of those who stand and pull at the loose end. Each has hold of the load itself, so that it does not matter how they stand. */
function crewAt(r: Rope, nodes: readonly Node[]): number {
  let i = nodes.length;
  // A hop does not take anybody out of it.
  const stands = (n: Node): boolean => !!n.bean && !n.waist && !n.bean.swim && n.bean.air < 0.35;
  if (r.a && !r.b) while (i > 1 && stands(nodes[i - 1])) i--;
  return i;
}
/** Hands that take hold, or come to pull on another place than before, have as much rope on either side as there is way to go. */
function fit(w: World, r: Rope, nodes: readonly Node[]): void {
  const from = (i: number): Node => nodes[Math.min(i, crewAt(r, nodes)) - 1];
  const way = nodes.map((n, i) => (i ? wayLong(from(i).p, over(w, from(i).p, n.p, from(i).low, n.low), n.p) : 0));
  const last = nodes.length - 1;
  for (let i = 1; i <= last; i++) if (i < last || !r.b) nodes[i].s = Math.max(nodes[i].s, from(i).s + way[i]);
  if (r.b) {
    for (let i = last - 1; i > 0; i--) nodes[i].s = Math.min(nodes[i].s, nodes[i + 1].s - way[i + 1]);
    if (r.a && last > 1 && nodes[1].s < way[1]) {
      // Too short for that: every piece is stretched alike.
      const all = way.reduce((sum, l) => sum + l, 0);
      let gone = 0;
      for (let i = 1; i < last; i++) nodes[i].s = (r.len * (gone += way[i])) / all;
    }
  } else r.len = r.goal = clamp(Math.max(r.len, ...nodes.map((n) => n.s)), ROPE_MIN, ROPE_MAX);
  for (const n of nodes) if (n.bean && !n.waist) r.hands.set(n.bean.id, Math.min(n.s, r.len));
  r.caught = w.time;
  w.ropesAt++;
}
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
  p.up += clamp((hold && !r.b && pulls(p) ? raised(s - hold.s) : 0) - p.up, -2.5 * dt, strong ? 1.2 * dt : 0);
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
  } else if (p.input.slow && !p.input.roll && r.pays !== p.id) {
    // The rest of the rope runs out through the hands; at its end more is taken from the coil.
    next = Math.min(ROPE_MAX, s + PAY_OUT * dt);
    if (both) next = Math.min(next, r.len);
    else if (next > r.len) r.len = r.goal = next;
  } else if (p.input.roll && !p.swim && r.pays !== p.id) {
    // Towards the side that pulls harder, as far as arms can.
    const up = i > 0 && (back >= ahead || i === nodes.length - 1);
    const by = (HAUL_IN[0] + (HAUL_IN[1] - HAUL_IN[0]) * load) * dt;
    if (strong) next = up ? Math.max(hold.s + 0.6, s - by) : i < nodes.length - 1 ? Math.min(nodes[i + 1].s - 0.6, s + by) : s;
  }
  if (next === s) return;
  r.hands.set(p.id, next);
  if (w.tick % 6 === 0) w.ropesAt++;
}

const speed = (n: Node): Vec => (!n.body?.isDynamic() ? v3() : n.bean ? n.body.linvel() : n.body.velocityAtPoint(n.p));
/** How easily a place gives way in a direction, 1/kg. */
function gives(n: Node, g: Vec): number {
  if (!n.body?.isDynamic()) return 0;
  return n.bean ? n.body.invMass() * dot(g, g) : givesWay(n.body, n.p, g);
}

/** A rope that is stretched by more than hands can hold runs through them, as fast as its ends part. How much of it does in one step. */
function runThrough(r: Rope, n: Node, way: number, over: number, l: number, parts: number, dt: number): number {
  const by = Math.min(over - (HANDS * Math.max(1, l)) / STIFF, parts * dt);
  if (by <= 0) return 0;
  n.s = clamp(n.s + way * by, 0, ROPE_MAX);
  r.hands.set(n.bean!.id, n.s);
  // The coil gives more, unless its other end is tied to something.
  if (!r.b && n.s > r.len) r.len = r.goal = n.s;
  return by;
}
function runsOf(w: World, r: Rope, nodes: Node[], fresh: boolean, dt: number): Run[] {
  const out: Run[] = [];
  const crew = crewAt(r, nodes);
  let first = 0;
  for (let i = 1; i < nodes.length; i++) {
    if (nodes[i].slides && i < nodes.length - 1) continue;
    const list = i > crew ? [nodes[crew - 1], nodes[i]] : nodes.slice(first, i + 1);
    first = i;
    let l = Math.max(0.3, list[list.length - 1].s - list[0].s);
    // Over an edge it is longer than straight through the ground. A slack rope does not need to know.
    if (list.length === 2 && (list[0].body || list[1].body) && dist(list[0].p, list[1].p) > l * 0.45) {
      const by = bendsOf(w, r, `${list[0].bean?.id ?? 0},${list[1].bean?.id ?? 0}`, list[0], list[1]);
      if (by.length) list.splice(1, 0, ...by.map((p): Node => ({ p, s: 0, slides: true })));
    }
    const legs = list.slice(1).map((n, k) => sub(n.p, list[k].p));
    const total = legs.reduce((sum, d) => sum + len(d), 0);
    const units = legs.map((d) => scale(d, 1 / Math.max(len(d), 1e-6)));
    // Beads stay in order and know how far along they are.
    let gone = 0;
    for (let k = 1; k < list.length - 1; k++) {
      gone += len(legs[k - 1]);
      list[k].s = list[0].s + (l * gone) / Math.max(total, 1e-6);
      const bead = list[k].bean;
      if (bead) r.hands.set(bead.id, list[k].s);
    }
    if (total <= l) continue;
    const g = list.map((_, k) => sub(units[k - 1] ?? v3(), units[k] ?? v3()));
    const hands = [list[list.length - 1], list[0]].find((n) => n.bean && !n.waist);
    if (hands) l += runThrough(r, hands, hands === list[0] ? -1 : 1, total - l, l, list.reduce((sum, n, k) => sum + dot(g[k], speed(n)), 0), dt);
    const inv = list.reduce((sum, n, k) => sum + gives(n, g[k]), 0);
    const over = total - l;
    const k = STIFF / Math.max(1, l);
    const c = inv > 0 ? 2 * DAMPING * Math.sqrt(k / inv) : 0;
    const back = (over * k) / (c + dt * k);
    out.push({ r, nodes: list, crew: i >= crew, g, inv, over, sum: 0, ask: fresh || hands ? Math.min(TAKE_UP, back) : back, soft: 1 / (dt * (c + dt * k)), most: hands ? HANDS * dt : Infinity });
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
    const shape = r.pays === undefined && !nodes.some((n) => n.slides) ? `${crewAt(r, nodes)} ${nodes.map((n) => n.bean?.id ?? 0).join()}` : undefined;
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
      const next = clamp(run.sum + (parting(run) + run.ask - run.soft * run.sum) / (run.inv + run.soft), 0, run.most);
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
    const pull = run.inv > 0 ? run.sum / dt : (STIFF / Math.max(1, run.nodes[run.nodes.length - 1].s - run.nodes[0].s)) * run.over;
    if (run.crew) crews.set(run.r, (crews.get(run.r) ?? 0) + pull);
    peak.set(run.r, Math.max(peak.get(run.r) ?? 0, run.crew ? crews.get(run.r)! : pull));
    if (pull > TOWS) unbrake(w, run);
    run.nodes.forEach((n, k) => {
      // What hangs from a block weighs on it: scales feel it and beams bend.
      if (n.handle !== undefined && run.g[k].y > 0) w.addWeight(n.handle, (run.g[k].y * pull) / 9.81);
      if (!n.bean) return;
      if (n.waist) n.bean.leash = Math.max(n.bean.leash, pull);
      pass(w, n.bean, scale(run.g[k], -pull * dt));
      // Hands that slide carry the bean, not the pull along the rope.
      if (n.bean.tug && !n.waist) n.bean.tug[k ? 0 : 1] = n.slides ? len(run.g[k]) * pull : pull;
      // Feet leave the ground when the rope carries more than the bean weighs.
      if (-run.g[k].y * pull > PLAYER_KG * 9.81 * 1.05 && n.bean.grounded) n.bean.jumpLock = Math.max(n.bean.jumpLock, 0.08);
      if (n.slides && hangs(n.bean)) rub(w, n.bean, run, k, pull, dt);
    });
  }
  for (const [r, nodes] of all) {
    r.pull += ((peak.get(r) ?? 0) - r.pull) * 0.35;
    if (r.pull < 1) r.pull = 0;
    if (r.pull > ROPE_BREAK) snap(w, r, nodes);
    else if (r.hands.size) grips(w, r, dt);
  }
  // Loads are told in steps, so that a still rope sends nothing.
  if (w.tick % 6 === 0)
    for (const [r] of all) {
      const kg = r.pull / 9.81;
      if (Math.abs(kg - r.load) < 3.5) continue;
      r.load = Math.round(kg / 5) * 5;
      w.ropesAt++;
    }
}

/** A parked machine holds on to the ground, unless somebody on foot or at the wheel of another one tows it. */
function unbrake(w: World, run: Run): void {
  const { nodes } = run;
  const [a, b] = [nodes[0], nodes[nodes.length - 1]];
  for (const [n, o] of [[a, b], [b, a]]) {
    const m = n.con === undefined ? undefined : w.machines.get(n.con);
    if (!m || o.con === n.con || w.ridden(m.con.id)) continue;
    if ((o.bean?.grounded && !o.waist) || (o.con !== undefined && w.ridden(o.con))) m.towed = w.time + 0.5;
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
  const left = (v > 0 ? nodes[nodes.length - 1].s - nodes[k].s : nodes[k].s - nodes[0].s) - KNOT;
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
function snap(w: World, r: Rope, nodes: readonly Node[]): void {
  const mid = nodes.length > 1 ? addScaled(nodes[0].p, sub(nodes[nodes.length - 1].p, nodes[0].p), 0.5) : nodes[0].p;
  for (const id of r.hands.keys()) {
    const p = w.players.get(id);
    if (p) dropRope(w, p);
  }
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
