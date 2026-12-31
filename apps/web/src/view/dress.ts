import type { Mirror } from '@starlight/net';
import { BUILDINGS, qYaw, rotate, v3, type BuildingKind, type Terrain, type Vec } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import { isFree, taken } from '../gfx/land';
import { Litter, strewing } from '../gfx/litter';
import { readKit } from '../gfx/pack';
import { inPieces, paused } from '../gfx/pause';
import type { Smoke } from '../gfx/smoke';
import type { Model } from '../gfx/kit';
import type { Stage } from '../gfx/stage';
import { Batches } from './batches';
import { drawHearts, GARDEN, keyOf, taleOf } from './garden';
import { SPOTS, Whirls } from './spots';
import { derived, standing } from './standing';

/** What dresses a kind of building up: a model for every one of them, or some that take turns. */
export const SETS: Partial<Record<BuildingKind, readonly [name: string, models: number]>> = { stall: ['d_wares', 8], cart: ['d_cart', 4], board: ['d_news', 3], gate: ['d_gate', 3], house: ['d_home', 6], shrine: ['d_shrine', 1], smithy: ['d_smithy', 1], igloo: ['d_igloo', 2], hut: ['d_hut', 3], banyan: ['d_banyan', 1], dock: ['d_dock', 3] };

/** Two small lamps under the roof of every stall and one in every cart: where they hang on it, how big and what colour. */
const LAMPS: Partial<Record<BuildingKind, readonly Vec[]>> = { stall: [v3(-0.85, 2.72, 0.62), v3(0.85, 2.72, 0.62)], cart: [v3(0.42, 2.36, 0.5)] };
const HANGING = derived((list) => list.flatMap((b, no) => (LAMPS[b.kind] ?? []).map((o, i) => {
  const d = rotate(qYaw(b.yaw), o);
  return { at: v3(b.x + d.x, b.y + d.y, b.z + d.z), shape: no % 2 ? 't_lantern' : 't_lantern3', size: b.kind === 'cart' ? 0.3 : 0.4, seed: (no * 7 + i * 3) % 11 };
})));
const GLOW = [1, 0.62, 0.3] as const;
/** Goods lie under a roof, and what shades them is painted on them already: they cast no shadow of their own. */
const UNDER = (n: string): boolean => /^d_(wares|cart|news)/.test(n);

/** Goods on the counters, signs, papers and whatever else makes the town look lived in. Nobody can touch any of it, so it
 *  comes in a file of its own that the page asks for after its first picture. */
export class DressView {
  set: Batches | null = null;
  /** What comes and goes with the orders of the town, and which of it lies there now. */
  private turns: Batches | null = null;
  private laid = '';
  private litter: Litter | null = null;
  /** Vents of the island of fire, which breathe. */
  private vents: readonly Vec[] = [];
  private readonly whirls = new Whirls();
  /** `kit`: where the clothes of beans and the lions go, for they move about; `wake` makes one of them ready to be drawn. */
  constructor(private readonly stage: Stage, private readonly kit: Map<string, Model>, private readonly land: Terrain, private readonly covered: (x: number, z: number) => boolean, private readonly wake: (name: string) => void) {}

  async load(): Promise<void> {
    const r = await fetch('./dress.bin');
    if (!r.ok) throw new Error(`dress.bin: ${r.status}`);
    const { scene, kit, shadow, sight } = this.stage;
    const pause = paused();
    const models = await readKit(await r.arrayBuffer(), pause);
    const moves = [...models].filter(([n]) => /^d_(wear|lion|luck)_/.test(n));
    for (const [n] of moves) if (!n.endsWith('.far')) {
      const pair = moves.filter(([k]) => k === n || k.startsWith(`${n}.far`));
      for (const [k, m] of pair) this.kit.set(k, m);
      this.wake(n);
      // Whoever draws takes it that all of them are there as soon as one is.
      for (const [k] of pair) this.kit.delete(k);
      await pause();
    }
    for (const [n, m] of moves) this.kit.set(n, m);
    const set = new Batches(scene, models, kit.mat, shadow, sight, true, UNDER);
    const seen: Partial<Record<BuildingKind, number>> = {};
    set.begin();
    for (const b of BUILDINGS) {
      const of = SETS[b.kind];
      if (!of) continue;
      const no = seen[b.kind] ?? 0;
      seen[b.kind] = no + 1;
      const name = `${of[0]}${no % of[1]}`;
      if (set.has(name)) set.lay(name, v3(b.x, b.y, b.z), qYaw(b.yaw), 1, 1, 1, b.paint);
      await pause();
    }
    for (const s of SPOTS) if (set.has(s.name)) set.lay(s.name, s.at, qYaw(s.yaw), 1, 1, 1);
    set.end();
    this.set = set;
    const turns = new Batches(scene, models, kit.mat, shadow, sight, true, UNDER);
    for (const { name } of GARDEN) if (turns.has(name)) {
      turns.levels(name);
      await pause();
    }
    for (const [name, n] of [SETS.stall!, SETS.cart!]) for (let i = 0; i < n; i++) if (turns.has(`${name}${i}`)) {
      turns.levels(`${name}${i}`);
      await pause();
    }
    this.turns = turns;
    const low = this.stage.tier === 'low';
    const bits = await inPieces(strewing(this.land, (x, z, m) => !taken(x, z, m), isFree(taken), low ? 0.55 : 1), pause);
    const litter = new Litter(models, bits);
    await inPieces(litter.make(scene, models, kit.mat, low ? null : shadow, sight), pause);
    this.litter = litter;
    this.vents = this.litter.bits.filter((b) => b.name === 'd_vent0').map((b) => b.at);
    this.clear();
  }
  /** Makes room for what has been built. */
  clear(): void {
    this.litter?.clear(this.covered);
  }
  /** Whoever sells in the evening lights a lamp: one after the other as it gets dark. */
  draw(b: Batches, smoke: Smoke, m: Mirror, dt: number, time: number, night: number, eye: Vec, spots: LampSpot[]): void {
    this.whirls.draw(b, m, dt, eye, this.covered);
    const tale = taleOf(m);
    drawHearts(b, tale, eye, time, spots);
    const { turns } = this;
    const key = `${keyOf(tale)} ${standing.no}`;
    if (turns && key !== this.laid) {
      this.laid = key;
      turns.begin();
      for (const g of GARDEN) if (turns.has(g.name) && g.when?.(tale) !== false) turns.lay(g.name, g.at, qYaw(g.yaw), 1, 1, 1);
      standing.list.slice(BUILDINGS.length).forEach((b, i) => {
        const of = SETS[b.kind];
        const name = of && `${of[0]}${i % of[1]}`;
        if (name && turns.has(name)) turns.lay(name, v3(b.x, b.y, b.z), qYaw(b.yaw), 1, 1, 1, b.paint);
      });
      turns.end();
    }
    this.vents.forEach((v, k) => {
      if (Math.hypot(v.x - eye.x, v.z - eye.z) > 75) return;
      spots.push({ x: v.x, y: v.y + 0.25, z: v.z, k: 0.5 + 0.12 * Math.sin(time * 2.1 + k * 3), c: [1, 0.4, 0.12], r: 3 });
      // It breathes: a long sigh, then a rest.
      const sigh = 0.45 + 0.55 * Math.max(0, Math.sin(time * 0.55 + k * 2.4));
      for (let i = 0; i < 7; i++) {
        const u = (time * 0.13 + i / 7 + k * 0.29) % 1;
        smoke.add(v3(v.x + u * u * 1.1 + Math.sin(i * 2.4 + u * 3) * 0.1, v.y + 0.22 + u * 2.6, v.z + u * u * 0.4 + Math.cos(i * 1.7 + u * 3) * 0.1), 0.2 + u * 0.85, [0.93, 0.91, 0.84], 0.34 * sigh * Math.sin(Math.min(1, u * 1.2 + 0.08) * Math.PI), i * 5 + k * 11);
      }
    });
    for (const h of HANGING()) {
      if (Math.hypot(h.at.x - eye.x, h.at.z - eye.z) > 90) continue;
      const on = Math.min(1, Math.max(0, night * 6 - h.seed * 0.3));
      const k = on * (0.94 + 0.06 * Math.sin(time * 7 + h.seed * 5));
      b.lay(h.shape, h.at, qYaw(h.seed), h.size, h.size, h.size, 3, 0.04 + k * 0.96);
      if (k > 0.02) spots.push({ x: h.at.x, y: h.at.y - 0.25, z: h.at.z, k: 0.8 * k, c: GLOW, r: 4.5, halo: 0.34 * k, up: 0.1 });
    }
  }
  /** Picks what is in view. */
  sort(): void {
    this.set?.sort();
    this.turns?.sort();
    this.litter?.sort();
  }
}
