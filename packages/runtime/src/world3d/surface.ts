/**
 * Weather on the things that stand on the ground (houses, trees, fences, props): rain darkens them and makes them
 * glossy, snow whitens them with a cold glow and lays a cap of snow on roofs, crowns and rocks. The materials are the
 * props' own, so nothing is added to the scene except the caps; each material remembers its first colour and roughness
 * and is eased toward the weather and back.
 */
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import type { Color3 } from '@babylonjs/core/Maths/math.color.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { rgb, sphere } from '@starlight/render-babylon/world/index';
import { K } from './ctx';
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

export class SurfaceWeather {
  private readonly caps: { mesh: AbstractMesh; rx: number; ry: number; rz: number }[] = [];
  private capsApplied = -1;
  private readonly seen = new Set<PBRMaterial>();
  private readonly list: Tracked[] = [];
  private applied = { wet: 0, snow: 0 };

  /** Adds a cap of snow on top of a house, tree or rock (hidden until it snows). Call after `track`, with `root` already placed. */
  addCap(root: TransformNode, kind: string): void {
    const spec = CAPS[kind];
    if (!spec) return;
    root.computeWorldMatrix(true);
    const b = root.getHierarchyBoundingVectors(true);
    const at = root.position;
    const min = { x: b.min.x - at.x, y: b.min.y - at.y, z: b.min.z - at.z };
    const max = { x: b.max.x - at.x, y: b.max.y - at.y, z: b.max.z - at.z };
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
    const kit = K();
    const mat = kit.palette.custom({ baseColor: 0xe6f0ff, roughness: 0.9, emissive: { color: 0xdfe9ff, strength: 0.06 } });
    const mesh = kit.shapes.put(root, sphere(1), mat, (min.x + max.x) / 2, max.y - (max.y - min.y) * spec.drop, (min.z + max.z) / 2, { shadow: false });
    mesh.scaling.set(rx, 0.0001, rz);
    mesh.setEnabled(false);
    this.caps.push({ mesh, rx, ry: spec.thick, rz });
  }

  /** Start following every material under `root` (call once for each prop that is built). */
  track(root: TransformNode): void {
    for (const mesh of root.getChildMeshes(false)) {
      const mat = mesh.material;
      if (!(mat instanceof PBRMaterial) || this.seen.has(mat) || mat.transparencyMode === PBRMaterial.PBRMATERIAL_ALPHABLEND) continue;
      this.seen.add(mat);
      const glows = !!(mat.metadata as { palette?: boolean } | null)?.palette && !mat.emissiveTexture && mat.emissiveIntensity * (mat.emissiveColor.r + mat.emissiveColor.g + mat.emissiveColor.b) === 0;
      this.list.push({ mat, color: mat.albedoColor.clone(), rough: mat.roughness ?? 1, glows });
      if (glows) {
        mat.emissiveColor = rgb(0xdfe9ff);
        mat.emissiveIntensity = 0;
      }
    }
  }

  /** Follow the (already eased) ground weather. Cheap when nothing changed. */
  update(level: GroundWeatherTarget): void {
    const wet = Math.min(1, level.wet);
    const snow = Math.min(1, level.snow);
    if (Math.abs(snow - this.capsApplied) >= 0.01) {
      this.capsApplied = snow;
      const grow = Math.max(0, (snow - 0.15) / 0.85);
      for (const c of this.caps) {
        c.mesh.setEnabled(grow > 0.01);
        c.mesh.scaling.set(c.rx, Math.max(0.0001, c.ry * grow), c.rz);
      }
    }
    if (Math.abs(wet - this.applied.wet) < 0.01 && Math.abs(snow - this.applied.snow) < 0.01) return;
    this.applied = { wet, snow };
    for (const t of this.list) {
      const dark = mix(1, WET_DARK, wet);
      const s = snow * 0.55;
      t.mat.albedoColor.set(mix(t.color.r * dark, SNOW[0], s), mix(t.color.g * dark, SNOW[1], s), mix(t.color.b * dark, SNOW[2], s));
      if (t.glows) t.mat.emissiveIntensity = snow * 0.35;
      t.mat.roughness = mix(t.rough, Math.min(t.rough, 0.42), wet);
    }
  }
}
