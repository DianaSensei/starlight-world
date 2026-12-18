/**
 * The village's trees as real 3D models (oak, birch, willow, pine, fir, fruit and dead trees), a thousand of them on the map.
 *
 * Every tree of a kind shares one set of meshes: a tree is a bundle of hardware instances (one per part of the model), so
 * the forest in view costs a draw call per part and kind, not per tree. Instances share their material, so a tree that
 * must fade (it hides the hero) swaps its instances for a full copy of its own with a see-through material, and goes
 * back to the instances once it is solid again.
 */
import { addWindSway } from './windSway';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Placed } from '@starlight/render-babylon/world/index';
import type { Kit } from './kit';
import { natureKey } from './kit';
import { CLEAN } from './look';
import { CLEAN_RADIUS, cleanKindOf, cleanTreeMesh } from './cleanTrees';
import { FadeHandle } from '@starlight/render-babylon/world/index';

/** Something a prop can be faded through (a tree or a model's material set). */
export interface Fader {
  /** `solid`: a material (by the start of its name) that stays opaque. */
  set(alpha: number, solid?: string): void;
}

/** A standing tree's size in tiles: its height and half its crown's width. */
export interface TreeShape {
  h: number;
  r: number;
}

/** How much brighter than their own textures the trees are drawn, to sit in the village's daylight. */
const LIFT = 1.2;
/** A leaf card shows where its texture is at least this opaque (lower than the file's 0.4: the texture thins out as it shrinks). */
const LEAF_CUTOFF = 0.15;

/** A model's mesh parts, each with where it sits in the model's own space, and what centres the model on its foot. */
interface Proto {
  key: string;
  parts: { master: Mesh; local: Matrix }[];
  /** Model height in its own units, and the offset that puts the middle of its foot at the origin. */
  height: number;
  /** Half the crown's width, in the model's own units. */
  radius: number;
  foot: Vector3;
  /** A tree built in code for the clean look: it fades through a copy of its own mesh, not a loaded model. */
  clean?: boolean;
}

interface Tree {
  proto: Proto;
  holder: TransformNode;
  instances: InstancedMesh[];
  /** The full copy shown while the tree is see-through. */
  ghost: Placed | null;
  x: number;
  y: number;
  z: number;
  h: number;
  ry: number;
  scale: number;
  visible: boolean;
}

export class TreeModels {
  private readonly protos = new Map<string, Proto | null>();
  private readonly home: TransformNode;

  constructor(
    private readonly kit: Kit,
    private readonly parent: TransformNode,
  ) {
    // the shared meshes wait far below the world; their instances are what is seen
    this.home = new TransformNode('treeModels', kit.scene);
    this.home.position.y = -1000;
    this.home.parent = parent;
  }

  /** Whether a model is loaded (the caller falls back to something else when it is not). */
  has(name: string): boolean {
    if (CLEAN && cleanKindOf(name)) return true;
    return this.kit.models.has(natureKey(name));
  }

  private proto(name: string): Proto | null {
    const key = natureKey(name);
    let p = this.protos.get(key);
    if (p !== undefined) return p;
    p = null;
    const cleanKind = CLEAN ? cleanKindOf(name) : null;
    if (cleanKind) {
      const master = cleanTreeMesh(this.kit.scene, cleanKind);
      master.material = this.kit.palette.flat(0xffffff, 0.92);
      const holder = new TransformNode('treeModels.casters', this.kit.scene);
      holder.parent = this.home;
      master.parent = holder;
      master.position.setAll(0);
      this.kit.models.cast(holder);
      p = { key, parts: [{ master, local: Matrix.Identity() }], height: 1, radius: CLEAN_RADIUS[cleanKind], foot: new Vector3(0, 0, 0), clean: true };
      this.protos.set(key, p);
      return p;
    }
    const model = this.kit.models.instantiate(key);
    const size = this.kit.models.sizeOf(key);
    if (model && size) {
      model.parent = null;
      model.position.setAll(0);
      model.computeWorldMatrix(true);
      const meshes = model.getChildMeshes(false).filter((m) => m.getTotalVertices() > 0) as Mesh[];
      const parts = meshes.map((m) => ({ master: m, local: m.computeWorldMatrix(true).clone() }));
      for (const { master } of parts) {
        master.setParent(null);
        master.parent = this.home;
        master.position.setAll(0);
        master.rotationQuaternion = null;
        master.rotation.setAll(0);
        master.scaling.setAll(1);
        master.isPickable = false;
      }
      // Lift leaves and bark to the village's daylight and take the sheen off
      for (const { master } of parts) {
        const m = master.material;
        if (m instanceof PBRMaterial && !m.metadata?.treeLift) {
          m.metadata = { ...m.metadata, treeLift: true };
          m.albedoColor.scaleInPlace(LIFT);
          if (m.transparencyMode === PBRMaterial.PBRMATERIAL_ALPHATEST) m.alphaCutOff = LEAF_CUTOFF;
          m.metallic = 0;
          m.specularIntensity = 0.15;
          m.roughness = Math.max(m.roughness ?? 1, 0.8);
          addWindSway(m, this.kit.scene);
        }
      }
      const holder = new TransformNode('treeModels.casters', this.kit.scene);
      holder.parent = this.home;
      for (const { master } of parts) master.parent = holder;
      this.kit.models.cast(holder);
      model.dispose(false, false);
      p = { key, parts, height: size.y, radius: Math.max(size.x, size.z) / 2, foot: new Vector3((size.min.x + size.max.x) / 2, size.min.y, (size.min.z + size.max.z) / 2) };
    }
    this.protos.set(key, p);
    return p;
  }

  /**
   * A forest of the model `name` drawn with thin instances (one draw call per part, no shadows, no fading): for the land
   * beyond the map, where nobody stands under the trees. Each tree is `h` tall, at (x, y, z), turned `ry`.
   * Returns false when the model is not loaded or is a clean-look tree (the caller keeps its own trees then).
   */
  forest(name: string, trees: { x: number; y: number; z: number; h: number; ry: number }[]): boolean {
    const proto = this.proto(name);
    if (!proto || proto.clean || !trees.length) return false;
    const offset = Matrix.Translation(-proto.foot.x, -proto.foot.y, -proto.foot.z);
    for (const part of proto.parts) {
      const base = part.local.multiply(offset);
      const buf = new Float32Array(trees.length * 16);
      trees.forEach((t, i) => {
        const k = t.h / Math.max(1e-6, proto.height);
        base.multiply(Matrix.Scaling(k, k, k)).multiply(Matrix.RotationY(t.ry)).multiply(Matrix.Translation(t.x, t.y, t.z)).copyToArray(buf, i * 16);
      });
      const m = part.master.clone('forest', this.parent);
      if (!m) continue;
      m.position.setAll(0);
      m.rotationQuaternion = null;
      m.rotation.setAll(0);
      m.scaling.setAll(1);
      m.isPickable = false;
      m.receiveShadows = false;
      m.alwaysSelectAsActiveMesh = true;
      m.thinInstanceSetBuffer('matrix', buf, 16, true);
      // The far forest stands against the sun, in its own shade: its own copy of the material takes a little glow by day
      // so the crowns keep their green instead of going to grey under the haze.
      const src = m.material;
      if (src instanceof PBRMaterial) {
        const own = this.forestMats.get(src) ?? (src.clone(`${src.name}.forest`) as PBRMaterial);
        this.forestMats.set(src, own);
        m.material = own;
      }
    }
    return true;
  }

  private readonly forestMats = new Map<PBRMaterial, PBRMaterial>();

  /** Day lift of the far forest: full by day, none at night (night 0..1). */
  setForestNight(night: number): void {
    const k = 1 - night;
    for (const m of this.forestMats.values()) m.emissiveColor.set(0.05 * k, 0.085 * k, 0.04 * k);
  }

  /** Plants a tree of the model `name`, `h` tall, standing at (x, y, z) turned `ry`. Null when the model is not loaded. */
  add(name: string, x: number, y: number, z: number, h: number, ry: number): { fader: Fader; setScale(s: number): void; setVisible(v: boolean): void; shape(): TreeShape } | null {
    const proto = this.proto(name);
    if (!proto) return null;
    const holder = new TransformNode('tree', this.kit.scene);
    holder.parent = this.parent;
    const t: Tree = { proto, holder, instances: [], ghost: null, x, y, z, h, ry, scale: 1, visible: true };
    const offset = Matrix.Translation(-proto.foot.x, -proto.foot.y, -proto.foot.z);
    const sc = new Vector3();
    const q = new Quaternion();
    const pos = new Vector3();
    for (const part of proto.parts) {
      const inst = part.master.createInstance('t');
      part.local.multiply(offset).decompose(sc, q, pos);
      inst.scaling.copyFrom(sc);
      inst.rotationQuaternion = q.clone();
      inst.position.copyFrom(pos);
      inst.parent = holder;
      inst.isPickable = false;
      t.instances.push(inst);
    }
    this.place(t);
    return {
      shape: () => ({ h: t.h * t.scale, r: (proto.radius * t.h * t.scale) / Math.max(1e-6, proto.height) }),
      fader: { set: (alpha, solid) => this.fade(t, alpha, solid) },
      setScale: (s) => {
        if (s === t.scale) return;
        t.scale = s;
        this.place(t);
      },
      setVisible: (v) => {
        if (v === t.visible) return;
        t.visible = v;
        this.show(t);
      },
    };
  }

  private place(t: Tree): void {
    const k = (t.h * t.scale) / Math.max(1e-6, t.proto.height);
    t.holder.position.set(t.x, t.y, t.z);
    t.holder.rotation.y = t.ry;
    t.holder.scaling.setAll(k);
    if (t.ghost) {
      t.ghost.root.position.set(t.x, t.y, t.z);
      t.ghost.root.scaling.setAll(t.scale);
    }
  }

  private show(t: Tree): void {
    const solid = !t.ghost;
    for (const i of t.instances) i.setEnabled(t.visible && solid);
    t.ghost?.root.setEnabled(t.visible);
  }

  /** A see-through copy of a clean tree: one cloned mesh in its own holder, sized like the instances. */
  private cleanGhost(t: Tree): Placed | null {
    const part = t.proto.parts[0];
    if (!part) return null;
    const root = new TransformNode('tree.ghost', this.kit.scene);
    const copy = part.master.clone('tg');
    copy.parent = root;
    copy.position.setAll(0);
    copy.rotation.set(0, t.ry, 0);
    copy.scaling.setAll(t.h);
    copy.isPickable = false;
    this.kit.models.cast(root);
    return { root, fade: new FadeHandle(root) };
  }

  private fade(t: Tree, alpha: number, solid?: string): void {
    if (alpha >= 0.999) {
      if (t.ghost) {
        this.kit.models.release(t.ghost.root);
        t.ghost = null;
        this.show(t);
      }
      return;
    }
    if (!t.ghost) {
      const g = t.proto.clean ? this.cleanGhost(t) : this.kit.models.fit(t.proto.key, t.h, 'height', t.ry);
      if (!g) return;
      g.root.parent = this.parent;
      t.ghost = g;
      this.place(t);
      this.show(t);
    }
    t.ghost.fade.set(alpha, solid);
  }
}
