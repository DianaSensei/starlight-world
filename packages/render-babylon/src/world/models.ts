/**
 * GLB models of the world (the KayKit packs, the village pack, the nature set), loaded once and placed many times.
 * Models arrive as plain URLs emitted by the bundler (and, for the realistic characters, served from the characters/ folder).
 *
 * Two kinds of file: a single model (`fit`, `instantiate`), and a pack with one model per glTF scene (`pick`, by scene
 * name). Babylon loads only the default scene of a file, so a pack is rewritten on load to one scene holding every
 * model as a root node named after its scene.
 */
import '@babylonjs/loaders/glTF/index.js';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import { AnimationGroup } from '@babylonjs/core/Animations/animationGroup.js';
import type { Skeleton } from '@babylonjs/core/Bones/skeleton.js';
import type { AssetContainer } from '@babylonjs/core/assetContainer.js';
import { Material } from '@babylonjs/core/Materials/material.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Node } from '@babylonjs/core/node.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { useLocalMeshoptDecoder } from '../meshopt.js';
import { glbBytes, oneScene } from './glb.js';
import { MAX_LIGHTS_PER_MATERIAL } from './palette.js';

/**
 * glTF stores skin joints and weights as bytes. WebGPU takes vertex formats literally and the shader reads floats,
 * so a skinned mesh loaded with byte buffers fails pipeline validation and draws nothing: widen them once, here.
 */
function widenSkin(m: AbstractMesh): void {
  for (const kind of [VertexBuffer.MatricesIndicesKind, VertexBuffer.MatricesWeightsKind, VertexBuffer.MatricesIndicesExtraKind, VertexBuffer.MatricesWeightsExtraKind]) {
    const vb = m.getVertexBuffer?.(kind);
    if (!vb || vb.type === VertexBuffer.FLOAT) continue;
    const data = vb.getFloatData(m.getTotalVertices());
    if (data) m.setVerticesData(kind, data instanceof Float32Array ? data : new Float32Array(data), false, vb.getSize());
  }
}

export interface Size {
  x: number;
  y: number;
  z: number;
  min: Vector3;
  max: Vector3;
}

const boundsOf = (root: TransformNode): Size => {
  root.computeWorldMatrix(true);
  const { min, max } = root.getHierarchyBoundingVectors(true);
  return { x: max.x - min.x, y: max.y - min.y, z: max.z - min.z, min, max };
};

/**
 * Fades one placed model. Copies share the loaded materials (1,200 trees with private material sets would cost
 * ~90 MB of heap); only while this one is faded do its meshes get private clones, and they go back to the shared
 * ones when it is opaque again.
 */
export class FadeHandle {
  private own: (Material | null)[] | null = null;
  private a = 1;
  /** For walls: while faded only the outer faces are drawn, or the far side of the room still hides whoever is behind. */
  oneSided = false;
  private readonly meshes: AbstractMesh[];
  private readonly shared: (Material | null)[];
  constructor(root: TransformNode) {
    this.meshes = root.getChildMeshes(false);
    this.shared = this.meshes.map((m) => m.material);
  }
  get empty(): boolean {
    return this.meshes.length === 0;
  }
  get alpha(): number {
    return this.a;
  }
  /** Whether private clones are in use right now. */
  get isOwn(): boolean {
    return this.own !== null;
  }
  /** Sets the opacity; fully opaque puts the shared materials back. Materials whose name starts with `solid` stay opaque. */
  set(alpha: number, solid?: string): void {
    this.a = alpha;
    if (alpha >= 0.999) {
      if (this.own) {
        this.meshes.forEach((m, i) => (m.material = this.shared[i]));
        this.own = null;
      }
      return;
    }
    if (!this.own) {
      const clones = new Map<Material, Material>();
      this.own = this.shared.map((sm) => {
        if (!sm) return null;
        let c = clones.get(sm);
        if (!c) clones.set(sm, (c = sm.clone(`${sm.name}~fade`) ?? sm));
        return c;
      });
      this.meshes.forEach((m, i) => (m.material = this.own![i]));
    }
    for (const c of new Set(this.own)) {
      if (!c || (solid && c.name.startsWith(solid))) {
        if (c) (c.alpha = 1), (c.disableDepthWrite = false);
        if (c instanceof PBRMaterial) c.transparencyMode = PBRMaterial.PBRMATERIAL_OPAQUE;
        continue;
      }
      c.alpha = alpha;
      // A see-through thing must not fill the depth buffer, or whoever stands behind it is cut out all the same.
      c.disableDepthWrite = true;
      if (this.oneSided) c.backFaceCulling = true;
      if (c instanceof PBRMaterial) c.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    }
  }
}

/** One instance of a rigged model. */
export interface Rig {
  root: TransformNode;
  skeletons: Skeleton[];
  groups: Map<string, AnimationGroup>;
  id: string;
}

/** Anything that hands out clips by name. */
export interface ClipSourceLike {
  get(name: string): AnimationGroup | undefined;
}

/** A model placed in the world, with the handle that fades it. */
export interface Placed {
  root: TransformNode;
  fade: FadeHandle;
}

export class Models {
  private readonly boxes = new Map<string, AssetContainer>();
  private readonly packs = new Set<string>();
  private readonly loading = new Map<string, Promise<boolean>>();
  private readonly sizes = new Map<string, Size>();
  private serial = 0;

  constructor(
    readonly scene: Scene,
    private readonly shadows: ShadowGenerator | null,
  ) {
    useLocalMeshoptDecoder();
  }

  /** Loads one file under `key`; a pack (one model per scene) is flagged. Resolves false when it fails: the game then keeps its hand-built shape. */
  load(key: string, src: string, o: { pack?: boolean } = {}): Promise<boolean> {
    let p = this.loading.get(key);
    if (!p) {
      p = (async () => {
        try {
          let buf = await glbBytes(src);
          if (o.pack) buf = oneScene(buf);
          const c = await LoadAssetContainerAsync(new Uint8Array(buf), this.scene, { pluginExtension: '.glb', pluginOptions: { gltf: { animationStartMode: 0 } } });
          for (const m of c.materials) {
            if (m instanceof PBRMaterial) m.maxSimultaneousLights = MAX_LIGHTS_PER_MATERIAL;
            // a right-handed scene culls glTF triangles the wrong way round
            if (m.backFaceCulling) m.sideOrientation = Material.CounterClockWiseSideOrientation;
          }
          for (const m of c.meshes) widenSkin(m as AbstractMesh);
          this.boxes.set(key, c);
          if (o.pack) this.packs.add(key);
          return true;
        } catch (e) {
          console.warn(`[starlight-world] model "${key}" unavailable`, e);
          return false;
        }
      })();
      this.loading.set(key, p);
    }
    return p;
  }

  /** Whether a file (and, for a pack, the model `name`) is loaded. */
  has(key: string, name?: string): boolean {
    const c = this.boxes.get(key);
    if (!c) return false;
    return name === undefined || !this.packs.has(key) || !!this.find(c, name);
  }

  private find(c: AssetContainer, name: string): Node | undefined {
    return c.getNodes().find((n) => n.name === name && (n.parent === null || n.parent.name === '__root__'));
  }

  /** A fresh copy of a single-model file (or, for a pack, of the model named `name`). Its materials are shared with every other copy. */
  instantiate(key: string, name?: string): TransformNode | null {
    const c = this.boxes.get(key);
    if (!c) return null;
    const id = `${key}${name ? `.${name}` : ''}#${this.serial++}`;
    if (name !== undefined) {
      const src = this.find(c, name);
      return src ? ((src as TransformNode).clone(id, null) as TransformNode | null) : null;
    }
    const inst = c.instantiateModelsToScene((n) => `${n}:${id}`, false, { doNotInstantiate: true });
    return (inst.rootNodes[0] as TransformNode | undefined) ?? null;
  }

  /** A rigged model of its own: root, skeletons and its own copy of every clip (names without the instance suffix). */
  rig(key: string, o: { cloneMaterials?: boolean } = {}): Rig | null {
    const c = this.boxes.get(key);
    if (!c) return null;
    const id = `${key}#${this.serial++}`;
    const inst = c.instantiateModelsToScene((n) => `${n}:${id}`, o.cloneMaterials ?? false, { doNotInstantiate: true });
    const root = inst.rootNodes[0] as TransformNode | undefined;
    if (!root) return null;
    const groups = new Map<string, AnimationGroup>();
    for (const g of inst.animationGroups) {
      g.stop();
      groups.set(g.name.replace(`:${id}`, ''), g);
    }
    return { root, skeletons: inst.skeletons, groups, id };
  }

  /**
   * The clips of one file (a shared clip set) as a source of clips for a character of another file: each clip is
   * rebuilt on demand with its tracks pointing at the character's joints of the same name.
   */
  retarget(clipsKey: string, rig: Rig): ClipSourceLike {
    const clips = this.boxes.get(clipsKey);
    const joints = new Map<string, TransformNode>();
    for (const n of rig.root.getDescendants(false)) {
      const i = n.name.lastIndexOf(':');
      joints.set(i < 0 ? n.name : n.name.slice(0, i), n as TransformNode);
    }
    const made = new Map<string, AnimationGroup>();
    return {
      get: (name) => {
        let g = made.get(name);
        if (!g && clips) {
          const src = clips.animationGroups.find((x) => x.name === name);
          if (!src) return undefined;
          g = new AnimationGroup(`${name}:${rig.id}`, this.scene);
          for (const t of src.targetedAnimations) {
            const target = joints.get((t.target as { name: string }).name);
            if (target) g.addTargetedAnimation(t.animation.clone(), target);
          }
          g.stop();
          made.set(name, g);
        }
        return g;
      },
    };
  }

  /** The size of a model before any scaling (measured once per model). */
  sizeOf(key: string, name?: string): Size | null {
    const k = `${key}/${name ?? ''}`;
    let s = this.sizes.get(k);
    if (!s) {
      const probe = this.instantiate(key, name);
      if (!probe) return null;
      s = boundsOf(probe);
      this.sizes.set(k, s);
      probe.dispose(false, false);
    }
    return s;
  }

  /**
   * One model scaled so its height (or the larger of its width and depth) is `target` tiles, turned `ry`, centred over
   * the origin with its lowest point on the ground. Null when it is not loaded.
   */
  fit(key: string, target: number, by: 'height' | 'width' = 'height', ry = 0, name?: string): Placed | null {
    const model = this.instantiate(key, name);
    if (!model) return null;
    const b = this.sizeOf(key, name) ?? boundsOf(model);
    const k = target / Math.max(1e-6, by === 'height' ? b.y : Math.max(b.x, b.z));
    const holder = new TransformNode('fit', this.scene);
    const inner = new TransformNode('fit.in', this.scene);
    inner.parent = holder;
    inner.scaling.setAll(k);
    inner.rotation.y = ry;
    model.parent = inner;
    model.position.set(model.position.x - (b.min.x + b.max.x) / 2, model.position.y - b.min.y, model.position.z - (b.min.z + b.max.z) / 2);
    this.cast(holder);
    return { root: holder, fade: new FadeHandle(holder) };
  }

  /** A model of a pack, at the pack's own scale and origin. */
  pick(key: string, name: string): Placed | null {
    const m = this.instantiate(key, name);
    if (!m) return null;
    const holder = new TransformNode('pick', this.scene);
    m.parent = holder;
    this.cast(holder);
    return { root: holder, fade: new FadeHandle(holder) };
  }

  /** The model shows its shadow and receives the sun's. */
  cast(root: TransformNode): void {
    for (const m of root.getChildMeshes(false)) {
      m.receiveShadows = true;
      m.isPickable = false;
      this.shadows?.addShadowCaster(m, false);
    }
  }

  /** Removes a placed model for good (its shared materials and geometry stay). */
  release(root: TransformNode): void {
    for (const m of root.getChildMeshes(false)) this.shadows?.removeShadowCaster(m);
    root.dispose(false, false);
  }
}
