import type { ConView, Mirror } from '@starlight/net';
import { addScaled, BUILDINGS, clamp, cross, norm, PLAYER_RADIUS, scale, sub, v3, type Building, type Terrain, type Vec } from '@starlight/sim';
import { groupBounds, pickPart } from './pick';

/** A thing of the town stops the lens from this width and height on, m. Posts, rails, trunks, crates and people do not: turning round beside them must not move the lens. */
const WIDE = 1.3;
const HIGH = 1.6;
/** And it looks through these, which are hardly wider than that (`KITSEE`). */
const THIN: ReadonlySet<string> = new Set(['board', 'zoetrope', 'pagoda']);
export const WALLS: readonly Building[] = BUILDINGS.filter((b) => b.half && b.kind !== 'net' && !THIN.has(b.kind) && Math.max(b.half[0], b.half[2]) * 2 >= WIDE && b.half[1] * 2 > HIGH);
/** The lens keeps this far from walls, m, or their near side is cut open. */
const OFF = 0.24;
/** Beside a bean that is nearer to a wall than that, the lens may come so much nearer itself, as a share of what the bean has. */
const SHARE = 0.6;
/** A wall of blocks reaches this far to every side of the line, m. */
const BROAD = 0.42;
/** How far to either side the lens feels ahead, rad, and the part of its way it gives up per rad on the way to a wall there. */
const FEELS = [0.02, 0.06, 0.13, 0.22, 0.34, 0.48, 0.66];
const GIVES = 1.45;
/** It also feels where the bean will be in so many seconds, and the part of its way it gives up until then. */
const SOON: readonly (readonly [number, number])[] = [[0.1, 0], [0.22, 0.22], [0.38, 0.5]];

/** Seen from a thing: along its width, height and depth. Round a trunk or an igloo there is only out from the middle, and height: a box would have corners where beans can stand. */
function local(b: Building, p: Vec): [number, number, number] {
  const [x, y, z] = [p.x - b.x, p.y - b.y - b.half![1], p.z - b.z];
  if (b.round) return [Math.hypot(x, z), y, 0];
  const [cs, sn] = [Math.cos(b.yaw), Math.sin(b.yaw)];
  return [x * cs - z * sn, y, x * sn + z * cs];
}
/**
 * Half its size with the room the lens keeps from it, for a way that begins at `from`; none when that is in it.
 * A bean that touches a wall is nearer than that itself: the lens then keeps a share of the room the head has, or the way along the wall would end where it begins.
 */
function hull(b: Building, from: Vec): [number, number, number] | null {
  const gaps = local(b, from).map((v, i) => Math.abs(v) - b.half![i]);
  if (Math.max(...gaps) <= 0) return null;
  return gaps.map((g, i) => b.half![i] + (g > 0 ? Math.min(OFF, g * SHARE) : OFF)) as [number, number, number];
}

/** Part of the way from `a` along `way` that is free of one thing of the town, 1 for all of it. A wall somebody stands in already does not count. */
function wall(b: Building, a: Vec, way: Vec): number {
  const h = hull(b, a);
  if (!h) return 1;
  const [cs, sn] = [Math.cos(b.yaw), Math.sin(b.yaw)];
  const lo = local(b, a);
  const go = [way.x * cs - way.z * sn, way.y, way.x * sn + way.z * cs];
  let near = -Infinity;
  let far = Infinity;
  if (b.round) {
    const [x, z] = [a.x - b.x, a.z - b.z];
    const l = way.x * way.x + way.z * way.z;
    const mid = -(x * way.x + z * way.z) / Math.max(l, 1e-9);
    const half = (h[0] * h[0] - (x + way.x * mid) ** 2 - (z + way.z * mid) ** 2) / Math.max(l, 1e-9);
    if (half <= 0) return 1;
    [near, far] = [mid - Math.sqrt(half), mid + Math.sqrt(half)];
  }
  for (let i = b.round ? 1 : 0; i < (b.round ? 2 : 3); i++) {
    if (Math.abs(go[i]) < 1e-6) {
      if (Math.abs(lo[i]) > h[i]) return 1;
      continue;
    }
    const [t0, t1] = [(-h[i] - lo[i]) / go[i], (h[i] - lo[i]) / go[i]];
    near = Math.max(near, Math.min(t0, t1));
    far = Math.min(far, Math.max(t0, t1));
  }
  return near < far && near > 0 && near < 1 ? near : 1;
}

/** How deep a place lies in a wall, with the room the lens keeps from it, m; below 0 outside. */
function within(head: Vec, reach: number): ((p: Vec) => number) | null {
  const near = WALLS.flatMap((b) => {
    if (Math.hypot(b.x - head.x, b.z - head.z) > reach + Math.hypot(b.half![0], b.half![2])) return [];
    const h = hull(b, head);
    return h ? [{ b, h }] : [];
  });
  if (!near.length) return null;
  return (p) => near.reduce((d, { b, h }) => {
    const q = local(b, p);
    return Math.max(d, Math.min(h[0] - Math.abs(q[0]), h[1] - Math.abs(q[1]), h[2] - Math.abs(q[2])));
  }, -1);
}

/** The machines and blocks that reach nearer to a place than `far` metres, without the one that carries the bean. The lens asks a hundred times a picture what is in its way, and in a big town nearly all of them are elsewhere. */
export function around(m: Mirror, at: Vec, far: number, skip = 0): ConView[] {
  const near: ConView[] = [];
  for (const c of m.cons.values()) {
    if (c.id === skip) continue;
    for (const [g, b] of groupBounds(c)) {
      const p = c.bodies.get(g)?.p;
      if (!p || Math.hypot(p.x - at.x, p.y - at.y, p.z - at.z) > far + b.r + Math.hypot(b.c.x, b.c.y, b.c.z)) continue;
      near.push(c);
      break;
    }
  }
  return near;
}

/** Part of the way from `a` along `way` that is free of blocks. A single post or a rail lets the lens pass. */
function blocks(cons: readonly ConView[], a: Vec, way: Vec, long: number): number {
  if (!cons.length) return 1;
  const d = scale(way, 1 / long);
  const hit = pickPart(cons, a, d, 0, long + OFF);
  if (!hit) return 1;
  const right = norm(cross(d, Math.abs(d.y) > 0.95 ? v3(1, 0, 0) : v3(0, 1, 0)));
  const up = cross(right, d);
  let round = 0;
  for (const side of [right, scale(right, -1), up, scale(up, -1)]) {
    const h = pickPart(cons, addScaled(a, side, BROAD), d, 0, long + OFF);
    if (h && Math.abs(h.d - hit.d) < 1.2) round++;
  }
  return round >= 3 ? clamp((hit.d - OFF) / long, 0, 1) : 1;
}

/** Whether a place lies in a house or another big thing of the town. */
export const indoors = (p: Vec): boolean => WALLS.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(b.half![0], b.half![2]) && !hull(b, p));

/** Part of the straight way from the head to where the lens wants to be that no wall cuts off. */
export function free(cons: readonly ConView[], head: Vec, lens: Vec): number {
  const way = sub(lens, head);
  const long = Math.hypot(way.x, way.y, way.z);
  if (long < 0.05) return 1;
  let t = blocks(cons, head, way, long);
  for (const b of WALLS) if (Math.abs(b.x - head.x) + Math.abs(b.z - head.z) < long + 8) t = Math.min(t, wall(b, head, way));
  return t;
}

/** In how many seconds a wall in front stops a bean that goes on like this; none within `most`: Infinity. What the lens would see from inside that wall, or from behind it, never comes. */
export function halt(cons: readonly ConView[], head: Vec, goes: Vec, most: number): number {
  const pace = Math.hypot(goes.x, goes.z);
  if (pace < 0.35) return Infinity;
  const long = pace * most + PLAYER_RADIUS;
  const open = free(cons, head, v3(head.x + (goes.x / pace) * long, head.y, head.z + (goes.z / pace) * long));
  return open < 1 ? Math.max(0, open * long + OFF - PLAYER_RADIUS) / pace : Infinity;
}

/** A bean that goes along a wall is looked for in steps this long, m, and slips off a corner so far before the end of it, as it is round itself. */
const STRIDE = 0.12;
const SLIPS = 0.2;
/** How far a bean has come after each of these times, s, going that way, m/s: along the walls of the town and round their corners, but no further than blocks let it. */
export function slides(cons: readonly ConView[], head: Vec, goes: Vec, times: readonly number[]): Vec[] {
  const pace = Math.hypot(goes.x, goes.z);
  const last = times[times.length - 1];
  const reach = pace * last + PLAYER_RADIUS;
  const near = WALLS.filter((b) => Math.hypot(b.x - head.x, b.z - head.z) < reach + Math.hypot(b.half![0], b.half![2]) && Math.abs(local(b, head)[1]) < b.half![1]);
  const stops = cons.length && pace > 0.35 ? Math.max(0, (blocks(cons, head, v3((goes.x / pace) * reach, 0, (goes.z / pace) * reach), reach) * reach + OFF - PLAYER_RADIUS) / pace) : last;
  const p = { ...head };
  let was = 0;
  return times.map((time) => {
    const t = Math.min(time, stops) - was;
    const n = Math.ceil((t * pace) / STRIDE);
    for (let i = 0; i < n; i++) {
      p.x += (goes.x * t) / n;
      p.z += (goes.z * t) / n;
      for (const b of near) beyond(b, p);
    }
    was += t;
    return v3(p.x - head.x, 0, p.z - head.z);
  });
}
/** Moves a bean out of a wall, to the nearest place where it has room. */
function beyond(b: Building, p: Vec): void {
  const [w, , d] = b.half!;
  const [x, z] = [p.x - b.x, p.z - b.z];
  const [cs, sn] = [Math.cos(b.yaw), Math.sin(b.yaw)];
  const [u, v] = [x * cs - z * sn, x * sn + z * cs];
  // What is left of it without its rounded corners: of a round one the middle.
  const slips = b.round ? w : Math.min(SLIPS, w, d);
  const [a, c] = [clamp(u, slips - w, w - slips), b.round ? 0 : clamp(v, slips - d, d - slips)];
  const gap = Math.hypot(u - a, v - c);
  const room = PLAYER_RADIUS + slips;
  if (gap >= room || gap < 1e-6) return;
  const [nu, nv] = [a + ((u - a) / gap) * room, c + ((v - c) / gap) * room];
  p.x = b.x + nu * cs + nv * sn;
  p.z = b.z - nu * sn + nv * cs;
}

/**
 * How far back the lens may go, m, up to `back`: `now` as things are, and `soon` with what the sides feel, so that beside a wall it has come in before it gets there.
 * `at`: where it is after so many metres; `lead`: how far the view turns before the lens can follow, rad; `goes`, `turns`: how fast the bean walks, m/s, and the view turns, rad/s; `halts`: when a wall stops it, s.
 * `ahead`: the same as `now` for a bean that has gone somewhere else and a view that has turned so much further, up to so many metres back.
 */
export function lane(cons: readonly ConView[], head: Vec, at: (d: number) => Vec, back: number, lead: number, goes: Vec, turns: number, halts: number): { now: number; soon: number; ahead: (by: Vec, back: number, turn?: number) => number } {
  const here = within(head, back + 1);
  const reach = (turn: number, dx = 0, dz = 0, dy = 0, most = back, soft = true): number => {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const p = (d: number): Vec => {
      const q = at(d);
      const [x, z] = [q.x - head.x, q.z - head.z];
      return v3(head.x + dx + x * c + z * s, q.y + dy, head.z + dz + z * c - x * s);
    };
    const from = v3(head.x + dx, head.y + dy, head.z + dz);
    const deep = dx || dz || dy ? within(from, back + 1) : here;
    const way = sub(p(most), from);
    const open = soft ? most * blocks(cons, from, way, Math.max(0.05, Math.hypot(way.x, way.y, way.z))) : most;
    return deep ? along(p, deep, open) : open;
  };
  const now = reach(0, 0, 0, 0, back, false);
  let soon = reach(0);
  const ahead = (by: Vec, most: number, turn = 0): number => reach(turn, by.x, by.z, by.y, most, false);
  if (!here && !cons.length) return { now, soon, ahead };
  for (const far of FEELS)
    for (const to of [1, -1]) {
      const spare = back * GIVES * Math.max(0, far - Math.max(0, lead * to));
      if (spare < soon) soon = Math.min(soon, spare + reach(far * to));
    }
  if (Math.abs(goes.x) + Math.abs(goes.z) > 0.5) for (const [t, k] of SOON) if (k * back < soon) soon = Math.min(soon, k * back + reach(clamp(turns * t, -0.6, 0.6), goes.x * Math.min(t, halts), goes.z * Math.min(t, halts)));
  return { now, soon, ahead };
}

/** Where it is asked whether there is room beside the way of the lens: a bit ahead of the bean, and in steps back to the lens, m. */
const ASKS = [-0.9, -0.3, 0.3, 1, 1.8, 2.8, 4, 5.5];
/**
 * How much of the shoulder walls leave room for, 0..1: no more than half of what is free there, or the least turn that way would push the lens in.
 * The whole way counts: past the end of a wall the lens stays narrow until the wall is behind it, too.
 */
export function beside(cons: readonly ConView[], head: Vec, dir: Vec, side: Vec, back: number): number {
  let room = 1;
  for (const d of ASKS) {
    if (d > back + 0.5 || room <= 0) break;
    const a = addScaled(head, dir, -d);
    room = Math.min(room, free(cons, a, addScaled(a, side, 2)));
  }
  return room;
}

/** The lens keeps this far above the ground, m. */
export const CLEAR = 0.3;
/** How far the lens may go back, m, up to `goal`, before a place on its way is too deep in something. `at`: where it is after so many metres. */
export function along(at: (d: number) => Vec, into: (p: Vec) => number, goal: number): number {
  const deep = (d: number): number => into(at(d));
  const step = 0.3;
  let last = 0;
  for (let d = step; ; d += step) {
    const to = Math.min(d, goal);
    if (deep(to) > 0) {
      let [a, b] = [last, to];
      for (let i = 0; i < 6; i++) {
        const mid = (a + b) / 2;
        if (deep(mid) > 0) b = mid;
        else a = mid;
      }
      return a;
    }
    if (to >= goal) return goal;
    last = to;
  }
}
/** So far below the surface the feet of a bean come that jumps in, m. */
const DEEP = -2.4;
/** The ground or the blocks that a bean above them comes down on; deep water stops it as well. */
export function floorUnder(cons: readonly ConView[], terrain: Terrain, p: Vec): number {
  const ground = Math.max(terrain.ground(p.x, p.y, p.z), DEEP);
  const hit = cons.length && pickPart(cons, p, v3(0, -1, 0), 0, Math.max(0.01, p.y - ground));
  return hit ? p.y - hit.d : ground;
}
/** What the lens has to stay above. */
export const groundOf = (terrain: Terrain): ((p: Vec) => number) => (p) => terrain.ground(p.x, p.y + 1, p.z) + CLEAR;
