/**
 * Short names for building figures from primitives: shapes, materials and `put`, which places a shape under a node.
 * Every shape of a figure is its own mesh (not an instance) so the figure can swap its materials for a flash.
 */
import { box, cap, cone, cyl, ico, quad, sphere, type LookSpec, type PutOptions, type Shape } from '@starlight/render-babylon/world/index';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { K } from './ctx';

export { box, cap, cone, cyl, ico, quad };
export const sph = sphere;
export type { Shape };

export const flat = (c: number, rough = 0.88): PBRMaterial => K().palette.flat(c, rough);
export const glow = (c: number, strength: number): PBRMaterial => K().palette.glow(c, strength);
/** A material from a description; the same description gives the same (shared) material. */
export const M = (o: LookSpec): PBRMaterial => K().palette.custom(o);
/** A private material, for one thing that changes it over time. */
export const Mu = (o: LookSpec): PBRMaterial => K().palette.custom(o, true);

/** A transform node, optionally under a parent. */
export function group(parent?: TransformNode, x = 0, y = 0, z = 0): TransformNode {
  const n = new TransformNode('g', K().scene);
  n.position.set(x, y, z);
  if (parent) n.parent = parent;
  return n;
}

/** Puts nodes under a parent. */
export function add(parent: TransformNode, ...kids: TransformNode[]): void {
  for (const k of kids) k.parent = parent;
}

export function put(parent: TransformNode, shape: Shape, material: PBRMaterial, x: number, y: number, z: number, o: PutOptions = {}): AbstractMesh {
  return K().shapes.put(parent, shape, material, x, y, z, { own: true, ...o });
}
