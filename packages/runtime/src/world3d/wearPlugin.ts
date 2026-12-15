/**
 * Worn surfaces (the high graphics tier). Afterlight's rooms look real because nothing in them is clean: paint is
 * patchy, the foot of every wall is dirty, rain has left streaks down the plaster and the tiles have a grain that catches
 * the low sun. The props here are painted flat or with smooth Tripo textures, so this ages them in the shader, with no
 * new pictures to load:
 *
 * - broad patches where the paint or wood is lighter or darker, and a fine grain on top;
 * - dirt splashed up the bottom of everything that stands on the ground (the ground's real height comes from a small
 *   height map, so a house on a hill is dirty at its own foot, not at sea level);
 * - streaks running down the walls;
 * - tops bleached a little by the sun;
 * - a fine relief: the grain also tilts the surface normal, so a wall in low sun shows its texture.
 *
 * All of it is in world space, so two barrels side by side are not dirty in the same places. The strength is the same
 * for every material and modest: the painted look is kept, only the "brand new plastic" is taken off.
 */
import type { Material } from '@babylonjs/core/Materials/material.js';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase.js';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer.js';
import { Constants } from '@babylonjs/core/Engines/constants.js';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js';
import { RegisterClass } from '@babylonjs/core/Misc/typeStore.js';
import type { Scene } from '@babylonjs/core/scene.js';

/** How strong the wear is (0 none, 1 the tuned look). `?wear=0.5` in the address overrides it (to compare). */
export const WEAR = { amount: 1 };

let ground: RawTexture | null = null;
/** min height, height range, 1 / (map width + 1), 1 / (map height + 1) */
const groundInfo = [0, 1, 1, 1];

/** The ground's height at the map's grid corners, as a small texture the shader reads to find each surface's foot. */
export function setWearGround(scene: Scene, w: number, h: number, heightAt: (x: number, z: number) => number): void {
  const nx = w + 1;
  const nz = h + 1;
  const hs = new Float32Array(nx * nz);
  let lo = Infinity;
  let hi = -Infinity;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const v = heightAt(i - 0.5, j - 0.5);
      hs[j * nx + i] = v;
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
  }
  const range = Math.max(1e-3, hi - lo);
  const px = new Uint8Array(nx * nz * 4);
  for (let k = 0; k < hs.length; k++) {
    // two bytes of height: the ground is smooth and the dirt line is only a few tenths of a tile tall
    const q = Math.round(((hs[k] - lo) / range) * 65535);
    px[k * 4] = q >> 8;
    px[k * 4 + 1] = q & 255;
    px[k * 4 + 3] = 255;
  }
  ground?.dispose();
  // nearest: two packed bytes cannot be filtered; the shader blends the four corners itself
  ground = RawTexture.CreateRGBATexture(px, nx, nz, scene, false, false, Constants.TEXTURE_NEAREST_SAMPLINGMODE);
  ground.wrapU = ground.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE;
  groundInfo[0] = lo;
  groundInfo[1] = range;
  groundInfo[2] = nx;
  groundInfo[3] = nz;
}

class WearPlugin extends MaterialPluginBase {
  constructor(mat: Material) {
    super(mat, 'Wear', 150, { WEAR: false });
    this._enable(true);
  }

  override prepareDefines(defines: Record<string, unknown>): void {
    defines.WEAR = !!ground;
  }

  override getClassName(): string {
    return 'WearPlugin';
  }

  override isReadyForSubMesh(): boolean {
    return !ground || ground.isReady();
  }

  override getSamplers(samplers: string[]): void {
    samplers.push('wearGround');
  }

  override getUniforms(): { ubo: { name: string; size: number; type: string }[]; fragment: string } {
    return {
      ubo: [
        { name: 'wearInfo', size: 4, type: 'vec4' },
        { name: 'wearAmount', size: 1, type: 'float' },
      ],
      fragment: 'uniform vec4 wearInfo;\nuniform float wearAmount;',
    };
  }

  override bindForSubMesh(ub: UniformBuffer): void {
    ub.updateFloat4('wearInfo', groundInfo[0], groundInfo[1], groundInfo[2], groundInfo[3]);
    ub.updateFloat('wearAmount', WEAR.amount);
    if (ground) ub.setTexture('wearGround', ground);
  }

  override getCustomCode(shader: string): Record<string, string> | null {
    if (shader !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef WEAR
uniform sampler2D wearGround;
float wrHash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float wrNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wrHash(i), wrHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(wrHash(i + vec3(0.0, 1.0, 0.0)), wrHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(wrHash(i + vec3(0.0, 0.0, 1.0)), wrHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(wrHash(i + vec3(0.0, 1.0, 1.0)), wrHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
float wrGroundAt(vec2 cell) {
  vec4 t = texelFetch(wearGround, ivec2(clamp(cell, vec2(0.0), wearInfo.zw - 1.0)), 0);
  return wearInfo.x + (t.r * 255.0 * 256.0 + t.g * 255.0) / 65535.0 * wearInfo.y;
}
float wrGround(vec2 xz) {
  vec2 c = xz + 0.5;
  vec2 i = floor(c);
  vec2 f = c - i;
  return mix(mix(wrGroundAt(i), wrGroundAt(i + vec2(1.0, 0.0)), f.x), mix(wrGroundAt(i + vec2(0.0, 1.0)), wrGroundAt(i + vec2(1.0, 1.0)), f.x), f.y);
}
#endif`,
      // after the normal and the albedo are known, before any light (the sky's included) is worked out
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `
#ifdef WEAR
{
  vec3 wp = vPositionW;
  float k = wearAmount;
  float patches = wrNoise(wp * 1.1) * 0.6 + wrNoise(wp * 2.7 + 7.3) * 0.4;
  float grain = wrNoise(wp * 13.0);
  float up = normalW.y;
  float wall = 1.0 - abs(up);
  float h = wp.y - wrGround(wp.xz);
  float foot = (1.0 - smoothstep(0.0, 0.5 + 0.25 * patches, h)) * smoothstep(-0.05, 0.05, h + 0.05);
  float streak = smoothstep(0.58, 0.92, wrNoise(vec3(wp.x * 5.0 + wp.z * 3.0, wp.y * 0.45, wp.z * 5.0 - wp.x * 2.0))) * wall * smoothstep(0.1, 0.6, h);
  vec3 a = surfaceAlbedo;
  float lum = dot(a, vec3(0.299, 0.587, 0.114));
  a *= 1.0 + k * (0.2 * (patches - 0.5) + 0.12 * (grain - 0.5));
  // dirt: darker and pulled toward a brown earth
  a = mix(a, a * vec3(0.62, 0.52, 0.4), k * (0.75 * foot + 0.35 * streak));
  // sun-bleached tops
  a = mix(a, vec3(lum) * vec3(1.06, 1.03, 0.98), k * 0.16 * max(up, 0.0) * patches);
  surfaceAlbedo = max(a, vec3(0.0));
  // relief: the grain's slope tilts the normal a little
  vec3 q = wp * 7.0;
  float n0 = wrNoise(q);
  vec3 g = vec3(wrNoise(q + vec3(0.25, 0.0, 0.0)), wrNoise(q + vec3(0.0, 0.25, 0.0)), wrNoise(q + vec3(0.0, 0.0, 0.25))) - n0;
  g -= normalW * dot(g, normalW);
  normalW = normalize(normalW - k * 0.55 * g);
}
#endif`,
    };
  }
}

// Cloning a material re-creates its plugins by class name.
RegisterClass('BABYLON.WearPlugin', WearPlugin);

/** Ages a material (once). */
export function worn(mat: PBRMaterial): void {
  if (mat.pluginManager?.getPlugin('Wear')) return;
  new WearPlugin(mat);
}
