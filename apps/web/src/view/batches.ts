import type { Material } from '@babylonjs/core/Materials/material';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import type { Scene } from '@babylonjs/core/scene';
import { Batch, type Model } from '../gfx/kit';
import type { Sight } from '../gfx/sight';

/** Models drawn only between two distances, metres: the light one takes over from afar. */
const SPAN: Record<string, readonly [number, number]> = { 'bamboo.knot': [0, 15], 'bamboo.tie': [15, 1e9], ...Object.fromEntries(['p_blossom', 'p_green', 'p_bare'].flatMap((n) => [[n, [0, 24]], [`${n}2`, [24, 1e9]]])) };
/** Corals that have a light model as well, and where it takes over. */
export const TWINS: ReadonlySet<string> = new Set(['staghorn', 'finger', 'table', 'anemone', 'brain', 'sponge', 'chimney', 'urchin', 'star', 'conch'].map((n) => `r_${n}`));
const TURN = 14;
/** Nobody sees farther under water, and from above only what lies right below the surface. */
const SEA = 48;
/** The hull is that much longer than a coral. */
const HULL = 60;

/** Every model drawn this frame, one batch each, created on first use. */
export class Batches {
  private readonly map = new Map<string, Batch>();
  /** Overrides what weather does to the models added next. */
  readonly over: Batch['over'] = {};
  constructor(
    private readonly scene: Scene,
    readonly kit: Map<string, Model>,
    private readonly mat: Material,
    private readonly shadow: ShadowGenerator | null,
    private readonly sight: Sight,
    private readonly still = false,
    private readonly noCast: (n: string) => boolean = () => false,
  ) {}
  get(name: string): Batch {
    let b = this.map.get(name);
    if (!b) {
      const m = this.kit.get(name);
      if (!m) throw new Error(`no model ${name}`);
      b = new Batch(this.scene, m, this.mat, this.shadow !== null);
      const cast = !!this.shadow && !this.noCast(name);
      if (cast) this.shadow!.addShadowCaster(b.mesh);
      const [from, far] = SPAN[name] ?? (TWINS.has(name) ? [0, TURN] : name.startsWith('r_') ? [TWINS.has(name.slice(0, -1)) ? TURN : 0, SEA] : [0, name === 'w_wreck' || name === 'w_lamp' ? HULL : 1e9]);
      b.within(this.sight, cast, this.still, far, from);
      b.over = this.over;
      this.map.set(name, b);
    }
    return b;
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
