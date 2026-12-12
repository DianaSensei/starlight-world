/**
 * The set pieces of the far regions (pure data): one highlight per region and two small corners
 * beside it, so each region has something to walk to and looks like nowhere else. The random
 * resources keep out of `clear` tiles around each centre (worldgen.ts); the pieces themselves join
 * DECOR and NATURE_DECOR (decorData.ts), so they are solid and drawn like the rest.
 */
import type { D } from './decorData';

type Nature = [name: string, x: number, z: number, ry: number, size: number, by: 'height' | 'width'];

export interface Scene {
  id: string;
  /** Tile at the middle. */
  x: number;
  y: number;
  /** Radius kept free of generated trees, rocks and new water. */
  clear: number;
  /** KayKit names, offsets from the middle of the centre tile. */
  kit?: D[];
  /** Models of the nature set, offsets likewise. */
  nature?: Nature[];
  /** Trees that can be felled like any other, at tile offsets. */
  trees?: [number, number][];
}

const R = Math.PI;
/** `n` points evenly round a circle of radius `r`, the first at angle `a0`. */
const ring = (n: number, r: number, a0 = 0): [number, number, number][] =>
  Array.from({ length: n }, (_, i) => {
    const a = a0 + (i * 2 * R) / n;
    return [Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r), a];
  });

export const SCENES: Scene[] = [
  // ── orchard: rows of fruit trees, the picking gear at the end of them ──
  {
    id: 'orchard-rows', x: 39, y: 84, clear: 11,
    trees: [-8, -4, 0].flatMap((dx) => [-6, -2, 2, 6].map((dy): [number, number] => [dx, dy])),
    kit: [['dungeon', 'crates_stacked', 5, -3, 0.3, 0.9], ['dungeon', 'box_large', 5, -1, 0.7, 0.8], ['dungeon', 'barrel_large', 6, -2, 0, 0.8], ['dungeon', 'stool', 5, 1, 0.4, 0.8], ['halloween', 'pumpkin_orange', 4, 1, 0.5, 0.9]],
    nature: [['scarecrow', 5, 3, -0.6, 1.6, 'height'], ['wooden_lantern_01', 4, -4, 0, 0.7, 'height']],
  },
  { id: 'orchard-cart', x: 22, y: 108, clear: 4, kit: [['resources', 'Wood_Planks_Stack_Medium', 0, 0, 0.3, 0.9], ['dungeon', 'barrel_small_stack', 1.4, 0.4, 0.6, 0.8]], nature: [['bench', -1.6, 0.8, 0.4, 1.2, 'width']] },
  { id: 'orchard-shrine', x: 6, y: 114, clear: 4, kit: [['halloween', 'lantern_standing', 0, 0, 0, 1]], nature: [['flower_gazania', -1, 0.6, 0, 0.7, 'width'], ['flower_ursinia', 1, 0.5, 1, 0.7, 'width'], ['rock_b', 0.2, -1.2, 0.8, 0.9, 'width']] },
  // ── lakes: a fishing camp on the south shore of the big lake ──
  {
    id: 'lake-camp', x: 58, y: 90, clear: 6,
    kit: [['dungeon', 'barrel_large', -3, -1, 0, 0.8], ['dungeon', 'keg_decorated', -3, 0.2, 0.5, 0.7], ['dungeon', 'box_large', 3, -1, 0.3, 0.8], ['dungeon', 'stool', 1.4, -0.4, 0.2, 0.8], ['dungeon', 'stool', -1.3, 0.8, 1, 0.8], ['resources', 'Wood_Planks_Stack_Small', 3, 1, 0.9, 0.9], ['halloween', 'lantern_standing', -2, -3, 0, 1]],
    nature: [['stone_fire_pit', 0, 0, 0, 0.9, 'width'], ['bench', 0.2, 2.2, R, 1.3, 'width']],
  },
  { id: 'lake-nets', x: 68, y: 111, clear: 4, kit: [['dungeon', 'crates_stacked', 0, 0, 0.2, 0.8], ['dungeon', 'barrel_small_stack', 1.5, -0.3, 1.2, 0.8]], nature: [['wooden_lantern_01', -1.2, 0.4, 0, 0.7, 'height']] },
  { id: 'lake-rest', x: 88, y: 86, clear: 4, nature: [['bench', 0, 0, -0.3, 1.3, 'width'], ['shrub_02_a', -1.8, -0.4, 0, 1, 'height'], ['shrub_02_c', 1.8, -0.2, 2, 0.9, 'height']] },
  // ── far meadow: a ring of old stones full of flowers ──
  {
    id: 'stone-circle', x: 36, y: 134, clear: 7,
    nature: [
      ...ring(8, 4).map(([dx, dz, a], i): Nature => [`rock_${'abcd'[i % 4]}`, dx, dz, a, 1.1, 'width']),
      ...ring(9, 2, 0.3).map(([dx, dz, a], i): Nature => [['flower_gazania', 'flower_ursinia', 'flower_heliophila'][i % 3], dx, dz, a, 0.8, 'width']),
      ['wooden_lantern_01', 0, 0, 0, 1, 'height'],
    ],
  },
  { id: 'meadow-picnic', x: 6, y: 158, clear: 4, kit: [['dungeon', 'table_medium_tablecloth_decorated_B', 0, 0, 0.2, 0.8], ['dungeon', 'stool', -1.2, 0.3, 0.5, 0.8], ['dungeon', 'stool', 1.2, -0.2, 1.4, 0.8]], nature: [['flower_dandelion', 0.8, 1.4, 0, 0.7, 'width']] },
  { id: 'meadow-cairn', x: 37, y: 165, clear: 3, nature: [['rock_c', 0, 0, 0.4, 1.2, 'width'], ['flower_celandine', 1, 0.6, 0, 0.6, 'width'], ['shrub_02_b', -1.2, -0.3, 1, 0.9, 'height']] },
  // ── farmland: a field somebody left, the scarecrows still on watch ──
  {
    id: 'old-field', x: 78, y: 134, clear: 8,
    kit: [['halloween', 'fence_broken', -4, -4, 0, 1], ['halloween', 'fence_broken', 0, -4, 0.1, 1], ['halloween', 'fence_broken', 4, -4, -0.1, 1], ['resources', 'Wood_Log_Stack', 6, 1, 1.5, 0.9]],
    nature: [
      ...[-3, -1, 1, 3].map((dx): Nature => ['crop_corn', dx, -2, dx, 1.3, 'height']),
      ...[-3, -1, 1, 3].map((dx): Nature => ['crop_cabbage', dx, 0, dx, 0.6, 'width']),
      ...[-3, -1, 1, 3].map((dx): Nature => ['crop_pumpkin', dx, 2, dx, 0.7, 'width']),
      ['scarecrow', -5, 0, 0.7, 1.6, 'height'], ['scarecrow', 5, -2, -0.8, 1.6, 'height'],
      ['hay_bale', 5, 3, 0.4, 0.9, 'width'], ['hay_bale', 6, 3, 1.3, 0.9, 'width'],
    ],
  },
  { id: 'field-bales', x: 52, y: 141, clear: 3, nature: [['hay_bale', 0, 0, 0.2, 0.9, 'width'], ['hay_bale', 1.1, 0.2, 1.4, 0.9, 'width'], ['hay_bale', 0.5, 1.2, 0.8, 0.9, 'width']] },
  { id: 'field-sunflowers', x: 90, y: 124, clear: 3, nature: [['crop_sunflower', -1, 0, 0, 1.3, 'height'], ['crop_sunflower', 0, 0.4, 2, 1.5, 'height'], ['crop_sunflower', 1, -0.2, 4, 1.2, 'height'], ['scarecrow', 0, -1.6, 0, 1.6, 'height']] },
  // ── grove: the oldest tree, in a ring of mushrooms and lamps ──
  {
    id: 'elder-tree', x: 7, y: 206, clear: 6,
    kit: [['halloween', 'lantern_standing', -3, 2, 0, 1], ['halloween', 'lantern_standing', 3, 2, 0, 1]],
    nature: [['tree_real_oak', 0, 0, 0.6, 6, 'height'], ...ring(10, 3, 0.2).map(([dx, dz, a]): Nature => ['mushrooms', dx, dz, a, 0.5, 'height'])],
  },
  { id: 'grove-altar', x: 33, y: 178, clear: 3, kit: [['dungeon', 'candle_lit', -0.5, 0.3, 0, 1], ['dungeon', 'candle_lit', 0.5, 0.3, 0, 1], ['halloween', 'skull', 0, 0.8, 1, 1]], nature: [['rock_d', 0, -0.3, 0, 1.2, 'width'], ['mushrooms', 1.2, 0.2, 0, 0.45, 'height']] },
  { id: 'grove-logs', x: 24, y: 211, clear: 3, kit: [['resources', 'Wood_Log_Stack', 0, 0, 0.3, 1], ['dungeon', 'stool', 1.4, 0.4, 0.5, 0.8]], nature: [['mushrooms', -1.3, 0.5, 2, 0.4, 'height']] },
  // ── valley: the burial ground of whoever built the ruin ──
  {
    id: 'valley-graves', x: 55, y: 182, clear: 7,
    kit: [
      ...[-3, 0, 3].flatMap((dx, i): D[] => [['halloween', ['gravestone', 'grave_A', 'gravemarker_A'][i], dx, -2, 0.1 * dx, 1], ['halloween', ['grave_A', 'gravemarker_A', 'gravestone'][i], dx, 1, -0.1 * dx, 1]]),
      ['halloween', 'fence_broken', -5, -1, R / 2, 1], ['halloween', 'fence_broken', 5, 0, R / 2, 1], ['halloween', 'lantern_standing', 0, 4, 0, 1], ['halloween', 'coffin', 4, 3, 0.7, 1],
    ],
    nature: [['tree_real_dead', -4, -4, 1, 3.6, 'height']],
  },
  { id: 'valley-marker', x: 50, y: 207, clear: 3, kit: [['halloween', 'gravemarker_A', 0, 0, 0.3, 1.1], ['dungeon', 'candle_lit', 0.6, 0.5, 0, 1]], nature: [['flower_heliophila', -0.8, 0.6, 0, 0.7, 'width']] },
  { id: 'valley-rest', x: 66, y: 176, clear: 3, nature: [['bench', 0, 0, 0.5, 1.3, 'width'], ['shrub_02_d', 1.7, -0.3, 0, 1, 'height']], kit: [['halloween', 'lantern_standing', -1.6, -0.4, 0, 1]] },
  // ── marsh: something was called up here ──
  {
    id: 'marsh-circle', x: 83, y: 186, clear: 7,
    kit: [...ring(6, 2, 0.5).map(([dx, dz, a]): D => ['halloween', 'pumpkin_orange_jackolantern', dx, dz, a, 0.9]), ['halloween', 'ribcage', 0, 0, 0.8, 1], ['halloween', 'skull', 1, 1, 2, 1], ['halloween', 'bone_A', -1, 0.5, 0.3, 1]],
    nature: ring(6, 5).map(([dx, dz, a]): Nature => ['tree_real_dead', dx, dz, a, 3, 'height']),
  },
  { id: 'marsh-wreck', x: 76, y: 210, clear: 3, kit: [['halloween', 'fence_broken', 0, 0, 0.4, 1], ['dungeon', 'barrel_large', 1.4, 0.3, 0, 0.8], ['halloween', 'skull', -1, 0.6, 1, 1]] },
  { id: 'marsh-toadstools', x: 91, y: 177, clear: 3, nature: [['mushrooms', 0, 0, 0, 0.8, 'height'], ['mushrooms', 1.1, 0.5, 2, 0.5, 'height'], ['mushrooms', -0.9, 0.7, 4, 0.4, 'height']] },
  // ── desert: a caravan that did not make it ──
  {
    id: 'lost-caravan', x: 86, y: 165, clear: 6,
    kit: [['resources', 'Textiles_Stack_Small', 0, 0, 0.4, 1], ['dungeon', 'crates_stacked', -2, -1, 0.2, 0.8], ['dungeon', 'barrel_large', 2, -1, 0, 0.8], ['dungeon', 'keg_decorated', 2, 1, 1, 0.7], ['halloween', 'ribcage', -2, 2, 2.2, 1.3], ['halloween', 'skull', -1, 2.4, 0.6, 1.2], ['halloween', 'bone_A', -3, 1.4, 1, 1.2], ['halloween', 'fence_broken', 0, -3, 0.2, 1]],
    nature: [['rock_a', 4, -2, 1, 1.3, 'width']],
  },
  { id: 'desert-bones', x: 52, y: 160, clear: 3, kit: [['halloween', 'ribcage', 0, 0, 1, 1.2], ['halloween', 'bone_A', 1, 0.6, 2, 1.1], ['halloween', 'skull', -1, 0.4, 0, 1.1]] },
  { id: 'desert-jars', x: 93, y: 150, clear: 3, kit: [['dungeon', 'barrel_small_stack', 0, 0, 0.3, 0.9], ['resources', 'Textiles_Stack_Small', -1.2, 0.5, 1, 0.9]], nature: [['rock_b', 0.4, -1.3, 2, 1, 'width']] },
];

/** The scenes' KayKit pieces in map coordinates. */
export const SCENE_DECOR: D[] = SCENES.flatMap((s) => (s.kit ?? []).map(([pack, name, dx, dz, ry, scale]): D => [pack, name, s.x + 0.5 + dx, s.y + 0.5 + dz, ry, scale]));

/** The scenes' nature models in map coordinates. */
export const SCENE_NATURE: Nature[] = SCENES.flatMap((s) => (s.nature ?? []).map(([name, dx, dz, ry, size, by]): Nature => [name, s.x + 0.5 + dx, s.y + 0.5 + dz, ry, size, by]));
