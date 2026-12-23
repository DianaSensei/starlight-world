import type { Material } from '@babylonjs/core/Materials/material';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import type { Scene } from '@babylonjs/core/scene';
import { Batch, type Model } from '../gfx/kit';
import type { Sight } from '../gfx/sight';

/** Every model drawn this frame, one batch each, created on first use. */
export class Batches {
  private readonly map = new Map<string, Batch>();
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
      b.within(this.sight, cast, this.still);
      this.map.set(name, b);
    }
    return b;
  }
  /** Scenery: hands over what is in view now. */
  sort(): void {
    for (const b of this.map.values()) b.sort();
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
