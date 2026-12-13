/**
 * Warm pools of light on the ground round every lamp, door and fire after dark. The engine can only light a few real
 * point lights at once, so these are painted: one soft disc per light, added onto whatever lies under it.
 */
import { Constants } from '@babylonjs/core/Engines/constants.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { canvasTexture } from '@starlight/render-babylon/world/index';

export interface Pool {
  x: number;
  y: number;
  z: number;
  /** Across, in tiles. */
  size: number;
}

function disc(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  // added to the picture, so black is nothing
  fade.addColorStop(0, '#ffb45e');
  fade.addColorStop(0.4, '#8a5424');
  fade.addColorStop(0.75, '#2a1608');
  fade.addColorStop(1, '#000000');
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  return c;
}

export class LightPools {
  private readonly mesh: Mesh;
  private readonly mat: StandardMaterial;

  constructor(scene: Scene, parent: TransformNode) {
    this.mat = new StandardMaterial('pools', scene);
    this.mat.disableLighting = true;
    this.mat.emissiveTexture = canvasTexture(scene, disc(), {});
    this.mat.diffuseColor = Color3.Black();
    this.mat.specularColor = Color3.Black();
    this.mat.alphaMode = Constants.ALPHA_ADD;
    this.mat.alpha = 0.99; // below one: drawn blended, over the ground
    this.mat.disableDepthWrite = true;
    this.mat.backFaceCulling = false;
    this.mesh = CreateGround('pools', { width: 1, height: 1 }, scene);
    this.mesh.material = this.mat;
    this.mesh.parent = parent;
    this.mesh.isPickable = false;
    this.mesh.alwaysSelectAsActiveMesh = true;
    this.mesh.setEnabled(false);
  }

  private count = 0;

  set(list: readonly Pool[]): void {
    const data: number[] = [];
    for (const p of list) data.push(...Matrix.Compose(new Vector3(p.size, 1, p.size), Quaternion.Identity(), new Vector3(p.x, p.y, p.z)).asArray());
    this.count = list.length;
    if (!list.length) return;
    this.mesh.thinInstanceSetBuffer('matrix', new Float32Array(data), 16, false);
    this.mesh.thinInstanceRefreshBoundingInfo(true);
  }

  /** `night` 0..1, `flicker` a small wobble around 1. */
  update(night: number, flicker: number): void {
    const k = Math.max(0, night - 0.1) * 1.25 * flicker;
    this.mesh.setEnabled(this.count > 0 && k > 0.02);
    this.mat.emissiveTexture!.level = k;
  }
}
