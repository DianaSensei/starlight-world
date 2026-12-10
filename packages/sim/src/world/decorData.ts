/**
 * Where the set dressing stands (pure data, so the layout rules in layoutRules.test.ts can check it).
 * Rule: nothing here sits on the road centre line or deeper than the road's edge tile (docs/WORLD_LAYOUT_RULES.md).
 * x, z are in tile units (a tile covers [x, x+1)).
 */
export type D = [pack: string, name: string, x: number, z: number, ry?: number, scale?: number];

const R = Math.PI;
export const DECOR: D[] = [
  // ── workshops: what they work with ──
  ['resources', 'Iron_Bars_Stack_Small', 8.3, 4.6, 0.4, 0.9],
  ['resources', 'Stone_Bricks_Stack_Small', 8.5, 6.2, 1.1, 0.9],
  ['resources', 'Copper_Bars_Stack_Small', 6.3, 6.4, 0.2, 0.9],
  // the carpenter's yard south of the home plot: stock stacked against the road edge and the house wall, the middle left open
  ['resources', 'Wood_Planks_Stack_Medium', 10.5, 19.7, 0.2, 0.9],
  ['resources', 'Wood_Log_Stack', 10.6, 21.1, 1.4, 0.9],
  ['resources', 'Wood_Planks_Stack_Small', 5.9, 20.9, 0.5, 0.9],
  ['resources', 'Textiles_Stack_Small', 21.4, 15.3, 0.3, 0.9],
  ['dungeon', 'coin_stack_medium', 22.6, 14.5, 0.4, 0.9],
  ['dungeon', 'keg_decorated', 24.4, 15.7, 0.9, 0.8],
  ['dungeon', 'barrel_small_stack', 9.3, 7.5, 0.5, 0.9],
  ['dungeon', 'sword_shield', 24.4, 10.5, -0.6, 0.8],
  // ── the village: pumpkins by the doors, banners, signposts, a rail on the bridge ──
  ['halloween', 'pumpkin_orange', 2.3, 5.4, 0.5, 0.9],
  ['halloween', 'pumpkin_orange', 2.9, 5.7, 2.1, 0.6],
  ['halloween', 'pumpkin_orange', 20.4, 6.6, 1, 0.9],
  ['halloween', 'pumpkin_orange', 15.6, 7.1, 3, 0.6],
  ['halloween', 'pumpkin_orange', 5.6, 20.3, 0.2, 0.9], // by the house wall, off the home plot (x 6–9, y 14–17) and off the footpath (y 18)
  ['halloween', 'pumpkin_orange', 6.1, 20.8, 2.4, 0.6],
  ['platformer', 'flag_A_red', 10.5, 8.3, 0.4, 0.8],
  ['platformer', 'flag_C_blue', 14.5, 8.3, -0.4, 0.8],
  ['platformer', 'flag_B_green', 9.8, 14.4, 0.2, 0.7],
  ['platformer', 'signage_arrow_stand_yellow', 28.7, 11.0, 0.6, 0.7],
  ['platformer', 'signage_arrow_stand_yellow', 14.4, 10.6, -2.4, 0.7],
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
];

/** From the owner's asset set (nature.ts): [model, x, z, turn, size in tiles, by]. Drawn only if the models loaded. */
export const NATURE_DECOR: [string, number, number, number, number, 'height' | 'width'][] = [
  ['hay_bale', 8.4, 26.5, 0.3, 0.9, 'width'],
  ['hay_bale', 8.5, 27.7, 1.2, 0.9, 'width'],
  ['hay_bale', 16.6, 24.9, 0.6, 0.9, 'width'],
  ['market_stall', 22.5, 14.1, Math.PI, 2.6, 'width'],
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
};

/** The tiles a decor piece makes solid: every tile its circle touches (the tile under its centre always). */
export function decorTiles(): { name: string; x: number; y: number }[] {
  const out: { name: string; x: number; y: number }[] = [];
  const add = (name: string, cx: number, cz: number): void => {
    const r = DECOR_FOOTPRINT[name] ?? 0;
    if (r <= 0) return;
    out.push({ name, x: Math.floor(cx), y: Math.floor(cz) });
    for (let y = Math.floor(cz - r); y <= Math.floor(cz + r); y++)
      for (let x = Math.floor(cx - r); x <= Math.floor(cx + r); x++) {
        const nx = Math.min(Math.max(cx, x), x + 1);
        const nz = Math.min(Math.max(cz, y), y + 1);
        if (Math.hypot(nx - cx, nz - cz) < r) out.push({ name, x, y });
      }
  };
  for (const [, name, x, z] of DECOR) add(name, x, z);
  for (const [name, x, z] of NATURE_DECOR) add(name, x, z);
  return out;
}
