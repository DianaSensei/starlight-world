/**
 * A figure in the world: a root the scene moves, a yaw node that turns to its heading, and an `animate` the game calls
 * every frame with what the figure is doing. Figures are built from primitives (people, monsters) or from rigged models.
 */
import { HighlightLayer } from '@babylonjs/core/Layers/highlightLayer.js';
import '@babylonjs/core/Layers/effectLayerSceneComponent.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import type { Material } from '@babylonjs/core/Materials/material.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Anim } from '../anim';
import { M } from './build';
import { K } from './ctx';

/**
 * Tripo textures are painted flat and pale, and the ACES curve flattens them further. Each opaque textured material
 * gets a small glow of its own colour (its base texture used as the emissive map): shadowed sides keep their hue
 * instead of going grey, and the figure reads against the pale cobbles. Materials that already glow are left alone.
 */
export const LIFT = { strength: 0.32, roughnessMin: 0.5 };
const lifted = new WeakMap<Material, Material>();
function lift(m: Material | null): Material | null {
  if (!m) return m;
  const done = lifted.get(m);
  if (done) return done;
  let out: Material = m;
  if (m instanceof PBRMaterial && m.albedoTexture && m.transparencyMode !== PBRMaterial.PBRMATERIAL_ALPHABLEND && !m.emissiveTexture && m.emissiveIntensity * (m.emissiveColor.r + m.emissiveColor.g + m.emissiveColor.b) === 0) {
    const c = m.clone(`${m.name}~lift`);
    c.emissiveTexture = m.albedoTexture;
    c.metadata = { ...(m.metadata ?? {}), lift: true }; // a tint, not a light: the glow layer must not pick it up
    c.emissiveColor = Color3.White();
    c.emissiveIntensity = LIFT.strength;
    c.roughness = Math.max(m.roughness ?? 1, LIFT.roughnessMin);
    out = c;
  }
  lifted.set(m, out);
  return out;
}

const RIM = new Color3(1, 0.93, 0.7);
const layers = new WeakMap<object, HighlightLayer>();
/** One highlight layer for the scene: a thin stroke, just enough to notice, at half resolution (a blur size of 0.5 drew a halo about four times as wide). */
function rimLayer(): HighlightLayer {
  const scene = K().scene;
  let l = layers.get(scene);
  if (!l) {
    l = new HighlightLayer('rim', scene, { blurHorizontalSize: 0.15, blurVerticalSize: 0.15, mainTextureRatio: 0.5, isStroke: true });
    l.innerGlow = false;
    layers.set(scene, l);
  }
  return l;
}

export class Character3D {
  readonly root: TransformNode;
  /** Everything that turns to face a heading. */
  readonly yaw: TransformNode;
  meshes: { mesh: AbstractMesh; mat: Material | null }[] = [];
  heading = 0;
  private flashMode: 'none' | 'hit' | 'wind' = 'none';
  /** Called by the owner when the figure is taken out of the world. */
  onDispose: (() => void) | null = null;

  constructor(public animate: (a: Anim, c: Character3D) => void) {
    const scene = K().scene;
    this.root = new TransformNode('figure', scene);
    this.yaw = new TransformNode('yaw', scene);
    this.yaw.parent = this.root;
  }

  /** Registers every mesh under the yaw node so flashes can swap materials. */
  collect(): void {
    this.meshes = this.yaw.getChildMeshes(false).map((mesh) => ({ mesh, mat: mesh.material }));
    for (const e of this.meshes) {
      const m = lift(e.mat);
      if (m && m !== e.mat) {
        e.mat = m;
        e.mesh.material = m;
      }
      e.mesh.isPickable = false;
      e.mesh.receiveShadows = true;
    }
  }

  setFlash(mode: 'none' | 'hit' | 'wind'): void {
    if (mode === this.flashMode) return;
    this.flashMode = mode;
    const m = mode === 'hit' ? M({ baseColor: 0xffffff, emissive: { color: 0xffffff, strength: 1.4 } }) : mode === 'wind' ? M({ baseColor: 0xff7060, emissive: { color: 0xff3020, strength: 1.2 } }) : null;
    for (const e of this.meshes) e.mesh.material = m ?? e.mat;
  }

  private outlined = false;
  /** A light rim around the whole figure, so someone standing behind a faded tree or roof still reads as someone. */
  setOutline(on: boolean): void {
    if (on === this.outlined) return;
    this.outlined = on;
    const hl = rimLayer();
    for (const e of this.meshes) {
      if (on) {
        if (e.mesh.getClassName() === 'Mesh') hl.addMesh(e.mesh as Mesh, RIM, true);
      } else hl.removeMesh(e.mesh as Mesh);
    }
  }

  dispose(): void {
    this.onDispose?.();
    for (const e of this.meshes) K().shapes.uncast(e.mesh);
    this.root.dispose(false, false);
  }
}
