import type { Mirror } from '@starlight/net';
import { addScaled, BUILDINGS, clamp, cross, norm, scale, sub, v3, type Building, type Terrain, type Vec } from '@starlight/sim';
import { pickPart } from './pick';

/** A thing of the town stops the lens from this width and height on, m. Posts, rails, trunks, crates and people do not: turning round beside them must not move the lens. */
const WIDE = 1.3;
const HIGH = 1.6;
export const WALLS: readonly Building[] = BUILDINGS.filter((b) => b.half && b.kind !== 'net' && Math.max(b.half[0], b.half[2]) * 2 >= WIDE && b.half[1] * 2 > HIGH);
/** The lens keeps this far from walls, m, or their near side is cut open. */
const OFF = 0.24;
/** A wall of blocks reaches this far to every side of the line, m. */
const BROAD = 0.42;
/** How far to either side the lens feels ahead, rad, and the part of its way it gives up per rad on the way to a wall there. */
const FEELS = [0.06, 0.13, 0.22, 0.34, 0.48, 0.66];
const GIVES = 1.45;
/** It also feels where the bean will be in so many seconds, and the part of its way it gives up until then. */
const SOON: readonly (readonly [number, number])[] = [[0.1, 0], [0.22, 0.22], [0.38, 0.5]];

/** Part of the way from `a` along `way` that is free of one thing of the town, 1 for all of it. A wall somebody stands in already does not count. */
function wall(b: Building, a: Vec, way: Vec): number {
  const [cs, sn] = [Math.cos(b.yaw), Math.sin(b.yaw)];
  const half = b.half!;
  const [rx, ry, rz] = [a.x - b.x, a.y - b.y - half[1], a.z - b.z];
  const lo = [rx * cs - rz * sn, ry, rx * sn + rz * cs];
  const go = [way.x * cs - way.z * sn, way.y, way.x * sn + way.z * cs];
  let near = -Infinity;
  let far = Infinity;
  for (let i = 0; i < 3; i++) {
    const h = half[i] + OFF;
    if (Math.abs(go[i]) < 1e-6) {
      if (Math.abs(lo[i]) > h) return 1;
      continue;
    }
    const [t0, t1] = [(-h - lo[i]) / go[i], (h - lo[i]) / go[i]];
    near = Math.max(near, Math.min(t0, t1));
    far = Math.min(far, Math.max(t0, t1));
  }
  return near < far && near > 0 && near < 1 ? near : 1;
}

/** How deep a place lies in a wall, with the room the lens keeps from it, m; below 0 outside. Walls that `head` is in already do not count. */
function within(head: Vec, reach: number): ((p: Vec) => number) | null {
  const deep = (b: Building, p: Vec): number => {
    const [cs, sn, h] = [Math.cos(b.yaw), Math.sin(b.yaw), b.half!];
    const [x, y, z] = [p.x - b.x, p.y - b.y - h[1], p.z - b.z];
    return OFF + Math.min(h[0] - Math.abs(x * cs - z * sn), h[1] - Math.abs(y), h[2] - Math.abs(x * sn + z * cs));
  };
  const near = WALLS.filter((b) => Math.hypot(b.x - head.x, b.z - head.z) < reach + Math.hypot(b.half![0], b.half![2]) && deep(b, head) <= 0);
  return near.length ? (p) => near.reduce((d, b) => Math.max(d, deep(b, p)), -1) : null;
}

/** Part of the way from `a` along `way` that is free of blocks. A single post or a rail lets the lens pass. */
function blocks(m: Mirror, a: Vec, way: Vec, long: number, skip: number): number {
  if (m.cons.size === 0) return 1;
  const cons = [...m.cons.values()].filter((c) => c.id !== skip);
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

/** Part of the straight way from the head to where the lens wants to be that no wall cuts off. */
function free(m: Mirror, head: Vec, lens: Vec, skip = 0): number {
  const way = sub(lens, head);
  const long = Math.hypot(way.x, way.y, way.z);
  if (long < 0.05) return 1;
  let t = blocks(m, head, way, long, skip);
  for (const b of WALLS) if (Math.abs(b.x - head.x) + Math.abs(b.z - head.z) < long + 8) t = Math.min(t, wall(b, head, way));
  return t;
}

/**
 * How far back the lens may go, m, up to `back`: `now` as things are, and `soon` with what the sides feel, so that beside a wall it has come in before it gets there.
 * `at`: where it is after so many metres; `lead`: how far the view turns before the lens can follow, rad; `goes`, `turns`: how fast the bean walks, m/s, and the view turns, rad/s.
 */
export function lane(m: Mirror, head: Vec, at: (d: number) => Vec, back: number, skip: number, lead: number, goes: Vec, turns: number): { now: number; soon: number } {
  const deep = within(head, back + 1);
  const reach = (turn: number, dx = 0, dz = 0): number => {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const p = (d: number): Vec => {
      const q = at(d);
      const [x, z] = [q.x - head.x, q.z - head.z];
      return v3(head.x + dx + x * c + z * s, q.y, head.z + dz + z * c - x * s);
    };
    const from = v3(head.x + dx, head.y, head.z + dz);
    // Whoever walks up to a wall is not in it a moment later.
    if (deep && deep(from) > 0) return back;
    const way = sub(p(back), from);
    const open = back * blocks(m, from, way, Math.max(0.05, Math.hypot(way.x, way.y, way.z)), skip);
    return deep ? along(p, deep, open) : open;
  };
  const now = reach(0);
  let soon = now;
  if (!deep && m.cons.size === 0) return { now, soon };
  for (const far of FEELS)
    for (const to of [1, -1]) {
      const spare = back * GIVES * Math.max(0, far - Math.max(0, lead * to));
      if (spare < soon) soon = Math.min(soon, spare + reach(far * to));
    }
  if (Math.abs(goes.x) + Math.abs(goes.z) > 0.5) for (const [t, k] of SOON) if (k * back < soon) soon = Math.min(soon, k * back + reach(clamp(turns * t, -0.6, 0.6), goes.x * t, goes.z * t));
  return { now, soon };
}

/** Where it is asked whether there is room beside the way of the lens: a bit ahead of the bean, and in steps back to the lens, m. */
const ASKS = [-0.9, -0.3, 0.3, 1, 1.8, 2.8, 4, 5.5];
/**
 * How much of the shoulder walls leave room for, 0..1: no more than half of what is free there, or the least turn that way would push the lens in.
 * The whole way counts: past the end of a wall the lens stays narrow until the wall is behind it, too.
 */
export function beside(m: Mirror, head: Vec, dir: Vec, side: Vec, back: number, skip: number): number {
  let room = 1;
  for (const d of ASKS) {
    if (d > back + 0.5 || room <= 0) break;
    const a = addScaled(head, dir, -d);
    room = Math.min(room, free(m, a, addScaled(a, side, 2), skip));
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
/** What the lens has to stay above. */
export const groundOf = (terrain: Terrain): ((p: Vec) => number) => (p) => terrain.ground(p.x, p.y + 1, p.z) + CLEAR;
