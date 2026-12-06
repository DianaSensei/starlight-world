/**
 * Small models from the owner's `fantasy-today-2026-12-03` asset set (CC0): mushrooms, a bench, hay bales,
 * a market stall and the ore and crystal nodes four shrubs and four mossy rocks (simplified to ~250 triangles by `tools/glb_slim.mjs`). The files were run through `tools/glb_unwebp.mjs` (WebP textures to PNG/JPEG, at most
 * 512 px) because PixiJS 3D cannot read WebP textures in glTF; the mesh data is untouched. They are
 * inlined as data URLs like the other packs. Each model is sized by its measured bounds, so no table of
 * sizes is needed. If they fail to load the game keeps its hand-built shapes.
 */
import { Container3D, Material3D, Mesh3D, Model3D, type Scene3DSource } from '@pixi/3d';
import { Assets } from 'pixi.js';
import bench from './nature/painted_wooden_bench.glb?inline';
import hayBale from './nature/hay_bale.glb?inline';
import marketStall from './nature/market_stall.glb?inline';
import mushrooms from './nature/mushrooms.glb?inline';
import crystalNode from './nature/crystal_node.glb?inline';
import oreCopper from './nature/ore_copper.glb?inline';
import oreGold from './nature/ore_gold.glb?inline';
import oreIron from './nature/ore_iron.glb?inline';
import smithHammer from './nature/kit_smith_hammer.glb?inline';
import stoneFirePit from './nature/stone_fire_pit.glb?inline';
import woodenLantern from './nature/wooden_lantern_01.glb?inline';
import rockA from './nature/rock_01_rock01.glb?inline';
import rockB from './nature/rock_01_rock03.glb?inline';
import rockC from './nature/rock_01_rock04.glb?inline';
import rockD from './nature/rock_02_rock11.glb?inline';
import oakA from './nature/tree_oak_a.glb?inline';
import oakB from './nature/tree_oak_b.glb?inline';
import oakC from './nature/tree_oak_c.glb?inline';
import pinea from './nature/tree_pine_a.glb?inline';
import pineb from './nature/tree_pine_b.glb?inline';
import pinec from './nature/tree_pine_c.glb?inline';
import fruita from './nature/tree_fruit_a.glb?inline';
import fruitb from './nature/tree_fruit_b.glb?inline';
import deada from './nature/tree_dead_a.glb?inline';
import deadb from './nature/tree_dead_b.glb?inline';
import beaconTower from './nature/beacon_tower.glb?inline';
import shrubA from './nature/shrub_02_a.glb?inline';
import shrubB from './nature/shrub_02_b.glb?inline';
import shrubC from './nature/shrub_02_c.glb?inline';
import shrubD from './nature/shrub_02_d.glb?inline';

const URLS = { bench, hay_bale: hayBale, market_stall: marketStall, mushrooms, ore_iron: oreIron, ore_copper: oreCopper, ore_gold: oreGold, crystal_node: crystalNode, kit_smith_hammer: smithHammer, stone_fire_pit: stoneFirePit, wooden_lantern_01: woodenLantern, rock_a: rockA, rock_b: rockB, rock_c: rockC, rock_d: rockD, shrub_02_a: shrubA, shrub_02_b: shrubB, shrub_02_c: shrubC, shrub_02_d: shrubD, beacon_tower: beaconTower, tree_oak_a: oakA, tree_oak_b: oakB, tree_oak_c: oakC, tree_pine_a: pinea, tree_pine_b: pineb, tree_pine_c: pinec, tree_fruit_a: fruita, tree_fruit_b: fruitb, tree_dead_a: deada, tree_dead_b: deadb } as const;
export type NatureName = keyof typeof URLS;

let loaded: Record<string, Scene3DSource> | null = null;
let loading: Promise<boolean> | null = null;

/** Loads each model on its own: one that fails does not take the others with it. */
export function loadNature(): Promise<boolean> {
  if (loaded) return Promise.resolve(true);
  loading ??= (async () => {
    const out: Record<string, Scene3DSource> = {};
    for (const [k, u] of Object.entries(URLS)) {
      try {
        out[k] = await Assets.load<Scene3DSource>({ src: u, alias: `nature:${k}` });
      } catch (e) {
        console.warn(`[starlight-world] nature model "${k}" unavailable`, e);
      }
    }
    loaded = out;
    return Object.keys(out).length > 0;
  })();
  return loading;
}

export const natureReady = (name: NatureName): boolean => !!loaded?.[name];

/**
 * One model, with its base on the ground at the origin, scaled so its `by` size is `target` tiles
 * (height, or the larger of width and depth). Null when it is not loaded.
 */
export function natureFit(name: NatureName, target: number, by: 'height' | 'width' = 'height', ry = 0, ownMaterials = false): Container3D | null {
  const source = loaded?.[name];
  if (!source) return null;
  const m = new Model3D({ source, castShadow: true, receiveShadow: true });
  const b = m.getLocalBounds();
  const size = b.getSize();
  const k = target / Math.max(1e-6, by === 'height' ? size.y : Math.max(size.x, size.z));
  const holder = new Container3D();
  // centre it over the origin and stand its lowest point on the ground
  const inner = new Container3D();
  inner.addChild(m);
  inner.scale.set(k, k, k);
  inner.rotation.set(0, ry, 0);
  m.position.set(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  holder.addChild(inner);
  if (ownMaterials) fadeMats.set(holder, fadeHandles(m));
  return holder;
}

export type FadeMat = { alpha: number; alphaMode: string };

/**
 * Fades one model without giving every copy of it private materials up front (1,200 trees with their own material
 * sets cost ~90 MB of heap, enough for a phone browser to kill the page). Copies share the loaded materials; only
 * while this one is faded do its meshes get private clones, and they go back to the shared ones when it is opaque again.
 * Set `alpha` then `alphaMode`, as with a material.
 */
class FadeHandle implements FadeMat {
  private own: Material3D[] | null = null;
  private a = 1;
  private mode = 'opaque';
  private readonly shared: Material3D[];
  constructor(private meshes: Mesh3D[]) {
    this.shared = meshes.map((m) => m.material as Material3D);
  }
  get alpha(): number {
    return this.a;
  }
  set alpha(v: number) {
    this.a = v;
    this.apply();
  }
  get alphaMode(): string {
    return this.mode;
  }
  set alphaMode(v: string) {
    this.mode = v;
    this.apply();
  }
  /** Whether private clones are in use right now (for tests and diagnostics). */
  get isOwn(): boolean {
    return this.own !== null;
  }
  private apply(): void {
    if (this.a >= 0.999 && this.mode === 'opaque') {
      if (this.own) {
        this.meshes.forEach((m, i) => (m.material = this.shared[i]));
        this.own = null;
      }
      return;
    }
    if (!this.own) {
      const clones = new Map<Material3D, Material3D>();
      this.own = this.shared.map((sm) => {
        let c = clones.get(sm);
        if (!c) clones.set(sm, (c = sm.clone() as Material3D));
        return c;
      });
      this.meshes.forEach((m, i) => (m.material = this.own![i]));
    }
    for (const c of new Set(this.own)) {
      c.alpha = this.a;
      c.alphaMode = this.mode as Material3D['alphaMode'];
    }
  }
}

const meshesOf = (root: Container3D): Mesh3D[] => {
  const out: Mesh3D[] = [];
  const walk = (n: Container3D): void => {
    if (n instanceof Mesh3D) out.push(n);
    for (const c of n.children as Container3D[]) walk(c);
  };
  walk(root);
  return out;
};

/** A fade handle for a model's meshes: the model keeps its shared materials until it actually fades. */
export function fadeHandles(model: Container3D): FadeMat[] {
  const meshes = meshesOf(model);
  return meshes.length ? [new FadeHandle(meshes)] : [];
}
const fadeMats = new WeakMap<Container3D, FadeMat[]>();
/** The private materials of a model made with `ownMaterials`, which a caller may fade without touching other copies. */
export const natureFadeMaterials = (holder: Container3D): FadeMat[] => fadeMats.get(holder) ?? [];
