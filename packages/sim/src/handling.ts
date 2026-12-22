import { CELL, DIRS } from './grid';
import { addScaled, clamp, dist, qConj, rotate, scale, sub } from './math';
import { clasp, clasped, free } from './friends';
import type { World } from './world';

/** Parts that move goods: clamps, conveyor belts and drills. */
export function clamps(w: World): void {
  for (const m of w.machines.values())
    for (const p of m.con.parts) {
      if (p.kind !== 'clamp') continue;
      const on = m.con.live && (m.effort.get(p.id) ?? 0) > 0 && m.served > 0.05;
      let holding = 0;
      for (const it of w.items.values()) if (it.fixed && !it.fixed.box && it.fixed.c === m.con.id && it.fixed.p === p.id) holding = it.id;
      const bean = holding ? undefined : clasped(w, m.con.id, p.id);
      if (bean) {
        if (!on) free(w, bean, bean.body.linvel(), 'máy');
      } else if (holding && !on) {
        w.unfix(holding);
        w.emit({ t: 'drop', at: m.posOf(p) });
      } else if (!holding && on) {
        const at = addScaled(m.posOf(p), m.dirOf(p, DIRS[p.dir]), CELL);
        let got = false;
        for (const it of w.items.values()) {
          if (it.fixed || it.held || dist(w.itemPos(it.id), at) > 0.42) continue;
          if (w.fix(it.id, m.con.id, p.id, false, Math.abs(m.dirOf(p, DIRS[p.dir]).y) < 0.5 ? 0.12 : 0)) w.emit({ t: 'grab', at });
          got = true;
          break;
        }
        if (!got) clasp(w, m.con.id, p.id, at);
      }
    }
}

export function belts(w: World, pairs: [number, number][]): void {
  const seen = new Set<string>();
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
      const t = rotate(m.rotOf(p), { x: 0, y: 0, z: 1 });
      const v = body.linvel();
      const dv = clamp(2.5 * e - (v.x * t.x + v.y * t.y + v.z * t.z), -0.35, 0.35);
      body.applyImpulse(scale(t, dv * Math.min(body.mass(), 160)), true);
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
