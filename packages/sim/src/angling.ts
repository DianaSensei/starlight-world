import { girthOf, isCritter, sizeOf, type Cargo, type FishKind } from './cargo';
import { landed, seize, zap } from './catch';
import { guarded } from './deeds';
import { LIFT_LIMIT, liftLimit } from './food';
import { FISH, hauntAt, isBait, lot, shoalAt, takers, waits, weighed, type Haunt } from './fish';
import type { Game } from './game';
import { GROUPS } from './machine';
import { add, addScaled, clamp, dist, len, rotate, sub, v3, type Vec } from './math';
import type { MatId } from './materials';
import type { Player } from './players';
import { DANGLES, farEnd, gripAt, holdRope, offsetOn, ropeOf, type End, type Rope } from './rope';
import { hatch, mouthOf, PUFF, resize, still, type Fish } from './swim';
import type { World } from './world';

/*
 * A fishing line is one of our ropes, thin enough to tear. Whoever holds the rod feels what the fish pulls, not a bar that somebody made up:
 * the reel gives by itself before the line tears, but not while it is being wound in.
 */

/** What tears the line, N; the share of that at which the reel gives by itself, and for every m/s so much more; the fastest it can run, m/s; and how long it bears too much, s. */
export const ROD = { tear: 60, drag: 0.7, eases: 1.5, runs: 9, lasts: 1.3 } as const;
/** Whoever has just pulled at the rod still holds the reel: it gives all the same for so long, s. */
const GRACE = 1.6;
/** Lines in the water of one town, and of one bean: the one in its hands and those it has tied to something. */
const LINES_MOST = 16;
const LINES_EACH = 3;
/** Speed of a cast, m/s: of a short one, and what a full swing adds. It goes up at this angle, a little more or less with the look, radians. */
const FLICK: readonly [number, number] = [6, 10.5];
const LOB = 0.52;
/** A float this near the tip is wound in, m of line. */
const WOUND = 2;
/** The hook hangs so deep, m below the float. */
export const HANGS = 1.1;
/** A fish comes from so far away, m. */
const FROM: readonly [number, number] = [3.8, 6];
/** Players see a bite a moment later than it happens, and what they do about it takes another one to get here, s. */
const LATE = 0.6;
/** A hook works loose when the line has been slack for so long, s. */
export const SHAKES = 3.5;
/** On a line that nobody holds a fish hooks itself this often. */
const ITSELF = 0.55;
/** Weight from which a second line may help, kg, and how near its float has to come down to the fish, m: rough aim is enough. */
export const HELPED = 6;
export const NEAR_FISH = 4.5;
/** A friend is let off the hook after so long, s; a machine heavier than that only bends it, kg. */
const PAL = 12;
const HEAVY = 420;
/** One that nobody has picked up from the ground is anybody's after so long, s. */
const LIES = 90;
/** So far a fish has to tow a boat, m. */
const TOWS = 14;

/** A line that is out. */
export interface Cast {
  /** Its rope, and the float at the end of it: 0 once something hangs there instead. */
  id: number;
  bob: number;
  /** Whose it is: who has cast it, was given it or has taken it up last. What is on the hook. */
  by: number;
  bait?: MatId;
  /** When it fell into the water; 0 while it is on its way. */
  wet: number;
  /** Where the float was a moment ago, and how fast it is being drawn along, m/s. */
  at: Vec;
  drawn: number;
  /** Share of the usual wait that is still to go. */
  left: number;
  /** The fish at it, and how often somebody has pulled too early. */
  fish: number;
  early: number;
  /** Something else that hangs on it, and since when. */
  snag?: { k: 'goods' | 'bean' | 'part'; at: number };
  /** Where the boat of the angler was when the fish began to pull it. */
  tow?: Vec;
}

/** What everybody is told about a line: the hook flies, waits, is in a mouth, holds a fish, or has caught on something else. */
export interface CastState {
  id: number;
  by: number;
  bob: number;
  bait?: MatId;
  fish: number;
  k: 'air' | 'wait' | 'bite' | 'fight' | 'snag';
}
export const castsState = (w: World): CastState[] =>
  [...w.casts.values()].map((c) => ({ id: c.id, by: c.by, bob: c.bob, bait: c.bait, fish: c.fish, k: c.snag ? 'snag' : !c.wet ? 'air' : c.fish && !c.bob ? 'fight' : w.fish.get(c.fish)?.mood === 'holds' ? 'bite' : 'wait' }));

/** Speed at which the hook leaves the rod, m/s: `k` of a full swing for a look that way, on top of the own speed over the ground. */
export function flung(yaw: number, pitch: number, k: number, own: Vec): Vec {
  const up = clamp(LOB + pitch * 0.5, 0.15, 1.1);
  const v = FLICK[0] + FLICK[1] * clamp(k, 0, 1);
  return v3(own.x + Math.sin(yaw) * Math.cos(up) * v, Math.sin(up) * v, own.z + Math.cos(yaw) * Math.cos(up) * v);
}
/** Lamps on machines, candles in hands, and fish with a lantern of their own: how bright they are on the water, and how far their light goes, m. */
const SHEDS = { lamp: [1, 11], candle: [0.5, 8], fish: [0.6, 7] } as const;
/** Light of one of them on water that is `d` metres away. */
export const shed = (by: keyof typeof SHEDS, d: number): number => SHEDS[by][0] * clamp(1.25 - d / SHEDS[by][1], 0, 1);

const pick = <T>(list: readonly T[], r: number): T => list[Math.min(list.length - 1, Math.floor(r * list.length))];
const busy = (p: Player): boolean => !!(p.seat || p.by || p.carry || p.rope || p.haul || p.lift || p.dive?.under);
/** The line in the hands of a bean. */
export const castOf = (w: World, p: Player): Cast | undefined => w.casts.get(p.rope);
/** All lines that a fish hangs on. */
export const linesOn = (w: World, fish: number): Rope[] => [...w.ropes.values()].filter((r) => r.line && r.a?.k === 'item' && r.a.id === fish);
const holder = (w: World, r: Rope): Player | undefined => w.players.get(r.hands.keys().next().value ?? 0);

/** Takes the rod out, or puts it away with whatever is in the water. */
export function takeRod(g: Game, p: Player, on: boolean): void {
  p.rod = on;
  const c = castOf(g.world, p);
  if (!on && c) windUp(g, c);
}

/** Throws the hook out where the player looks: `k` of a full swing. */
export function cast(g: Game, p: Player, k: number, bait?: MatId): string | undefined {
  const w = g.world;
  if (!p.rod || busy(p)) return undefined;
  if (w.casts.size >= LINES_MOST || [...w.casts.values()].filter((c) => c.by === p.id).length >= LINES_EACH) return 'Có quá nhiều dây câu dưới nước rồi. Thu bớt một dây đã.';
  p.face = p.input.yaw;
  const me = p.body.translation();
  const tip = gripAt({ ...p, angles: true }, me, true);
  // Close to a wall the rod is held upright.
  const way = sub(tip, me);
  const hit = w.phys.castRay(new w.R.Ray(me, way), 1, true, undefined, GROUPS.look >>> 0, undefined, p.body);
  const it = w.spawnItem('bob', hit ? addScaled(me, way, Math.max(0.1, hit.timeOfImpact - 0.2)) : tip);
  w.itemBody(it.id)!.setLinvel(flung(p.input.yaw, p.input.pitch, k, p.body.linvel()), true);
  const has = bait && isBait(bait) && g.take({ [bait]: 1 }) ? bait : undefined;
  const r: Rope = { id: w.id(), len: 1.2, goal: 1.2, a: { k: 'item', id: it.id, at: v3() }, hands: new Map(), pull: 0, load: 0, slip: 0, line: { ...ROD } };
  w.ropes.set(r.id, r);
  w.casts.set(r.id, { id: r.id, bob: it.id, by: p.id, bait: has, wet: 0, at: { ...w.itemPos(it.id) }, drawn: 0, left: 0.3 + w.rng() * 0.8, fish: 0, early: 0 });
  holdRope(w, p, r, r.len);
  r.pays = p.id;
  w.castsAt++;
  w.emit({ t: 'cast', at: tip, who: p.id, k });
  return undefined;
}

/** The line is wound up. What is still on the hook goes back into the bag, a fish goes its way. */
export function windUp(g: Game, c: Cast): void {
  const w = g.world;
  w.casts.delete(c.id);
  w.castsAt++;
  if (c.bait) g.give({ [c.bait]: 1 });
  part(g, c);
  const r = w.ropes.get(c.id);
  if (!r) return;
  for (const id of [...r.hands.keys()]) {
    const p = w.players.get(id);
    if (p?.rope === r.id) w.letGo(p);
  }
  w.ropes.delete(r.id);
  w.ropesAt++;
}
/** Float and fish are rid of the line. */
function part(g: Game, c: Cast): void {
  const w = g.world;
  if (c.bob) w.removeItem(c.bob);
  const f = w.fish.get(c.fish);
  const it = w.items.get(c.fish);
  c.fish = c.bob = 0;
  if (!f || !it || it.held || it.fixed || linesOn(w, f.id).some((r) => r.id !== c.id)) return;
  flee(w, f);
}
function flee(w: World, f: Fish): void {
  Object.assign(f, { mood: 'flees', since: w.time, until: w.time + 5 + w.rng() * 2, line: 0, runs: true });
}
/** Picks up a line again that was tied to something. */
export function takeCast(g: Game, p: Player, id: number): string | undefined {
  const w = g.world;
  const r = w.ropes.get(id);
  if (!r?.b || r.hands.size || busy(p)) return undefined;
  const at = farEnd(w, r);
  if (!at || !g.near(p, at, 5)) return 'Xa quá, lại gần hơn.';
  r.b = undefined;
  p.rod = true;
  w.casts.get(r.id)!.by = p.id;
  w.castsAt++;
  holdRope(w, p, r, r.len);
  return undefined;
}

/** Light of lamps on the water at a place, 0..1. */
export function lampAt(w: World, at: Vec): number {
  let sum = 0;
  for (const m of w.machines.values()) {
    if (!m.con.live || dist(m.con.pos, at) > 60) continue;
    for (const p of m.con.parts) if (p.kind === 'lamp') sum += Math.max(0, m.effort.get(p.id) ?? 0) * m.served * shed('lamp', dist(m.posOf(p), at));
  }
  for (const [id, l] of w.lamps) {
    const p = w.players.get(id);
    if (p && l.fire > 0) sum += shed('candle', dist(p.body.translation(), at));
  }
  for (const f of w.fish.values()) if (f.kind === 'fish_den') sum += shed('fish', dist(w.itemPos(f.id), at));
  return clamp(sum, 0, 1);
}

// ------------------------------------------------------------------ the hook

/** What a line has flown into, or been drawn over. */
function snag(g: Game, c: Cast, r: Rope, to: Vec): boolean {
  const w = g.world;
  const way = sub(to, c.at);
  const l = len(way);
  const own = w.players.get(c.by);
  const bob = w.itemBody(c.bob)!;
  const catchOn = (a: End, k: NonNullable<Cast['snag']>['k'], at: Vec): boolean => {
    r.a = a;
    c.snag = { k, at: w.time };
    if (c.bait) g.give({ [c.bait]: 1 });
    c.bait = undefined;
    w.removeItem(c.bob);
    c.bob = 0;
    shorten(w, r);
    w.castsAt++;
    w.emit({ t: 'snag', at, who: c.by });
    return true;
  };
  // Goods that float, and beans, are caught by a near miss as well.
  for (const it of w.items.values()) {
    const p = w.itemPos(it.id);
    if (it.id === c.bob || it.held || it.fixed || isCritter(it.kind) || it.kind === 'bob' || w.fish.has(it.id) || dist(p, to) > sizeOf(it) + 0.3) continue;
    return catchOn({ k: 'item', id: it.id, at: v3() }, 'goods', p);
  }
  for (const p of w.players.values()) if (p !== own && dist(p.body.translation(), to) < 0.75) return friend(g, c, p, catchOn);
  if (l < 0.05) return false;
  const hit = w.phys.castRay(new w.R.Ray(c.at, way), 1 + 0.12 / l, true, undefined, GROUPS.look >>> 0, undefined, bob, (o) => o.handle !== own?.collider.handle);
  const p = hit && w.partAt(hit.collider.handle);
  const con = p && w.constructs.get(w.ownerAt(hit.collider.handle)!);
  const m = con && w.machines.get(con.id);
  if (!hit || !p || !con || !m || m.anchored || m.totalMass > HEAVY || (own && guarded(g, own, 'haul', con.owner))) return false;
  // Not the boat the angler stands on.
  if ([...m.bodies.values()].some((b) => b.handle === own?.floor)) return false;
  return catchOn({ k: 'part', c: con.id, id: p.id, at: offsetOn(m.bodyOf(p), m.posOf(p), addScaled(c.at, way, hit.timeOfImpact)) }, 'part', c.at);
}
function friend(g: Game, c: Cast, p: Player, catchOn: (a: End, k: 'bean', at: Vec) => boolean): boolean {
  catchOn({ k: 'bean', id: p.id }, 'bean', p.body.translation());
  const by = g.world.players.get(c.by)?.name;
  g.note(p.id, 'info', `${by || 'Ai đó'} câu trúng bạn rồi!`, 'Lưỡi câu tự rời ra sau một lúc.');
  g.discover('fish_pal');
  return true;
}
/** Nobody has to stay on a hook: whoever hangs there takes it off. */
export function unhook(g: Game, p: Player, id: number): void {
  const w = g.world;
  const a = w.ropes.get(id)?.a;
  const c = w.casts.get(id);
  if (c && a?.k === 'bean' && a.id === p.id) windUp(g, c);
}
/** Takes up the slack between the two ends. */
function shorten(w: World, r: Rope): void {
  const p = holder(w, r);
  const [a, b] = [r.a, farEnd(w, r)];
  const from = a?.k === 'item' ? add(w.itemPos(a.id), rotate(w.itemRot(a.id), a.at)) : a?.k === 'bean' ? w.players.get(a.id)?.body.translation() : a?.k === 'part' ? w.machines.get(a.c)?.posOf(w.machines.get(a.c)!.byId.get(a.id)!) : undefined;
  if (!from || !b) return;
  r.pays = undefined;
  r.len = r.goal = clamp(dist(from, b), 0.8, 90);
  if (p) r.hands.set(p.id, r.len);
  w.ropesAt++;
}

/** The float on its way through the air, until it lies on the water or somewhere else. */
function flies(g: Game, c: Cast, r: Rope): void {
  const w = g.world;
  const b = w.itemBody(c.bob)!;
  const at = { ...b.translation() };
  if (snag(g, c, r, at)) return;
  c.at = at;
  if (at.y < 0.1 && w.terrain.at(at.x, at.z) < -0.15) {
    c.wet = w.time;
    r.pays = undefined;
    const v = b.linvel();
    b.setLinvel(v3(v.x * 0.15, Math.max(v.y * 0.2, -1), v.z * 0.15), true);
    w.castsAt++;
    w.emit({ t: 'plop', at: v3(at.x, 0, at.z), who: c.by });
    aid(g, c, r, at);
  } else if (len(b.linvel()) < 0.6) r.pays = undefined;
}
/** A second line for a fish that is too much for one: its hook takes hold as well. */
function aid(g: Game, c: Cast, r: Rope, at: Vec): void {
  const w = g.world;
  for (const f of w.fish.values()) {
    const p = w.itemPos(f.id);
    if (f.mood !== 'hooked' || f.kg < HELPED || Math.hypot(p.x - at.x, p.z - at.z) > NEAR_FISH) continue;
    if (c.bait) g.give({ [c.bait]: 1 });
    hang(w, c, r, f);
    w.emit({ t: 'hook', at: p, who: c.by });
    const [one, two] = linesOn(w, f.id).map((x) => holder(w, x)?.id);
    if (one && two && one !== two) g.discover('fish_two');
    return;
  }
}
/** The fish hangs on the line in place of the float. */
function hang(w: World, c: Cast, r: Rope, f: Fish): void {
  const it = w.items.get(f.id)!;
  w.removeItem(c.bob);
  c.bob = 0;
  c.bait = undefined;
  c.fish = f.id;
  r.a = { k: 'item', id: f.id, at: mouthOf(sizeOf(it)) };
  shorten(w, r);
  w.castsAt++;
}

/** The float lies on the water and waits. */
function waitsFor(g: Game, c: Cast, r: Rope, dt: number): void {
  const w = g.world;
  const at = { ...w.itemPos(c.bob) };
  c.drawn += (Math.hypot(at.x - c.at.x, at.z - c.at.z) / dt - c.drawn) * Math.min(1, 5 * dt);
  if (c.drawn > 0.6 && !c.fish && snag(g, c, r, at)) return;
  c.at = at;
  const p = holder(w, r);
  // Fish that only follow the bait stay behind in the water.
  if (p && r.len < WOUND && w.fish.get(c.fish)?.mood !== 'holds') return windUp(g, c);
  if (c.fish || w.terrain.at(at.x, at.z) > -0.6) return;
  const lamp = lampAt(w, at);
  const h = hauntAt(w.terrain, at.x, at.z, w.time, w.sky, lamp);
  const all = takers(h, c.bait, c.drawn, shoalAt(w.terrain, at.x, at.z, w.time, w.wish)?.kind);
  c.left -= dt / waits(all);
  if (c.left > 0) return;
  const kind = lot(all, w.rng());
  if (kind) come(w, c, at, h, kind);
}
/** Something has smelt the bait. */
function come(w: World, c: Cast, at: Vec, h: Haunt, kind: FishKind): void {
  const kg = weighed(kind, w.rng());
  const r = girthOf(kind, kg);
  c.left = 0.5 + w.rng() * 0.7;
  c.early = 0;
  const hook = hookAt(w, c);
  let from: Vec | undefined;
  const a0 = w.rng() * 6.28;
  for (let i = 0; i < 9 && !from && kind !== 'fish_dep'; i++) {
    const a = a0 + i * 2.4;
    const d = FROM[0] + (FROM[1] - FROM[0]) * w.rng() - i * 0.3;
    const q = v3(at.x + Math.sin(a) * d, 0, at.z + Math.cos(a) * d);
    const bed = Math.max(w.terrain.at(q.x, q.z), w.terrain.at((q.x + at.x) / 2, (q.z + at.z) / 2));
    if (bed < -r * 2 - 0.5) from = v3(q.x, Math.max(bed + r + 0.2, -1.5 - w.rng()), q.z);
  }
  from ??= v3(hook.x + 0.3, hook.y - 0.2, hook.z);
  const f = hatch(w, kind, kg, r, from, Math.atan2(hook.x - from.x, hook.z - from.z));
  f.line = c.id;
  f.lit = h.lamp > 0.3 && h.sun < 0.15;
  f.until = w.time + 14;
  const [least, most] = FISH[kind].nibbles;
  f.tastes = least + Math.floor(w.rng() * (most - least + 1));
  if (!FISH[kind].push[0]) f.wind = 0;
  c.fish = f.id;
  w.castsAt++;
}
/** Where the hook of a line hangs under its float. */
export function hookAt(w: World, c: Pick<Cast, 'bob'>): Vec {
  const p = w.itemPos(c.bob);
  return v3(p.x, Math.max(p.y - HANGS, w.terrain.at(p.x, p.z) + 0.2), p.z);
}

/** Pulls the rod up. `seen`: the time on the screen of the player. */
export function strike(g: Game, p: Player, seen: number): void {
  const w = g.world;
  const c = castOf(w, p);
  const r = ropeOf(w, p);
  if (!c?.wet || !r || !c.bob) return;
  w.emit({ t: 'strike', at: { ...p.body.translation() }, who: p.id });
  const b = w.itemBody(c.bob)!;
  const back = sub(farEnd(w, r) ?? p.body.translation(), b.translation());
  const l = Math.max(1, Math.hypot(back.x, back.z));
  const f = w.fish.get(c.fish);
  const t = clamp(seen, w.time - LATE, w.time);
  if (f?.mood === 'holds' && t <= f.until + 0.12) return hooked(g, c, r, f);
  b.setLinvel(v3((back.x / l) * 1.6, 1.1, (back.z / l) * 1.6), true);
  if (!f || (f.mood !== 'tastes' && f.mood !== 'comes')) return;
  // Once it only starts back.
  c.early++;
  if (c.early > 1) leaves(w, c, f);
  else if (f.mood === 'tastes') Object.assign(f, { tastes: Math.max(1, f.tastes), until: w.time + 1 + w.rng() });
}
function leaves(w: World, c: Cast, f: Fish): void {
  c.fish = 0;
  c.left = 0.6 + w.rng() * 0.8;
  flee(w, f);
  w.castsAt++;
}
function hooked(g: Game, c: Cast, r: Rope, f: Fish): void {
  const w = g.world;
  hang(w, c, r, f);
  r.line!.gives = true;
  Object.assign(f, { mood: 'hooked', since: w.time, line: r.id, slack: 0, runs: false, until: w.time + 0.12 });
  w.emit({ t: 'hook', at: w.itemPos(f.id), who: c.by });
}

// ------------------------------------------------------------------ the fish

/** Turns towards a place. */
function aim(f: Fish, from: Vec, to: Vec): number {
  const d = sub(to, from);
  f.yaw = Math.atan2(d.x, d.z);
  f.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
  return len(d);
}
/** Keeps to water that is deep enough: turns aside where the ground comes up, and stays off the bed and under the surface. */
function clear(w: World, f: Fish, at: Vec, r: number): void {
  const deep = (a: number): boolean => w.terrain.at(at.x + Math.sin(a) * 3, at.z + Math.cos(a) * 3) < -0.7 - r;
  if (!deep(f.yaw)) f.yaw += [0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3].find((a) => deep(f.yaw + a)) ?? Math.PI;
  if (at.y < w.terrain.at(at.x, at.z) + r + 0.5) f.pitch = Math.max(f.pitch, 0.25);
  if (at.y > -r - 0.1) f.pitch = Math.min(f.pitch, -0.12);
}

function live(g: Game, f: Fish, dt: number): void {
  const w = g.world;
  const it = w.items.get(f.id);
  if (!it) return;
  const gaffs = [...w.players.values()].find((p) => p.haul?.id === f.id);
  if (it.held || it.fixed || gaffs) {
    const lines = linesOn(w, f.id);
    if (!f.counted) landed(g, f, it.held ?? gaffs?.id ?? lines.map((r) => w.casts.get(r.id)?.by).find((x) => x) ?? 0);
    for (const r of lines) {
      const c = w.casts.get(r.id);
      if (c) windUp(g, c);
    }
    Object.assign(f, { mood: 'flees', line: 0, runs: false, beat: 0, until: w.time + 6 });
    f.wind = Math.max(0, f.wind - dt / 40);
    if (f.wind <= 0) still(w, f);
    return;
  }
  const at = { ...w.itemPos(f.id) };
  if (!f.wet) return flops(g, f, it, dt);
  const c = w.casts.get(f.line);
  if (f.mood === 'hooked') return fights(g, f, it, at, dt);
  if (f.mood === 'flees') return away(g, f, it, at);
  if (!c?.bob) return flee(w, f);
  const hook = hookAt(w, c);
  const mouth = add(at, rotate(w.itemRot(f.id), mouthOf(sizeOf(it))));
  const d = aim(f, at, hook);
  const off = dist(mouth, hook);
  if (f.mood === 'comes') {
    // It turns towards the hook first: a large one would go round and round it.
    f.beat = Math.cos(f.yaw - f.way) < 0.5 ? 0.03 : off > 1.8 ? 0.8 : 0.18;
    if (off < 0.35) Object.assign(f, { mood: 'tastes', until: w.time + 0.3 });
    else if (w.time > f.until) leaves(w, c, f);
  } else if (f.mood === 'tastes') {
    f.beat = off > 0.3 && d > 0.3 ? 0.14 : 0.02;
    if (w.time < f.until) return clear(w, f, at, sizeOf(it));
    if (f.tastes-- > 0) nibbles(w, c, f);
    else bites(w, c, f);
  } else holds(g, c, f, at);
  clear(w, f, at, sizeOf(it));
}
/** It pushes the bait with its nose: the float dips. */
function nibbles(w: World, c: Cast, f: Fish): void {
  f.until = w.time + 0.45 + w.rng() * 0.55;
  const b = w.itemBody(c.bob)!;
  const v = b.linvel();
  const k = clamp(0.5 + Math.cbrt(f.kg) * 0.3, 0.6, 1.3);
  b.setLinvel(v3(v.x + Math.sin(f.way) * 0.3 * k, -1.5 * k, v.z + Math.cos(f.way) * 0.3 * k), true);
  w.emit({ t: 'nib', at: { ...b.translation() }, who: c.by, k });
}
function bites(w: World, c: Cast, f: Fish): void {
  Object.assign(f, { mood: 'holds', since: w.time, until: w.time + FISH[f.kind].holds, runs: false });
  w.castsAt++;
  w.emit({ t: 'bite', at: { ...w.itemPos(c.bob) }, who: c.by });
}
/** It swims off with the bait in its mouth, and the float goes under. */
function holds(g: Game, c: Cast, f: Fish, at: Vec): void {
  const w = g.world;
  const r = w.ropes.get(c.id);
  if (!r) return;
  const from = farEnd(w, r);
  if (from) f.yaw = Math.atan2(at.x - from.x, at.z - from.z);
  f.pitch = -0.3;
  f.beat = 0.13;
  const b = w.itemBody(c.bob)!;
  const p = b.translation();
  const v = w.itemBody(f.id)!.linvel();
  b.setLinvel(v3(v.x * 0.8, clamp((-0.42 - p.y) * 6, -2.4, 1), v.z * 0.8), true);
  // Nobody is there to pull: some hook themselves.
  if (!r.hands.size && w.time - f.since > 0.5 && !f.runs) {
    f.runs = true;
    if (w.rng() < ITSELF) return hooked(g, c, r, f);
  }
  if (w.time < f.until + LATE) return;
  c.bait = undefined;
  leaves(w, c, f);
  w.emit({ t: 'missed', at: { ...p }, who: c.by });
}
function away(g: Game, f: Fish, it: Cargo, at: Vec): void {
  const w = g.world;
  if (f.counted && !f.runs) {
    // It was in somebody's arms, and is back where it belongs.
    f.runs = true;
    f.until = w.time + 5;
    if (f.kind !== 'fish_dep') g.discover('fish_free');
  }
  f.wind = Math.max(f.wind, 0.05);
  f.beat = 0.8;
  const near = [...w.players.values()].map((p) => p.body.translation()).sort((a, b) => dist(a, at) - dist(b, at))[0];
  if (near) f.yaw = Math.atan2(at.x - near.x, at.z - near.z);
  f.pitch = -0.45;
  if (f.kind === 'fish_dep') return void Object.assign(f, { beat: 0, wind: 0 }, w.time > f.until && w.removeItem(f.id));
  clear(w, f, at, sizeOf(it));
  if (f.puffed) puff(g, f, it, false);
  if (w.time > f.until) w.removeItem(f.id);
}
/** Takes a gulp of air and is a ball, or lets it out again. */
function puff(g: Game, f: Fish, it: Cargo, on: boolean): void {
  if (f.puffed === on) return;
  f.puffed = on;
  resize(g.world, it, girthOf(f.kind, f.kg) * (on ? PUFF : 1));
  g.world.itemCollider(it.id)?.setRestitution(on ? 0.75 : 0.05);
  if (!on) return;
  g.world.emit({ t: 'puffs', at: g.world.itemPos(it.id) });
  g.discover('fish_puff');
}

/** Runs, rests, and gets tired of it: the harder the line pulls, the sooner. */
function fights(g: Game, f: Fish, it: Cargo, at: Vec, dt: number): void {
  const w = g.world;
  const lines = linesOn(w, f.id);
  if (!lines.length) return flee(w, f);
  const def = FISH[f.kind];
  const from = farEnd(w, lines[0]);
  if (!from) return;
  const size = Math.cbrt(f.kg / def.kg[1]);
  const share = lines.reduce((s, r) => s + r.pull / ROD.tear, 0);
  if (w.time - f.since > GRACE) for (const r of lines) r.line!.gives = undefined;
  f.slack = share * ROD.tear > 1 ? 0 : f.slack + dt;
  if (f.slack > SHAKES && f.wind > 0.1 && w.time - f.since > 4) return shakesOff(g, f, lines);
  boat(g, lines, at);
  if (f.wind <= 0) {
    f.beat = 0;
    f.runs = false;
    // Nobody can lift such a one, but it is beaten all the same.
    const by = holder(w, lines[0]);
    if (by && !f.counted && f.kg > LIFT_LIMIT && dist(by.body.translation(), at) < 4.5) landed(g, f, by.id);
    f.yaw = Math.atan2(from.x - at.x, from.z - at.z);
    f.pitch = 0;
    return;
  }
  if (w.time > f.until) spurts(w, f, from, at, size);
  const spent = f.runs ? 0.5 + 1.1 * Math.min(1.6, share) : share > 0.25 ? 0.25 : -0.12;
  f.wind = clamp(f.wind - (dt * spent) / (Math.max(1, def.wind) * size), 0, 1);
  f.beat = f.runs ? 0.55 + 0.45 * Math.min(1, f.wind * 2.5) : 0.1;
  // A resting fish is turned round by its mouth.
  if (!f.runs && share > 0.08) f.yaw = Math.atan2(from.x - at.x, from.z - at.z);
  if (!f.runs) f.pitch = clamp(-0.5 - at.y, -0.2, 0.3);
  clear(w, f, at, sizeOf(it));
  if (f.kind === 'fish_noc' && at.y > -0.7 && f.wind < 0.6) puff(g, f, it, true);
}
/** The next run: away from whoever pulls, to one side or the other, down, or out of the water. */
function spurts(w: World, f: Fish, from: Vec, at: Vec, size: number): void {
  const def = FISH[f.kind];
  f.runs = !f.runs;
  f.until = w.time + def.spurt[f.runs ? 0 : 1] * size * (0.75 + 0.5 * w.rng());
  if (!f.runs) return;
  f.yaw = Math.atan2(at.x - from.x, at.z - from.z) + pick([-1.1, -0.6, 0.6, 1.1], w.rng());
  f.pitch = -def.dives * 0.9;
  if (def.leaps > w.rng() && at.y > -2.2) {
    f.pitch = 1;
    const b = w.itemBody(f.id)!;
    const v = b.linvel();
    b.setLinvel(v3(v.x, Math.max(v.y, Math.sqrt(2 * 9.81 * (0.9 + w.rng() - at.y))), v.z), true);
  }
}
function shakesOff(g: Game, f: Fish, lines: readonly Rope[]): void {
  const w = g.world;
  flee(w, f);
  for (const r of lines) {
    const c = w.casts.get(r.id);
    if (!c) continue;
    c.fish = 0;
    g.note(c.by, 'bad', 'Dây chùng, cá nhả câu rồi.', 'Lúc nó nghỉ thì quấn dây vào, đừng để dây võng.');
    windUp(g, c);
  }
}
/** A boat without anybody at the wheel follows the fish. */
function boat(g: Game, lines: readonly Rope[], at: Vec): void {
  const w = g.world;
  for (const r of lines) {
    const c = w.casts.get(r.id);
    const p = holder(w, r);
    if (!c || !p) continue;
    const con = [...w.machines.values()].find((m) => p.floor !== null && [...m.bodies.values()].some((b) => b.handle === p.floor));
    if (!con || w.ridden(con.con.id) || r.pull < 10) {
      if (!con) c.tow = undefined;
      continue;
    }
    // It tears the anchor out.
    con.towed = w.time + 1;
    const me = p.body.translation();
    c.tow ??= { ...me };
    if (Math.hypot(me.x - c.tow.x, me.z - c.tow.z) > TOWS && dist(me, at) > 1) g.discover('fish_tow');
  }
}
/** Out of the water it throws itself about, and soon has no breath left for that. */
function flops(g: Game, f: Fish, it: Cargo, dt: number): void {
  const w = g.world;
  const b = w.itemBody(f.id)!;
  if (f.kind === 'fish_dep') return;
  f.beat = 0.7;
  f.wind = Math.max(0, f.wind - dt / 30);
  if (f.kind === 'fish_noc' && f.wind > 0.05) puff(g, f, it, true);
  if (f.kind === 'fish_duoi') zap(g, f);
  if (f.wind <= 0) {
    puff(g, f, it, false);
    // Whoever picks it up within a while still has caught it.
    if (f.counted || (w.time > f.since + LIES && f.mood !== 'hooked')) still(w, f);
    return;
  }
  if (f.mood !== 'hooked') f.since = w.time;
  if (w.time < f.until || Math.abs(b.linvel().y) > 0.5) return;
  f.until = w.time + 0.3 + w.rng() * (0.5 + 1.6 * (1 - f.wind));
  const a = w.rng() * 6.28;
  const k = (0.5 + 0.5 * f.wind) / Math.max(0.8, Math.cbrt(f.kg));
  b.setLinvel(v3(Math.sin(a) * 1.1 * k, 2.6 * k, Math.cos(a) * 1.1 * k), true);
  f.way += (w.rng() - 0.5) * 2.4;
  w.emit({ t: 'flop', at: w.itemPos(f.id), k: clamp(Math.cbrt(f.kg) * 0.35, 0.2, 1) });
}

/** What hangs on a hook that is no fish. */
function drags(g: Game, c: Cast, r: Rope): void {
  const w = g.world;
  if (!c.snag || !r.a || (c.snag.k === 'bean' && w.time - c.snag.at > PAL)) return windUp(g, c);
  const p = holder(w, r);
  // Goods that are close enough are taken by hand.
  if (p && r.len < WOUND * 0.7 && p.input.roll && c.snag.k !== 'goods') windUp(g, c);
}

/** Lines, floats and everything with fins. Runs twenty times a second. */
export function stepAngling(g: Game, dt: number): void {
  const w = g.world;
  for (const c of [...w.casts.values()]) {
    const r = w.ropes.get(c.id);
    if (!r) {
      const f = w.fish.get(c.fish);
      if (w.players.has(c.by)) g.note(c.by, 'bad', 'Đứt dây câu!', f ? 'Cá đang lao thì buông nút quấn, cho dây chạy ra. Nó nghỉ thì hãy quấn.' : undefined);
      c.bait = undefined;
      windUp(g, c);
    } else if (!r.a || (!r.hands.size && !r.b)) windUp(g, c);
    else if (c.bob && !w.items.has(c.bob)) windUp(g, c);
    else if (c.bob && !c.wet) flies(g, c, r);
    else if (c.bob) waitsFor(g, c, r, dt);
    else if (!c.fish) drags(g, c, r);
    else {
      rings(g, r);
      swings(g, r, c.fish);
    }
  }
  for (const f of [...w.fish.values()]) live(g, f, dt);
}
/** Wound all the way in, what dangles from the rod swings into the arms. */
function swings(g: Game, r: Rope, fish: number): void {
  const w = g.world;
  const p = holder(w, r);
  const f = w.fish.get(fish);
  const it = w.items.get(fish);
  if (!p?.angles || !f || !it || !p.input.roll || r.len > DANGLES + 0.25 || w.time - f.since < 0.6 || f.kg > liftLimit(p) || seize(g, p, it)) return;
  if (dist(w.itemPos(fish), p.body.translation()) > 3.2) return;
  w.hold(p, fish);
  w.emit({ t: 'grab', at: w.itemPos(fish) });
}
/** A line that is tied to a bell tells everybody when something pulls at it. */
function rings(g: Game, r: Rope): void {
  const e = r.b;
  if (e?.k !== 'part' || r.pull < 12) return;
  if (g.world.machines.get(e.c)?.byId.get(e.id)?.kind === 'bell') g.discover('fish_bell');
}
