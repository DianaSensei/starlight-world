/**
 * Loads a rigged GLB (Tripo mesh and rig, Mixamo clips baked in) and plays its clips. One model file is fetched once
 * per scene; each character is an instance with its own skeleton and its own set of animation groups.
 */
import '@babylonjs/loaders/glTF/index.js';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import type { AssetContainer } from '@babylonjs/core/assetContainer.js';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup.js';
import { Material } from '@babylonjs/core/Materials/material.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { useLocalMeshoptDecoder } from './meshopt.js';

const containers = new WeakMap<Scene, Map<string, Promise<AssetContainer>>>();

/** Loads `url` into an asset container, once per scene and url. */
export function loadContainer(scene: Scene, url: string): Promise<AssetContainer> {
  useLocalMeshoptDecoder();
  let byUrl = containers.get(scene);
  if (!byUrl) containers.set(scene, (byUrl = new Map()));
  let p = byUrl.get(url);
  if (!p) {
    // Clips start only when the game asks for them.
    p = LoadAssetContainerAsync(url, scene, { pluginOptions: { gltf: { animationStartMode: 0 } } });
    byUrl.set(url, p);
  }
  return p;
}

/**
 * In a right-handed scene the glTF materials come out culling the wrong side, so a model draws inside out or not at
 * all. Counter-clockwise is the winding glTF files are written in. (Meshes built in code, like a ground plane, do the
 * opposite: give their material `backFaceCulling = false`.) Double-sided materials are left alone.
 */
function faceOutwards(container: AssetContainer): void {
  for (const m of container.materials) if (m.backFaceCulling) m.sideOrientation = Material.CounterClockWiseSideOrientation;
}

export interface RigCharacter {
  root: TransformNode;
  meshes: AbstractMesh[];
  clips: ReadonlyMap<string, AnimationGroup>;
  /** The clip playing now. */
  current: string | null;
  /** Plays a clip by name, blending from the previous one. Returns false when the model has no such clip. */
  play(name: string, o?: { loop?: boolean; speed?: number }): boolean;
  dispose(): void;
}

let serial = 0;

export async function loadRigCharacter(scene: Scene, url: string, o: { scale?: number } = {}): Promise<RigCharacter> {
  const container = await loadContainer(scene, url);
  const id = `c${serial++}`;
  const inst = container.instantiateModelsToScene((n) => `${n}:${id}`, false);
  const root = inst.rootNodes[0] as TransformNode;
  faceOutwards(container);
  if (o.scale) root.scaling.scaleInPlace(o.scale);
  const clips = new Map<string, AnimationGroup>();
  for (const g of inst.animationGroups) {
    g.stop();
    g.enableBlending = true;
    g.blendingSpeed = 0.08;
    clips.set(g.name.replace(`:${id}`, ''), g);
  }
  const meshes = root.getChildMeshes(false);
  let current: string | null = null;
  return {
    root,
    meshes,
    clips,
    get current() {
      return current;
    },
    play(name, opt = {}) {
      const next = clips.get(name);
      if (!next) return false;
      if (current && current !== name) clips.get(current)?.stop();
      next.speedRatio = opt.speed ?? 1;
      next.start(opt.loop ?? true);
      current = name;
      return true;
    },
    dispose() {
      for (const g of inst.animationGroups) g.dispose();
      for (const s of inst.skeletons) s.dispose();
      root.dispose(false, true);
    },
  };
}
