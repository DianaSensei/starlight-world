/**
 * Set dressing from the KayKit packs, mixed by place so the map tells where you are: workshop stock by the forge and
 * the carpenter, pumpkins and banners around the village, signposts and lanterns at the crossroads and the bridge, and a
 * graveyard with a jack-o'-lantern in the wilds. Pure decoration: nothing here blocks a tile.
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

/** Taller than this many tiles, a piece can hide the hero. */
const TALL = 1.2;

export function buildDecor(kit: Kit): { root: TransformNode; ducks: Duck[] } {
  const root = new TransformNode('decor', kit.scene);
  const ducks: Duck[] = [];
  const track = (fades: FadeHandle[], size: { x: number; y: number; z: number }, x: number, z: number, s: number): void => {
    if (!fades.length) return;
    if (size.y * s > TALL) ducks.push({ fades, x, z, r: (Math.max(size.x, size.z) * s) / 2, back: Math.min(2.5, Math.max(0, size.y * s - 0.6)), alpha: 1 });
  };
  for (const [pack, name, x, z, ry = 0, s = 1] of DECOR) {
    const size = kit.models.sizeOf(kayKey(pack), name);
    const own = OWN[`${pack}:${name}`];
    const node = OWN_NODE[`${pack}:${name}`];
    const mine = own && size && kit.models.has(natureKey(own)) ? kit.models.fit(natureKey(own), size.y * s, 'height', ry) : node && size && kit.models.has(kayKey('own'), node) ? kit.models.fit(kayKey('own'), size.y * s, 'height', ry, node) : null;
    if (mine && size) {
      mine.root.position.set(x, groundHeight(x, z), z);
      mine.root.parent = root;
      track(mine.fade.empty ? [] : [mine.fade], size, x, z, s);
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
  for (const [name, x, z, ry, size, by] of NATURE_DECOR) {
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
