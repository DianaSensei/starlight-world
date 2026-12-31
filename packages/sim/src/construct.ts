import type { Coat } from './coat';
import { cellKey, DIRS, opposite, type Dir, CELL, partRot } from './grid';
import { add, QID, rotate, scale, v3, type Quat, type Vec } from './math';
import type { Bag, MatId } from './materials';
import { isJoint, isWheel, partDef, type PartKind } from './parts';

export interface Part {
  id: number;
  kind: PartKind;
  x: number;
  y: number;
  z: number;
  dir: Dir;
  yaw: number;
  /** Rigid group: touching parts of the same group are welded together. */
  g: number;
  /** Joints only: the group that moves on the front face. */
  cg?: number;
  paint: number;
  cfg: number;
  /** Stored energy (Wh) or fuel left (Wh). */
  wh?: number;
  /** Switch position, memory state, clamp by hand. */
  on?: boolean;
  /** One-shot part already spent. */
  used?: boolean;
  /** Share left of a part that melts, 1..0. */
  left?: number;
  /** Smeared with soap or glue. */
  coat?: Coat;
  /** Stall: goods on the counter, and what it has taken so far. */
  stock?: Bag;
  earned?: number;
  /** Stove and reactor: the last mix that worked and how many times over it went in, to go on with when wired. */
  job?: { mix: Bag; n: number; heat: string };
  /** Packing machine: what goes into its crates. */
  good?: MatId;
}
export interface Wire {
  a: number;
  b: number;
  s: 1 | -1;
}
export interface Pose {
  p: Vec;
  q: Quat;
}
export interface Construct {
  id: number;
  parts: Part[];
  wires: Wire[];
  /** Pose of the origin cell's centre while held still. */
  pos: Vec;
  rot: Quat;
  /** Running (moving parts free) or held for building. */
  live: boolean;
  owner: number;
  name?: string;
  /** Poses of the rigid groups while running, by group id. */
  poses?: Record<number, Pose>;
}

export const hasFoundation = (c: Construct): boolean => c.parts.some((p) => p.kind === 'foundation');
export const isAligned = (c: Construct): boolean => c.rot.w > 0.99999;
export const localCentre = (p: { x: number; y: number; z: number }): Vec => v3(p.x * CELL, p.y * CELL, p.z * CELL);
export const localRot = (p: Part): Quat => partRot(p.dir, p.yaw);
export const worldCentre = (c: Construct, p: { x: number; y: number; z: number }): Vec => add(c.pos, rotate(c.rot, localCentre(p)));

export class CellMap {
  readonly map = new Map<string, Part>();
  constructor(parts: readonly Part[]) {
    for (const p of parts) this.map.set(cellKey(p.x, p.y, p.z), p);
  }
  get(x: number, y: number, z: number): Part | undefined {
    return this.map.get(cellKey(x, y, z));
  }
  next(p: Part, d: Dir): Part | undefined {
    const v = DIRS[d];
    return this.get(p.x + v.x, p.y + v.y, p.z + v.z);
  }
}

/** How deep floors joined to a foundation may sit in the ground, so decks stay level with it. */
export const SUNK = 0.6;

/** Welded to each other. */
export const welded = (a: Part, b: Part): boolean => a.g === b.g && !isWheel(a.kind) && !isWheel(b.kind);
/** The part on the moving side of a joint, if the joint is free to move. */
export function jointChild(j: Part, cells: CellMap): Part | undefined {
  const n = cells.next(j, j.dir);
  return n && j.cg !== undefined && n.g === j.cg && n.g !== j.g ? n : undefined;
}
/** The part a wheel sits on. */
export function wheelMount(w: Part, cells: CellMap): Part | undefined {
  const n = cells.next(w, opposite(w.dir));
  return n && !isWheel(n.kind) ? n : undefined;
}

/** Splits parts into connected pieces (welds, joints and wheel mounts all connect). */
export function pieces(parts: readonly Part[]): Part[][] {
  const cells = new CellMap(parts);
  const link = new Map<Part, Part[]>(parts.map((p) => [p, []]));
  const join = (a: Part, b: Part): void => {
    link.get(a)!.push(b);
    link.get(b)!.push(a);
  };
  for (const p of parts) {
    for (const d of [0, 2, 4] as const) {
      const n = cells.next(p, d);
      if (n && welded(p, n)) join(p, n);
    }
    if (isJoint(p.kind)) {
      const n = jointChild(p, cells);
      if (n) join(p, n);
    } else if (isWheel(p.kind)) {
      const n = wheelMount(p, cells);
      if (n) join(p, n);
    }
  }
  const seen = new Set<Part>();
  const out: Part[][] = [];
  for (const s of parts) {
    if (seen.has(s)) continue;
    const list = [s];
    seen.add(s);
    for (let i = 0; i < list.length; i++)
      for (const n of link.get(list[i])!)
        if (!seen.has(n)) {
          seen.add(n);
          list.push(n);
        }
    out.push(list);
  }
  return out;
}

export const nextGroup = (parts: readonly Part[]): number => parts.reduce((m, p) => Math.max(m, p.g, p.cg ?? 0), 0) + 1;

/** Gives every separate rigid piece its own group, so a cut frame moves as two bodies. */
export function regroup(parts: Part[]): void {
  const cells = new CellMap(parts);
  const child = new Map<Part, Part>();
  for (const p of parts) if (isJoint(p.kind)) {
    const n = jointChild(p, cells);
    if (n) child.set(p, n);
  }
  const used = new Set<number>();
  const seen = new Set<Part>();
  let fresh = nextGroup(parts);
  for (const s of parts) {
    if (seen.has(s)) continue;
    const list = [s];
    seen.add(s);
    if (!isWheel(s.kind))
      for (let i = 0; i < list.length; i++)
        for (let d = 0; d < 6; d++) {
          const n = cells.next(list[i], d as Dir);
          if (n && !seen.has(n) && welded(list[i], n)) {
            seen.add(n);
            list.push(n);
          }
        }
    if (used.has(s.g)) {
      const g = fresh++;
      for (const p of list) p.g = g;
    }
    used.add(s.g);
  }
  for (const p of parts) if (isJoint(p.kind)) p.cg = child.get(p)?.g;
}

export interface PlaceSpec {
  kind: PartKind;
  x: number;
  y: number;
  z: number;
  dir: Dir;
  yaw: number;
  paint: number;
  /** Part that was clicked, if any. */
  on?: number;
}

/** Adds a part to a construct, choosing its rigid group from what it was put on. Returns an error text when it cannot. */
export function addPart(c: Construct, s: PlaceSpec, id: number): Part | string {
  const cells = new CellMap(c.parts);
  if (cells.get(s.x, s.y, s.z)) return 'Chỗ này đã có linh kiện.';
  const base = c.parts.find((p) => p.id === s.on);
  let g = 1;
  let dir = s.dir;
  if (base) {
    if (isWheel(base.kind)) return 'Không gắn gì lên bánh xe được.';
    const d = DIRS.findIndex((v) => base.x + v.x === s.x && base.y + v.y === s.y && base.z + v.z === s.z) as Dir;
    if ((d as number) < 0) return 'Phải đặt sát linh kiện đã chọn.';
    if (isJoint(base.kind) && d === base.dir) {
      g = base.cg ?? nextGroup(c.parts);
      if (isWheel(s.kind)) return 'Đặt một khối khung lên mặt xoay trước, rồi mới gắn bánh.';
      base.cg = g;
    } else g = base.g;
    if (isWheel(s.kind)) dir = d;
  } else if (c.parts.length) return 'Phải đặt sát một linh kiện khác.';
  else if (isWheel(s.kind)) return 'Bánh xe phải gắn vào một khối khung.';
  const def = partDef(s.kind);
  const part: Part = { id, kind: s.kind, x: s.x, y: s.y, z: s.z, dir, yaw: s.yaw & 3, g, paint: s.paint, cfg: def.cfg?.start ?? 0 };
  if (def.store) part.wh = def.store;
  if (s.kind === 'generator') part.wh = 0;
  if (s.kind === 'ice') part.left = 1;
  if (isWheel(s.kind)) part.g = nextGroup(c.parts);
  c.parts.push(part);
  cells.map.set(cellKey(s.x, s.y, s.z), part);
  if (isJoint(part.kind)) {
    const n = cells.next(part, part.dir);
    if (n && n.g !== part.g && !isWheel(n.kind)) part.cg = n.g;
  }
  if (!isWheel(part.kind))
    for (let d = 0; d < 6; d++) {
      const j = cells.next(part, d as Dir);
      if (j && isJoint(j.kind) && j.dir === opposite(d as Dir) && j.cg === undefined && j.g !== part.g) j.cg = part.g;
    }
  return part;
}

/** Drops wires whose ends are gone. */
export function cleanWires(c: Construct): void {
  const ids = new Set(c.parts.map((p) => p.id));
  c.wires = c.wires.filter((w) => ids.has(w.a) && ids.has(w.b));
}

export function newConstruct(id: number, owner: number, pos: Vec = v3(), rot: Quat = QID): Construct {
  return { id, parts: [], wires: [], pos, rot, live: false, owner };
}

/** Centre of a world grid cell. */
export const gridCentre = (x: number, y: number, z: number): Vec => add(scale(v3(x, y, z), CELL), v3(CELL / 2, CELL / 2, CELL / 2));
