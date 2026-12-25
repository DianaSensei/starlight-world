import { v3, type Vec } from './math';
import { MAP, type Terrain } from './terrain';

/** A bean gets out of the water where the ground rises no more than this a metre, and pulls itself onto edges no higher than this, m. */
const STEEP = 0.75;
const EDGE = 1.1;
/** Deeper than this it swims and does not stand, and from here on it has dry feet, m. */
const SWIMS = -0.7;
const DRY = 0.9;
/** Land smaller than this is only a rock to rest on, m². */
const LAND = 120;

/** For every metre of water the way to the nearest place where one gets out of it: beaches, ramps and low quays, but no walls. */
export class Ashore {
  /** The next cell on that way, or -1, and how long it is from there, m. */
  private readonly next: Int32Array;
  private readonly far: Float32Array;
  private readonly good: Uint8Array;

  constructor(private readonly t: Terrain) {
    const { w, d, heights: h } = t;
    const next = (this.next = new Int32Array(w * d).fill(-1));
    const far = (this.far = new Float32Array(w * d).fill(Infinity));
    const good = (this.good = walkable(t));
    // Across and slantwise. The outermost cells are left out: the open sea ends there, and the row beyond is one of the other side.
    const round = [1, -1, w, -w, w + 1, w - 1, 1 - w, -w - 1];
    const inside = (i: number): boolean => i >= w && i < w * (d - 1) && i % w > 0 && i % w < w - 1;
    // Dijkstra from all dry places at once. All steps are 1 or 1.41 m long, so a queue for each half metre keeps them in order.
    const queues: number[][] = [[]];
    for (let i = 0; i < w * d; i++) {
      if (!good[i] || h[i] < DRY || !inside(i)) continue;
      far[i] = 0;
      let low = false;
      for (let k = 0; k < 8; k++) low ||= h[i + round[k]] < DRY;
      if (low) queues[0].push(i);
    }
    for (let q = 0; q < queues.length; q++) {
      const now = queues[q];
      for (let n = 0; now && n < now.length; n++) {
        const i = now[n];
        if (Math.floor(far[i] * 2) !== q) continue;
        for (let k = 0; k < 8; k++) {
          const j = i + round[k];
          const to = far[i] + (k < 4 ? 1 : Math.SQRT2);
          if (to >= far[j] || !inside(j)) continue;
          // From the water onto an edge, or step by step up the shore.
          if (h[j] <= SWIMS ? h[i] > EDGE : !good[j]) continue;
          // Not through the corner of a wall.
          if (k > 3 && (h[i + (k % 2 ? -1 : 1)] > EDGE || h[i + (k < 6 ? w : -w)] > EDGE)) continue;
          far[j] = to;
          next[j] = i;
          (queues[Math.floor(to * 2)] ??= []).push(j);
        }
      }
    }
  }

  /** Where a swimmer turns to next, as far ahead as nothing is in the way, and how far it is until its feet are dry. Nothing on land. */
  from(p: Vec): { at: Vec; far: number } | undefined {
    let i = this.cell(p.x, p.z);
    if (p.y > 2 || this.far[i] === 0) return undefined;
    // Pressed against a wall it is over a cell of the wall.
    if (!(this.next[i] >= 0)) {
      const { w } = this.t;
      for (const j of [1, -1, w, -w, w + 1, w - 1, 1 - w, -w - 1, 2, -2, 2 * w, -2 * w].map((k) => this.cell(p.x, p.z) + k)) if (this.next[j] >= 0 && !(this.far[i] <= this.far[j])) i = j;
      if (!(this.next[i] >= 0)) return undefined;
    }
    const far = this.far[i];
    let at = this.place(this.next[i]);
    for (let n = 1; this.next[i] >= 0; n++) {
      i = this.next[i];
      if ((n % 4 && this.next[i] >= 0) || !this.open(p, this.place(i))) continue;
      at = this.place(i);
    }
    return { at, far };
  }
  private cell(x: number, z: number): number {
    return Math.round(x - MAP.x0) + Math.round(z - MAP.z0) * this.t.w;
  }
  private place(i: number): Vec {
    const { w } = this.t;
    return v3(MAP.x0 + (i % w), Math.max(0, this.t.heights[i]), MAP.z0 + Math.floor(i / w));
  }
  /** Nothing but water and shore between two places. */
  private open(a: Vec, b: Vec): boolean {
    const { t } = this;
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    for (let s = 0.7; s < l; s += 0.7) {
      const i = this.cell(a.x + ((b.x - a.x) * s) / l, a.z + ((b.z - a.z) * s) / l);
      if (t.heights[i] > SWIMS && !this.good[i]) return false;
    }
    return true;
  }
}

/** Every cell of a piece of land that one can walk about on, down into the shallows. */
function walkable({ w, d, heights: h }: Terrain): Uint8Array {
  const good = new Uint8Array(w * d);
  const seen = new Uint8Array(w * d);
  const all = new Int32Array(w * d);
  const steps = [1, -1, w, -w];
  // How much it rises there, water left out: the rim of a quay is as level as the quay.
  const rise = (i: number, step: number): number => Math.max(h[i + step] > SWIMS ? Math.abs(h[i + step] - h[i]) : 0, h[i - step] > SWIMS ? Math.abs(h[i - step] - h[i]) : 0);
  const level = (i: number): boolean => i >= w && i < w * (d - 1) && h[i] > SWIMS && Math.hypot(rise(i, 1), rise(i, w)) <= STEEP;
  for (let from = 0; from < w * d; from++) {
    if (seen[from] || h[from] <= 0.3 || !level(from)) continue;
    let [n, dry] = [1, 0];
    all[0] = from;
    seen[from] = 1;
    for (let k = 0; k < n; k++) {
      const i = all[k];
      if (h[i] > 0.3) dry++;
      for (const step of steps) {
        const j = i + step;
        if (seen[j] || !level(j)) continue;
        seen[j] = 1;
        all[n++] = j;
      }
    }
    if (dry >= LAND) for (let k = 0; k < n; k++) good[all[k]] = 1;
  }
  return good;
}
