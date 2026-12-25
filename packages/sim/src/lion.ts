import { fairOf } from './fair';
import type { Game } from './game';
import { clamp, dist, makeRng, v3, type Vec } from './math';
import { RUN, WALK, type Player, type PlayerInput } from './players';
import { FAIR, fairAt } from './terrain';
import { BUILDINGS } from './town';
import { dayAt } from './weather';
import type { World } from './world';

/*
 * The lion dance. One bean wears the head, another one the end of the cloth, and each goes where its own legs take it: the cloth between
 * them gives a little, and then the one drags the other. A key held down bends the knees, which the other one sees, and letting go of it is
 * the jump. Both at once leap high; whoever jumps alone is held down by the cloth, and comes down on the shoulders of a friend whose knees
 * are still bent. A bean without a friend gets a child of the town for the tail, which now and then is a little late.
 * On the evening of a feast the stalls hang out luck for the lion, a lettuce with a red envelope in it, one low and another out of reach.
 */

/** Lions there are, and where on the festival ground each of them waits. */
export const LIONS = 2;
const STAND_B = -7.2;
const STAND_A = [7.9, 10.4] as const;
export const lionStand = (i: number): Vec => {
  const p = fairAt(STAND_A[i], STAND_B);
  return v3(p.x, FAIR.h, p.z);
};
/** The table each of them lies on until somebody wakes it: so high, and half as wide and deep, m. */
export const STAND = { h: 0.44, hx: 0.53, hz: 0.38 } as const;
/** Puts the tables of the lions where beans walk round them. */
export function layStands(w: World): void {
  for (let i = 0; i < LIONS; i++) {
    const p = lionStand(i);
    w.addStatic(v3(p.x, p.y + STAND.h / 2, p.z), v3(STAND.hx, STAND.h / 2, STAND.hz), FAIR.yaw);
  }
}
/** How near one has to be to a lion to get into it, m. */
const REACH = 3;
/** The cloth: so long it lies loose between the middles of the two, and that near they stand on each other's feet, m. */
export const CLOTH = 1.65;
const CLOSE = 0.8;
/** Speeds of a jump: held down by the cloth, both at once, and thrown up from the shoulders, m/s. */
const ALONE = 3.6;
const LEAP = 9.3;
const THROWN = 10.2;
/** Two jumps are one when no more lies between them than the first of these, s; up to the second one the lion stumbles into the air, with this share of the speed at last. */
export const AT_ONCE = 0.15;
export const STUMBLE = 0.4;
const LAMELY = 0.45;
/** A key counts so long before the feet are down, and the news of it may be so late, s. */
const EARLY = 0.14;
const OLD = 0.45;
/**
 * Two who count aloud let go at the same moment, and the picture of the one with the slow line is late by that line; two who go by the drum
 * let go at the same moment of the picture, and the news of the slow one is late by twice as much. This share of the way from the picture to
 * the news leaves both of them only half a line apart.
 */
const HEARD = 0.25;
/** Whoever jumps alone comes down on the shoulders so much later, s, and not after that: a friend on a slow line has until then to join in. From no further away than so much, m. */
const LANDS = [0.43, 0.62] as const;
const BESIDE = 1.9;
/** How often the child is late, and what is left of the leap then. */
const DAWDLES = 0.28;
const LATELY = 0.74;
/** On the shoulders of the other one: so much higher, m, for so long at most, s, and how much slower that walks; so does one with bent knees. */
export const SHOULDERS = 1.14;
const TIRES = 12;
/** Before that nobody is thrown up again: whoever let go only a little late meant to leap along, s. */
const SETTLES = 0.35;
/** So long after a throw the cloth gives as much as the head needs, s. */
const FLIES = 1;
const LADEN = 0.55;
const BENT = 0.75;
const PACE = 0.92;
/** The mouth, ahead of the middle of the bean and above it, how long it stays open, s, and what is near enough to be in it, m. */
const MOUTH = [0.52, 0.28] as const;
export const BITES = 0.36;
export const WIDE = 0.85;
const TALL = 0.6;
/** Mood that a leap, a bite and a wag right after a bite make, and how soon all of it is gone again, s. */
const GLAD = { leap: 0.22, bite: 0.08, wag: 0.12, luck: 0.4 } as const;
const ANSWERS = 0.7;
const SOBER = 16;
/** With both hands in the lion there is none left for these. */
export const IN_LION: ReadonlySet<string> = new Set(['grab', 'throw', 'lift', 'haul', 'rope', 'tie', 'reel', 'use', 'mine', 'scoop', 'snow', 'place', 'row', 'stamp', 'remove', 'beat', 'tug', 'kite', 'line', 'cloth', 'rattle', 'sit', 'rod', 'cast', 'weigh']);

/** Luck hangs so high over the ground, m, and is worth so much, Xu; all of it on one evening is worth something more. */
const LUCK = [[1.2, 10], [1.35, 10], [2.35, 20], [2.6, 20], [3.5, 40]] as const;
const ALL = 60;
/** How far in front of its stall it hangs, m. */
const BEFORE = 2.3;
export const STALLS = BUILDINGS.filter((b) => b.kind === 'stall');

/** What everybody is told of a lion. Times are world times. */
export interface LionState {
  /** Which of them it is. */
  i: number;
  /** Who wears the head and the tail; 0 for a child of the town, which only ever has the tail. */
  head: number;
  tail: number;
  /** When it last snapped, wagged its tail and leapt. */
  bit: number;
  wag: number;
  leapt: number;
  /** How far apart the two jumped then, s; below 0 when the one below threw the other one up. */
  off: number;
  /** Since when the head stands on the shoulders of the tail, 0 when it does not. */
  up: number;
  /** Whose knees are bent, head and tail. */
  low: [boolean, boolean];
  /** How merry it is, 0..1. */
  mood: number;
}
export interface Luck {
  /** Number of the stall, and how high over the ground, m. */
  s: number;
  up: number;
  /** When it was eaten, 0 while it hangs. */
  t: number;
}
export interface LionsState {
  out: LionState[];
  luck: Luck[];
}
interface Lion extends LionState {
  /** When each of the two let go of the key while its feet were not down yet, when that came to be known, and when it last left the ground. */
  want: [number, number];
  heard: [number, number];
  hop: [number, number];
  /** When the head really went up alone. */
  rose: number;
  /** The key that calls the child was down. */
  called: boolean;
  /** This bite has caught something already, and since when it counts where the mouth was. */
  ate: boolean;
  from: number;
  /** Where the mouth has been of late. */
  trail: { t: number; at: Vec }[];
  /** When the head was thrown up, and whether the last leap was one of both at once. */
  threw: number;
  whole?: boolean;
}
export interface Lions extends LionsState {
  out: Lion[];
  /** The evening for which the luck was hung. */
  day: number;
}
const r3 = (v: number): number => Math.round(v * 1000) / 1000;
export const lionsState = (s: Lions): LionsState => ({
  out: s.out.map((l) => ({ i: l.i, head: l.head, tail: l.tail, bit: r3(l.bit), wag: r3(l.wag), leapt: r3(l.leapt), off: r3(l.off), up: r3(l.up), low: [...l.low] as [boolean, boolean], mood: Math.round(l.mood * 10) / 10 })),
  luck: s.luck.map((x) => ({ ...x, t: r3(x.t) })),
});

/** The lion a bean is in. */
export const lionOf = <T extends LionState>(s: { out: readonly T[] } | null | undefined, id: number): T | undefined => (id ? s?.out.find((l) => l.head === id || l.tail === id) : undefined);
/** Where luck hangs. */
export function luckAt({ s, up }: Pick<Luck, 's' | 'up'>): Vec {
  const b = STALLS[s];
  return v3(b.x + Math.sin(b.yaw) * BEFORE, b.y + up, b.z + Math.cos(b.yaw) * BEFORE);
}
/** The mouth of a lion whose head is there and looks that way. */
export const mouthAt = (p: Vec, face: number): Vec => v3(p.x + Math.sin(face) * MOUTH[0], p.y + MOUTH[1], p.z + Math.cos(face) * MOUTH[0]);

/** Gets into a lion, into the head of one that waits or the tail of one that is out; or out of the one it is in. */
export function takeLion(g: Game, p: Player, i: number): string | undefined {
  const w = g.world;
  const s = w.lions;
  if (!s || !Number.isInteger(i) || i < 0 || i >= LIONS) return undefined;
  const mine = lionOf(s, p.id);
  if (mine) return leave(w, mine, p.id);
  if (p.seat || p.by || p.swim) return undefined;
  const l = s.out.find((x) => x.i === i);
  const at = l ? w.players.get(l.head)?.body.translation() : lionStand(i);
  if (!at || !g.near(p, at, REACH + 1)) return 'Xa quá, lại gần con lân hơn.';
  if (l?.tail) return 'Con lân này đủ đầu đủ đuôi rồi.';
  w.letGo(p);
  if (l) l.tail = p.id;
  else s.out.push({ i, head: p.id, tail: 0, bit: -9, wag: -9, leapt: -9, off: 0, up: 0, low: [false, false], mood: 0, want: [-9, -9], heard: [-9, -9], hop: [-9, -9], rose: -9, called: true, ate: true, from: 0, trail: [], threw: -9 });
  if (l) l.up = 0;
  w.lionsAt++;
  return undefined;
}
/** Out of the lion: whoever has the tail gets the head, and without a bean it goes back to where it waits. */
function leave(w: World, l: Lion, id: number): undefined {
  if (l.head === id) l.head = l.tail;
  l.tail = 0;
  l.up = 0;
  l.low = [false, false];
  if (!l.head) w.lions!.out = w.lions!.out.filter((x) => x !== l);
  w.lionsAt++;
  return undefined;
}

/** The world time on somebody's screen, as far as that can be believed. */
const shownAt = (w: World, t: number): number => clamp(Number.isFinite(t) ? t : w.time, w.time - OLD, w.time);

/** The head snaps, or the tail wags. `seen`: the world time on its screen: what the mouth was at in that picture is caught. */
export function snapLion(g: Game, p: Player, seen: number): void {
  const w = g.world;
  const l = lionOf(w.lions, p.id);
  if (!l) return;
  const head = l.head === p.id;
  if (w.time < (head ? l.bit : l.wag) + 0.25) return;
  if (!head) {
    // An answer to the head is worth more than wagging for oneself.
    if (w.time - l.bit < ANSWERS && l.wag < l.bit) cheer(l, GLAD.wag);
    l.wag = w.time;
  } else {
    l.bit = w.time;
    l.ate = false;
    l.from = shownAt(w, seen);
    cheer(l, GLAD.bite);
    if (!l.tail) l.wag = w.time + 0.2;
    nip(g, l, p);
  }
  w.lionsAt++;
}
const cheer = (l: Lion, by: number): void => void (l.mood = clamp(l.mood + by, 0, 1));
/** Who has been told of a nip, and when; the same one hears of it again only after so long, s. */
const told = new WeakMap<Player, number>();
const TELLS = 4;
/** Whoever stands before the mouth gets a nip: that brings luck. */
function nip(g: Game, l: Lion, p: Player): void {
  const w = g.world;
  const m = mouthAt(p.body.translation(), p.face);
  for (const o of w.players.values()) {
    if (o.id === l.head || o.id === l.tail || o.seat || o.by || dist(o.body.translation(), m) > 0.8) continue;
    const v = o.body.linvel();
    o.body.setLinvel(v3(v.x + Math.sin(p.face) * 1.6, 4, v.z + Math.cos(p.face) * 1.6), true);
    o.grounded = false;
    o.jumpLock = 0.2;
    w.emit({ t: 'hit', at: { ...o.body.translation() } });
    if (w.time < (told.get(o) ?? -99) + TELLS) continue;
    told.set(o, w.time);
    g.note(o.id, 'good', 'Lân đớp trúng bạn!', 'Bị lân đớp là được may mắn cả năm.');
  }
}

const toward = (p: Player, q: Player): number => ((a, b) => Math.atan2(b.x - a.x, b.z - a.z))(p.body.translation(), q.body.translation());
/** Keys of a bean in a lion: jumps are up to the lion, and nobody rolls in it. */
export function prancing(w: World, p: Player): PlayerInput | undefined {
  const l = lionOf(w.lions, p.id);
  if (!l) return undefined;
  const k = l.up ? LADEN : l.low[l.head === p.id ? 0 : 1] ? BENT : PACE;
  // Whoever has the tail sees nothing but the back in front.
  const head = l.tail === p.id ? w.players.get(l.head) : undefined;
  return { ...p.input, mx: p.input.mx * k, mz: p.input.mz * k, yaw: head ? toward(p, head) : p.input.yaw, jump: false, roll: false, slow: false };
}
/** So much higher a bean stands because a child has it on its shoulders. */
export const onChild = (w: World, p: Player): number => (((l) => l?.up && !l.tail)(lionOf(w.lions, p.id)) ? SHOULDERS : 0);
/** Holds the head on the shoulders of the tail; true while it stands there. */
export function onShoulders(w: World, p: Player, dt: number): boolean {
  const l = lionOf(w.lions, p.id);
  const under = l?.up && l.head === p.id ? w.players.get(l.tail) : undefined;
  if (!under) return false;
  const at = p.body.translation();
  const to = under.body.translation();
  const v = under.body.linvel();
  const k = Math.min(1, 13 * dt) / dt;
  const go = (d: number, by: number): number => by + clamp(d * k, -8, 8);
  p.body.setLinvel(v3(go(to.x + Math.sin(under.face) * 0.12 - at.x, v.x), go(to.y + SHOULDERS - at.y, v.y) + 9.81 * dt, go(to.z + Math.cos(under.face) * 0.12 - at.z, v.z)), true);
  const d = p.input.yaw - p.face;
  p.face += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, 9 * dt);
  p.grounded = true;
  p.floor = null;
  p.swim = p.glide = p.roll = false;
  p.jumpWas = p.input.jump;
  p.air = 0;
  return true;
}

function off(w: World, p: Player, speed: number, way?: Vec): void {
  const v = p.body.linvel();
  p.body.setLinvel(v3(way?.x ?? v.x, speed, way?.z ?? v.z), true);
  p.grounded = false;
  p.jumpLock = 0.22;
  w.emit({ t: 'jump', at: { ...p.body.translation() }, who: p.id });
}
/** A bean lets go of the key that bends its knees. `seen`: the world time on its screen, so that a slow line does not count. */
export function springLion(g: Game, p: Player, seen: number): void {
  const w = g.world;
  const l = lionOf(w.lions, p.id);
  const head = l && w.players.get(l.head);
  if (!l || !head) return;
  const shown = shownAt(w, seen);
  const at = shown + (w.time - shown) * HEARD;
  const tail = w.players.get(l.tail);
  if (l.up) {
    // The one below throws the other one up; that one gets down by itself.
    if (w.time < l.up + SETTLES) return;
    if (tail && p === head) off(w, head, 4.6, v3(Math.sin(head.face) * 3.4, 0, Math.cos(head.face) * 3.4));
    else {
      off(w, head, THROWN, tail?.body.linvel());
      l.leapt = l.threw = w.time;
      l.off = -1;
      cheer(l, GLAD.leap);
    }
    down(w, l);
    return;
  }
  const k = p === head ? 0 : 1;
  if (p.grounded && p.jumpLock <= 0) return jump(w, l, k, at, !tail && g.whim() < DAWDLES);
  l.want[k] = at;
  l.heard[k] = w.time;
}
function down(w: World, l: Lion): void {
  l.up = 0;
  l.heard = [-9, -9];
  l.hop = [-9, -9];
  l.rose = -9;
  w.lionsAt++;
}
function jump(w: World, l: Lion, k: 0 | 1, at: number, late = false): void {
  const both = [w.players.get(l.head)!, w.players.get(l.tail)] as const;
  const gap = at - l.hop[1 - k];
  l.heard[k] = -9;
  l.hop[k] = at;
  if (both[1] && Math.abs(gap) > STUMBLE) {
    if (!k) l.rose = w.time;
    return off(w, both[k]!, ALONE);
  }
  const share = !both[1] ? (late ? LATELY : 1) : 1 - (1 - LAMELY) * clamp((Math.abs(gap) - AT_ONCE) / (STUMBLE - AT_ONCE), 0, 1);
  for (const o of both) if (o) off(w, o, LEAP * share);
  l.hop = [-9, -9];
  l.rose = -9;
  l.leapt = w.time;
  l.off = both[1] ? Math.abs(gap) : 0;
  if (share === 1) cheer(l, both[1] ? GLAD.leap : GLAD.leap / 2);
  l.whole = share === 1;
  w.lionsAt++;
}

/** Knees, shoulders and cloth of all lions, in every step after the beans have moved. */
export function stepPrance(w: World): void {
  for (const l of w.lions?.out ?? []) {
    const head = w.players.get(l.head);
    if (!head) continue;
    const tail = w.players.get(l.tail);
    const now = w.time;
    const low = ([head, tail ?? head] as const).map((p, k) => p.input.jump && p.grounded && !(l.up && !k && tail)) as [boolean, boolean];
    if (low[0] !== l.low[0] || low[1] !== l.low[1]) [l.low, w.lionsAt] = [low, w.lionsAt + 1];
    // Alone it calls the child to its feet with the key that rolls it otherwise, and gets down with that again.
    const calls = !tail && head.input.roll && !l.called;
    l.called = head.input.roll;
    if (l.up) {
      const stays = tail ? tail.air < 0.4 && dist(tail.body.translation(), head.body.translation()) < 2.6 : !calls;
      if (!stays || now > l.up + TIRES) down(w, l);
      continue;
    }
    const climbs = tail ? low[1] && now > l.rose + LANDS[0] && now < l.rose + LANDS[1] && dist(tail.body.translation(), head.body.translation()) < BESIDE : calls && head.grounded && head.jumpLock <= 0;
    if (climbs) {
      l.up = now;
      w.lionsAt++;
      continue;
    }
    ([head, tail] as const).forEach((p, k) => {
      if (p?.grounded && p.jumpLock <= 0 && now - l.heard[k] < EARLY) jump(w, l, k as 0 | 1, l.want[k]);
    });
    if (tail) tie(head, tail, now < l.threw + FLIES);
  }
}
/** How fast a bean in a lion would go that way if nobody held it, m/s. */
const heads = (p: Player, n: Vec): number => (p.input.mx * n.x + p.input.mz * n.z) * (p.input.run ? RUN : WALK) * PACE;
/** The cloth holds both: neither gets further away than it is long, and none stands on the other's feet. `free`: thrown up, the head has as much of it as it needs. */
function tie(p: Player, q: Player, free: boolean): void {
  const [a, b] = [p.body.translation(), q.body.translation()];
  const d = v3(b.x - a.x, free ? 0 : b.y - a.y, b.z - a.z);
  const l = Math.hypot(d.x, d.y, d.z) || 1;
  const over = l > CLOTH ? l - CLOTH : l < CLOSE ? l - CLOSE : 0;
  if (!over) return;
  const [u, v] = [p.body.linvel(), q.body.linvel()];
  const n = v3(d.x / l, d.y / l, d.z / l);
  // Pulled tight, both go as fast as the two of them pull together: against each other nobody gets anywhere.
  if (over > 0 && p.grounded && q.grounded) {
    const by = clamp((heads(p, n) + heads(q, n) - (u.x + v.x) * n.x - (u.z + v.z) * n.z) / 2, -0.6, 0.6);
    for (const w of [u, v]) [w.x, w.z] = [w.x + n.x * by, w.z + n.z * by];
  }
  // How fast they part, and how fast they should come together again.
  const parts = (v.x - u.x) * n.x + (v.y - u.y) * n.y + (v.z - u.z) * n.z;
  const want = -clamp(over * 9, -2.5, 5);
  if (over > 0 ? parts <= want : parts >= want) return;
  const j = (want - parts) / 2;
  p.body.setLinvel(v3(u.x - n.x * j, u.y - n.y * j, u.z - n.z * j), true);
  q.body.setLinvel(v3(v.x + n.x * j, v.y + n.y * j, v.z + n.z * j), true);
}

/** Luck for one evening: at which stalls it hangs is another matter every day. */
function hang(day: number): Luck[] {
  const rng = makeRng(day * 7919 + 13);
  const at = STALLS.map((_, i) => i);
  return LUCK.map(([up]) => ({ s: at.splice(Math.floor(rng() * at.length), 1)[0], up, t: 0 }));
}
/** Runs twenty times a second. */
export function stepLions(g: Game, dt: number): void {
  const w = g.world;
  // Whoever is here already is told that there are lions at all.
  if (!w.lions) w.lionsAt++;
  const s = (w.lions ??= { out: [], luck: [], day: -1 });
  const on = !!fairOf(w.time, w.wish)?.on;
  const { day } = dayAt(w.time);
  if (on ? s.day !== day : s.luck.length) Object.assign(s, { luck: on ? hang(day) : [], day: on ? day : -1, last: w.lionsAt++ });
  for (const l of [...s.out]) {
    for (const id of [l.head, l.tail]) {
      const p = w.players.get(id);
      if (id && (!p || p.seat || p.by || p.swim || p.dive?.under || p.carry || p.rope || p.haul || p.lift)) leave(w, l, id);
    }
    const head = w.players.get(l.head);
    if (!head) continue;
    const was = Math.round(l.mood * 10);
    l.mood = Math.max(0, l.mood - dt / SOBER);
    if (Math.round(l.mood * 10) !== was) w.lionsAt++;
    // Two beans that leap as one: that is a lion.
    if (l.tail && l.whole && l.leapt > w.time - dt * 1.5) g.discover('lion');
    l.trail.push({ t: w.time, at: mouthAt(head.body.translation(), head.face) });
    if (l.trail[0].t < w.time - OLD) l.trail.shift();
    if (!l.ate && w.time - l.bit < BITES) feast(g, s, l);
  }
}
/** Whatever luck is in the mouth is eaten. */
function feast(g: Game, s: Lions, l: Lion): void {
  const w = g.world;
  const been = l.trail.filter((x) => x.t > l.from - 0.05);
  const n = s.luck.findIndex((x) => !x.t && ((at) => been.some(({ at: m }) => Math.hypot(at.x - m.x, at.z - m.z) < WIDE && Math.abs(at.y - m.y) < TALL))(luckAt(x)));
  if (n < 0) return;
  const luck = s.luck[n];
  luck.t = w.time;
  l.ate = true;
  cheer(l, GLAD.luck);
  w.lionsAt++;
  const left = s.luck.filter((x) => !x.t).length;
  const xu = LUCK[n][1] + (left ? 0 : ALL);
  g.xu += xu;
  g.stats.luck = (g.stats.luck ?? 0) + 1;
  g.changed = true;
  w.emit({ t: 'luck', at: luckAt(luck), s: luck.s, who: l.head, all: !left });
  const names = [l.head, l.tail].flatMap((id) => w.players.get(id)?.name ?? []).join(' và ');
  if (left) g.note(0, 'good', `Lân của ${names} hái được lộc!`, `Chủ sạp mừng ${xu} Xu. Còn ${left} sạp treo lộc.`);
  else g.note(0, 'good', `Lân của ${names} hái hết lộc cả chợ!`, `Các sạp đốt pháo giấy, mừng ${xu} Xu.`);
  if (!left) g.discover('lion_all');
  if (l.tail && w.time - l.threw < 1.2) g.discover('lion_up');
}
