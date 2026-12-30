import type { ItemView } from '@starlight/net';
import { add, cargoDef, rotate, v3, type MatId } from '@starlight/sim';
import type { Batches } from './batches';
import type { Fx } from './fx';

/** Goods this close to being sent back say so, °C. */
const CLOSE = 8;

/** How each thing for sale looks on a counter: a small model and its colour. */
export const GOODS: Partial<Record<MatId, [model: string, paint: number]>> = {
  water: ['g_cup', 2], icetea: ['g_cup', 6], pop: ['g_cup', 8], hottea: ['g_cup', 4], oil: ['g_cup', 3],
  noodles: ['g_bowl', 1], stew: ['g_bowl', 4], riceball: ['g_ball', 9],
  candy: ['g_bar', 3], soap: ['g_bar', 7], heatpack: ['g_bar', 1], coldpack: ['g_bar', 2], ice: ['g_bar', 9],
  fish: ['g_fish', 0], squid: ['g_squid', 0], grilled: ['g_grill', 0], sauce: ['g_sauce', 0], sour: ['g_bowl', 3],
  salt: ['g_sack', 9], spark: ['g_sack', 5], charcoal: ['g_sack', 10],
};
export const lookOf = (m: MatId): [model: string, paint: number] => GOODS[m] ?? ['g_sack', 0];
/** Colour of the band on goods that have to stay hot or cold, which shows from afar how they do: a pot of phở is red, orange close to where people send it back, and blue below that; a box of ice cream the other way round. */
export function bandOf(kind: string, temp: number): number {
  const { min = 0, max = 0 } = kind === 'pho' || kind === 'cream' ? cargoDef(kind) : {};
  if (kind === 'pho') return temp < min ? 2 : temp < min + CLOSE ? 6 : 0;
  return kind !== 'cream' ? 0 : temp > max ? 1 : temp > max - 4 ? 6 : 0;
}
/** How much frost lies on a box of ice cream, and how far down what melted has run, each 0..1. */
export function creamOf(temp: number): { ice: number; run: number } {
  const { max = 0 } = cargoDef('cream');
  return { ice: Math.min(1, Math.max(0, (max - temp) / 11)), run: temp > max ? 0.3 + 0.7 * Math.min(1, (temp - max) / 14) : 0 };
}
/** The lower edge of the lid of that box, from its middle, m. */
const LID = v3(0, 0.118, 0);
export function frostOf(b: Batches, { temp, track: { p, q } }: ItemView): void {
  const { ice, run } = creamOf(temp);
  const at = add(p, rotate(q, LID));
  if (ice > 0.04) b.lay('t_creamice', at, q, 1, ice, 1, 0, 1);
  if (run > 0) b.lay('t_creamrun', at, q, 1, run, 1, 0, 1);
}
/** Cold air sinks from a box that is still frozen, water drips from one that is not much longer, and ice cream from one that is too warm. */
export function drips(fx: Fx, { temp, track: { p } }: ItemView): void {
  const { max = 0 } = cargoDef('cream');
  const [x, z] = [(Math.random() - 0.5) * 0.36, Math.random() < 0.5 ? -0.2 : 0.2];
  const [dx, dz] = Math.random() < 0.5 ? [x, z] : [z, x];
  if (temp < max - 4) fx.add({ p: v3(p.x + dx, p.y + 0.02, p.z + dz), v: v3(dx * 0.4, -0.2, dz * 0.4), size: 0.045, grow: 0.12, paint: 9, life: 0.9, drag: 0.6 });
  else if (temp <= max) fx.add({ p: v3(p.x + dx, p.y + 0.06, p.z + dz), v: v3(), size: 0.012, paint: 2, life: 0.5, g: 5 });
  else fx.add({ p: v3(p.x + dx, p.y - 0.08, p.z + dz), v: v3(), size: 0.022, paint: Math.random() < 0.6 ? 8 : 9, life: 0.45, g: 5 });
}

/** Steam from the slots of a pot: thick right off the fire, then thinner, and none once nobody would eat it any more. */
export function simmer(fx: Fx, { temp, track: { p } }: ItemView, held: boolean): void {
  const hot = Math.min(1, (temp - 55) / 38);
  if (hot <= 0) return;
  // In somebody's arms it stands in the middle of their view.
  for (let k = held || hot < 0.5 ? 1 : 2; k--; ) {
    const a = Math.random() * Math.PI * 2;
    const [x, z] = [Math.cos(a), Math.sin(a)];
    fx.add({ p: v3(p.x + x * 0.12, p.y + 0.17, p.z + z * 0.12), v: v3(x * 0.12 + 0.05, 0.35 + 0.4 * hot * Math.random(), z * 0.12), size: 0.02 + 0.02 * hot, grow: 0.05 + 0.05 * hot, paint: 9, life: 0.7 + 0.5 * hot, drag: 0.6 });
  }
}
