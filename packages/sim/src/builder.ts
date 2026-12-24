import { addPart, newConstruct, type Construct, type Part } from './construct';
import { DIRS, type Dir } from './grid';
import { v3, type Vec } from './math';
import { defaultPaint, type PartKind } from './parts';
import type { End, Rope } from './rope';

export interface PutOptions {
  dir?: Dir;
  yaw?: number;
  paint?: number;
  cfg?: number;
  on?: Part;
}

/** Numbers for parts drawn in code. They start far above those a world gives out, so that no two parts in one world ever share one. */
let next = 1e6;

/** Writes constructs in code: used by blueprints, town machines and tests. */
export class Builder {
  readonly con: Construct;
  /** Ropes that belong to it. */
  readonly ropes: Pick<Rope, 'len' | 'a' | 'b' | 'via'>[] = [];
  constructor(pos: Vec = v3()) {
    this.con = newConstruct(0, 0, pos);
  }
  at(x: number, y: number, z: number): Part | undefined {
    return this.con.parts.find((p) => p.x === x && p.y === y && p.z === z);
  }
  put(kind: PartKind, x: number, y: number, z: number, o: PutOptions = {}): Part {
    let on = o.on;
    if (!on && this.con.parts.length) {
      const near: Part[] = [];
      for (const v of DIRS) {
        const p = this.at(x - v.x, y - v.y, z - v.z);
        if (p && p.kind !== 'wheel' && p.kind !== 'motor') near.push(p);
      }
      const wheel = kind === 'wheel' || kind === 'motor';
      if (wheel && o.dir !== undefined) {
        const v = DIRS[o.dir];
        on = this.at(x - v.x, y - v.y, z - v.z);
      } else on = near.find((p) => p.kind !== 'hinge' && p.kind !== 'rotor' && p.kind !== 'piston') ?? near[0];
      if (!on) throw new Error(`nothing to hold ${kind} at ${x},${y},${z}`);
    }
    const r = addPart(this.con, { kind, x, y, z, dir: o.dir ?? 2, yaw: o.yaw ?? 0, paint: o.paint ?? defaultPaint(kind), on: on?.id }, next++);
    if (typeof r === 'string') throw new Error(`${kind} at ${x},${y},${z}: ${r}`);
    if (o.cfg !== undefined) r.cfg = o.cfg;
    return r;
  }
  box(kind: PartKind, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, o: PutOptions = {}): void {
    [x0, x1] = [Math.min(x0, x1), Math.max(x0, x1)];
    [y0, y1] = [Math.min(y0, y1), Math.max(y0, y1)];
    [z0, z1] = [Math.min(z0, z1), Math.max(z0, z1)];
    let todo: [number, number, number][] = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (!this.at(x, y, z)) todo.push([x, y, z]);
    // Any order of corners works: cells wait until something next to them exists.
    while (todo.length) {
      const wait = todo.filter(([x, y, z]) => {
        if (this.con.parts.length && !DIRS.some((v) => this.at(x - v.x, y - v.y, z - v.z))) return true;
        this.put(kind, x, y, z, o);
        return false;
      });
      if (wait.length === todo.length) throw new Error(`box of ${kind} touches nothing`);
      todo = wait;
    }
  }
  wire(a: Part, b: Part, s: 1 | -1 = 1): this {
    this.con.wires.push({ a: a.id, b: b.id, s });
    return this;
  }
  /** Ties a rope to a part and leads it through pulleys, to another part or to nothing: then the rest of it hangs down. */
  rope(len: number, a: Part, via: readonly Part[], b?: Part): this {
    const end = (p: Part): End => ({ k: 'part', c: 0, id: p.id, at: v3() });
    this.ropes.push({ len, a: end(a), b: b && end(b), via: via.map((p) => ({ c: 0, id: p.id, s: 0 })) });
    return this;
  }
}
