import type { Material } from '@babylonjs/core/Materials/material';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import type { Scene } from '@babylonjs/core/scene';
import { Batch, finest, lightFrom, type Model } from '../gfx/kit';
import type { Sight } from '../gfx/sight';

/** Models drawn only between two distances, metres: the light one takes over from afar. */
const SPAN: Record<string, readonly [number, number]> = { 'bamboo.knot': [0, 15], 'bamboo.tie': [15, 1e9], ...Object.fromEntries(['p_blossom', 'p_green', 'p_bare'].flatMap((n) => [[n, [0, 24]], [`${n}2`, [24, 62]], [`${n}2.far`, [62, 1e9]]])) };
/** Corals that have a light model as well, and where it takes over. */
export const TWINS: ReadonlySet<string> = new Set(['staghorn', 'finger', 'table', 'anemone', 'brain', 'sponge', 'chimney', 'urchin', 'star', 'conch'].map((n) => `r_${n}`));
const TURN = 14;
/** Nobody sees farther under water, and from above only what lies right below the surface. */
const SEA = 48;
/** The hull is that much longer than a coral. */
const HULL = 60;
/** Goods and papers are specks from farther away than this. */
const DRESS = 100;
/** What the light model of a thing is called after it, see `afar` in tools/art/kit.py. */
const FAR = '.far';
/** And of that one again, for what is still fine then: it takes over at least so much farther away, but no farther than this, m. */
const LAST = FAR + FAR;
const AGAIN = 1.6;
const ENOUGH = 90;
/** Eyes, brows and mouths are specks from farther away than this. */
const FACE = 48;

/** The fine model of the thing that a model stands for from afar. */
function fineOf(name: string): string {
  const own = name.replaceAll(FAR, '');
  return own === 'bamboo.tie' ? 'bamboo.knot' : /^p_(blossom|green|bare)2$/.test(own) || TWINS.has(own.slice(0, -1)) ? own.slice(0, -1) : own;
}
/** Between which distances a model of the kit is drawn. */
export function spanOf(kit: ReadonlyMap<string, Model>, name: string, m: Model): readonly [number, number] {
  if (SPAN[name]) return SPAN[name];
  if (TWINS.has(name)) return [0, TURN];
  if (name.startsWith('r_')) return [TWINS.has(name.slice(0, -1)) ? TURN : 0, SEA];
  if (name === 'w_wreck' || name === 'w_lamp') return [0, HULL];
  const own = name.replaceAll(FAR, '');
  const fine = kit.get(own) ?? m;
  const near = lightFrom(fine);
  const last = /^b_(eye|shut|brow|smile|laugh|oh|grit)/.test(name) ? FACE : name.startsWith('d_') ? DRESS : 1e9;
  if (name === own) return [0, kit.has(own + FAR) ? near : last];
  const next = kit.has(own + LAST) ? Math.min(ENOUGH, Math.max(near * AGAIN, finest(kit.get(own + FAR)!, fine.reach ?? fine.size))) : last;
  return name === own + FAR ? [near, next] : [next, last];
}

/** Every model drawn this frame, one batch each, created on first use. */
export class Batches {
  private readonly map = new Map<string, Batch>();
  private readonly all = new Map<string, Batch[]>();
  /** Overrides what weather does to the models added next. */
  readonly over: Batch['over'] = {};
  /** Scratches and dirt of what stands still come from its place. What moves would lose them at every step. */
  private readonly loose: number | undefined;
  constructor(
    private readonly scene: Scene,
    readonly kit: Map<string, Model>,
    private readonly mat: Material,
    private readonly shadow: ShadowGenerator | null,
    private readonly sight: Sight,
    private readonly still = false,
    private readonly noCast: (n: string) => boolean = () => false,
  ) {
    this.over.seed = this.loose = still ? undefined : 0.37;
  }
  /** Gives the copies added next the number `n`, which chooses their scratches and dirt; none ends that. A `part` of a machine gets one below zero: its small lamps are dark glass while it has no power. */
  mine(n?: number, part = false): void {
    const seed = Math.abs(((n ?? 0) * 0.618034) % 1);
    this.over.seed = n === undefined ? this.loose : part ? -1 - seed : seed;
  }
  /** One model of the kit by itself. What has a light model too is laid with `lay`, or it is gone from afar. */
  get(name: string): Batch {
    let b = this.map.get(name);
    if (!b) {
      const m = this.kit.get(name);
      if (!m) throw new Error(`no model ${name}`);
      const cast = !!this.shadow && !this.noCast(name);
      b = new Batch(this.scene, m, this.mat, this.shadow !== null, cast ? this.kit.get(name + FAR) : undefined);
      if (cast) this.shadow!.addShadowCaster(b.mesh);
      const [from, far] = spanOf(this.kit, name, m);
      b.within(this.sight, cast, this.still, far, from, this.kit.get(fineOf(name))?.reach);
      b.over = this.over;
      this.map.set(name, b);
    }
    return b;
  }
  /** A thing, and its light models for eyes far away if it has any. */
  lay(name: string, ...at: Parameters<Batch['add']>): void {
    for (const b of this.levels(name)) b.add(...at);
  }
  /** The same for things that are many: worked out once. */
  levels(name: string): readonly Batch[] {
    let l = this.all.get(name);
    if (!l) {
      l = [];
      for (let n = name; this.kit.has(n) || n === name; n += FAR) l.push(this.get(n));
      this.all.set(name, l);
    }
    return l;
  }
  /** Draws a thing with another material, from near and far, or with its own again. */
  paint(name: string, mat: Material = this.mat): void {
    if (this.has(name)) for (const b of this.levels(name)) b.mesh.material = mat;
  }
  /** Where the copies of a thing drawn now are, whichever of its models shows them. */
  spots(name: string): ReturnType<Batch['spots']> {
    return this.levels(name).flatMap((b) => b.spots());
  }
  /** Scenery: hands over what is in view now. */
  sort(): void {
    for (const b of this.map.values()) b.sort();
  }
  each(f: (m: Model, b: Batch) => void): void {
    for (const [n, b] of this.map) f(this.kit.get(n)!, b);
  }
  has(name: string): boolean {
    return this.kit.has(name);
  }
  begin(): void {
    for (const b of this.map.values()) b.begin();
  }
  end(): void {
    for (const b of this.map.values()) b.end();
  }
}
