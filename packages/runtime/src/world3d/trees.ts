/**
 * The painted storybook trees (a thousand on the map), drawn as a dozen batches instead of a mesh each: the trees that
 * share a picture are one mesh with an instance per tree, so the whole forest in view costs a handful of draw calls.
 *
 * A card must face the camera. Instances cannot turn by themselves, so every instance matrix carries the camera's turn
 * about the vertical axis, and the batches are rewritten when the view turns (it only turns when the player turns it).
 *
 * A tree that must fade (it hides the hero) leaves its batch and is drawn as a single mesh with a see-through material
 * of its own until it is solid again.
 */
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Kit } from './kit';
import { TREE_ASPECT, treeCanvas, type TreeLook } from './treeCanvas';

/** Something a prop can be faded through (a tree batch member or a model's material set). */
export interface Fader {
  set(alpha: number): void;
}

interface Group {
  mesh: Mesh;
  members: Tree[];
  dirty: boolean;
  /** The matrices the GPU reads; written in place and re-uploaded, never replaced (a replaced buffer left early batches undrawn). */
  data: Float32Array | null;
}

interface Tree {
  group: Group;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  scale: number;
  visible: boolean;
  alpha: number;
  ghost: Mesh | null;
}

const zero = new Float32Array(16);
const M = new Matrix();
const Q = new Quaternion();
const S = new Vector3();
const T = new Vector3();

export class TreeBatch {
  private readonly groups = new Map<string, Group>();
  private yaw = 0;
  private yawApplied = NaN;

  constructor(
    private readonly kit: Kit,
    private readonly parent: TransformNode,
  ) {
  }

  /** A unit card standing on its bottom edge. Each batch builds its own: a clone would share the source's instance buffer. */
  private makeCard(name: string): Mesh {
    const m = CreatePlane(name, { size: 1, sideOrientation: Mesh.DOUBLESIDE }, this.kit.scene);
    m.bakeTransformIntoVertices(Matrix.Translation(0, 0.5, 0));
    m.isPickable = false;
    return m;
  }

  private material(look: TreeLook, variant: number): PBRMaterial {
    return this.kit.palette.billboard(treeCanvas(look, variant), `${look}${variant}`);
  }

  /** Plants a tree (`h` tall, standing on ground height `y`) and returns what the scene fades it through. */
  add(x: number, y: number, z: number, h: number, look: TreeLook, variant: number): { fader: Fader; setScale(s: number): void; setVisible(v: boolean): void } {
    const key = `${look}${variant}`;
    let g = this.groups.get(key);
    if (!g) {
      const mesh = this.makeCard(`trees:${key}`);
      mesh.material = this.material(look, variant);
      mesh.isPickable = false;
      mesh.receiveShadows = false;
      mesh.parent = this.parent;
      // the batch spans the map; its cards are cheap to skip on the GPU, and a tree off screen costs nothing
      mesh.alwaysSelectAsActiveMesh = true;
      g = { mesh, members: [], dirty: true, data: null };
      this.groups.set(key, g);
    }
    const t: Tree = { group: g, x, y, z, w: h * TREE_ASPECT, h, scale: 1, visible: true, alpha: 1, ghost: null };
    g.members.push(t);
    g.dirty = true;
    const mark = (): void => {
      t.group.dirty = true;
    };
    return {
      fader: {
        set: (alpha) => {
          if (alpha === t.alpha) return;
          t.alpha = alpha;
          this.syncGhost(t);
          mark();
        },
      },
      setScale: (s) => {
        if (s === t.scale) return;
        t.scale = s;
        if (t.ghost) this.placeGhost(t);
        mark();
      },
      setVisible: (v) => {
        if (v === t.visible) return;
        t.visible = v;
        if (t.ghost) t.ghost.setEnabled(v);
        mark();
      },
    };
  }

  /** After dark the painted trees take a glow of their own colour, or the dark ones (pines) vanish against the ground. */
  setNight(night: number): void {
    const e = 0.12 + 0.55 * night;
    for (const g of this.groups.values()) {
      const m = g.mesh.material as PBRMaterial;
      if (Math.abs(m.emissiveIntensity - e) > 0.01) m.emissiveIntensity = e;
    }
  }

  /** The camera's turn: the cards face the way it looks from. */
  setTurn(turn: number): void {
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    // the camera stands toward (c + s, c - s) from what it looks at; a card's front is its -Z side
    this.yaw = Math.atan2(-(c + s), -(c - s));
  }

  private placeGhost(t: Tree): void {
    const g = t.ghost!;
    g.position.set(t.x, t.y, t.z);
    g.scaling.set(t.w * t.scale, t.h * t.scale, 1);
    g.rotation.y = this.yaw;
  }

  private syncGhost(t: Tree): void {
    if (t.alpha >= 0.999) {
      if (t.ghost) {
        t.ghost.material?.dispose();
        t.ghost.dispose(false, false);
        t.ghost = null;
      }
      return;
    }
    if (!t.ghost) {
      const g = this.makeCard('ghost');
      g.isPickable = false;
      g.receiveShadows = false;
      g.parent = this.parent;
      const m = t.group.mesh.material!.clone('ghost') as PBRMaterial;
      m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
      g.material = m;
      t.ghost = g;
      this.placeGhost(t);
    }
    t.ghost.material!.alpha = t.alpha;
    t.ghost.setEnabled(t.visible);
  }

  /** Rewrites the batches that changed (and all of them after a turn). Call once a frame. */
  flush(): void {
    const turned = Math.abs(this.yaw - this.yawApplied) > 1e-4 || Number.isNaN(this.yawApplied);
    if (turned) {
      this.yawApplied = this.yaw;
      for (const t of this.groups.values()) t.dirty = true;
      for (const g of this.groups.values()) for (const t of g.members) if (t.ghost) t.ghost.rotation.y = this.yaw;
    }
    Quaternion.RotationYawPitchRollToRef(this.yaw, 0, 0, Q);
    for (const g of this.groups.values()) {
      if (!g.dirty) continue;
      g.dirty = false;
      let fresh = false;
      if (!g.data || g.data.length !== g.members.length * 16) {
        g.data = new Float32Array(g.members.length * 16);
        fresh = true;
      }
      const buf = g.data;
      g.members.forEach((t, i) => {
        if (!t.visible || t.ghost) {
          buf.set(zero, i * 16);
          return;
        }
        S.set(t.w * t.scale, t.h * t.scale, 1);
        T.set(t.x, t.y, t.z);
        Matrix.ComposeToRef(S, Q, T, M);
        M.copyToArray(buf, i * 16);
      });
      if (fresh) g.mesh.thinInstanceSetBuffer('matrix', buf, 16, false);
      else g.mesh.thinInstanceBufferUpdated('matrix');
    }
  }
}
