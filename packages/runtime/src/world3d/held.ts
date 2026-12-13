/** Things a figure holds: the KayKit weapons, and the plain tools KayKit has no model for. A held thing follows a hand joint of the skinned mesh. */
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { Bone } from '@babylonjs/core/Bones/bone.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { M, add, box, cone, cyl, flat, group, put } from './build';
import { K } from './ctx';
import { kayKey, natureKey } from './kit';
import { UPRIGHT } from './kayData';

const wood = () => flat(0x6b4423, 0.9);
const steel = () => M({ baseColor: 0xd8dee8, metallic: 0.8, roughness: 0.3 });

/** Tools KayKit has no model for, built from boxes; they stand along +Y from the hand. */
export function plainTool(name: string): TransformNode | null {
  const g = group();
  const p = (...a: Parameters<typeof put> extends [unknown, ...infer R] ? R : never) => put(g, ...(a as Parameters<typeof put> extends [unknown, ...infer R] ? R : never));
  if (name === 'spear') {
    p(cyl(0.025, 0.025, 1.7, 6), wood(), 0, 0.5, 0, { shadow: false, own: false });
    p(cone(0.08, 0.34, 5), steel(), 0, 1.5, 0, { own: false });
  } else if (name === 'hammer') {
    const own = K().models.fit(natureKey('kit_smith_hammer'), 1.05, 'height');
    if (own) {
      own.root.position.y = -0.18; // grip sits a little way up the handle
      add(g, own.root);
      return g;
    }
    p(cyl(0.03, 0.03, 0.9, 6), wood(), 0, 0.3, 0, { shadow: false, own: false });
    p(box(0.36, 0.22, 0.22), steel(), 0, 0.82, 0, { own: false });
  } else if (name === 'hoe') {
    p(cyl(0.025, 0.025, 1.4, 6), wood(), 0, 0.45, 0, { shadow: false, own: false });
    p(box(0.24, 0.15, 0.04), steel(), 0.08, 1.15, 0, { own: false });
  } else if (name === 'pickaxe') {
    p(cyl(0.03, 0.03, 0.9, 6), wood(), 0, 0.3, 0, { shadow: false, own: false });
    const h = p(box(0.6, 0.08, 0.08), steel(), 0, 0.78, 0, { own: false });
    h.rotation.z = 0.12;
  } else if (name === 'cane') {
    p(cyl(0.025, 0.025, 1.0, 6), wood(), 0, 0.3, 0, { shadow: false, own: false });
  } else if (name === 'basket') {
    p(cyl(0.2, 0.15, 0.2, 10), flat(0xa8793f, 0.9), 0, -0.05, 0, { own: false });
  } else return null;
  return g;
}

/** A held thing by name: our painted model (built in Blender, one node each), else the KayKit weapon or a plain tool; null when there is none. */
export function heldModel(name: string): TransformNode | null {
  const kit = K();
  const own = kit.models.pick(natureKey('own_held'), name);
  if (own) return own.root;
  const w = kit.models.has(kayKey('weapons'), name) ? kit.models.pick(kayKey('weapons'), name) : null;
  if (w) return w.root;
  return plainTool(name);
}

/** The first skinned mesh under a model: its skeleton's joints live in its space. */
export function skinnedMesh(root: TransformNode): AbstractMesh | null {
  return root.getChildMeshes(false).find((m) => m.skeleton) ?? null;
}

/** Finds a joint by name (an instance of a model suffixes its names with `:id`). */
export function boneOf(mesh: AbstractMesh, name: string): Bone | null {
  return mesh.skeleton?.bones.find((b) => b.name === name || b.name.startsWith(`${name}:`)) ?? null;
}

const s = new Vector3();
const q = new Quaternion();
const t = new Vector3();
/** Puts `node` (a child of the skinned mesh) where a joint is, with the joint's turn and size. */
export function place(node: TransformNode, bone: Bone): void {
  bone.getAbsoluteTransform().decompose(s, q, t);
  node.position.copyFrom(t);
  (node.rotationQuaternion ??= new Quaternion()).copyFrom(q);
  node.scaling.copyFrom(s);
}

export { UPRIGHT };
