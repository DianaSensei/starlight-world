/**
 * Weather on the things that stand on the ground (houses, trees, fences, props): rain darkens them and makes
 * them glossy, snow whitens them with a cold glow. The materials are the props' own, so nothing is added to the
 * scene; each one remembers its first colour and roughness and is eased toward the weather and back.
 */
import { Container3D, Material3D, Mesh3D } from '@pixi/3d';
import { Color } from 'pixi.js';
import type { GroundWeatherTarget } from './weather3d';

interface Tracked {
  mat: Material3D;
  rgb: [number, number, number];
  rough: number;
  emissive: boolean;
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const SNOW: [number, number, number] = [0.9, 0.94, 1];
const WET_DARK = 0.72;

export class SurfaceWeather {
  private readonly seen = new Set<Material3D>();
  private readonly list: Tracked[] = [];
  private applied = { wet: 0, snow: 0 };

  /** Start following every material under `root` (call once for each prop that is built). */
  track(root: Container3D): void {
    const walk = (n: Container3D): void => {
      const mesh = n as unknown as Mesh3D;
      const mat = mesh.material as Material3D | undefined;
      if (mat && !this.seen.has(mat) && mat.alphaMode !== 'blend' && mat.baseColor !== undefined) {
        this.seen.add(mat);
        const [r, g, b] = new Color(mat.baseColor as never).toArray();
        const rgb: [number, number, number] = [r, g, b];
        this.list.push({ mat, rgb, rough: mat.roughness, emissive: !!mat.emissive && mat.emissive.strength === 0 });
      }
      for (const ch of n.children as Container3D[]) walk(ch);
    };
    walk(root);
  }

  /** Follow the (already eased) ground weather. Cheap when nothing changed. */
  update(level: GroundWeatherTarget): void {
    const wet = Math.min(1, level.wet);
    const snow = Math.min(1, level.snow);
    if (Math.abs(wet - this.applied.wet) < 0.01 && Math.abs(snow - this.applied.snow) < 0.01) return;
    this.applied = { wet, snow };
    for (const t of this.list) {
      const dark = mix(1, WET_DARK, wet);
      const s = snow * 0.55;
      t.mat.baseColor = [mix(t.rgb[0] * dark, SNOW[0], s), mix(t.rgb[1] * dark, SNOW[1], s), mix(t.rgb[2] * dark, SNOW[2], s)] as never;
      if (t.emissive && t.mat.emissive) t.mat.emissive.strength = snow * 0.35;
      t.mat.roughness = mix(t.rough, Math.min(t.rough, 0.42), wet);
    }
  }
}
