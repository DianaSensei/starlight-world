import { cargoDef, type MatId } from '@starlight/sim';

/** How each thing for sale looks on a counter: a small model and its colour. */
export const GOODS: Partial<Record<MatId, [model: string, paint: number]>> = {
  water: ['g_cup', 2], icetea: ['g_cup', 6], pop: ['g_cup', 8], hottea: ['g_cup', 4], oil: ['g_cup', 3],
  noodles: ['g_bowl', 1], stew: ['g_bowl', 4], riceball: ['g_ball', 9],
  candy: ['g_bar', 3], soap: ['g_bar', 7], heatpack: ['g_bar', 1], coldpack: ['g_bar', 2], ice: ['g_bar', 9],
  fish: ['g_fish', 0], squid: ['g_squid', 0], grilled: ['g_grill', 0], sauce: ['g_sauce', 0], sour: ['g_bowl', 3],
  salt: ['g_sack', 9], spark: ['g_sack', 5], charcoal: ['g_sack', 10],
};
export const lookOf = (m: MatId): [model: string, paint: number] => GOODS[m] ?? ['g_sack', 0];
/** Colour of the band round a pot of phở, which shows from afar how hot it still is: red, orange close to where people send it back, blue below that. */
export function heatOf(temp: number): number {
  const { min = 0 } = cargoDef('pho');
  return temp < min ? 2 : temp < min + 8 ? 6 : 0;
}
