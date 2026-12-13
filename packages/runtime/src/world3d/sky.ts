/**
 * Clouds for the 3D world, seen only by the shadows they drift over the ground; over an area where it rains the shadows
 * are bigger. There are no cloud bodies: from the game's high camera they were big grey balls over the playfield. The sky
 * is endless: a grid of cloud cells moves with the wind and only the cells near the camera get a shadow from a small pool.
 */
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { canvasTexture } from '@starlight/render-babylon/world/index';
import { add, group } from './build';
import { K } from './ctx';
import { softShadowCanvas } from './weather';

const CELL = 15;
const RADIUS = 46;
const POOL = 64;
const WIND = 0.7; // tiles per second, towards +x

const h01 = (a: number, b: number, c: number) => {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const CLOUD_ALPHA = 0.2;

interface Cloud {
  shadow: AbstractMesh;
  key: string;
}

export class Sky3D {
  private readonly root: TransformNode;
  private readonly pool: Cloud[] = [];
  private readonly live = new Map<string, Cloud>();
  private t = 0;
  private readonly shadowMat: PBRMaterial;

  /** Cloud shadows are a faint patch by day and all but gone under the moon. */
  setNight(night: number): void {
    this.shadowMat.alpha = CLOUD_ALPHA * (1 - night * 0.8);
  }

  constructor(parent: TransformNode) {
    const kit = K();
    this.root = group(parent);
    // a soft, round shadow (dark in the middle, fading out), not a hard-edged disc
    const shadowMat = new PBRMaterial('cloudshadow', kit.scene);
    const soft = canvasTexture(kit.scene, softShadowCanvas());
    soft.hasAlpha = true;
    shadowMat.albedoTexture = soft;
    shadowMat.useAlphaFromAlbedoTexture = true;
    shadowMat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    shadowMat.alpha = CLOUD_ALPHA;
    shadowMat.roughness = 1;
    shadowMat.metallic = 0;
    shadowMat.backFaceCulling = false;
    shadowMat.unlit = true;
    this.shadowMat = shadowMat;
    const card = CreatePlane('cloudcard', { size: 2, sideOrientation: Mesh.DOUBLESIDE }, kit.scene);
    card.isVisible = false;
    for (let i = 0; i < POOL; i++) {
      const shadow = card.clone(`cs${i}`);
      shadow.isVisible = true;
      shadow.material = shadowMat;
      shadow.rotation.x = Math.PI / 2;
      shadow.isPickable = false;
      shadow.receiveShadows = false;
      shadow.setEnabled(false);
      add(this.root, shadow);
      this.pool.push({ shadow, key: '' });
    }
  }

  /**
   * @param cover 0..1 how cloudy the sky is in general
   * @param storm 0..1 at a spot: how much it rains there (dark, big clouds)
   * @param fx, fz where the camera looks (tiles)
   */
  update(dt: number, cover: number, storm: (x: number, z: number) => number, fx: number, fz: number): void {
    this.t += dt;
    const shift = WIND * this.t;
    const need = new Set<string>();
    const i0 = Math.floor((fx - RADIUS - shift) / CELL);
    const i1 = Math.floor((fx + RADIUS - shift) / CELL);
    const j0 = Math.floor((fz - RADIUS) / CELL);
    const j1 = Math.floor((fz + RADIUS) / CELL);
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const u = (i + 0.15 + h01(i, j, 1) * 0.7) * CELL;
        const z = (j + 0.15 + h01(i, j, 2) * 0.7) * CELL;
        const x = u + shift;
        if ((x - fx) ** 2 + (z - fz) ** 2 > RADIUS * RADIUS) continue;
        const s = storm(x, z);
        if (h01(i, j, 3) < Math.max(cover * 0.8, s)) need.add(`${i},${j}`);
      }
    }
    for (const [k, c] of this.live) {
      if (need.has(k)) continue;
      c.shadow.setEnabled(false);
      this.live.delete(k);
    }
    for (const k of need) {
      let c = this.live.get(k);
      if (!c) {
        c = this.pool.find((p) => !p.shadow.isEnabled(false));
        if (!c) continue;
        c.key = k;
        this.live.set(k, c);
        c.shadow.setEnabled(true);
      }
      const [i, j] = k.split(',').map(Number);
      const u = (i + 0.15 + h01(i, j, 1) * 0.7) * CELL;
      const z = (j + 0.15 + h01(i, j, 2) * 0.7) * CELL;
      const x = u + shift;
      const big = 1 + storm(x, z) * 0.5;
      c.shadow.position.set(x + 2, 0.04, z + 2);
      c.shadow.scaling.set(7.5 * big, 5.2 * big, 1); // a flat plane turned to lie on the ground: its own x and y
    }
  }
}
