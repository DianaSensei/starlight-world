import { BUILDINGS, qYaw, v3, type BuildingKind } from '@starlight/sim';
import { readKit } from '../gfx/pack';
import type { Stage } from '../gfx/stage';
import { Batches } from './batches';

/** What dresses a kind of building up: a model for every one of them, or some that take turns. */
export const SETS: Partial<Record<BuildingKind, readonly [name: string, models: number]>> = { stall: ['d_wares', 8], cart: ['d_cart', 4], board: ['d_news', 3], gate: ['d_gate', 3], house: ['d_home', 6] };

/** Goods on the counters, signs, papers and whatever else makes the town look lived in. Nobody can touch any of it, so it
 *  comes in a file of its own that the page asks for after its first picture. */
export class DressView {
  private set: Batches | null = null;
  constructor(private readonly stage: Stage) {}

  async load(): Promise<void> {
    const r = await fetch('./dress.bin');
    if (!r.ok) throw new Error(`dress.bin: ${r.status}`);
    const { scene, kit, shadow, sight } = this.stage;
    const models = await readKit(await r.arrayBuffer());
    // Goods lie under a roof, and what shades them is painted on them already.
    const set = new Batches(scene, models, kit.mat, shadow, sight, true, (n) => /^d_(wares|cart|news)/.test(n));
    const seen: Partial<Record<BuildingKind, number>> = {};
    set.begin();
    for (const b of BUILDINGS) {
      const of = SETS[b.kind];
      if (!of) continue;
      const no = seen[b.kind] ?? 0;
      seen[b.kind] = no + 1;
      const name = `${of[0]}${no % of[1]}`;
      if (set.has(name)) set.lay(name, v3(b.x, b.y, b.z), qYaw(b.yaw), 1, 1, 1, b.paint);
    }
    set.end();
    this.set = set;
  }
  /** Picks what is in view. */
  sort(): void {
    this.set?.sort();
  }
}
