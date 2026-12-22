import { CELL, cellKey, DIRS, type Dir } from './grid';
import { partDef } from './parts';
import type { Part } from './construct';

const G = 9.81;

export interface Stress {
  /** Load over capacity at the joint that holds each part (1 = about to break). */
  ratio: Map<number, number>;
  /** The part each part hangs from. */
  parent: Map<number, number>;
}

/**
 * Bending analysis of one rigid body that stands on foundations. Every part finds the shortest way to a foundation;
 * weights and live loads add up along that tree, and each sideways joint carries the bending moment of what hangs on it.
 * Joints stacked on top of each other work as one deeper beam, whose strength grows with the square of its depth.
 */
export function analyse(parts: readonly Part[], load?: ReadonlyMap<number, number>): Stress {
  const at = new Map(parts.map((p) => [cellKey(p.x, p.y, p.z), p]));
  const cost = new Map<Part, number>();
  const parent = new Map<Part, Part>();
  const heap: Part[] = [];
  for (const p of parts) {
    if (p.kind !== 'foundation') continue;
    cost.set(p, 0);
    heap.push(p);
  }
  // Small bucket queue: costs are multiples of 0.1.
  const buckets: Part[][] = [heap];
  const push = (p: Part, c: number): void => {
    const i = Math.round(c * 10);
    (buckets[i] ??= []).push(p);
  };
  const order: Part[] = [];
  const done = new Set<Part>();
  for (let i = 0; i < buckets.length; i++) {
    const b = buckets[i];
    if (!b) continue;
    for (let j = 0; j < b.length; j++) {
      const p = b[j];
      if (done.has(p)) continue;
      done.add(p);
      order.push(p);
      for (let d = 0; d < 6; d++) {
        const v = DIRS[d];
        const n = at.get(cellKey(p.x + v.x, p.y + v.y, p.z + v.z));
        if (!n || done.has(n)) continue;
        const c = (cost.get(p) ?? 0) + (d === 2 ? 1 : d === 3 ? 2.5 : 2.2);
        if (c < (cost.get(n) ?? Infinity) - 1e-9) {
          cost.set(n, c);
          parent.set(n, p);
          push(n, c);
        }
      }
    }
  }
  const sum = new Map<Part, { m: number; x: number; z: number }>();
  for (const p of parts) {
    const m = partDef(p.kind).kg + (load?.get(p.id) ?? 0);
    sum.set(p, { m, x: m * p.x, z: m * p.z });
  }
  const moment = new Map<Part, number>();
  for (let i = order.length - 1; i >= 0; i--) {
    const p = order[i];
    const up = parent.get(p);
    if (!up) continue;
    const s = sum.get(p)!;
    const jx = (p.x + up.x) / 2;
    const jz = (p.z + up.z) / 2;
    moment.set(p, Math.hypot(s.x - s.m * jx, s.z - s.m * jz) * CELL * G);
    const q = sum.get(up)!;
    q.m += s.m;
    q.x += s.x;
    q.z += s.z;
  }
  const ratio = new Map<number, number>();
  const parentId = new Map<number, number>();
  for (const p of parts) {
    const up = parent.get(p);
    if (!up) {
      ratio.set(p.id, done.has(p) ? 0 : 9);
      continue;
    }
    parentId.set(p.id, up.id);
    const cap = Math.min(partDef(p.kind).strength, partDef(up.kind).strength);
    let total = moment.get(p)!;
    if (up.y !== p.y) {
      // Standing joints: every touching pair along the bending direction resists together.
      const w = sum.get(p)!;
      const alongX = Math.abs(w.x - w.m * p.x) >= Math.abs(w.z - w.m * p.z);
      let run = 1;
      for (const s of [1, -1])
        for (let j = 1; j < 10; j++) {
          const ox = alongX ? s * j : 0;
          const oz = alongX ? 0 : s * j;
          const a = at.get(cellKey(p.x + ox, p.y, p.z + oz));
          const b = at.get(cellKey(up.x + ox, up.y, up.z + oz));
          if (!a || !b) break;
          run++;
          if (parent.get(a) === b) total += moment.get(a)!;
        }
      ratio.set(p.id, total / (cap * Math.max(2, run * run)));
      continue;
    }
    // Neighbouring joints in the same cut share the load: depth counts squared, width counts once.
    const dx = p.x - up.x;
    const dz = p.z - up.z;
    let depth = 1;
    let shared = 0;
    for (const s of [1, -1])
      for (let j = 1; j < 10; j++) {
        const a = at.get(cellKey(p.x, p.y + s * j, p.z));
        const b = at.get(cellKey(up.x, up.y + s * j, up.z));
        if (!a || !b) break;
        depth++;
        if (parent.get(a) === b) total += moment.get(a)!;
      }
    let width = 1;
    for (const s of [1, -1])
      for (let j = 1; j < 4; j++) {
        const a = at.get(cellKey(p.x + s * j * dz, p.y, p.z + s * j * dx));
        const b = at.get(cellKey(up.x + s * j * dz, up.y, up.z + s * j * dx));
        if (!a || !b) break;
        width++;
        if (parent.get(a) === b) shared += moment.get(a)!;
      }
    ratio.set(p.id, (total + shared) / (cap * depth * depth * width));
  }
  return { ratio, parent: parentId };
}

/** Ids of the parts that fall when the joint above `id` breaks. */
export function hangingFrom(id: number, s: Stress, parts: readonly Part[]): Set<number> {
  const out = new Set([id]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const p of parts) {
      const up = s.parent.get(p.id);
      if (!out.has(p.id) && up !== undefined && out.has(up)) {
        out.add(p.id);
        grew = true;
      }
    }
  }
  return out;
}

export const dirBetween = (a: Part, b: Part): Dir | -1 => {
  for (let d = 0; d < 6; d++) {
    const v = DIRS[d];
    if (b.x - a.x === v.x && b.y - a.y === v.y && b.z - a.z === v.z) return d as Dir;
  }
  return -1;
};
