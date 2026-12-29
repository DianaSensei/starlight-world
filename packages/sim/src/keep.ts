import { addScaled, dot, rotate, v3, type Vec } from './math';
import { GROUPS, LOCK, ROLLS, type Controls, type Machine } from './machine';
import { isWheel, WHEEL_HALF_WIDTH, WHEEL_RADIUS } from './parts';
import { DIRS } from './grid';
import { localCentre } from './construct';
import type { World } from './world';

/** Looked at so many ticks apart, so far in front of the machine, m, and further by what it drives in so many seconds. */
const EVERY = 6;
const AHEAD = [0.5, 2, 3.5, 5.5] as const;
const SOON = 0.35;
/** Feels for the ground this far to either side, in steps, m. */
const SIDE = 3;
const STEP = 0.25;
/** A way that goes down by so much, and by so much for each metre ahead, is a slope and no edge. */
const DROP = 0.35;
const SLOPE = 0.3;
/** Room it likes to have between its wheels and an edge, and the least it goes for, m. */
const ROOM = 0.7;
const TIGHT = 0.05;
/** Of the whole lock it uses so much at most: less than a key does, so whoever drives has the last word. */
const MOST = 0.5;
/** It goes for the middle in a bend so much tighter than it would have to be. */
const HASTE = 2.4;
/** A key that is held for so many ticks is meant: from then on nobody else steers. */
const HELD = 24;
/** A thumb on a screen seldom pushes straight ahead: less to the side than this is not meant, share of the whole way. */
const MEANT = 0.4;

interface Shape {
  /** The middle between its wheels, seen from the machine, and from there to the front and to the outside of a wheel, m. */
  mid: Vec;
  front: number;
  half: number;
  /** From the first to the last axle, m. */
  long: number;
}
const shapes = new WeakMap<Machine, Shape | null>();
function shapeOf(m: Machine): Shape | null {
  let s = shapes.get(m);
  if (s === undefined) {
    const f = m.seatForward;
    const side = v3(f.z, 0, -f.x);
    const at = m.con.parts.filter((p) => isWheel(p.kind) && Math.abs(DIRS[p.dir].y) < 0.5).map(localCentre);
    s = null;
    if (at.length > 2 && !m.anchored && Math.abs(f.y) < 0.5) {
      const along = at.map((p) => dot(p, f));
      const across = at.map((p) => dot(p, side));
      const [a, b, l, r] = [Math.min(...along), Math.max(...along), Math.min(...across), Math.max(...across)];
      s = { mid: addScaled(addScaled(v3(0, Math.min(...at.map((p) => p.y)) - WHEEL_RADIUS, 0), f, (a + b) / 2), side, (l + r) / 2), front: (b - a) / 2 + WHEEL_RADIUS, half: (r - l) / 2 + WHEEL_HALF_WIDTH, long: b - a };
    }
    shapes.set(m, s);
  }
  return s;
}

const last = new WeakMap<Machine, { tick: number; turn: number; key: number; since: number }>();
/**
 * A bridge is not much wider than a cart, and keys only know left and right. So a machine on wheels steers a little by itself: off the
 * edge of a deck or a cliff, and towards the deck in front of it. Where there is room on both sides it does nothing at all.
 * Tells how much, in parts of the whole lock.
 */
export function keepOn(w: World, m: Machine | undefined, c: Controls): number {
  if (!m) return 0;
  const key = Math.abs(c.turn) < MEANT ? 0 : Math.sign(c.turn);
  let was = last.get(m);
  if (!was) last.set(m, (was = { tick: -EVERY, turn: 0, key, since: w.tick }));
  if (was.key !== key) [was.key, was.since] = [key, w.tick];
  // Also while it rolls on by itself: just before a bridge most drivers let go of the pedal. Backwards the same wheels would turn it the wrong way.
  if (c.fwd < (m.onward > ROLLS ? -0.1 : 0.1) || (key && w.tick - was.since > HELD)) return 0;
  if (w.tick - was.tick >= EVERY) [was.tick, was.turn] = [w.tick, feel(w, m)];
  return was.turn;
}
function feel(w: World, m: Machine): number {
  const s = shapeOf(m);
  const seat = m.con.parts.find((p) => p.kind === 'seat');
  if (!s || !seat) return 0;
  const body = m.bodyOf(seat);
  const q = body.rotation();
  const f = rotate(q, m.seatForward);
  const flat = Math.hypot(f.x, f.z);
  if (flat < 0.7) return 0;
  const [fx, fz] = [f.x / flat, f.z / flat];
  const at = addScaled(body.translation(), rotate(q, s.mid), 1);
  const n = Math.round(SIDE / STEP);
  const ray = new w.R.Ray({ x: 0, y: at.y + 0.8, z: 0 }, { x: 0, y: -1, z: 0 });
  const go = body.linvel();
  const v = Math.hypot(go.x, go.z);
  let worst = 0;
  for (const more of AHEAD) {
    const far = s.front + more + v * SOON;
    const deep = 0.8 + DROP + SLOPE * far;
    const holds = Array.from({ length: 2 * n + 1 }, (_, i) => {
      const d = (i - n) * STEP;
      ray.origin.x = at.x + fx * far + fz * d;
      ray.origin.z = at.z + fz * far - fx * d;
      return !!w.phys.castRay(ray, deep, true, undefined, GROUPS.look >>> 0, undefined, undefined, (k) => !k.isSensor() && (k.shape.type === w.R.ShapeType.HeightField || (w.ownerAt(k.handle) ?? 0) !== m.con.id && w.itemAt(k.handle) === undefined));
    });
    if (holds.every(Boolean) || !holds.some(Boolean)) continue;
    let best = 0;
    let least = Infinity;
    for (let i = 0; i <= 2 * n; i++) {
      // What lies further to the side than it can feel is taken for ground.
      let room = 0;
      while (room * STEP < s.half + ROOM && (holds[i - room] ?? true) && (holds[i + room] ?? true)) room++;
      const free = Math.min(s.half + ROOM, (room - 0.5) * STEP);
      if (free < s.half + TIGHT) continue;
      const d = (i - n) * STEP;
      const cost = Math.abs(d) * 0.5 + (s.half + ROOM - free) * 1.5;
      if (cost < least) [best, least] = [d, cost];
    }
    // The bend that leads there, as steep as the wheels have to stand for it.
    const turn = (HASTE * Math.atan(((2 * best) / (best * best + far * far)) * (s.long / 2))) / LOCK;
    if (least < Infinity && Math.abs(turn) > Math.abs(worst)) worst = turn;
  }
  return Math.max(-MOST, Math.min(MOST, -worst));
}
