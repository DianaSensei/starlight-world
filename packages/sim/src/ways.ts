import { BUILDINGS } from './town';
import type { ResourceNode, Terrain } from './terrain';

export interface Pt {
  x: number;
  z: number;
}
/** Ground around the market that its people walk on, with the festival ground, m. */
const X0 = -28;
const Z0 = -4;
const CELL = 0.5;
const W = 184;
const D = 172;
/** Shoulder room beside walls and trees. */
const ROOM = 0.42;
const STEPS: readonly (readonly [number, number, number])[] = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [1, -1, 1.42], [-1, 1, 1.42], [-1, -1, 1.42]];

/** Finds the way round stalls, houses and trees. The same in every page and on the server. */
export class Ways {
  private readonly shut = new Uint8Array(W * D);
  private readonly known = new Map<string, Pt[]>();

  constructor(t: Terrain, nodes: readonly ResourceNode[]) {
    for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) if (t.at(X0 + i * CELL, Z0 + j * CELL) < 0.9) this.shut[j * W + i] = 1;
    const block = (x: number, z: number, hx: number, hz: number, yaw: number, round: boolean): void => {
      const r = Math.hypot(hx, hz) + ROOM + CELL;
      const cs = Math.cos(yaw);
      const sn = Math.sin(yaw);
      for (let j = Math.max(0, Math.floor((z - r - Z0) / CELL)); j <= Math.min(D - 1, (z + r - Z0) / CELL); j++)
        for (let i = Math.max(0, Math.floor((x - r - X0) / CELL)); i <= Math.min(W - 1, (x + r - X0) / CELL); i++) {
          const dx = X0 + i * CELL - x;
          const dz = Z0 + j * CELL - z;
          const lx = Math.abs(dx * cs - dz * sn);
          const lz = Math.abs(dx * sn + dz * cs);
          if (round ? Math.hypot(dx, dz) < hx + ROOM : lx < hx + ROOM && lz < hz + ROOM) this.shut[j * W + i] = 1;
        }
    };
    for (const b of BUILDINGS) if (b.half) block(b.x, b.z, b.kind === 'table' ? 1.2 : b.half[0], b.half[2], b.yaw, !!b.round);
    for (const n of nodes) block(n.x, n.z, 0.55, 0.55, 0, true);
    // Corners that no way leads to count as walls: start from the square and keep what can be reached.
    const seen = new Uint8Array(W * D);
    const todo = [Math.round((46 - Z0) / CELL) * W + Math.round((14 - X0) / CELL)];
    while (todo.length) {
      const c = todo.pop()!;
      if (seen[c] || this.shut[c]) continue;
      seen[c] = 1;
      const i = c % W;
      if (i > 0) todo.push(c - 1);
      if (i < W - 1) todo.push(c + 1);
      if (c >= W) todo.push(c - W);
      if (c < W * (D - 1)) todo.push(c + W);
    }
    for (let c = 0; c < W * D; c++) if (!seen[c]) this.shut[c] = 1;
  }

  private at(i: number, j: number): boolean {
    return i >= 0 && j >= 0 && i < W && j < D && !this.shut[j * W + i];
  }
  /** Is this point clear to stand on? */
  free(x: number, z: number): boolean {
    return this.at(Math.round((x - X0) / CELL), Math.round((z - Z0) / CELL));
  }
  /** The free cell closest to a point. */
  private near(p: Pt): number {
    const ci = Math.round((p.x - X0) / CELL);
    const cj = Math.round((p.z - Z0) / CELL);
    let best = -1;
    let d = Infinity;
    for (let r = 0; r < 10 && best < 0; r++)
      for (let j = cj - r; j <= cj + r; j++)
        for (let i = ci - r; i <= ci + r; i++) {
          const l = (i - ci) ** 2 + (j - cj) ** 2;
          if (l < d && this.at(i, j)) [best, d] = [j * W + i, l];
        }
    return best;
  }
  /** Can one walk straight from cell to cell? */
  private open(a: number, b: number): boolean {
    const [ax, az, bx, bz] = [a % W, Math.floor(a / W), b % W, Math.floor(b / W)];
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) * 2.5);
    for (let k = 1; k < n; k++) if (!this.at(Math.round(ax + ((bx - ax) * k) / n), Math.round(az + ((bz - az) * k) / n))) return false;
    return true;
  }

  /** Corners of the way from one point to another, both ends included. */
  path(a: Pt, b: Pt): Pt[] {
    const key = `${a.x.toFixed(1)},${a.z.toFixed(1)},${b.x.toFixed(1)},${b.z.toFixed(1)}`;
    let p = this.known.get(key);
    if (p) return p;
    if (this.known.size > 400) this.known.clear();
    p = [a, ...this.search(this.near(a), this.near(b)), b];
    this.known.set(key, p);
    return p;
  }
  private search(from: number, to: number): Pt[] {
    if (from < 0 || to < 0) return [];
    const cost = new Float32Array(W * D).fill(Infinity);
    const back = new Int32Array(W * D).fill(-1);
    const tx = to % W;
    const tz = Math.floor(to / W);
    const guess = (c: number): number => Math.hypot((c % W) - tx, Math.floor(c / W) - tz);
    // A heap of [estimate, cell], smallest first.
    const heap: [number, number][] = [[guess(from), from]];
    cost[from] = 0;
    while (heap.length) {
      const [f, c] = heap[0];
      const last = heap.pop()!;
      if (heap.length) {
        let i = 0;
        for (;;) {
          let k = i * 2 + 1;
          if (k >= heap.length) break;
          if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++;
          if (heap[k][0] >= last[0]) break;
          heap[i] = heap[k];
          i = k;
        }
        heap[i] = last;
      }
      if (c === to) break;
      if (f > cost[c] + guess(c) + 1e-3) continue;
      const i = c % W;
      const j = Math.floor(c / W);
      for (const [dx, dz, l] of STEPS) {
        if (!this.at(i + dx, j + dz) || (dx && dz && !(this.at(i + dx, j) && this.at(i, j + dz)))) continue;
        const n = c + dx + dz * W;
        const g = cost[c] + l;
        if (g >= cost[n] - 1e-4) continue;
        cost[n] = g;
        back[n] = c;
        const e: [number, number] = [g + guess(n), n];
        let k = heap.push(e) - 1;
        while (k > 0) {
          const up = (k - 1) >> 1;
          if (heap[up][0] <= e[0]) break;
          heap[k] = heap[up];
          k = up;
        }
        heap[k] = e;
      }
    }
    if (from !== to && back[to] < 0) return [];
    const cells = [to];
    while (cells[cells.length - 1] !== from) cells.push(back[cells[cells.length - 1]]);
    cells.reverse();
    // Pull the string tight: only the corners stay.
    const keep = [cells[0]];
    for (let i = 2; i < cells.length; i++) if (!this.open(keep[keep.length - 1], cells[i])) keep.push(cells[i - 1]);
    if (cells.length > 1) keep.push(to);
    return keep.map((c) => ({ x: X0 + (c % W) * CELL, z: Z0 + Math.floor(c / W) * CELL }));
  }
}
