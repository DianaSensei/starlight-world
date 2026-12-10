/**
 * Farm animals as animated models from the owner's `fantasy-today-2026-12-03` asset set (CC0): cow, sheep, pig and
 * chicken, each with a skeleton and its own clips (idle, walk, eat…). Each animal gets its own clips so they do not
 * move in step. If a model fails to load the game keeps the hand-built figure for that kind.
 */
import { ClipPlayer } from '@starlight/render-babylon/clips';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { add, group } from './build';
import { K } from './ctx';
import { ANIMAL_LENGTH, animalKey } from './rigAssets';

export const animalReady = (kind: string): boolean => K().models.has(animalKey(kind));

export interface GlbAnimal {
  root: TransformNode;
  /** Advance the clips by `dt` seconds; `moving` blends idle to walk. */
  update(dt: number, moving: boolean): void;
  dispose(): void;
}

/** One animated animal standing on the ground at the origin, facing +z. Null when its model is not loaded. */
export function buildGlbAnimal(kind: string, seed = 0): GlbAnimal | null {
  const kit = K();
  const rig = kit.models.rig(animalKey(kind));
  if (!rig) return null;
  const size = kit.models.sizeOf(animalKey(kind));
  if (!size) return null;
  const k = (ANIMAL_LENGTH as Record<string, number>)[kind] / Math.max(1e-6, Math.max(size.x, size.z));
  const inner = group();
  add(inner, rig.root);
  inner.scaling.setAll(k);
  rig.root.position.set(rig.root.position.x - (size.min.x + size.max.x) / 2, rig.root.position.y - size.min.y, rig.root.position.z - (size.min.z + size.max.z) / 2);
  const root = group();
  add(root, inner);
  kit.models.cast(rig.root);

  const player = new ClipPlayer(rig.groups, {}, 0.5);
  let t = 0;
  return {
    root,
    update(dt, moving) {
      t += dt;
      // Now and then a standing animal looks around or grazes instead of only breathing.
      const rest = player.has('eat') && Math.floor(t / 5 + seed) % 3 === 0 ? 'eat' : 'idle';
      player.update({ name: moving ? 'walk' : rest, once: false }, { dt, moving, speed: 0 });
    },
    dispose() {
      player.dispose();
      for (const s of rig.skeletons) s.dispose();
      root.dispose(false, false);
    },
  };
}
