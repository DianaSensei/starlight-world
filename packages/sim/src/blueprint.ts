import { cleanWires, regroup, type Construct, type Part, type Wire } from './construct';
import { CELL, DIRS, partRot, type Dir } from './grid';
import { put, type Bag } from './materials';
import { add, qMul, qYaw, rotate, v3, type Quat, type Vec } from './math';
import { partDef, PARTS, type PartKind } from './parts';
import { ROPE_MAX, ROPE_MIN, type End, type Rope } from './rope';
import { loadRopes, ROPE_COST, ROPES_MOST } from './roping';
import { VIAS } from './tackle';
import type { Terrain } from './terrain';
import type { World } from './world';

/** A saved drawing: parts relative to the lowest corner, wires by index. */
export interface Blueprint {
  name: string;
  parts: Pick<Part, 'kind' | 'x' | 'y' | 'z' | 'dir' | 'yaw' | 'g' | 'cg' | 'paint' | 'cfg'>[];
  wires: Wire[];
  ropes?: PlanRope[];
}
/** A rope that belongs to a machine: the parts it is tied to and those it runs through, by index. An end that is left out hangs loose. */
export interface PlanRope {
  len: number;
  a: Knot;
  b?: Knot;
  via?: number[];
}
interface Knot {
  p: number;
  /** Off the middle of the part, metres. */
  at: Vec;
}
export const MAX_PARTS = 600;

/** A rope as the world and as the players know it. The line of a kite belongs to no drawing. */
type Tied = Pick<Rope, 'len' | 'a' | 'b' | 'via'> & { line?: unknown };
/** Ropes of a town that start on this machine. What is tied to anything else comes loose. */
function ropesOn(index: ReadonlyMap<number, number>, ropes: Iterable<Tied>): PlanRope[] {
  const knot = (e: End | undefined): Knot | undefined => (e?.k === 'part' && index.has(e.id) ? { p: index.get(e.id)!, at: e.at } : undefined);
  return [...ropes].flatMap((r) => {
    if (r.line) return [];
    const [first, last] = [knot(r.a), knot(r.b)];
    const a = first ?? last;
    if (!a) return [];
    const via = (first ? [...(r.via ?? [])] : [...(r.via ?? [])].reverse()).map((v) => index.get(v.id));
    // It cannot get to a second end by way of another machine.
    const cut = via.indexOf(undefined);
    const own = (cut < 0 ? via : via.slice(0, cut)) as number[];
    return [{ len: r.len, a, ...(first && last && cut < 0 && { b: last }), ...(own.length && { via: own }) }];
  });
}

export function toBlueprint(c: Construct, name: string, ropes: Iterable<Tied> = []): Blueprint {
  const x0 = Math.min(...c.parts.map((p) => p.x));
  const y0 = Math.min(...c.parts.map((p) => p.y));
  const z0 = Math.min(...c.parts.map((p) => p.z));
  const index = new Map(c.parts.map((p, i) => [p.id, i]));
  return {
    name: name.slice(0, 40),
    parts: c.parts.map((p) => ({ kind: p.kind, x: p.x - x0, y: p.y - y0, z: p.z - z0, dir: p.dir, yaw: p.yaw, g: p.g, cg: p.cg, paint: p.paint, cfg: p.cfg })),
    wires: c.wires.map((w) => ({ a: index.get(w.a)!, b: index.get(w.b)!, s: w.s })),
    ...listed(ropesOn(index, ropes)),
  };
}
const listed = (ropes: PlanRope[] | undefined): Pick<Blueprint, 'ropes'> => (ropes?.length ? { ropes } : {});

const same = (a: Quat, b: Quat): boolean => Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w) > 0.999;
/** Turns a drawing by quarter turns about the vertical and centres it on the origin. */
export function turnBlueprint(b: Blueprint, turns: number): Blueprint {
  const k = ((turns % 4) + 4) % 4;
  const q = qYaw((k * Math.PI) / 2);
  const parts = b.parts.map((p) => {
    const v = rotate(q, { x: p.x, y: p.y, z: p.z });
    const d = rotate(q, DIRS[p.dir]);
    const dir = DIRS.findIndex((e) => e.x * d.x + e.y * d.y + e.z * d.z > 0.9) as Dir;
    const want = qMul(q, partRot(p.dir, p.yaw));
    let yaw = 0;
    for (let i = 0; i < 4; i++) if (same(want, partRot(dir, i))) yaw = i;
    return { ...p, x: Math.round(v.x), y: p.y, z: Math.round(v.z), dir, yaw };
  });
  const cx = Math.round((Math.min(...parts.map((p) => p.x)) + Math.max(...parts.map((p) => p.x))) / 2);
  const cz = Math.round((Math.min(...parts.map((p) => p.z)) + Math.max(...parts.map((p) => p.z))) / 2);
  for (const p of parts) {
    p.x -= cx;
    p.z -= cz;
  }
  const knot = (e: Knot): Knot => ({ p: e.p, at: rotate(q, e.at) });
  return { name: b.name, parts, wires: b.wires, ...listed(b.ropes?.map((r) => ({ ...r, a: knot(r.a), ...(r.b && { b: knot(r.b) }) }))) };
}

export function blueprintCost(b: Pick<Blueprint, 'parts' | 'ropes'>): Bag {
  const out: Bag = {};
  for (const p of b.parts) put(out, partDef(p.kind).cost);
  for (let i = 0; i < (b.ropes?.length ?? 0); i++) put(out, ROPE_COST);
  return out;
}
/** Why the ground does not take a drawing with its origin cell at `pos`. The preview and the rules both ask this. */
export function footing(terrain: Terrain, b: Pick<Blueprint, 'parts'>, pos: Vec): string | undefined {
  for (const p of b.parts) {
    const at = add(pos, v3(p.x * CELL, p.y * CELL, p.z * CELL));
    const floor = terrain.ground(at.x, at.y + 0.6, at.z);
    if (p.kind === 'foundation' && at.y - CELL / 2 - floor > 6) return 'Móng của bản vẽ không chạm tới đất';
    if (p.kind !== 'foundation' && at.y < floor - 0.1) return 'Bản vẽ bị chìm vào đất, dời sang chỗ phẳng hơn';
  }
}

export const blueprintLevel = (b: Blueprint): number => b.parts.reduce((m, p) => Math.max(m, partDef(p.kind).level), 1);

/** Fresh parts with real ids from a drawing. Returns the ids in the order of its parts. */
export function instantiate(b: Blueprint, con: Construct, newId: () => number): number[] {
  const ids: number[] = [];
  for (const p of b.parts) {
    const d = partDef(p.kind);
    const part: Part = { ...p, id: newId() };
    if (d.store) part.wh = d.store;
    if (p.kind === 'generator') part.wh = 0;
    if (p.kind === 'ice') part.left = 1;
    ids.push(part.id);
    con.parts.push(part);
  }
  for (const w of b.wires) con.wires.push({ a: ids[w.a], b: ids[w.b], s: w.s });
  regroup(con.parts);
  cleanWires(con);
  return ids;
}
/** Ties the ropes of a drawing to the machine that was made from it. `ids`: its parts, in the order of the drawing. */
export function rig(w: World, b: Blueprint, con: Construct, ids: readonly number[]): void {
  const end = (e: Knot): End => ({ k: 'part', c: con.id, id: ids[e.p], at: e.at });
  loadRopes(w, (b.ropes ?? []).map((r) => ({ len: r.len, a: end(r.a), b: r.b && end(r.b), via: r.via?.map((i) => ({ c: con.id, id: ids[i] })) })));
}

const mm = (v: number): number => Math.round(v * 1000) / 1000;
const flat = (e: Knot): number[] => [e.p, mm(e.at.x), mm(e.at.y), mm(e.at.z)];
/** Text code that players can send each other. */
export function encodeBlueprint(b: Blueprint): string {
  const kinds = [...new Set(b.parts.map((p) => p.kind))];
  const o = { v: 1, n: b.name, k: kinds, p: b.parts.map((p) => [kinds.indexOf(p.kind), p.x, p.y, p.z, p.dir, p.yaw, p.g, p.cg ?? 0, p.paint, p.cfg]), w: b.wires.map((w) => [w.a, w.b, w.s]), ...(b.ropes && { r: b.ropes.map((r) => [r.len, flat(r.a), r.b ? flat(r.b) : 0, r.via ?? []]) }) };
  return 'PHODAU1.' + btoa(unescape(encodeURIComponent(JSON.stringify(o))));
}
const knotOf = (a: unknown): unknown => (Array.isArray(a) ? { p: a[0], at: { x: a[1], y: a[2], z: a[3] } } : null);
const int = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : null);
/** Reads a code from another player; everything in it is untrusted. */
export function decodeBlueprint(code: string): Blueprint | null {
  try {
    const m = /PHODAU1\.([A-Za-z0-9+/=]+)/.exec(code.trim());
    if (!m || m[1].length > 200_000) return null;
    const o = JSON.parse(decodeURIComponent(escape(atob(m[1])))) as { n?: unknown; k?: unknown; p?: unknown; w?: unknown; r?: unknown };
    if (!Array.isArray(o.k) || !Array.isArray(o.p) || !Array.isArray(o.w)) return null;
    const kinds = o.k as unknown[];
    const raw = { name: typeof o.n === 'string' ? o.n : 'Bản vẽ', parts: (o.p as unknown[]).map((a) => (Array.isArray(a) ? { kind: kinds[a[0] as number], x: a[1], y: a[2], z: a[3], dir: a[4], yaw: a[5], g: a[6], cg: a[7] || undefined, paint: a[8], cfg: a[9] } : null)), wires: (o.w as unknown[]).map((a) => (Array.isArray(a) ? { a: a[0], b: a[1], s: a[2] } : null)), ropes: Array.isArray(o.r) ? (o.r as unknown[]).map((a) => (Array.isArray(a) ? { len: a[0], a: knotOf(a[1]), b: a[2] ? knotOf(a[2]) : undefined, via: a[3] } : null)) : undefined };
    return checkBlueprint(raw);
  } catch {
    return null;
  }
}
/** The ropes of a drawing, each of them checked; null when one makes no sense. */
function checkRopes(v: unknown, parts: Blueprint['parts']): PlanRope[] | null {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > ROPES_MOST) return null;
  const index = (x: unknown): number | null => (Number.isInteger(x) ? int(x, 0, parts.length - 1) : null);
  const knot = (x: unknown): Knot | null => {
    const e = x as { p?: unknown; at?: Record<string, unknown> } | null;
    const p = index(e?.p);
    const [i, j, k] = ['x', 'y', 'z'].map((c) => int(e?.at?.[c], -CELL, CELL));
    return p === null || i === null || j === null || k === null ? null : { p, at: v3(i, j, k) };
  };
  const out: PlanRope[] = [];
  for (const r of v as Record<string, unknown>[]) {
    const len = int(r?.len, ROPE_MIN, ROPE_MAX);
    const a = knot(r?.a);
    const b = r?.b ? knot(r.b) : undefined;
    const via = r?.via === undefined ? [] : Array.isArray(r.via) && r.via.length <= VIAS ? r.via.map(index) : [null];
    if (len === null || !a || b === null || a.p === b?.p || via.some((i, k) => i === null || parts[i].kind !== 'pulley' || via.indexOf(i) !== k)) return null;
    out.push({ len, a, ...(b && { b }), ...(via.length && { via: via as number[] }) });
  }
  return out;
}
/** Validates a drawing from the network or a code. */
export function checkBlueprint(v: unknown): Blueprint | null {
  const b = v as { name?: unknown; parts?: unknown; wires?: unknown; ropes?: unknown };
  if (!b || !Array.isArray(b.parts) || !Array.isArray(b.wires) || !b.parts.length || b.parts.length > MAX_PARTS || b.wires.length > MAX_PARTS * 3) return null;
  const parts: Blueprint['parts'] = [];
  const seen = new Set<string>();
  for (const q of b.parts as Record<string, unknown>[]) {
    if (!q || typeof q.kind !== 'string' || !Object.hasOwn(PARTS, q.kind)) return null;
    const n = [int(q.x, -80, 80), int(q.y, -80, 160), int(q.z, -80, 80), int(q.dir, 0, 5), int(q.yaw, 0, 3), int(q.g, 0, 1e6), int(q.paint, 0, 15), int(q.cfg, -100, 1000)];
    if (n.some((x) => x === null) || ![0, 1, 2, 3, 4, 5].every((i) => Number.isInteger(n[i]))) return null;
    const key = `${n[0]},${n[1]},${n[2]}`;
    if (seen.has(key)) return null;
    seen.add(key);
    const kind = q.kind as PartKind;
    const cfg = partDef(kind).cfg;
    parts.push({ kind, x: n[0]!, y: n[1]!, z: n[2]!, dir: n[3] as Dir, yaw: n[4]!, g: n[5]!, cg: int(q.cg, 0, 1e6) ?? undefined, paint: n[6]!, cfg: cfg && !(cfg.values as readonly number[]).includes(n[7]!) ? cfg.start : n[7]! });
  }
  const wires: Wire[] = [];
  for (const w of b.wires as Record<string, unknown>[]) {
    const x = int(w?.a, 0, parts.length - 1);
    const y = int(w?.b, 0, parts.length - 1);
    if (x === null || y === null || x === y) return null;
    wires.push({ a: x, b: y, s: w.s === -1 ? -1 : 1 });
  }
  const ropes = checkRopes(b.ropes, parts);
  if (!ropes) return null;
  return { name: typeof b.name === 'string' ? b.name.slice(0, 40) : 'Bản vẽ', parts, wires, ...listed(ropes) };
}
