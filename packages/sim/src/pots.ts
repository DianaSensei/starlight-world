import type { Toll } from './bell';
import { fairOf } from './fair';
import type { Game } from './game';
import { clamp, dist, makeRng, v3, type Vec } from './math';
import { PLAYER_STAND, type Player, type PlayerInput } from './players';
import { FAIR, fairAt, inFair } from './terrain';
import { dayAt } from './weather';
import { placeOf } from './tug';
import type { World } from './world';

/*
 * The old game of a village feast: a bean with a cloth over its eyes and a stick in its hands is turned round, and then has to find
 * five clay pots that hang from a beam. What is in them can be heard; the others see it, and call out the way.
 * The set is hung in a new order while the bean is being turned, so nobody can know beforehand where the money is.
 */

/** Pots on the beam, where their middle is on the festival ground, from one to the next, and how high the beam is, m. */
export const POTS = 5;
export const POTS_A = 6.4;
export const POTS_B = 3;
export const POTS_APART = 1.25;
export const BEAM = 2.6;
/** The two posts, along the ground. */
export const POSTS = [3.3, 9.5] as const;
const CORDS = [0.42, 0.3, 0.5, 0.34, 0.46] as const;
/** From the neck of a pot to its middle, m. */
const DEEP = 0.33;

export type PotKind = 'xu' | 'sweets' | 'flour' | 'water' | 'soot' | 'bell' | 'hen';
export interface Pot {
  k: PotKind;
  /** World time at which it breaks or broke, 0 while it is whole. */
  t: number;
  /** Its last push: when, how it hung then, rad, and how fast it went, rad/s, both along the ground (`a`) and across it (`b`). */
  at: number;
  la: number;
  lb: number;
  a: number;
  b: number;
}
export interface Cloth {
  who: number;
  /** When it went on, when it comes off at the latest, and swings that are left. */
  from: number;
  until: number;
  swings: number;
}
/** What everybody is told. */
export interface PotsState {
  /** When this set was hung. */
  hung: number;
  pots: Pot[];
  /** Two at most. */
  cloths: Cloth[];
}
interface Blind extends Cloth {
  /** The last swing: when the stick comes down and which way, on which pot (-1 for none), and whether that is over. */
  swing: { at: number; yaw: number; i: number; over: boolean };
  /** The last word of a friend, and when. */
  told?: { w: number; who: number; at: number };
  /** The children: the word each of them would say, since when, and what it said last and when. */
  kids: { w: number; since: number; said: number; at: number }[];
}
export interface Pots extends PotsState {
  cloths: Blind[];
  /** Hung for the evening of a feast, with something good inside. */
  feast: boolean;
}

/** The others turn the bean round for so long, and then it may look for so long, s. */
export const TURNS = 2.4;
export const SEEKS = 45;
export const SWINGS = 3;
/** From the key until the stick is down, from one swing to the next, and until the cloth comes off after the last one, s. */
export const DOWN = 0.26;
const NEXT = 0.75;
const LIFTS = 1.1;
/** With cloth and stick there is no hand left for these. */
export const NO_HANDS: ReadonlySet<string> = new Set(['grab', 'throw', 'lift', 'haul', 'rope', 'tie', 'reel', 'use', 'mine', 'scoop', 'snow', 'place', 'row', 'stamp', 'remove', 'beat', 'tug', 'kite', 'line', 'rod', 'cast']);
/** A pot this far ahead and this far beside the way the bean looks is hit; one a little further off only gets a push, m. */
const AHEAD = [0.1, 1.6] as const;
const BESIDE = 0.46;
const BRUSH = { ahead: [-0.3, 2.1], beside: 0.95 } as const;
/** Where one takes the cloth, how near one has to be, and where the two children stand, m. */
const STAND_B = -1.2;
export const STANDS: readonly Vec[] = [5.2, 7.6].map((a) => onGround(a, STAND_B));
const REACH = 2.4;
export const CALLERS = [{ name: 'Bống', ...onGround(2, 0.8) }, { name: 'Tèo', ...onGround(10.8, 0.8) }] as const;
/** Further from the ground than this, the search is over, m. */
const STRAY = 2.5;
/** A new set hangs so long after the last cloth came off, s. */
const TIDY = 9;
/** Steps of one who does not see: a share of careful ones. */
const GROPES = 0.7;

/** What friends call: the number goes over the wire. */
export const WORDS = ['Trái', 'Phải', 'Tới', 'Lùi', 'Quay lại', 'Đập!'] as const;
const [LEFT, RIGHT, ON, BACK, ROUND, HIT] = [0, 1, 2, 3, 4, 5];
/** What Tèo makes of the truth. */
const LIES = [RIGHT, LEFT, HIT, ON, ON, ROUND] as const;
/** Friends are heard from this far, m, and call so often at most, s. While they call the children keep quiet, s. */
const CALLS = 16;
const BREATHER = 0.35;
const HUSH = 5;
/** Broken so soon after a friend has called it, s: that was for both. */
const HEEDS = 2.5;
/** What the pots hold: money and sweets hang only while a feast is on, the first three of an evening are worth more. */
const TREATS: readonly PotKind[] = ['xu', 'sweets'];
const REST: readonly PotKind[] = ['flour', 'water', 'soot', 'bell', 'hen'];
export const POT_XU = 30;
const FULL = 3;
const SMALL_XU = 5;
/** Somebody this near under it gets what falls out, m. */
const UNDER = 1.35;
/** White or black faces last so long without water, s. */
const DUSTY = 90;

function onGround(a: number, b: number, up = 0): Vec {
  const p = fairAt(a, b);
  return v3(p.x, FAIR.h + up, p.z);
}
const alongOf = (i: number): number => POTS_A + (i - (POTS - 1) / 2) * POTS_APART;
/** The knot of pot `i` on the beam, and how long its cord is, m. */
export const knotAt = (i: number): Vec => onGround(alongOf(i), POTS_B, BEAM);
export const cordOf = (i: number): number => CORDS[i];

const SLOWS = 0.32;
const pace = (i: number): number => Math.sqrt(9.81 / (CORDS[i] + DEEP));
/** How pot `i` hangs at a moment: the lean of its cord along the ground and across it, rad. A pendulum, so nothing about it has to be sent but the last push. */
export function swayOf(p: Pot, i: number, now: number): { a: number; b: number } {
  const u = Math.max(0, now - p.at);
  const k = Math.exp(-SLOWS * u);
  if (k < 0.006) return { a: 0, b: 0 };
  const w = pace(i);
  const [c, s] = [k * Math.cos(w * u), (k * Math.sin(w * u)) / w];
  return { a: p.la * c + p.a * s, b: p.lb * c + p.b * s };
}
/** The middle of pot `i` as it hangs just now. */
export function bellyAt(p: Pot, i: number, now: number): Vec {
  const { a, b } = swayOf(p, i, now);
  const l = CORDS[i] + DEEP;
  const q = fairAt(alongOf(i) + Math.sin(a) * l, POTS_B + Math.sin(b) * l);
  return v3(q.x, FAIR.h + BEAM - l * Math.cos(Math.min(1.4, Math.hypot(a, b))), q.z);
}
/** Gives it a push, rad/s, whatever it is doing just now. */
function push(p: Pot, i: number, now: number, a: number, b: number): void {
  const [was, soon] = [swayOf(p, i, now), swayOf(p, i, now + 0.01)];
  const most = (v: number): number => clamp(v, -3.4, 3.4);
  Object.assign(p, { at: now, la: was.a, lb: was.b, a: most((soon.a - was.a) / 0.01 + a), b: most((soon.b - was.b) / 0.01 + b) });
}
export const whole = (p: Pot, now: number): boolean => !p.t || now < p.t;

/** The cloth over the eyes of a bean, if it wears one. */
export const clothOf = <T extends Cloth>(s: { cloths: T[] } | null | undefined, id: number): T | undefined => s?.cloths.find((c) => c.who === id);
/** Is it still being turned round? */
export const turned = (c: Cloth, now: number): boolean => now < c.from + TURNS;

const r3 = (v: number): number => Math.round(v * 1000) / 1000;
export const potsState = (s: Pots): PotsState => ({
  hung: r3(s.hung),
  pots: s.pots.map((p) => ({ k: p.k, t: r3(p.t), at: r3(p.at), la: r3(p.la), lb: r3(p.lb), a: r3(p.a), b: r3(p.b) })),
  cloths: s.cloths.map(({ who, from, until, swings }) => ({ who, from: r3(from), until: r3(until), swings })),
});

/** Hangs five whole pots in a new order. Money and sweets are there only while a feast goes on. */
function hang(g: Game, s?: Pots): Pots {
  const w = g.world;
  const feast = !!fairOf(w.time, w.wish)?.on;
  const luck = makeRng(Math.floor(w.time * 97) + 11);
  const mix = <T,>(l: readonly T[]): T[] => l.map((v): [number, T] => [luck(), v]).sort((x, y) => x[0] - y[0]).map(([, v]) => v);
  const kinds = mix(feast ? [...TREATS, ...mix(REST).slice(0, POTS - TREATS.length)] : REST);
  const pots = kinds.map((k): Pot => ({ k, t: 0, at: w.time, la: 0, lb: 0, a: (luck() - 0.5) * 1.6, b: (luck() - 0.5) * 1.6 }));
  w.potsAt++;
  return { hung: w.time, pots, cloths: s?.cloths ?? [], feast };
}

/** A bean takes cloth and stick, or gives them back. Says what is wrong when that does not work. */
export function takeCloth(g: Game, pl: Player): string | undefined {
  const w = g.world;
  const s = (w.pots ??= hang(g));
  const worn = clothOf(s, pl.id);
  if (worn) {
    s.cloths = s.cloths.filter((c) => c !== worn);
    idle.set(w, w.time);
    w.potsAt++;
    return undefined;
  }
  const at = pl.body.translation();
  if (pl.seat || pl.by || placeOf(w, pl.id) >= 0) return undefined;
  if (!STANDS.some((p) => Math.hypot(p.x - at.x, p.z - at.z) < REACH) || Math.abs(at.y - FAIR.h) > 2.5) return 'Xa quá, lại gần chỗ để khăn và gậy.';
  if (s.cloths.length >= STANDS.length) return 'Hết khăn rồi, chờ hai bạn kia đập xong đã.';
  w.letGo(pl);
  // Alone on the ground: the set goes up in a new order while the bean is turned round.
  if (!s.cloths.length) Object.assign(s, hang(g, s));
  const kid = { w: -1, since: 0, said: -1, at: w.time + TURNS - 1.6 };
  s.cloths.push({ who: pl.id, from: w.time, until: w.time + TURNS + SEEKS, swings: SWINGS, swing: { at: -9, yaw: 0, i: -1, over: true }, kids: [{ ...kid }, { ...kid, at: kid.at + 0.8 }] });
  w.potsAt++;
  return undefined;
}

/** How a place lies to a bean that looks along `yaw`: metres ahead, and to its right. */
function seen(at: Vec, yaw: number, to: Vec): { f: number; s: number } {
  const [dx, dz] = [to.x - at.x, to.z - at.z];
  return { f: dx * Math.sin(yaw) + dz * Math.cos(yaw), s: dz * Math.sin(yaw) - dx * Math.cos(yaw) };
}

/** Swings the stick along `yaw`. */
export function whack(g: Game, pl: Player, yaw: number): void {
  const w = g.world;
  const s = w.pots;
  const c = clothOf(s, pl.id);
  const now = w.time;
  if (!s || !c || turned(c, now) || c.swings < 1 || now < c.swing.at + NEXT - DOWN || now > c.until - 0.05) return;
  const at = { ...pl.body.translation() };
  c.swings--;
  const near = s.pots.flatMap((p, i) => {
    if (p.t) return [];
    const { f, s: aside } = seen(at, yaw, bellyAt(p, i, now + DOWN));
    return f > BRUSH.ahead[0] && f < BRUSH.ahead[1] && Math.abs(aside) < BRUSH.beside ? [{ i, f, aside, hit: f > AHEAD[0] && f < AHEAD[1] && Math.abs(aside) < BESIDE }] : [];
  }).sort((x, y) => Number(y.hit) - Number(x.hit) || Math.abs(x.aside) - Math.abs(y.aside));
  const best = Math.abs(at.y - PLAYER_STAND - FAIR.h) < 1.7 ? near[0] : undefined;
  const hit = best?.hit ? best.i : -1;
  c.swing = { at: now + DOWN, yaw, i: hit, over: false };
  if (hit >= 0) {
    s.pots[hit].t = now + DOWN;
    c.swings = 0;
  } else if (best) {
    // Brushed: it swings away from the stick, and all the others hear how near that was.
    const side = Math.sign(best.aside) || 1;
    const [x, z] = [Math.sin(yaw) - Math.cos(yaw) * side * 0.8, Math.cos(yaw) + Math.sin(yaw) * side * 0.8];
    push(s.pots[best.i], best.i, now + DOWN * 0.5, 2.2 * (0.8 * x - 0.6 * z), 2.2 * (0.6 * x + 0.8 * z));
  }
  if (!c.swings) c.until = now + DOWN + LIFTS;
  w.emit({ t: 'whack', who: pl.id, at, yaw, pot: hit, near: hit < 0 && best ? best.i : -1 });
  w.potsAt++;
}
/** Whatever else is in the way of the stick when it comes down: friends, goods, bells. */
function bonk(g: Game, pl: Player, at: Vec, yaw: number): void {
  const w = g.world;
  const way = v3(Math.sin(yaw), 0, Math.cos(yaw));
  const met = (p: Vec, wide: number): boolean => {
    const { f, s } = seen(at, yaw, p);
    return f > 0.05 && f < 1.35 && Math.abs(s) < wide && Math.abs(p.y - at.y) < 1.2;
  };
  for (const o of w.players.values()) {
    if (o === pl || o.seat || o.by || !met(o.body.translation(), 0.5)) continue;
    if (o.carry) w.letGo(o);
    const v = o.body.linvel();
    o.body.setLinvel(v3(v.x + way.x * 4, 3.4, v.z + way.z * 4), true);
    o.grounded = false;
    o.jumpLock = 0.2;
    w.emit({ t: 'hit', at: { ...o.body.translation() } });
    g.note(o.id, 'info', `${pl.name} bịt mắt nên gõ nhầm bạn. Đứng xa cây gậy ra!`);
  }
  for (const it of w.items.values()) {
    if (it.held || it.fixed || !met(w.itemPos(it.id), 0.5)) continue;
    const b = w.itemBody(it.id)!;
    b.applyImpulse(v3(way.x * Math.min(14, b.mass() * 4), Math.min(9, b.mass() * 2.4), way.z * Math.min(14, b.mass() * 4)), true);
  }
  for (const m of w.machines.values()) for (const p of m.bells.parts) if (met(m.posOf(p), 0.6)) m.bells.toll(p, 'hit', 0.8, 1, pl.id);
}

/** A friend calls a word to somebody with a cloth over the eyes. */
export function callOut(g: Game, pl: Player, word: number): void {
  const w = g.world;
  const s = w.pots;
  if (!s?.cloths.length || clothOf(s, pl.id) || word < 0 || word >= WORDS.length) return;
  if (w.time < (lastCall.get(pl) ?? -9) + BREATHER) return;
  const at = { ...pl.body.translation() };
  const to = meantFor(s.cloths, at, pl.input.yaw, (id) => w.players.get(id)?.body.translation());
  if (!to) return;
  lastCall.set(pl, w.time);
  to.told = { w: word, who: pl.id, at: w.time };
  w.emit({ t: 'call', who: pl.id, w: word, at: v3(at.x, at.y + 0.4, at.z), to: to.who });
}
const lastCall = new WeakMap<Player, number>();
/** Whom a word called from `at` is for: somebody with a cloth in earshot, and of two the one that is looked at. */
export function meantFor<T extends Cloth>(cloths: readonly T[], at: Vec, yaw: number, where: (id: number) => Vec | undefined): T | undefined {
  let [best, most] = [undefined as T | undefined, -9];
  for (const c of cloths) {
    const p = where(c.who);
    if (!p || dist(p, at) > CALLS) continue;
    const k = seen(at, yaw, p).f / Math.max(0.1, Math.hypot(p.x - at.x, p.z - at.z));
    if (k > most) [best, most] = [c, k];
  }
  return best;
}

/** Rattles a pot, so that one hears what is in it. Not for one who wears the cloth: it needs the stick for that. */
export function rattle(g: Game, pl: Player, i: number): void {
  const w = g.world;
  const p = w.pots?.pots[i];
  if (!w.pots || !p || p.t || clothOf(w.pots, pl.id) || w.time < p.at + 0.4) return;
  const at = pl.body.translation();
  const to = bellyAt(p, i, w.time);
  if (Math.hypot(to.x - at.x, to.z - at.z) > 2.6 || Math.abs(at.y - FAIR.h) > 3) return;
  const [x, z] = [Math.sin(pl.input.yaw), Math.cos(pl.input.yaw)];
  push(p, i, w.time, 1.5 * (0.8 * x - 0.6 * z), 1.5 * (0.6 * x + 0.8 * z));
  w.potsAt++;
}

/** Keys of a bean that sees nothing: it feels its way, and looks where it is told to. Nothing while it is turned round. */
export function groping(w: World, p: Player): PlayerInput | undefined {
  const c = clothOf(w.pots, p.id);
  if (!c) return undefined;
  const k = turned(c, w.time) ? 0 : GROPES;
  return { ...p.input, mx: p.input.mx * k, mz: p.input.mz * k, jump: false, run: false, roll: false, slow: true };
}

/** The word that leads a bean to a pot. */
function truth(at: Vec, yaw: number, to: Vec): number {
  const { f, s } = seen(at, yaw, to);
  const d = Math.hypot(f, s);
  if (d > 0.6 && f < -0.25 * d) return ROUND;
  if (Math.abs(s) > Math.max(0.36, 0.16 * f)) return s < 0 ? LEFT : RIGHT;
  return f > 1.4 ? ON : f < 0.22 ? BACK : HIT;
}
/** The pot the children would like to see broken: money, then sweets, or else the nearest. */
function wish(s: Pots, at: Vec, now: number): Vec | undefined {
  const far = (i: number): number => dist(bellyAt(s.pots[i], i, now), at);
  const left = s.pots.flatMap((p, i) => (p.t ? [] : [i])).sort((i, j) => rank(s.pots[i].k) - rank(s.pots[j].k) || far(i) - far(j));
  return left.length ? bellyAt({ ...s.pots[left[0]], at: -1e6 }, left[0], now) : undefined;
}
const rank = (k: PotKind): number => (TREATS.includes(k) ? TREATS.indexOf(k) : 9);

/** How soon the children see that something else is right now, and from one word to the next, another one or the same again, s. */
const SEES = 0.12;
const SPEAKS = [0.6, 1.25] as const;
const AGAIN = [1.7, 2.9] as const;
/** Two children call as well while no friend does: Bống the truth, Tèo never. */
function children(g: Game, s: Pots, c: Blind, at: Vec): void {
  const w = g.world;
  const now = w.time;
  if (c.swings < 1 || (c.told && now < c.told.at + HUSH)) return;
  const to = wish(s, at, now);
  if (!to) return;
  const right = truth(at, w.players.get(c.who)!.input.yaw, to);
  c.kids.forEach((k, i) => {
    const word = i ? LIES[right] : right;
    if (word !== k.w) Object.assign(k, { w: word, since: now });
    // They need a moment to see it, and say the same thing again only after a while.
    if (now < k.since + SEES || now < k.at + (word === k.said ? AGAIN : SPEAKS)[i]) return;
    Object.assign(k, { said: word, at: now + g.whim() * 0.2 });
    w.emit({ t: 'call', who: -1 - i, w: word, at: v3(CALLERS[i].x, CALLERS[i].y + 0.9, CALLERS[i].z), to: c.who });
  });
}

/** Runs twenty times a second. */
export function stepPots(g: Game): void {
  const w = g.world;
  const s = (w.pots ??= hang(g));
  const now = w.time;
  for (const c of [...s.cloths]) {
    const p = w.players.get(c.who);
    const at = p?.body.translation();
    if (p && at && !c.swing.over && now >= c.swing.at) {
      c.swing.over = true;
      bonk(g, p, at, c.swing.yaw);
      if (c.swing.i >= 0) spill(g, s, c, p);
    }
    const lost = !p || p.seat || !at || !inFair(at.x, at.z, STRAY) || p.swim;
    if (!lost && now < c.until) {
      if (!turned(c, now)) children(g, s, c, at);
      continue;
    }
    s.cloths = s.cloths.filter((x) => x !== c);
    idle.set(w, now);
    w.potsAt++;
    if (!p || c.swing.i >= 0) continue;
    const gap = Math.min(...s.pots.flatMap((q, i) => (q.t || !at ? [] : [Math.hypot(bellyAt(q, i, now).x - at.x, bellyAt(q, i, now).z - at.z)])));
    g.note(p.id, 'info', lost ? 'Đi lạc ra khỏi sân mất rồi.' : c.swings ? 'Hết giờ, mở khăn ra thôi.' : 'Ba gậy đều trượt!', gap < 40 ? `Niêu gần nhất cách bạn ${gap.toFixed(1).replace('.', ',')} m.` : undefined);
  }
  // Tidy again once nobody plays, and other pots as soon as a feast begins or ends.
  if (!s.cloths.length && now > (idle.get(w) ?? -99) + TIDY && (s.pots.some((p) => p.t) || s.feast !== !!fairOf(now, w.wish)?.on)) Object.assign(s, hang(g, s));
  bump(w, s);
}
const idle = new WeakMap<World, number>();

/** Whoever jumps under a pot knocks it with the head. */
function bump(w: World, s: Pots): void {
  for (const p of w.players.values()) {
    if (p.grounded || p.seat || p.by) continue;
    const at = p.body.translation();
    if (Math.abs(at.y - FAIR.h - 1.6) > 0.9) continue;
    s.pots.forEach((q, i) => {
      if (q.t || w.time < q.at + 0.35) return;
      const to = bellyAt(q, i, w.time);
      if (Math.hypot(to.x - at.x, to.z - at.z) > 0.42 || at.y + 0.43 < to.y - 0.3 || at.y > to.y + 0.4) return;
      const v = p.body.linvel();
      const [x, z] = [v.x * 0.35 + (to.x - at.x) * 3, v.z * 0.35 + (to.z - at.z) * 3];
      push(q, i, w.time, 0.8 * x - 0.6 * z, 0.6 * x + 0.8 * z);
      w.potsAt++;
    });
  }
}

/** Good pots each evening, by game: how many of either kind have been broken. */
const spent = new WeakMap<Game, { day: number; n: Partial<Record<PotKind, number>> }>();
function share(g: Game, k: PotKind): number {
  const { day } = dayAt(g.world.time);
  let e = spent.get(g);
  if (e?.day !== day) spent.set(g, (e = { day, n: {} }));
  return (e.n[k] = (e.n[k] ?? 0) + 1);
}

/** The pot is in pieces, and what was in it falls on whoever stands there. */
function spill(g: Game, s: Pots, c: Blind, pl: Player): void {
  const w = g.world;
  const { i } = c.swing;
  const { k } = s.pots[i];
  const at = bellyAt(s.pots[i], i, w.time);
  const under = [...w.players.values()].filter((p) => !p.seat && Math.hypot(p.body.translation().x - at.x, p.body.translation().z - at.z) < UNDER);
  w.emit({ t: 'pot', i, k, who: pl.id, at });
  w.potsAt++;
  g.stats.pots = (g.stats.pots ?? 0) + 1;
  const took = c.swing.at - c.from - TURNS;
  if (took < (g.stats.potIn ?? 99)) g.stats.potIn = Math.round(took * 10) / 10;
  g.changed = true;
  g.discover('pot');
  if (c.told && c.told.w === HIT && c.swing.at - DOWN - c.told.at < HEEDS) g.discover('pot2');
  const all = under.length > 1 ? 'Cả hội' : pl.name;
  switch (k) {
    case 'xu': {
      const xu = share(g, k) <= FULL ? POT_XU : SMALL_XU;
      g.xu += xu;
      return g.note(0, 'good', `${pl.name} đập trúng niêu tiền!`, `Phố được thêm ${xu} Xu.`);
    }
    case 'sweets': {
      const n = share(g, k) <= FULL ? 3 : 1;
      g.give({ candy: n });
      return g.note(0, 'good', `${pl.name} đập trúng niêu kẹo!`, `${n} viên kẹo tổ ong rơi vào kho.`);
    }
    case 'bell': {
      const toll: Toll = { t: 'toll', c: 0, p: 0, note: 7, k: 0.9, at, how: 'hit', by: pl.id };
      w.emit(toll);
      return g.note(0, 'info', `${pl.name} đập trúng niêu chuông.`, 'Không có gì ăn, nhưng kêu to lắm.');
    }
    case 'water': {
      if (w.sky.cover > 0.3) {
        g.give({ ice: 2 });
        for (const p of under) p.feel = clamp(p.feel - 0.2, -1, 1);
        return g.note(0, 'info', `${pl.name} đập trúng niêu nước.`, 'Nước trong niêu đóng băng từ bao giờ: được 2 băng.');
      }
      w.emit({ t: 'splash', at: v3(at.x, at.y - 0.6, at.z) });
      for (const p of under) soak(w, p);
      return g.note(0, 'info', `${all} ướt như chuột lột!`, 'Niêu này đựng nước.');
    }
    case 'soot':
      for (const p of under) p.dust = { k: 'soot', s: DUSTY };
      return g.note(0, 'info', `${all} đen nhẻm!`, 'Niêu này đựng muội bếp. Xuống nước là sạch.');
    case 'flour': {
      for (const p of under) p.dust = { k: 'flour', s: DUSTY };
      if (!flame(w, at)) return g.note(0, 'info', `${all} trắng từ đầu tới chân!`, 'Niêu này đựng bột mì. Xuống nước là sạch.');
      // From below, so that it lifts whoever stands there off the ground.
      w.explode(v3(at.x, FAIR.h + 0.4, at.z), 3.4, 100);
      for (const p of under) p.dust = { k: 'soot', s: DUSTY };
      if (!g.discover('dust')) g.note(0, 'good', 'BÙM! Bột mì gặp lửa rồi.');
      return;
    }
    case 'hen':
      return hen(g, pl, at);
  }
}
/** Clean again, whatever was on it. */
function soak(w: World, p: Player): void {
  p.wet = w.time;
  p.dust = p.coat = undefined;
  p.feel = clamp(p.feel - 0.35, -1, 1);
  const lamp = w.lamps.get(p.id);
  if (lamp) lamp.fire = 0;
}
/** Is there a flame in the cloud? A candle in somebody's hand, a star, a stove. */
function flame(w: World, at: Vec): boolean {
  const near = (p: Vec): boolean => dist(p, at) < 2.6;
  for (const p of w.players.values()) if (near(p.body.translation()) && (w.lamps.get(p.id)?.fire ?? 0) > 0.05) return true;
  for (const it of w.items.values()) if (it.temp > 300 && near(w.itemPos(it.id))) return true;
  for (const m of w.machines.values()) for (const p of m.con.parts) if ((p.kind === 'furnace' || p.kind === 'stove') && near(m.posOf(p))) return true;
  return false;
}
/** A hen of the town had crept in for a nap: the one nobody is looking at. */
function hen(g: Game, pl: Player, at: Vec): void {
  const w = g.world;
  const ps = [...w.players.values()].map((p) => p.body.translation());
  const id = g.herd.find((h) => {
    const it = w.items.get(h);
    return it?.kind === 'hen' && !it.held && !it.fixed && ps.every((p) => dist(p, w.itemPos(h)) > 25);
  });
  const b = id === undefined ? undefined : w.itemBody(id);
  if (id === undefined || !b) return g.note(0, 'info', `${pl.name} đập trúng niêu… lông gà.`, 'Con gà đã chuồn từ lúc nào.');
  b.setTranslation(at, true);
  b.setLinvel(v3((g.whim() - 0.5) * 3, 4.2, (g.whim() - 0.5) * 3), true);
  const from = pl.body.translation();
  Object.assign(g.minds.get(id)!, { hx: at.x, hz: at.z, last: { ...at }, goal: undefined, fear: 2.5, away: Math.atan2(at.x - from.x, at.z - from.z) });
  w.emit({ t: 'cry', at, kind: 'hen', mad: true });
  if (!g.discover('coop')) g.note(0, 'good', `${pl.name} đập trúng niêu gà!`, 'Gà ngủ trong niêu, giật mình chạy khắp sân.');
}

/** Flour and soot wear off, sooner in the rain, and at once in the sea. Runs twice a second. */
export function stepDust(w: World, dt: number): void {
  const { rain } = w.sky;
  for (const p of w.players.values()) {
    if (!p.dust) continue;
    p.dust.s -= dt * (p.roof ? 1 : 1 + 14 * rain);
    if (p.dust.s <= 0 || p.swim || p.dive?.under) p.dust = undefined;
  }
}
/** The posts of the frame. */
export function layPots(w: World): void {
  for (const a of POSTS) w.addStatic(onGround(a, POTS_B, BEAM / 2), v3(0.07, BEAM / 2, 0.07), 0, true);
}
