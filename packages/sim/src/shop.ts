import { HEATS, REACTIONS, type Reaction } from './chem';
import { MAT_IDS, MATS, type Bag, type MatId } from './materials';

/** Batches that one load of fuel is enough for. */
export const PER_FUEL = 3;

const sum = (b: Bag, each: Record<MatId, number>): number => (Object.keys(b) as MatId[]).reduce((n, m) => n + each[m] * b[m]!, 0);
/** The cheapest fire that will do, for one batch. Current costs nothing: a charger gives it away. */
const fire = (r: Reaction, each: Record<MatId, number>): number =>
  Math.min(...HEATS.filter((h) => h.t >= r.min && h.t <= r.max && !!r.electric === 'electric' in h).map((h) => ('fuel' in h ? sum(h.fuel, each) / PER_FUEL : 0)));

/**
 * What each thing costs when it is bought or made from what is bought, whichever is cheaper, over as many steps as it takes. Where one
 * batch gives two things, both carry the cost, as their prices do.
 */
function costs(): Record<MatId, number> {
  const each = Object.fromEntries(MAT_IDS.map((m) => [m, MATS[m].price])) as Record<MatId, number>;
  for (let again = true; again; ) {
    again = false;
    for (const r of REACTIONS) {
      const share = (sum(r.in, each) + fire(r, each)) / sum(r.out, each);
      if (share > 1 - 1e-9) continue;
      for (const m of Object.keys(r.out) as MatId[]) each[m] *= share;
      again = true;
    }
  }
  return each;
}
export const COST = costs();

/** What the material stall pays for so many: half its own price, but never more than they cost to make. A profit is made at a stall of one's own. */
export const pays = (mat: MatId, n: number): number => Math.floor(Math.min(MATS[mat].price / 2, COST[mat]) * n + 1e-6);
