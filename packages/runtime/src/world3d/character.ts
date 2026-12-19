/**
 * A figure in the world: a root the scene moves, a yaw node that turns to its heading, and an `animate` the game calls
 * every frame with what the figure is doing. Figures are built from primitives (people, monsters) or from rigged models.
 */
import '@babylonjs/core/Rendering/outlineRenderer.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import type { Material } from '@babylonjs/core/Materials/material.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Anim } from '../anim';
import { M } from './build';
import { K } from './ctx';
import { lodLevelOf } from './characterLod';

/**
 * Some figure textures are flat and pale. Each opaque textured material gets a small glow (kept low so the PBR shading still
 * models the form; it was 0.32 when the look was hand-painted) of its own colour (its base texture used as the emissive map): shadowed sides keep their hue
 * instead of going grey, and the figure reads against the pale cobbles. Materials that already glow are left alone.
 */
export const LIFT = { strength: 0.14, roughnessMin: 0.4 };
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

const HIT_TINT = new Color3(1, 0.97, 0.92);
const WIND_TINT = new Color3(1, 0.28, 0.16);
const RIM = new Color3(1, 0.93, 0.7);
/** How far the rim stands off the body, in the model's own units. */
const RIM_WIDTH = 0.012;

export class Character3D {
  readonly root: TransformNode;
  /** Everything that turns to face a heading. */
  readonly yaw: TransformNode;
  meshes: { mesh: AbstractMesh; mat: Material | null }[] = [];
  /** Meshes grouped by LOD level (0 detailed, 1 half, 2 far); empty when the model has only one mesh. */
  private lods: { mesh: AbstractMesh; mat: Material | null }[][] = [];
  private lod = 0;
  heading = 0;
  private flashMode: 'none' | 'hit' | 'wind' = 'none';
  /** Called by the owner when the figure is taken out of the world. */
  onDispose: (() => void) | null = null;
  /** Set by the builder: freezes or resumes the figure's animation clips. */
  onSleep: ((on: boolean) => void) | null = null;
  private asleep = false;

  /** A figure far outside the view is hidden and its clips frozen, so it costs the scene nothing. */
  get sleeping(): boolean {
    return this.asleep;
  }

  setSleeping(on: boolean): void {
    if (on === this.asleep) return;
    this.asleep = on;
    this.onSleep?.(on);
  }

  constructor(public animate: (a: Anim, c: Character3D) => void) {
    const scene = K().scene;
    this.root = new TransformNode('figure', scene);
    this.yaw = new TransformNode('yaw', scene);
    this.yaw.parent = this.root;
  }

  /** Registers every mesh under the yaw node, for flashes, the rim and LOD switching. */
  collect(brighten = true): void {
    this.meshes = this.yaw.getChildMeshes(false).map((mesh) => ({ mesh, mat: mesh.material }));
    for (const e of this.meshes) {
      const m = brighten ? lift(e.mat) : e.mat;
      if (m && m !== e.mat) {
        e.mat = m;
        e.mesh.material = m;
      }
      e.mesh.isPickable = false;
      e.mesh.receiveShadows = true;
    }
    // Models exported with a LOD chain carry LOD0/LOD1/LOD2 meshes sharing the same skeleton: show one at a time.
    const groups: { mesh: AbstractMesh; mat: Material | null }[][] = [];
    const extrasLod = (node: { metadata?: unknown } | null): unknown =>
      (node?.metadata as { gltf?: { extras?: { lod?: unknown } } } | undefined)?.gltf?.extras?.lod;
    for (const e of this.meshes) {
      // gltfpack keeps the LOD name/extras on a wrapper node above the mesh; older exports put it on the mesh node.
      const level = lodLevelOf(e.mesh.name, extrasLod(e.mesh), e.mesh.parent?.name, extrasLod(e.mesh.parent));
      while (groups.length <= level) groups.push([]);
      groups[level].push(e);
    }
    this.lods = groups.length > 1 ? groups : [];
    this.lod = 0;
    if (this.lods.length > 1) this.applyLod();
  }

  /** Whether the model has a LOD chain. */
  get hasLods(): boolean {
    return this.lods.length > 1;
  }

  /** Choose the LOD level (0 fine … 2 far); the scene picks it from the figure's screen height. */
  setLod(level: number): void {
    if (this.lods.length <= 1) return;
    const lv = Math.max(0, Math.min(this.lods.length - 1, level));
    if (lv === this.lod) return;
    this.lod = lv;
    this.applyLod();
  }

  /** The meshes of the active LOD (or every mesh for single-LOD models). */
  private active(): { mesh: AbstractMesh; mat: Material | null }[] {
    return this.lods.length > 1 ? (this.lods[this.lod] ?? []) : this.meshes;
  }

  private applyLod(): void {
    for (let i = 0; i < this.lods.length; i++) for (const e of this.lods[i]) e.mesh.setEnabled(i === this.lod);
    this.applyEffects();
  }

  /** Flash colour and rim belong to the visible meshes only; called again when the LOD changes. */
  private applyEffects(): void {
    for (const { mesh } of this.active()) {
      mesh.renderOverlay = this.flashMode !== 'none';
      if (this.flashMode !== 'none') {
        mesh.overlayColor = this.flashMode === 'hit' ? HIT_TINT : WIND_TINT;
        mesh.overlayAlpha = this.flashMode === 'hit' ? 0.55 : 0.26;
      }
      mesh.outlineColor = RIM;
      mesh.outlineWidth = RIM_WIDTH;
      mesh.renderOutline = this.outlined;
    }
  }

  setFlash(mode: 'none' | 'hit' | 'wind'): void {
    if (mode === this.flashMode) return;
    this.flashMode = mode;
    // A wash of colour over the figure's own shading: it stays readable instead of turning into a flat silhouette.
    this.applyEffects();
  }

  private outlined = false;
  /** A light rim around the whole figure, so someone standing behind a faded tree or roof still reads as someone. */
  setOutline(on: boolean): void {
    if (on === this.outlined) return;
    this.outlined = on;
    // An outline drawn round the mesh itself: a glow layer washed over the whole figure and blurred it.
    this.applyEffects();
  }

  dispose(): void {
    this.onDispose?.();
    for (const e of this.meshes) K().shapes.uncast(e.mesh);
    this.root.dispose(false, false);
  }
}
