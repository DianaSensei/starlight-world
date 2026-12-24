import { AXLE, bellSize, QID, v3, type Quat } from '@starlight/sim';
import type { Model, Rest } from '../gfx/kit';
import { idle } from './gear';

/** A model that belongs to a thing and lies on it at rest. */
export interface Fitting extends Rest {
  model: string;
  size: number;
}
/** What one looks through and which is drawn after everything else. */
export const SHELL: Partial<Record<string, string>> = { glass: 'glass.box', ice: 'ice.shell' };

const known = new WeakMap<ReadonlyMap<string, Model>, Map<string, Fitting[]>>();
const NONE: readonly Fitting[] = [];

/** The pieces that move on a part. Their models say themselves where they belong, see REST in tools/art/fittings.py. */
export function piecesOf(kit: ReadonlyMap<string, Model>, kind: string): readonly Fitting[] {
  let all = known.get(kit);
  if (!all) {
    known.set(kit, (all = new Map()));
    for (const [model, { rest }] of kit) {
      const of = model.split('.')[0];
      for (const r of rest ?? []) all.set(of, [...(all.get(of) ?? NONE), { ...r, model, size: 1 }]);
    }
  }
  return all.get(kind) ?? NONE;
}

/** The same for a part that stands for show, in a drawing or as a ghost, with what hangs on it: `q` is how it stands in the world, `note` how a bell is tuned. */
export function fittings(kit: ReadonlyMap<string, Model>, kind: string, q: Quat, note = 0): readonly Fitting[] {
  if (kind === 'pulley') {
    const g = idle(q);
    return ['pulley.block', 'pulley.wheel'].map((model) => ({ model, p: g.p, q: g.q, long: 1, size: 1 }));
  }
  if (kind === 'bell') return ['bell.cup', 'bell.tongue'].map((model) => ({ model, p: v3(0, AXLE, 0), q: QID, long: 1, size: bellSize(note) }));
  return piecesOf(kit, kind);
}
