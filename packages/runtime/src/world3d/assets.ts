/** Every GLB the 3D world uses, inlined as data URLs (the plugin is one file). Loaded into the model library by `loadWorldModels`. */
import barn from '../pack/barn.glb?inline';
import fenceSection from '../pack/fence_section.glb?inline';
import houseLarge from '../pack/house_large.glb?inline';
import houseSmall from '../pack/house_small.glb?inline';
import well from '../pack/well.glb?inline';
import bench from '../nature/painted_wooden_bench.glb?inline';
import hayBale from '../nature/hay_bale.glb?inline';
import marketStall from '../nature/market_stall.glb?inline';
import mushrooms from '../nature/mushrooms.glb?inline';
import oreIron from '../nature/ore_own_a.glb?inline';
import oreIronB from '../nature/ore_own_b.glb?inline';
import smithHammer from '../nature/kit_smith_hammer.glb?inline';
import stoneFirePit from '../nature/stone_fire_pit.glb?inline';
import woodenLantern from '../nature/wooden_lantern_01.glb?inline';
import rockA from '../nature/rock_own_a.glb?inline';
import rockB from '../nature/rock_own_b.glb?inline';
import rockC from '../nature/rock_own_c.glb?inline';
import rockD from '../nature/rock_own_d.glb?inline';
import oakA from '../nature/tree_oak_a.glb?inline';
import oakB from '../nature/tree_oak_b.glb?inline';
import oakC from '../nature/tree_oak_c.glb?inline';
import pinea from '../nature/tree_pine_a.glb?inline';
import pineb from '../nature/tree_pine_b.glb?inline';
import pinec from '../nature/tree_pine_c.glb?inline';
import fruita from '../nature/tree_fruit_a.glb?inline';
import fruitb from '../nature/tree_fruit_b.glb?inline';
import deada from '../nature/tree_dead_a.glb?inline';
import deadb from '../nature/tree_dead_b.glb?inline';
import beaconTower from '../nature/beacon_tower.glb?inline';
import shrubA from '../nature/shrub_02_a.glb?inline';
import shrubB from '../nature/shrub_02_b.glb?inline';
import shrubC from '../nature/shrub_02_c.glb?inline';
import shrubD from '../nature/shrub_02_d.glb?inline';
import realPineA from '../nature/tree_real_pine_a.glb?inline';
import realPineB from '../nature/tree_real_pine_b.glb?inline';
import realFirA from '../nature/tree_real_fir_a.glb?inline';
import realBroadA from '../nature/tree_real_broad_a.glb?inline';
import realBroadB from '../nature/tree_real_broad_b.glb?inline';
import realBroadC from '../nature/tree_real_broad_c.glb?inline';
import realFruitA from '../nature/tree_real_fruit_a.glb?inline';
import realFruitB from '../nature/tree_real_fruit_b.glb?inline';
import realDeadA from '../nature/tree_real_dead_a.glb?inline';
import realDeadB from '../nature/tree_real_dead_b.glb?inline';
import noticeBoard from '../nature/notice_board.glb?inline';
import animUrl from '../kay/anim.glb?inline';
import barbarianUrl from '../kay/Barbarian.glb?inline';
import dungeonUrl from '../kay/dungeon.glb?inline';
import skMageUrl from '../kay/Skeleton_Mage.glb?inline';
import skMinionUrl from '../kay/Skeleton_Minion.glb?inline';
import skRogueUrl from '../kay/Skeleton_Rogue.glb?inline';
import skWarriorUrl from '../kay/Skeleton_Warrior.glb?inline';
import halloweenUrl from '../kay/halloween.glb?inline';
import knightUrl from '../kay/Knight.glb?inline';
import mageUrl from '../kay/Mage.glb?inline';
import natureUrl from '../kay/nature.glb?inline';
import platformerUrl from '../kay/platformer.glb?inline';
import rangerUrl from '../kay/Ranger.glb?inline';
import resourcesUrl from '../kay/resources.glb?inline';
import rogueHoodedUrl from '../kay/Rogue_Hooded.glb?inline';
import rogueUrl from '../kay/Rogue.glb?inline';
import weaponsUrl from '../kay/weapons.glb?inline';

/** Village pack: the file name (minus extension) is the model's name. */
export const PACK_URLS = { barn, fence_section: fenceSection, house_large: houseLarge, house_small: houseSmall, well } as const;
export type PackName = keyof typeof PACK_URLS;

/** The owner's nature set, one model per file. */
export const NATURE_URLS = { bench, hay_bale: hayBale, market_stall: marketStall, mushrooms, ore_iron: oreIron, ore_iron_b: oreIronB, kit_smith_hammer: smithHammer, stone_fire_pit: stoneFirePit, wooden_lantern_01: woodenLantern, rock_a: rockA, rock_b: rockB, rock_c: rockC, rock_d: rockD, shrub_02_a: shrubA, shrub_02_b: shrubB, shrub_02_c: shrubC, shrub_02_d: shrubD, beacon_tower: beaconTower, tree_oak_a: oakA, tree_oak_b: oakB, tree_oak_c: oakC, tree_pine_a: pinea, tree_pine_b: pineb, tree_pine_c: pinec, tree_fruit_a: fruita, tree_fruit_b: fruitb, tree_dead_a: deada, tree_dead_b: deadb, tree_real_pine_a: realPineA, tree_real_pine_b: realPineB, tree_real_fir_a: realFirA, tree_real_broad_a: realBroadA, tree_real_broad_b: realBroadB, tree_real_broad_c: realBroadC, tree_real_fruit_a: realFruitA, tree_real_fruit_b: realFruitB, tree_real_dead_a: realDeadA, tree_real_dead_b: realDeadB, notice_board: noticeBoard } as const;
export type NatureName = keyof typeof NATURE_URLS;

/** KayKit packs: one model per glTF scene. */
export const KAY_PACK_URLS = { weapons: weaponsUrl, nature: natureUrl, resources: resourcesUrl, halloween: halloweenUrl, platformer: platformerUrl, dungeon: dungeonUrl } as const;
export type KayPack = keyof typeof KAY_PACK_URLS;
