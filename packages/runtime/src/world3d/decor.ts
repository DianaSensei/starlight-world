/**
 * Set dressing from the KayKit packs, mixed by place so the map tells where you are: workshop stock by the forge and
 * the carpenter, pumpkins and banners around the village, signposts and lanterns at the crossroads and the bridge, and a
 * graveyard with a jack-o'-lantern in the wilds. The solid pieces block their tiles (decorData.ts DECOR_FOOTPRINT).
 */
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { FadeHandle } from '@starlight/render-babylon/world/index';
import { groundHeight } from '@starlight/sim/world/iso';
import { DECOR, NATURE_DECOR } from '@starlight/sim/world/decorData';
import { kayKey, natureKey, type Kit } from './kit';

/** A tall piece of set dressing that fades while it hides the hero (like the trees do); it never changes size. */
export interface Duck {
  /** Its own fade handle: only this copy fades. */
  fades: FadeHandle[];
  x: number;
  z: number;
  /** Half its width in tiles: a wide roof covers someone standing off its centre. */
  r: number;
  /** How far (tiles) behind its own spot it still covers: a roof two tiles up hides ground about 3.5 tiles behind it from the camera. */
  back: number;
  /** 1 = solid, lower = faded (eased by the scene). */
  alpha: number;
}

/** KayKit pieces that have a model built in Blender instead; each stands as tall as the piece it replaces. */
const OWN: Record<string, string> = {
  'dungeon:stool': 'decor_stool',
  'dungeon:barrel_large': 'prop_barrel',
  'dungeon:barrel_small_stack': 'decor_barrel_small_stack',
  'dungeon:box_large': 'decor_crate',
  'dungeon:crates_stacked': 'decor_crates_stacked',
  'dungeon:keg_decorated': 'decor_keg',
  'dungeon:torch_lit': 'decor_torch',
  'dungeon:table_medium_tablecloth_decorated_B': 'decor_table',
  'halloween:lantern_standing': 'decor_lantern_standing',
  'halloween:pumpkin_orange': 'decor_pumpkin',
  'resources:Wood_Log_Stack': 'decor_log_stack',
  'resources:Wood_Planks_Stack_Small': 'decor_planks_stack',
  'resources:Wood_Planks_Stack_Medium': 'decor_planks_stack',
};

/** KayKit pieces that have a model built in Blender in the `own` pack (one file, one model per node), by the pack and name of the piece they replace. */
const OWN_NODE: Record<string, string> = {
  'platformer:flag_A_red': 'own_flag_red',
  'platformer:flag_B_green': 'own_flag_green',
  'platformer:flag_C_blue': 'own_flag_blue',
  'platformer:sign': 'own_sign',
  'platformer:signage_arrow_stand_yellow': 'own_sign_arrow',
  'platformer:signage_arrows_right_yellow': 'own_sign_arrows',
  'halloween:coffin': 'own_coffin',
  'halloween:grave_A': 'own_grave',
  'halloween:gravemarker_A': 'own_gravemarker',
  'halloween:gravestone': 'own_gravestone',
  'halloween:bone_A': 'own_bone',
  'halloween:ribcage': 'own_ribcage',
  'halloween:skull': 'own_skull',
  'halloween:fence_broken': 'own_fence_broken',
  'halloween:pumpkin_orange_jackolantern': 'own_jackolantern',
  'resources:Iron_Bars_Stack_Small': 'own_iron_bars',
  'resources:Copper_Bars_Stack_Small': 'own_copper_bars',
  'resources:Stone_Bricks_Stack_Small': 'own_stone_bricks',
  'resources:Stone_Chunks_Large': 'own_stone_chunks',
  'resources:Textiles_Stack_Small': 'own_textiles',
  'resources:Iron_Nuggets': 'own_nuggets',
  'resources:Fuel_A_Barrel': 'own_fuel_barrel',
  'dungeon:banner_blue': 'own_banner_blue',
  'dungeon:banner_red': 'own_banner_red',
  'dungeon:bottle_A_green': 'own_bottle',
  'dungeon:candle_lit': 'own_candle',
  'dungeon:coin_stack_medium': 'own_coins',
  'dungeon:shelf_small_candles': 'own_shelf',
  'dungeon:sword_shield': 'own_sword_shield',
  'weapons:bow': 'own_bow',
  'weapons:quiver': 'own_quiver',
};

/**
 * How big each piece built in Blender stands, in tiles: its height, or its length for low and long pieces (`width`).
 * The people are 1.4 to 1.8 tiles tall (the hero 1.55, about 1.7 m, so a metre is about 0.9 tile): a barrel 0.85, a stool 0.42,
 * a table 0.7, a flag 3. The KayKit pieces were made for figures 2.3 tall and were placed at their own size, which is why
 * the first replacements came out up to twice as big as they should be. `decorData`'s scale (0.7 to 1.1) still varies them.
 */
const OWN_SIZE: Record<string, [number, 'height' | 'width']> = {
  prop_barrel: [0.85, 'height'],
  decor_barrel_small_stack: [0.85, 'height'],
  decor_keg: [0.55, 'width'],
  decor_crate: [0.62, 'height'],
  decor_crates_stacked: [1.15, 'height'],
  decor_stool: [0.42, 'height'],
  decor_table: [0.7, 'height'],
  decor_torch: [1.4, 'height'],
  decor_lantern_standing: [1.6, 'height'],
  decor_pumpkin: [0.3, 'height'],
  decor_planks_stack: [0.95, 'width'],
  decor_log_stack: [0.9, 'width'],
  own_flag_red: [3.0, 'height'],
  own_flag_green: [3.0, 'height'],
  own_flag_blue: [3.0, 'height'],
  own_sign: [1.2, 'height'],
  own_sign_arrow: [1.4, 'height'],
  own_sign_arrows: [1.6, 'height'],
  own_gravestone: [0.8, 'height'],
  own_grave: [0.75, 'height'],
  own_gravemarker: [0.85, 'height'],
  own_coffin: [1.7, 'width'],
  own_skull: [0.25, 'width'],
  own_bone: [0.55, 'width'],
  own_ribcage: [1.1, 'width'],
  own_fence_broken: [1.5, 'width'],
  own_jackolantern: [0.32, 'height'],
  own_iron_bars: [0.75, 'width'],
  own_copper_bars: [0.75, 'width'],
  own_stone_bricks: [0.7, 'width'],
  own_stone_chunks: [0.85, 'width'],
  own_textiles: [0.6, 'width'],
  own_nuggets: [0.3, 'width'],
  own_fuel_barrel: [0.6, 'height'],
  own_banner_red: [2.2, 'height'],
  own_banner_blue: [2.2, 'height'],
  own_bottle: [0.28, 'height'],
  own_candle: [0.22, 'height'],
  own_coins: [0.3, 'width'],
  own_shelf: [1.15, 'height'],
  own_sword_shield: [0.9, 'height'],
  own_bow: [0.9, 'height'],
  own_quiver: [0.6, 'height'],
};

/**
 * decorData counts tile k as [k, k + 1); the world centres tile k on k. A piece is drawn half a tile back, so it stands in
 * the very tiles the walkability map blocks for it and nobody can walk into it. The stall and what lies on its counter are
 * placed against the counter itself, in world units.
 */
const IN_WORLD_UNITS = new Set(['market_stall', 'coin_stack_medium']);
const shift = (name: string): number => (IN_WORLD_UNITS.has(name) ? 0 : -0.5);

/** Taller than this many tiles, a piece can hide the hero. */
const TALL = 1.2;

export function buildDecor(kit: Kit): { root: TransformNode; ducks: Duck[] } {
  const root = new TransformNode('decor', kit.scene);
  const ducks: Duck[] = [];
  const track = (fades: FadeHandle[], size: { x: number; y: number; z: number }, x: number, z: number, s: number): void => {
    if (!fades.length) return;
    if (size.y * s > TALL) ducks.push({ fades, x, z, r: (Math.max(size.x, size.z) * s) / 2, back: Math.min(2.5, Math.max(0, size.y * s - 0.6)), alpha: 1 });
  };
  for (const [pack, name, dx, dz, ry = 0, s = 1] of DECOR) {
    const x = dx + shift(name);
    const z = dz + shift(name);
    const size = kit.models.sizeOf(kayKey(pack), name);
    const own = OWN[`${pack}:${name}`];
    const node = OWN_NODE[`${pack}:${name}`];
    const id = own ?? node;
    const spec = id ? OWN_SIZE[id] : undefined;
    const file = own ? natureKey(own) : kayKey('own');
    const ready = own ? kit.models.has(file) : node ? kit.models.has(file, node) : false;
    const real = spec && ready ? kit.models.sizeOf(file, node) : null;
    const mine = spec && real ? kit.models.fit(file, spec[0] * s, spec[1], ry, node) : null;
    if (mine && real && spec) {
      mine.root.position.set(x, groundHeight(x, z), z);
      mine.root.parent = root;
      const f = (spec[0] * s) / Math.max(1e-6, spec[1] === 'height' ? real.y : Math.max(real.x, real.z));
      track(mine.fade.empty ? [] : [mine.fade], { x: real.x * f, y: real.y * f, z: real.z * f }, x, z, 1);
      continue;
    }
    const m = kit.models.pick(kayKey(pack), name);
    if (!m) continue;
    m.root.position.set(x, groundHeight(x, z), z);
    m.root.rotation.y = ry;
    m.root.scaling.setAll(s);
    m.root.parent = root;
    if (size) track(m.fade.empty ? [] : [m.fade], size, x, z, s);
  }
  for (const [name, dx, dz, ry, size, by] of NATURE_DECOR) {
    const x = dx + shift(name);
    const z = dz + shift(name);
    const m = kit.models.fit(natureKey(name), size, by, ry);
    if (!m) continue;
    m.root.position.set(x, groundHeight(x, z), z);
    m.root.parent = root;
    const k = kit.models.sizeOf(natureKey(name));
    if (k) {
      const f = size / Math.max(1e-6, by === 'height' ? k.y : Math.max(k.x, k.z));
      track(m.fade.empty ? [] : [m.fade], { x: k.x * f, y: k.y * f, z: k.z * f }, x, z, 1);
    }
  }
  return { root, ducks };
}
