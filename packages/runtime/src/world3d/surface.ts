/**
 * Weather on the things that stand on the ground (houses, trees, fences, props): rain darkens them and makes them
 * glossy, snow whitens them with a cold glow and lies snow on every surface that faces up (see snowPlugin). The materials are the
 * props' own, so nothing is added to the scene; each material remembers its first colour and roughness
 * and is eased toward the weather and back.
 */
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import type { Color3 } from '@babylonjs/core/Maths/math.color.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { rgb } from '@starlight/render-babylon/world/index';
import { setSnowLevel, snowy } from './snowPlugin';
import { worn } from './wearPlugin';
import type { GroundWeatherTarget } from './weather';

interface Tracked {
  mat: PBRMaterial;
  color: Color3;
  rough: number;
  /** Takes a cold glow in snow (it had none of its own). */
  glows: boolean;
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const SNOW: [number, number, number] = [0.9, 0.94, 1];
const WET_DARK = 0.72;

export class SurfaceWeather {
  private readonly seen = new Set<PBRMaterial>();
  private readonly list: Tracked[] = [];
  private applied = { wet: 0, snow: 0 };
  /** Age the surfaces too (the high graphics tier; see wearPlugin). Cut-out leaves and things that glow are left alone. */
  wear = false;

  /** Start following every material under `root` (call once for each prop that is built). */
  track(root: TransformNode): void {
    for (const mesh of root.getChildMeshes(false)) {
      const mat = mesh.material;
      if (!(mat instanceof PBRMaterial) || this.seen.has(mat) || mat.transparencyMode === PBRMaterial.PBRMATERIAL_ALPHABLEND) continue;
      this.seen.add(mat);
      snowy(mat);
      if (this.wear && mat.transparencyMode !== PBRMaterial.PBRMATERIAL_ALPHATEST && !mat.emissiveTexture && mat.emissiveIntensity * (mat.emissiveColor.r + mat.emissiveColor.g + mat.emissiveColor.b) === 0) worn(mat);
      const glows = !!(mat.metadata as { palette?: boolean } | null)?.palette && !mat.emissiveTexture && mat.emissiveIntensity * (mat.emissiveColor.r + mat.emissiveColor.g + mat.emissiveColor.b) === 0;
      this.list.push({ mat, color: mat.albedoColor.clone(), rough: mat.roughness ?? 1, glows });
      if (glows) {
        mat.emissiveColor = rgb(0xdfe9ff);
        mat.emissiveIntensity = 0;
      }
    }
  }

  /** Where the roughness pass stands (list.length: idle) and the wetness it is applying. */
  private cursor = Number.MAX_SAFE_INTEGER;
  private roughWet = 0;
  /**
   * Materials whose roughness is set per frame. Writing a PBR material's roughness marks it dirty and costs a few ms in
   * the next draw (with a few hundred materials every 4 frames that was 20 ms hitches), so it changes in steps of a
   * quarter, one material a frame: the gloss follows the rain within seconds without a hitch.
   * (The colour is a plain uniform and follows the weather at once.)
   */
  private static readonly SLICE = 1;

  /** Follow the (already eased) ground weather. Cheap when nothing changed. */
  update(level: GroundWeatherTarget): void {
    const wet = Math.min(1, level.wet);
    const snow = Math.min(1, level.snow);
    setSnowLevel(snow);
    if (Math.abs(wet - this.applied.wet) >= 0.01 || Math.abs(snow - this.applied.snow) >= 0.01) {
      this.applied = { wet, snow };
      const dark = mix(1, WET_DARK, wet);
      const s = snow * 0.2;
      for (const t of this.list) {
        t.mat.albedoColor.set(mix(t.color.r * dark, SNOW[0], s), mix(t.color.g * dark, SNOW[1], s), mix(t.color.b * dark, SNOW[2], s));
        if (t.glows) t.mat.emissiveIntensity = snow * 0.35;
      }
    }
    const step = Math.round(wet * 4) / 4;
    if (this.cursor >= this.list.length && step !== this.roughWet) {
      this.roughWet = step;
      this.cursor = 0;
    }
    if (this.cursor >= this.list.length) return;
    const end = Math.min(this.list.length, this.cursor + SurfaceWeather.SLICE);
    for (let i = this.cursor; i < end; i++) {
      const t = this.list[i];
      t.mat.roughness = mix(t.rough, Math.min(t.rough, 0.42), this.roughWet);
    }
    this.cursor = end;
  }
}
