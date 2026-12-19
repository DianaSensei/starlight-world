/**
 * Where the set dressing stands (pure data, so the layout rules in layoutRules.test.ts can check it).
 * Rule: nothing here sits on the road centre line or deeper than the road's edge tile (docs/WORLD_LAYOUT_RULES.md).
 * x, z are in tile units (a tile covers [x, x+1)).
 */
import { SCENE_DECOR, SCENE_NATURE } from './scenes';

export type D = [pack: string, name: string, x: number, z: number, ry?: number, scale?: number];

const R = Math.PI;
export const DECOR: D[] = [
  // ── workshops: what they work with ──
  ['resources', 'Iron_Bars_Stack_Small', 9.4, 4.6, 0.4, 0.9],
  ['resources', 'Stone_Bricks_Stack_Small', 7.6, 7.4, 1.1, 0.9],
  ['resources', 'Copper_Bars_Stack_Small', 5.6, 6.4, 0.2, 0.9],
  // the carpenter's yard south of the home plot: stock stacked against the road edge and the house wall, the middle left open
  ['resources', 'Wood_Planks_Stack_Medium', 9.5, 21.5, 0.2, 0.9],
  ['resources', 'Wood_Log_Stack', 10.5, 21.5, 1.4, 0.9],
  ['resources', 'Wood_Planks_Stack_Small', 5.6, 20.9, 0.5, 0.9],
  ['resources', 'Textiles_Stack_Small', 21.4, 15.3, 0.3, 0.9],
  ['dungeon', 'coin_stack_medium', 22.6, 14.5, 0.4, 0.9],
  ['dungeon', 'keg_decorated', 24.4, 15.7, 0.9, 0.8],
  ['dungeon', 'barrel_small_stack', 9.3, 7.5, 0.5, 0.9],
  ['dungeon', 'sword_shield', 24.4, 10.5, -0.6, 0.8],
  // ── each resident's corner: what they work with, so nobody stands on bare grass (x, z are near their work spot, never on it) ──
  // Pell, the farmer: seed crates, a barrel and bales by his barn
  ['dungeon', 'crates_stacked', 21.5, 27.5, 0.3, 0.9],
  ['dungeon', 'barrel_large', 22.0, 25.6, 0, 0.8],
  ['dungeon', 'box_large', 18.4, 24.5, 0.6, 0.7],
  // Pip, the fisher: a stool, a crate of gear and a keg of bait by the water
  ['dungeon', 'stool', 21.4, 19.9, 0.4, 0.8],
  ['dungeon', 'box_large', 21.9, 18.5, 0.2, 0.7],
  ['dungeon', 'barrel_small_stack', 18.6, 20.4, 1.1, 0.8],
  // Marta, the baker: a laid table, a stool, a keg of flour and a shelf of candles
  ['dungeon', 'table_medium_tablecloth_decorated_B', 22.6, 5.2, 0.1, 0.8],
  ['dungeon', 'stool', 21.5, 5.0, 0.3, 0.8],
  ['dungeon', 'keg_decorated', 20.2, 4.1, 0.5, 0.7],
  ['dungeon', 'shelf_small_candles', 22.9, 2.1, 0, 0.8],
  // Kael, the bridge guard: a banner, a torch and a shield on its rack
  ['dungeon', 'banner_red', 26.9, 9.3, 0.1, 0.8],
  ['dungeon', 'torch_lit', 26.9, 11.6, 0, 0.8],
  ['dungeon', 'barrel_small_stack', 26.6, 7.4, 0.4, 0.8],
  // Thessa, the herbalist: a table of jars, a stool and mushrooms under the bushes
  ['dungeon', 'table_medium_tablecloth_decorated_B', 3.0, 8.7, 0.2, 0.7],
  ['dungeon', 'bottle_A_green', 3.0, 8.6, 0, 1],
  ['dungeon', 'stool', 4.0, 8.9, 0.8, 0.8],
  // Borra, the smith: water and coal by the forge, finished blades on a rack
  ['dungeon', 'barrel_large', 4.6, 8.3, 0, 0.8],
  ['resources', 'Fuel_A_Barrel', 5.6, 8.5, 0.5, 0.8],
  ['dungeon', 'sword_shield', 4.0, 7.6, 0.4, 0.8],
  // Ilva, the lamp keeper: oil for the beacon and a place to sit
  ['resources', 'Fuel_A_Barrel', 9.9, 7.3, 0.3, 0.8],
  ['dungeon', 'stool', 9.5, 8.4, 0.5, 0.8],
  ['halloween', 'lantern_standing', 10.3, 6.6, 0, 0.9],
  // Bram, the builder: bricks, planks and a crate at his site
  ['resources', 'Stone_Bricks_Stack_Small', 5.4, 24.6, 0.3, 0.9],
  ['dungeon', 'crates_stacked', 7.4, 26.2, 0.2, 0.8],
  // Sera, the hunter: quiver, a spare bow and a camp stool by the trail
  ['weapons', 'quiver', 24.2, 25.6, 0.4, 1],
  ['weapons', 'bow', 25, 26.1, 1.1, 1],
  ['dungeon', 'stool', 26.1, 23.8, 0.2, 0.8],
  // Rook, the thief: crates and a keg tucked off the road
  ['dungeon', 'box_large', 32.4, 9.4, 0.4, 0.7],
  ['dungeon', 'barrel_small_stack', 32.6, 10.9, 0.8, 0.8],
  // Valdor, the guide: a trail sign and a blue banner
  ['platformer', 'signage_arrows_right_yellow', 30.2, 11.4, 0.6, 0.7],
  ['dungeon', 'banner_blue', 28.4, 9.0, 0.2, 0.8],
  // Orrin, the marsh hermit: a stool, a table with a candle and herbs
  ['dungeon', 'stool', 55.6, 62.6, 0.3, 0.8],
  ['dungeon', 'candle_lit', 55.7, 64.3, 0, 1],
  ['dungeon', 'barrel_small_stack', 53.1, 64.4, 0.5, 0.8],
  // Tor, the miner: ore, stone and a cart barrel at the camp
  ['resources', 'Stone_Chunks_Large', 73.2, 21.2, 0.5, 0.8],
  ['resources', 'Iron_Nuggets', 71.6, 23.6, 0.2, 1],
  ['dungeon', 'barrel_large', 74.6, 21.6, 0, 0.8],
  // Zahir, the nomad: bales of cloth and a water keg
  ['resources', 'Textiles_Stack_Small', 72.4, 146.6, 0.3, 0.9],
  ['dungeon', 'keg_decorated', 74.4, 149.6, 0.5, 0.7],
  ['dungeon', 'stool', 71.4, 149.4, 0.7, 0.8],
  // ── the village: pumpkins by the doors, banners, signposts, a rail on the bridge ──
  ['halloween', 'pumpkin_orange', 2.3, 5.4, 0.5, 0.9],
  ['halloween', 'pumpkin_orange', 2.9, 5.7, 2.1, 0.6],
  ['halloween', 'pumpkin_orange', 20.4, 6.6, 1, 0.9],
  ['halloween', 'pumpkin_orange', 15.6, 7.1, 3, 0.6],
  ['halloween', 'pumpkin_orange', 5.6, 20.3, 0.2, 0.9], // by the house wall, off the home plot (x 6–9, y 14–17) and off the footpath (y 18)
  ['halloween', 'pumpkin_orange', 6.1, 21, 2.4, 0.6],
  ['platformer', 'flag_A_red', 10.5, 8.3, 0.4, 0.8],
  ['platformer', 'flag_C_blue', 14.5, 6.5, -0.4, 0.8],
  ['platformer', 'flag_B_green', 10.4, 17.5, 0.2, 0.7],
  ['platformer', 'signage_arrow_stand_yellow', 28.7, 11.0, 0.6, 0.7],
  ['platformer', 'signage_arrow_stand_yellow', 9.4, 10.4, -2.4, 0.7],
  ['platformer', 'sign', 20.6, 10.5, 0.3, 0.7],
  ['halloween', 'lantern_standing', 25.4, 10.4, 0, 1],
  ['halloween', 'lantern_standing', 28.4, 13.6, 0, 1],
  // ── the wilds: a camp with lanterns, the thorn gate, the graveyard by the lair ──
  ['halloween', 'lantern_standing', 34.3, 4.5, 0, 1],
  ['dungeon', 'torch_lit', 36.5, 5.1, 0, 0.9],
  ['dungeon', 'torch_lit', 44.2, 11.3, 0, 0.9],
  ['dungeon', 'torch_lit', 46.7, 12.6, 0, 0.9],
  ['halloween', 'lantern_standing', 38.3, 10.3, 0, 1],
  ['halloween', 'lantern_standing', 38.3, 13.7, 0, 1],
  ['halloween', 'gravestone', 43.8, 10.4, 0.3, 1.1],
  ['halloween', 'grave_A', 46.4, 10.6, -0.4, 1],
  ['halloween', 'gravemarker_A', 43.4, 13.5, 0.8, 1],
  ['halloween', 'skull', 44.6, 13.4, 1.3, 1],
  ['halloween', 'bone_A', 46.1, 13.8, 0.2, 1],
  ['halloween', 'ribcage', 47.3, 12.2, 1.9, 1],
  ['halloween', 'coffin', 45.2, 9.3, 0.5, 1],
  ['halloween', 'fence_broken', 42.8, 11.6, R / 2, 1],
  ['halloween', 'pumpkin_orange_jackolantern', 43.6, 11.6, 0.9, 0.7],
  // ── the set pieces of the far regions (scenes.ts) ──
  ...SCENE_DECOR,
];

/** From the owner's asset set (nature.ts): [model, x, z, turn, size in tiles, by]. Drawn only if the models loaded. */
export const NATURE_DECOR: [string, number, number, number, number, 'height' | 'width'][] = [
  ['hay_bale', 8.4, 26.5, 0.3, 0.9, 'width'],
  ['hay_bale', 8.5, 27.7, 1.2, 0.9, 'width'],
  ['hay_bale', 17.5, 24.5, 0.6, 0.9, 'width'],
  ['market_stall', 22.5, 14.1, Math.PI, 2.6, 'width'],
  ...SCENE_NATURE,
];


/**
 * Solid radius in tiles of each decor model: 0 means walkable on purpose (flat or tiny: pumpkins, bones, skulls, the coins on
 * the counter). Everything else blocks the tiles its circle touches in the shared walkability map (`buildVillage`), so the client
 * and the server's `move` check agree and nobody can stand inside a bale, a log pile or a barrel. Every model in DECOR and
 * NATURE_DECOR must be listed here (decorData.test.ts).
 */
export const DECOR_FOOTPRINT: Record<string, number> = {
  Iron_Bars_Stack_Small: 0.4,
  Stone_Bricks_Stack_Small: 0.4,
  Copper_Bars_Stack_Small: 0.4,
  Wood_Planks_Stack_Medium: 0.5,
  Wood_Log_Stack: 0.5,
  Wood_Planks_Stack_Small: 0.4,
  Textiles_Stack_Small: 0.4,
  coin_stack_medium: 0, // on the stall counter, which is blocked already
  crates_stacked: 0.5,
  barrel_large: 0.4,
  box_large: 0.4,
  stool: 0.2,
  table_medium_tablecloth_decorated_B: 0.5,
  shelf_small_candles: 0.4,
  banner_red: 0.15,
  banner_blue: 0.15,
  bottle_A_green: 0,
  candle_lit: 0,
  Fuel_A_Barrel: 0.35,
  Stone_Chunks_Large: 0.5,
  Iron_Nuggets: 0,
  signage_arrows_right_yellow: 0.15,
  quiver: 0,
  bow: 0,
  keg_decorated: 0.5,
  barrel_small_stack: 0.5,
  sword_shield: 0.3,
  pumpkin_orange: 0,
  pumpkin_orange_jackolantern: 0,
  flag_A_red: 0.15,
  flag_B_green: 0.15,
  flag_C_blue: 0.15,
  signage_arrow_stand_yellow: 0.15,
  sign: 0.15,
  lantern_standing: 0.15,
  torch_lit: 0.15,
  gravestone: 0.3,
  grave_A: 0.4,
  gravemarker_A: 0.2,
  skull: 0,
  bone_A: 0,
  ribcage: 0.3,
  coffin: 0.5,
  fence_broken: 0.5,
  hay_bale: 0.5,
  market_stall: 0, // its counter tiles are blocked by MARKET_COUNTER in world.ts
  scarecrow: 0.3,
  bench: 0.5,
  stone_fire_pit: 0.4,
  wooden_lantern_01: 0.15,
  rock_a: 0.45,
  rock_b: 0.45,
  rock_c: 0.45,
  rock_d: 0.45,
  shrub_02_a: 0.3,
  shrub_02_b: 0.3,
  shrub_02_c: 0.3,
  shrub_02_d: 0.3,
  tree_real_oak: 0.8,
  tree_real_dead: 0.4,
  mushrooms: 0,
  crop_corn: 0,
  crop_cabbage: 0,
  crop_pumpkin: 0,
  crop_sunflower: 0,
  flower_gazania: 0,
  flower_ursinia: 0,
  flower_heliophila: 0,
  flower_celandine: 0,
  flower_dandelion: 0,
};

/** How far (tiles) a decor piece must reach into a tile it does not stand on to close it. */
const SOLID_DEPTH = 0.3;

/** The tiles a decor piece makes solid: every tile its circle touches (the tile under its centre always). */
export function decorTiles(): { name: string; x: number; y: number; cx: number; cz: number; r: number }[] {
  const out: { name: string; x: number; y: number; cx: number; cz: number; r: number }[] = [];
  const add = (name: string, cx: number, cz: number): void => {
    const r = DECOR_FOOTPRINT[name] ?? 0;
    if (r <= 0) return;
    out.push({ name, x: Math.floor(cx), y: Math.floor(cz), cx, cz, r });
    for (let y = Math.floor(cz - r); y <= Math.floor(cz + r); y++)
      for (let x = Math.floor(cx - r); x <= Math.floor(cx + r); x++) {
        const nx = Math.min(Math.max(cx, x), x + 1);
        const nz = Math.min(Math.max(cz, y), y + 1);
        // A sliver of a barrel in the next tile does not close it: it must reach SOLID_DEPTH in, or the tile looks empty and cannot be crossed.
        if (Math.hypot(nx - cx, nz - cz) < r - SOLID_DEPTH) out.push({ name, x, y, cx, cz, r });
      }
  };
  for (const [, name, x, z] of DECOR) add(name, x, z);
  for (const [name, x, z] of NATURE_DECOR) add(name, x, z);
  return out;
}
