import type { Mirror } from '@starlight/net';
import { CELL, GROWTH, MAP, MAP_W, type Building, type Terrain } from '@starlight/sim';
import { partPose } from './machines';

/** Which ground cells have something built low over them, so no grass grows through floors. */
export class Cover {
  private readonly cells = new Set<number>();
  private sign = '';
  constructor(private readonly t: Terrain) {}

  private key(x: number, z: number): number {
    return Math.floor((z - MAP.z0) / CELL) * (MAP_W / CELL + 1) + Math.floor((x - MAP.x0) / CELL);
  }
  /** True when what is built has changed since the last call. */
  update(m: Mirror): boolean {
    let sign = '';
    for (const c of m.cons.values()) if (c.anchored) sign += `${c.id}:${c.rev};`;
    const grown = m.town?.grown ?? [];
    sign += grown.join();
    if (sign === this.sign) return false;
    this.sign = sign;
    this.cells.clear();
    for (const c of m.cons.values()) {
      if (!c.anchored) continue;
      for (const p of c.parts) {
        const at = partPose(c, p).p;
        if (at.y - CELL / 2 < this.t.at(at.x, at.z) + 0.3) this.cells.add(this.key(at.x, at.z));
      }
    }
    for (const i of grown) if (GROWTH[i]) this.under(GROWTH[i]);
    return true;
  }
  private under(b: Building): void {
    const [hx, , hz] = b.half ?? [0.3, 0, 0.3];
    const r = Math.hypot(hx, hz) + CELL;
    const [s, c] = [Math.sin(b.yaw), Math.cos(b.yaw)];
    for (let x = b.x - r; x <= b.x + r; x += CELL)
      for (let z = b.z - r; z <= b.z + r; z += CELL)
        if (Math.abs((x - b.x) * c - (z - b.z) * s) < hx + CELL / 2 && Math.abs((x - b.x) * s + (z - b.z) * c) < hz + CELL / 2) this.cells.add(this.key(x, z));
  }
  readonly over = (x: number, z: number): boolean => this.cells.size > 0 && this.cells.has(this.key(x, z));
}
