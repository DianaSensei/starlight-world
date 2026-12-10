/**
 * Primitive shapes for the hand-built props. Units are tiles, +Y up, every shape centred on its own origin. Each
 * (shape, material, casts-a-shadow) is built once; every other use is an instance of it, so all the boards of all the
 * houses in view are drawn in one call per material.
 */
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { CreateCapsule } from '@babylonjs/core/Meshes/Builders/capsuleBuilder.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import { CreateIcoSphere } from '@babylonjs/core/Meshes/Builders/icoSphereBuilder.js';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import type { Material } from '@babylonjs/core/Materials/material.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';

export interface Shape {
  key: string;
  make(scene: Scene): Mesh;
}

export const box = (w: number, h: number, d: number): Shape => ({ key: `box${w},${h},${d}`, make: (s) => CreateBox('box', { width: w, height: h, depth: d }, s) });
export const cyl = (rt: number, rb: number, h: number, seg = 12): Shape => ({ key: `cyl${rt},${rb},${h},${seg}`, make: (s) => CreateCylinder('cyl', { diameterTop: rt * 2, diameterBottom: rb * 2, height: h, tessellation: seg }, s) });
export const cone = (r: number, h: number, seg = 8): Shape => ({ key: `cone${r},${h},${seg}`, make: (s) => CreateCylinder('cone', { diameterTop: 0, diameterBottom: r * 2, height: h, tessellation: seg }, s) });
export const sphere = (r: number): Shape => ({ key: `sph${r}`, make: (s) => CreateSphere('sph', { diameter: r * 2, segments: 10 }, s) });
/** A faceted ball; `detail` 0 is 20 faces, 1 is 80. */
export const ico = (r: number, detail = 1): Shape => ({ key: `ico${r},${detail}`, make: (s) => CreateIcoSphere('ico', { radius: r, subdivisions: detail + 1, flat: true }, s) });
/** A capsule: a cylinder `h` long with a hemisphere of radius `r` on each end. */
export const cap = (r: number, h: number): Shape => ({ key: `cap${r},${h}`, make: (s) => CreateCapsule('cap', { radius: r, height: h + 2 * r, tessellation: 10, capSubdivisions: 4 }, s) });
/** A square card standing up (in the XY plane), lit and visible from both sides. */
export const quad = (size: number): Shape => ({ key: `quad${size}`, make: (s) => CreatePlane('quad', { size, sideOrientation: Mesh.DOUBLESIDE }, s) });

export interface PutOptions {
  /** Turn about the vertical axis, radians. */
  ry?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  /** Casts a shadow (default true). */
  shadow?: boolean;
  /** Its own mesh instead of an instance, so its material can be swapped (a figure that flashes). */
  own?: boolean;
}

export class Shapes {
  private readonly masters = new Map<string, Mesh>();
  /** Where unused masters wait: far below the world, never in view. */
  constructor(
    readonly scene: Scene,
    private readonly shadows: ShadowGenerator | null,
  ) {}

  private master(shape: Shape, material: Material, casts: boolean): Mesh {
    const key = `${shape.key}|${material.uniqueId}|${casts ? 1 : 0}`;
    let m = this.masters.get(key);
    if (!m) {
      m = shape.make(this.scene);
      m.material = material;
      m.receiveShadows = true;
      m.position.y = -1000;
      m.isPickable = false;
      this.masters.set(key, m);
      if (casts) this.shadows?.addShadowCaster(m);
    }
    return m;
  }

  /** Makes a mesh (a skinned model, say) cast the sun's shadow. */
  casts(mesh: AbstractMesh): void {
    this.shadows?.addShadowCaster(mesh, false);
  }

  uncast(mesh: AbstractMesh): void {
    this.shadows?.removeShadowCaster(mesh);
  }

  /** One shape with a material at (x, y, z) under `parent`. Rotation is euler radians (x, y, z), set after the call. */
  put(parent: TransformNode, shape: Shape, material: Material, x: number, y: number, z: number, o: PutOptions = {}): AbstractMesh {
    const master = this.master(shape, material, o.shadow ?? true);
    const inst = o.own ? master.clone('o') : master.createInstance('i');
    if (o.own) {
      inst.position.y = 0;
      inst.isVisible = true;
      inst.receiveShadows = true;
      if (o.shadow ?? true) this.shadows?.addShadowCaster(inst, false);
    }
    inst.parent = parent;
    inst.position.set(x, y, z);
    if (o.ry) inst.rotation.y = o.ry;
    if (o.sx !== undefined || o.sy !== undefined || o.sz !== undefined) inst.scaling.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
    inst.isPickable = false;
    return inst;
  }
}
