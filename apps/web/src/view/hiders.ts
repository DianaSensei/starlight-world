import type { Material } from '@babylonjs/core/Materials/material';
import { v3, type Building, type BuildingKind, type Vec } from '@starlight/sim';
import type { Batches } from './batches';
import { SETS } from './dress';
import { between, type Through } from './machines';
import { derived } from './standing';

/** What stands in the town for good and is wide enough to hide a bean from the lens. */
export const WIDE_KINDS: readonly BuildingKind[] = ['board', 'zoetrope', 'pagoda', 'house', 'hut', 'igloo', 'smithy', 'photowall'];
/** Eaves, signs and pots reach so much further than the walls, m. */
const EAVES = 1.2;
/** A kind that is no longer in the way keeps the shader for so long, s: the lens may be back in a moment. */
const KEEPS = 2;
const WALLS = derived((list) => list.filter((b) => WIDE_KINDS.includes(b.kind)).map((b) => ({ kind: b.kind, ...ball(b) })));
/** The middle of a building and how far it reaches from there. */
export function ball(b: Building): { at: Vec; wide: number } {
  const [x, y, z] = b.half!;
  return { at: v3(b.x, b.y + y, b.z), wide: (b.round ? Math.hypot(x, y) : Math.hypot(x, y, z)) + EAVES };
}

/**
 * The shader that leaves out what is in the way of the lens costs the card more for every bit that it draws, near or far. So a kind of
 * building has it only while one of them is, or may be in a moment.
 */
export class Hiders {
  /** Until when each kind has it, s. */
  private readonly until = new Map<BuildingKind, number>();
  constructor(private readonly mat: Material) {}
  frame(through: Pick<Through, 'at' | 'k'> | undefined, eye: Vec, time: number, town: Batches, dress: Batches | null): void {
    const { until } = this;
    if (through && through.k > 0)
      for (const w of WALLS())
        if (between(w.at, w.wide, eye, through.at)) {
          if (!until.has(w.kind)) this.paint(w.kind, town, dress, this.mat);
          until.set(w.kind, time + KEEPS);
        }
    for (const [kind, t] of until)
      if (t < time) {
        until.delete(kind);
        this.paint(kind, town, dress);
      }
  }
  private paint(kind: BuildingKind, town: Batches, dress: Batches | null, mat?: Material): void {
    town.paint(`t_${kind}`, mat);
    const of = SETS[kind];
    if (of && dress) for (let i = 0; i < of[1]; i++) dress.paint(`${of[0]}${i}`, mat);
  }
}
