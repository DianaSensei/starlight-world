import type { Quat, Vec } from '@starlight/sim';
import { hex } from '../gfx/kit';
import type { Batches } from './batches';

/** One thing somebody wears besides a hat: a model of tools/art/wear.py and the colour its cloth, hide or hair has. */
export interface Garment {
  model: string;
  dye?: readonly [number, number, number];
}
export type Outfit = readonly Garment[];
const of = (model: string, dye?: string): Garment => ({ model: `d_wear_${model}`, dye: dye ? hex(dye) : undefined });

/** What the people with names wear. Their trade shows from across the square. */
export const CLOTHES: Readonly<Record<string, Outfit>> = {
  'Bác Mộc': [of('leather', '#a8683a'), of('tools'), of('tache', '#4a3426')],
  'Cô Sen': [of('apron', '#fbf6ec'), of('towel', '#ff5a5f'), of('scarf', '#ff5a5f')],
  'Chú Tám': [of('vest', '#34508c'), of('lamp')],
  'Ông Năm': [of('overall', '#f2b632'), of('whiskers', '#eceae6')],
  'Chị Than': [of('leather', '#5b4136'), of('tongs'), of('goggles')],
  'Sư thầy Mây': [of('robe', '#d97a1f'), of('beads')],
  'Bà Tuyết': [of('shawl', '#c8434a'), of('specs')],
  'Bé Na': [of('satchel', '#fdf3e0')],
  'Anh Lực': [of('rope'), of('scarf', '#ffc233')],
  'Dì Út': [of('shirt', '#7a4a86'), of('scarf', '#4a4458')],
  'Cụ Đồ': [of('tunic', '#27406e'), of('beard', '#f4f2ee'), of('brush')],
  'Chị Mận': [of('apron', '#f3e8d2'), of('dye')],
  'Thằng Tí': [of('overall', '#3f66b0')],
  'Cô Ba': [of('apron', '#2f62a8'), of('towel', '#3da5ff')],
};
/** What people without a name wear, in turns. */
export const PASSERS: readonly Outfit[] = [
  [of('shirt', '#8a5a3c')],
  [of('scarf', '#4a4458')],
  [of('apron', '#3c7a63')],
  [of('overall', '#4a6f9c')],
  [of('satchel', '#ffd27a')],
  [of('vest', '#8c3f3a')],
  [of('shirt', '#2f6f78'), of('scarf', '#ff5a5f')],
  [of('leather', '#8c5a34')],
  [of('scarf', '#3da5ff'), of('specs')],
  [of('overall', '#a8553c')],
  [of('vest', '#4f6b3a'), of('tache', '#3a2a22')],
];
export const passer = (no: number): Outfit => PASSERS[Math.abs(no) % PASSERS.length];
/** Goes over everything else in the rain: a cloak of palm leaves. */
export const CLOAK: Outfit = [of('cloak')];
/** Around the neck in winter, for whoever has nothing warm there. */
const WARM = ['#d8413c', '#2f7f8c', '#e0a13a', '#6b4a8c'].map((c) => of('scarf', c));
const NECK = /_(scarf|shawl|beard|whiskers|robe)$/;

/** The outfit for this weather. */
export function outfit(own: Outfit, no: number, wet: boolean, cold: boolean): Outfit {
  if (wet) return CLOAK;
  return cold && !own.some((g) => NECK.test(g.model)) ? [...own, WARM[Math.abs(no) % WARM.length]] : own;
}

/** Draws clothes on the body of a bean. They come in the second file of models, a moment after the first picture. */
export function drawClothes(b: Batches, wears: Outfit, c: Vec, q: Quat, sx: number, sy: number): void {
  for (const g of wears) {
    if (!b.has(g.model)) continue;
    b.over.tint = g.dye;
    b.lay(g.model, c, q, sx, sy, sx);
  }
  b.over.tint = undefined;
}
