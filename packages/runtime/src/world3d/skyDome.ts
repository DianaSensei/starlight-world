/**
 * The sky for the third-person camera: a gradient dome that always surrounds the camera, from a hazy horizon band up to
 * the zenith. It takes the horizon colour of the hour (the same colour the distance fog fades to, so hills melt into
 * the sky with no seam). Not drawn for the 2.5D camera, which looks down and never sees the horizon.
 */
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { Scene } from '@babylonjs/core/scene.js';

const ZENITH = { day: 0x3f78d4, dusk: 0x3a3f8f, night: 0x0b1030 };
const hex3 = (h: number): [number, number, number] => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (t: number): number => t * t * (3 - 2 * t);

/** The zenith colour for a night value (0 day, 1 night; dusk in between), as 0..255 channels. */
export function zenithAt(night: number): [number, number, number] {
  return night < 0.5 ? mix(hex3(ZENITH.day), hex3(ZENITH.dusk), night * 2) : mix(hex3(ZENITH.dusk), hex3(ZENITH.night), (night - 0.5) * 2);
}

/** Colour of the sky at `elev` (0 horizon … 1 zenith): a hazy band at the horizon that deepens toward the zenith. */
export function skyColour(horizon: [number, number, number], zenith: [number, number, number], elev: number): [number, number, number] {
  return mix(horizon, zenith, smooth(Math.min(1, Math.max(0, (elev - 0.0) / 0.32))));
}

export class SkyDome {
  private readonly mesh: Mesh;
  private readonly tex: DynamicTexture;
  private key = -1;

  constructor(scene: Scene) {
    this.mesh = CreateSphere('skyDome', { diameter: 700, segments: 16, sideOrientation: Mesh.BACKSIDE }, scene);
    this.mesh.infiniteDistance = true;
    this.mesh.isPickable = false;
    this.mesh.applyFog = false;
    this.mesh.alwaysSelectAsActiveMesh = true;
    this.tex = new DynamicTexture('skyGradient', { width: 4, height: 256 }, scene, false, Texture.BILINEAR_SAMPLINGMODE);
    this.tex.wrapU = Texture.CLAMP_ADDRESSMODE;
    this.tex.wrapV = Texture.CLAMP_ADDRESSMODE;
    const m = new StandardMaterial('skyDome', scene);
    m.disableLighting = true;
    m.diffuseColor = Color3.Black();
    m.specularColor = Color3.Black();
    m.emissiveTexture = this.tex;
    m.disableDepthWrite = true;
    m.backFaceCulling = false;
    m.fogEnabled = false;
    this.mesh.material = m;
    this.mesh.setEnabled(false);
  }

  /** Show for the perspective camera; repaint the gradient when the hour moved enough to see. */
  update(visible: boolean, night: number, horizon: number): void {
    if (this.mesh.isEnabled() !== visible) this.mesh.setEnabled(visible);
    if (!visible) return;
    const key = Math.round(night * 64) * 1e8 + horizon;
    if (key === this.key) return;
    this.key = key;
    const ctx = this.tex.getContext();
    const h = hex3(horizon);
    const z = zenithAt(night);
    const H = 256;
    for (let y = 0; y < H; y++) {
      // v runs from the top of the texture (zenith) down to the bottom (nadir); the sphere's equator is the middle row
      const lat = 1 - (y / (H - 1)) * 2; // +1 zenith … -1 nadir
      const c = skyColour(h, z, Math.max(0, lat));
      ctx.fillStyle = `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
      ctx.fillRect(0, y, 4, 1);
    }
    this.tex.update(false);
  }

  dispose(): void {
    this.mesh.material?.dispose();
    this.tex.dispose();
    this.mesh.dispose();
  }
}
