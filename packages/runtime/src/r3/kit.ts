/**
 * What every builder of the 3D world needs: the scene, the shared materials, the shape instancer and the model library.
 */
import { Models, Palette, Shapes } from '@starlight/render-babylon/world/index';
import type { Scene } from '@babylonjs/core/scene.js';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import { KAY_PACK_URLS, NATURE_URLS, PACK_URLS } from './assets';

export interface Kit {
  scene: Scene;
  palette: Palette;
  shapes: Shapes;
  models: Models;
}

export function createKit(scene: Scene, shadows: ShadowGenerator | null): Kit {
  return { scene, palette: new Palette(scene), shapes: new Shapes(scene, shadows), models: new Models(scene, shadows) };
}

export const packKey = (n: string): string => `pack:${n}`;
export const natureKey = (n: string): string => `nature:${n}`;
export const kayKey = (p: string): string => `kay:${p}`;

/** Loads the village pack, the nature set and the KayKit packs. Each file stands alone: one that fails does not take the others with it. */
export async function loadWorldModels(kit: Kit): Promise<void> {
  const jobs: Promise<boolean>[] = [];
  for (const [k, u] of Object.entries(PACK_URLS)) jobs.push(kit.models.load(packKey(k), u));
  for (const [k, u] of Object.entries(NATURE_URLS)) jobs.push(kit.models.load(natureKey(k), u));
  for (const [k, u] of Object.entries(KAY_PACK_URLS)) jobs.push(kit.models.load(kayKey(k), u, { pack: true }));
  await Promise.all(jobs);
}
