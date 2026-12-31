import type RAPIER from '@dimforge/rapier3d-compat';
import { isCritter, sizeOf, type Cargo } from './cargo';
import type { Construct, Part } from './construct';
import { CELL, DIRS } from './grid';
import { GROUPS, type Machine } from './machine';
import { crew } from './haul';
import { addScaled, clamp, dist, dot, len, qConj, rotate, scale, sub, v3, type Vec } from './math';
import { clasp, clasped, free } from './friends';
import type { Player } from './players';
import type { World } from './world';

/** What a clamp has hold of. */
const gripped = (w: World, c: number, p: number): number => [...w.items.values()].find((it) => it.fixed && !it.fixed.box && it.fixed.c === c && it.fixed.p === p)?.id ?? 0;

/** Middle of goods that a clamp holds, `r` is half their width. */
export const grip = (at: Vec, dir: Vec, r: number): Vec => addScaled(at, dir, CELL / 2 + r + 0.02);

/** Gives the goods in hand to a clamp. */
export function hand(w: World, pl: Player, con: Construct, part: Part): string | void {
  const m = w.machines.get(con.id)!;
  if (gripped(w, con.id, part.id)) return 'Tay kẹp đang giữ hàng rồi.';
  const id = pl.carry;
  const body = w.itemBody(id)!;
  const at = grip(m.posOf(part), m.dirOf(part, DIRS[part.dir]), sizeOf(w.items.get(id)!));
  const room = w.phys.intersectionWithShape(at, { x: 0, y: 0, z: 0, w: 1 }, new w.R.Ball(0.12), undefined, GROUPS.look >>> 0, undefined, body, (c) => c.handle !== pl.collider.handle) === null;
  if (!room) return 'Trước tay kẹp chưa đủ chỗ.';
  w.letGo(pl);
  body.setTranslation(at, true);
  body.setRotation(m.bodyOf(part).rotation(), true);
  part.on = true;
  w.dirty.add(con.id);
  w.fix(id, con.id, part.id, false);
  w.emit({ t: 'grab', at });
}

/** Furthest that a machine coming down slides aside to get over goods, and from how high it sees them, metres. */
const SLIDE = 2.6;
const SEES = 14;
/** What lies so far below a beacon lies under the deck it stands on, m. */
const UNDER = 0.8;
/**
 * Way from the empty clamp under a machine to the nearest goods below it, or to those nearest to a beacon and so far from that at most.
 * There goods that somebody waits for come before a star that has fallen beside them, and a pig that walks by is not meant at all.
 */
export function below(w: World, m: Machine, wide = SLIDE, beacon?: Vec): Vec | undefined {
  let best: Vec | undefined;
  let least = Infinity;
  for (const p of m.con.parts) {
    if (p.kind !== 'clamp') continue;
    const dir = m.dirOf(p, DIRS[p.dir]);
    if (dir.y > -0.7 || gripped(w, m.con.id, p.id)) continue;
    const at = addScaled(m.posOf(p), dir, CELL);
    for (const it of w.items.values()) {
      if (it.fixed || it.held || it.kind === 'bob' || (beacon && isCritter(it.kind))) continue;
      const p = w.itemPos(it.id);
      const d = sub(p, at);
      const aside = Math.hypot(d.x, d.z);
      const far = beacon ? Math.hypot(p.x - beacon.x, p.z - beacon.z) : aside;
      const rank = beacon && !it.load && !it.order ? far + wide : far;
      if (d.y > 0.3 || d.y < -SEES || far > wide || rank > least || (beacon && p.y < beacon.y - UNDER)) continue;
      [best, least] = [d, rank];
    }
  }
  return best;
}

/** Goods so far beside the mouth of an empty clamp that looks ahead are drawn in front of it, m, and so fast, m/s: nobody parks a truck to a hand's breadth. */
const WIDE = 0.85;
const DRAWS = 1.6;
function gather(w: World, mouth: Vec, dir: Vec): void {
  let best: Cargo | undefined;
  let aside = v3();
  let least = WIDE;
  for (const it of w.items.values()) {
    if (it.fixed || it.held || it.kind === 'bob' || isCritter(it.kind)) continue;
    const d = sub(w.itemPos(it.id), mouth);
    const ahead = dot(d, dir);
    const side = addScaled(d, dir, -ahead);
    // From higher up it would never get near enough to be held.
    if (ahead < -0.3 || ahead > 0.35 || Math.hypot(ahead, side.y) > 0.4 || len(side) > least || crew(w, it.id)) continue;
    [best, aside, least] = [it, side, len(side)];
  }
  const body = best && w.itemBody(best.id);
  if (!body) return;
  // Only sideways: the truck may be pushing it along.
  const n = scale(v3(aside.x, 0, aside.z), -1 / Math.max(0.01, Math.hypot(aside.x, aside.z)));
  const v = body.linvel();
  body.setLinvel(addScaled(v, n, DRAWS - dot(v, n)), true);
}

/** Parts that move goods: clamps, conveyor belts and drills. */
export function clamps(w: World): void {
  for (const m of w.machines.values())
    for (const p of m.con.parts) {
      if (p.kind !== 'clamp') continue;
      const holding = gripped(w, m.con.id, p.id);
      // Held for repairs it keeps what it has, and takes nothing new by itself.
      const on = m.con.live ? (m.effort.get(p.id) ?? 0) > 0 && m.served > 0.05 : !!holding && p.on !== false;
      const bean = holding ? undefined : clasped(w, m.con.id, p.id);
      if (bean) {
        if (!on) free(w, bean, bean.body.linvel(), 'máy');
      } else if (holding && !on) {
        w.unfix(holding);
        w.emit({ t: 'drop', at: m.posOf(p) });
      } else if (!holding && on) {
        const at = addScaled(m.posOf(p), m.dirOf(p, DIRS[p.dir]), CELL);
        const dir = m.dirOf(p, DIRS[p.dir]);
        let got = false;
        for (const it of w.items.values()) {
          if (it.fixed || it.held || it.kind === 'bob' || dist(w.itemPos(it.id), at) > (dir.y < -0.7 ? 0.55 : 0.42)) continue;
          // From below they are drawn up tight against the clamp.
          if (dir.y < -0.7) w.itemBody(it.id)?.setTranslation(grip(m.posOf(p), dir, sizeOf(it)), true);
          if (w.fix(it.id, m.con.id, p.id, false, Math.abs(dir.y) < 0.5 ? 0.12 : 0)) w.emit({ t: 'grab', at });
          got = true;
          break;
        }
        if (got) continue;
        clasp(w, m.con.id, p.id, at);
        if (Math.abs(dir.y) < 0.5) gather(w, at, dir);
      }
    }
}

/** Belts of a machine, and those that ran a moment ago. */
const running = new WeakMap<Machine, { all: Part[]; on: Set<number> }>();
/** Whatever has come to rest on a belt sleeps, and nobody hears that it touches it. A belt that starts wakes what lies on it. */
function starts(w: World): void {
  for (const m of w.machines.values()) {
    let mine = running.get(m);
    if (!mine) running.set(m, (mine = { all: m.con.parts.filter((p) => p.kind === 'belt'), on: new Set() }));
    for (const p of mine.all) {
      const runs = m.con.live && !!(m.effort.get(p.id) ?? 0) && m.served > 0;
      if (runs === mine.on.has(p.id)) continue;
      if (!runs) {
        mine.on.delete(p.id);
        continue;
      }
      mine.on.add(p.id);
      const at = m.posOf(p);
      w.phys.bodies.forEach((b) => {
        if (b.isDynamic() && b.isSleeping() && dist(b.translation(), at) < 1.5) b.wakeUp();
      });
    }
  }
}

/** Belts run so fast, m/s. Goods beside the middle of one come back to it by so much for each metre, and keep so much of their tumbling in each step. */
const RUNS = 2.5;
const CENTRES = 5;
const CALMS = 0.5;
/** Pulls at a body along a way of the belt it lies on, until it is so fast that way. */
function pull(body: RAPIER.RigidBody, way: Vec, to: number, most: number): void {
  body.applyImpulse(scale(way, clamp(to - dot(body.linvel(), way), -most, most) * Math.min(body.mass(), 160)), true);
}
export function belts(w: World, pairs: [number, number][]): void {
  starts(w);
  const seen = new Set<string>();
  const goods = new Map<number, { m: Machine; p: Part; e: number; body: RAPIER.RigidBody; far: number }>();
  for (const [a, b] of pairs)
    for (const [h, o] of [[a, b], [b, a]] as const) {
      const p = w.partAt(h);
      // Soap leaves the belt nothing to pull with.
      if (p?.kind !== 'belt' || p.coat === 'soap') continue;
      const m = w.machines.get(w.owner.get(h)!)!;
      const e = (m.effort.get(p.id) ?? 0) * m.served;
      if (!e || !m.con.live) continue;
      const body = w.phys.getCollider(o)?.parent();
      if (!body || !body.isDynamic() || body === m.bodyOf(p)) continue;
      const key = `${h}-${body.handle}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const id = w.itemAt(o);
      if (id === undefined) {
        pull(body, rotate(m.rotOf(p), { x: 0, y: 0, z: 1 }), RUNS * e, 0.35);
        continue;
      }
      const far = dist(body.translation(), m.posOf(p));
      if (far < (goods.get(id)?.far ?? Infinity)) goods.set(id, { m, p, e, body, far });
    }
  // Goods follow the belt that they lie on most, and come to its middle: so they stay on where the next one turns off to the side, without walls.
  for (const { m, p, e, body } of goods.values()) {
    const q = m.rotOf(p);
    const side = rotate(q, { x: 1, y: 0, z: 0 });
    pull(body, rotate(q, { x: 0, y: 0, z: 1 }), RUNS * e, 0.35);
    pull(body, side, clamp(-dot(sub(body.translation(), m.posOf(p)), side) * CENTRES, -1, 1), 0.35);
    // Nor do they tumble when one runs into another.
    body.setAngvel(scale(body.angvel(), CALMS), true);
  }
}

/** Most a glued face holds on to, N. */
const TACK = 220;
/** Glue pulls goods against the face they touch, so light ones stay on walls and ceilings. */
export function tack(w: World, pairs: [number, number][], dt: number): void {
  const seen = new Set<number>();
  for (const [a, b] of pairs)
    for (const [h, o] of [[a, b], [b, a]] as const) {
      const it = w.items.get(w.itemAt(o) ?? -1);
      const p = it && !it.fixed && !it.held && !seen.has(it.id) ? w.partAt(h) : undefined;
      const m = p?.coat === 'glue' ? w.machines.get(w.owner.get(h)!) : undefined;
      if (!it || !p || !m) continue;
      seen.add(it.id);
      const at = w.itemPos(it.id);
      const q = m.bodyOf(p).rotation();
      const l = rotate(qConj(q), sub(at, m.posOf(p)));
      const [x, y, z] = [Math.abs(l.x), Math.abs(l.y), Math.abs(l.z)];
      const out = rotate(q, x > y && x > z ? { x: Math.sign(l.x), y: 0, z: 0 } : y > z ? { x: 0, y: Math.sign(l.y), z: 0 } : { x: 0, y: 0, z: Math.sign(l.z) });
      w.itemBody(it.id)?.applyImpulse(scale(out, -TACK * dt), true);
      if (m.bodyOf(p).isDynamic()) m.bodyOf(p).applyImpulseAtPoint(scale(out, TACK * dt), at, true);
    }
}

export function drills(w: World, dt: number): void {
  for (const m of w.machines.values()) {
    if (!m.con.live) continue;
    for (const p of m.con.parts) {
      if (p.kind !== 'drill') continue;
      const e = (m.effort.get(p.id) ?? 0) * m.served;
      if (e <= 0.05) continue;
      const at = addScaled(m.posOf(p), m.dirOf(p, DIRS[p.dir]), 0.6);
      const node = w.nodes.find((n) => Math.hypot(n.x - at.x, n.z - at.z) < 1.25 && Math.abs(n.y + 0.7 - at.y) < 1.7);
      if (!node) continue;
      const key = `${m.con.id}:${p.id}`;
      const done = (w.drillWork.get(key) ?? 0) + e * dt;
      if (done >= 3 && w.takeNode(node.id, 1)) {
        w.drillWork.set(key, 0);
        w.emit({ t: 'mine', at, mat: node.mat, n: 1 });
        w.onMine(node.mat, 1);
      } else w.drillWork.set(key, Math.min(done, 3));
    }
  }
}
