import type { ConView, Mirror } from '@starlight/net';
import { add, CELL, DIRS, isJoint, isWheel, len, partDef, qConj, rotate, sub, v3, wheelMount, type Dir, type Part, type PartKind, type Terrain, type Vec } from '@starlight/sim';
import { groupBounds, parked, pickPart, reachAround, type Hit } from './pick';

type OnPart = Extract<Hit, { t: 'part' }>;

interface Look {
  pos: Vec;
  dir: Vec;
  yaw: number;
  pitch: number;
  near: number;
}

/** A machine this close to the bean is the one being worked on, metres. */
const BESIDE = 2.6;
/** How far from the bean a part may be to be taken in place of the ground behind it. */
const ARM = 4;
const FLAT = [0, 1, 4, 5] as const;
/** Parts that point away from the face they are put on. */
export const OUT = new Set<PartKind>(['hinge', 'rotor', 'piston', 'clamp', 'pulley', 'drill', 'eye', 'lamp', 'lever', 'and', 'or', 'not', 'timer', 'pulse', 'memory', 'horn', 'lightsensor', 'thermo', 'altimeter']);
/** Parts that belong on the side of a hull or below it. */
const FLANK = new Set<PartKind>(['prop', 'rudder', 'fan', 'rocket']);

/** Looks beside the reticle: how far to turn and to tilt, the smallest steps first. */
const AROUND = (() => {
  const out: { yaw: number; tilt: number; cost: number }[] = [];
  for (let i = -5; i <= 5; i++) for (let j = -3; j <= 8; j++) if (i || j) out.push({ yaw: i * 0.08, tilt: j * 0.06, cost: Math.hypot(i * 0.08 * 1.3, j * 0.06) });
  return out.sort((a, b) => a.cost - b.cost);
})();

/** The machines a bean stands beside, held still or parked. */
function around(m: Mirror, me: Vec): ConView[] {
  const out: ConView[] = [];
  for (const c of m.cons.values()) {
    let near = false;
    for (const [g, b] of groupBounds(c)) {
      const body = c.bodies.get(g);
      if (body && len(sub(add(body.p, rotate(body.q, b.c)), me)) - b.r < BESIDE) near = true;
    }
    if (near && (!c.live || c.anchored || parked(m, c))) out.push(c);
  }
  return out;
}

/**
 * With the ground under the reticle and a machine right beside the bean, the machine is meant: a low deck is easily looked over.
 * Ground that is no further away than the machine stays ground, so that something new can be started next to it.
 * `anyway`: the ground is of no use at all, as for wheels and brushes, so it never wins and the look goes above the reticle too.
 */
export function beside(m: Mirror, eye: Look, me: Vec, hit: Hit | null, anyway = false): OnPart | null {
  if (hit && hit.t !== 'ground') return null;
  const cons = around(m, me);
  if (!cons.length) return null;
  for (const { yaw, tilt } of AROUND) {
    if (tilt < 0 && !anyway) continue;
    const y = eye.yaw + yaw;
    const p = eye.pitch - tilt;
    const h = pickPart(cons, eye.pos, v3(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)), eye.near, 9);
    if (h && len(sub(h.at, me)) < ARM && (anyway || !hit || hit.d > h.d + 0.9)) return h;
  }
  return null;
}

/** Where a part goes when no other part is under the reticle: blocks carry a floor on past its edge, furnishings stand on the deck beside the bean. */
export function seek(m: Mirror, terrain: Terrain, eye: Look, me: Vec, kind: PartKind, hit: Hit | null): OnPart | null {
  const past = (): OnPart | null => {
    const r = reachAround(m, terrain, eye.pos, eye.dir, eye.near, Math.min(eye.near + 6, hit ? hit.d + 0.2 : 99));
    return r && { t: 'part', d: eye.near + 2, at: me, ...r };
  };
  const near = kind === 'foundation' ? null : beside(m, eye, me, hit, isWheel(kind));
  if (partDef(kind).cat === 'frame') return past() ?? near;
  if (!near || near.face === 3 || OUT.has(kind) || FLANK.has(kind) || isWheel(kind) || isWheel(near.part.kind)) return near ?? past();
  return near.con.cells.get(near.part.x, near.part.y + 1, near.part.z) ? near : { ...near, face: 2 };
}

/** Middle of a cell of the machine in the world. */
function cellAt(h: OnPart, x: number, y: number, z: number): Vec {
  const body = h.con.bodies.get(h.part.g)!;
  return add(body.p, rotate(body.q, v3(x * CELL, y * CELL, z * CELL)));
}

/** The free face nearest to where the reticle meets the machine, out of those `cost` allows (metres added, or Infinity). */
function face(h: OnPart, terrain: Terrain, cost: (p: Part, d: Dir) => number): OnPart | null {
  const body = h.con.bodies.get(h.part.g);
  if (!body) return null;
  const at = rotate(qConj(body.q), sub(h.at, body.p));
  let best = Infinity;
  let out: OnPart | null = null;
  for (const p of h.con.parts) {
    if (p.g !== h.part.g || isWheel(p.kind) || isJoint(p.kind)) continue;
    for (const d of [2, 0, 1, 4, 5] as const) {
      const v = DIRS[d];
      const s = Math.hypot((p.x + v.x / 2) * CELL - at.x, (p.y + v.y / 2) * CELL - at.y, (p.z + v.z / 2) * CELL - at.z) + cost(p, d);
      if (s >= best || h.con.cells.get(p.x + v.x, p.y + v.y, p.z + v.z)) continue;
      const w = cellAt(h, p.x + v.x, p.y + v.y, p.z + v.z);
      if (w.y - terrain.ground(w.x, w.y + 0.5, w.z) < -0.1) continue;
      best = s;
      out = { ...h, part: p, face: d };
    }
  }
  return out;
}

/** Wheels go on the sides of a machine whatever part of it is pointed at, on the same axis as those it has already. */
function wheelSide(h: OnPart, terrain: Terrain): OnPart | null {
  const { parts } = h.con;
  const has = parts.find((p) => isWheel(p.kind) && p.dir !== 2 && p.dir !== 3);
  const span = (k: 'x' | 'z'): number => Math.max(...parts.map((p) => p[k])) - Math.min(...parts.map((p) => p[k]));
  // Without any wheels yet, the long sides are the likelier ones.
  const long = span('x') > span('z') ? 'x' : span('z') > span('x') ? 'z' : null;
  return face(h, terrain, (p, d) => {
    if (d === 2 || partDef(p.kind).cat !== 'frame') return Infinity;
    const axis = d < 2 ? 'x' : 'z';
    if (has) return axis === (has.dir < 2 ? 'x' : 'z') ? 0 : 1.2;
    return axis === long ? 0.3 : 0;
  });
}

/** Moves the aim from where a part could not go, or nobody would want it, to the nearest place where it makes sense. `turned`: the player has chosen a direction. */
export function fit(hit: OnPart, kind: PartKind, terrain: Terrain, turned: boolean): OnPart {
  // A wheel holds nothing: the block it turns on is meant.
  const hub = isWheel(hit.part.kind) && wheelMount(hit.part, hit.con.cells);
  const h = hub ? { ...hit, part: hub } : hit;
  if (isWheel(kind)) {
    const v = DIRS[h.face];
    const side = !hub && (FLAT as readonly Dir[]).includes(h.face) && !h.con.cells.get(h.part.x + v.x, h.part.y + v.y, h.part.z + v.z);
    return side || turned ? h : wheelSide(h, terrain) ?? h;
  }
  const stands = partDef(kind).cat !== 'frame' && !OUT.has(kind) && !FLANK.has(kind);
  return hub ? face(h, terrain, (_, d) => (stands && d !== 2 ? 0.6 : 0)) ?? h : h;
}
