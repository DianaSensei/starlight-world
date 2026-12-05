/**
 * Weather on the things that stand on the ground (houses, trees, fences, props): rain darkens them and makes
 * them glossy, snow whitens them with a cold glow. The materials are the props' own, so nothing is added to the
 * scene; each one remembers its first colour and roughness and is eased toward the weather and back.
 */
import { Container3D, Material3D, Mesh3D, SphereGeometry } from '@pixi/3d';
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

/** What gets a cap of snow, and where: how wide it is as a share of the thing's width, how thick in tiles, and how far down from the top it sits (share of height). */
const CAPS: Record<string, { w: number; thick: number; drop: number }> = {
  house: { w: 0.5, thick: 0.28, drop: 0.12 },
  barn: { w: 0.5, thick: 0.3, drop: 0.12 },
  coop: { w: 0.5, thick: 0.18, drop: 0.12 },
  mill: { w: 0.42, thick: 0.2, drop: 0.1 },
  sawmill: { w: 0.5, thick: 0.18, drop: 0.12 },
  kiln: { w: 0.42, thick: 0.15, drop: 0.1 },
  smokehouse: { w: 0.5, thick: 0.18, drop: 0.12 },
  dairy: { w: 0.5, thick: 0.18, drop: 0.12 },
  tree: { w: 0.34, thick: 0.2, drop: 0.2 },
  rock: { w: 0.4, thick: 0.1, drop: 0.12 },
};
const capGeometry = new SphereGeometry({ radius: 1 });
const capMaterial = new Material3D({ baseColor: [0.9, 0.94, 1] as never, roughness: 0.9, metallic: 0, emissive: { color: 0xdfe9ff, strength: 0.06 } });

export class SurfaceWeather {
  private readonly caps: { mesh: Mesh3D; rx: number; ry: number; rz: number }[] = [];
  private capsApplied = -1;

  /** Adds a cap of snow on top of a house, tree or rock (hidden until it snows). Call after `track`. */
  addCap(root: Container3D, kind: string): void {
    const spec = CAPS[kind];
    if (!spec) return;
    let min: { x: number; y: number; z: number };
    let max: { x: number; y: number; z: number };
    try {
      const b = (root as unknown as { getLocalBounds(): { min: typeof min; max: typeof max } }).getLocalBounds();
      min = b.min;
      max = b.max;
    } catch {
      return;
    }
    const w = max.x - min.x;
    const d = max.z - min.z;
    if (!(w > 0.2) || !(d > 0.2) || !Number.isFinite(max.y)) return;
    // Snow lies along the ridge of a roof: long on the longer side, narrow across it (a round cap would read as a white disc).
    const long = Math.max(w, d);
    const short = Math.min(w, d);
    const alongX = w >= d;
    const rLong = long * spec.w * 0.9;
    const rShort = short * spec.w * (kind === 'tree' || kind === 'rock' ? 1 : 0.5);
    const rx = alongX ? rLong : rShort;
    const rz = alongX ? rShort : rLong;
    const mesh = new Mesh3D({ geometry: capGeometry, material: capMaterial, castShadow: false, receiveShadow: false });
    mesh.position.set((min.x + max.x) / 2, max.y - (max.y - min.y) * spec.drop, (min.z + max.z) / 2);
    mesh.scale.set(rx, 0.0001, rz);
    mesh.visible = false;
    root.addChild(mesh);
    this.caps.push({ mesh, rx, ry: spec.thick, rz });
  }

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
    if (Math.abs(snow - this.capsApplied) >= 0.01) {
      this.capsApplied = snow;
      const grow = Math.max(0, (snow - 0.15) / 0.85);
      for (const c of this.caps) {
        c.mesh.visible = grow > 0.01;
        c.mesh.scale.set(c.rx, Math.max(0.0001, c.ry * grow), c.rz);
      }
    }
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
