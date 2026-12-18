/**
 * The land beyond the edge of the map. The painted map ends in a straight line; past it used to lie one flat green sheet.
 * Now the ground goes on as the same meadow, fades into the haze with distance, rises into low hills on the far sides
 * (the sides the camera looks away to) and carries a belt of simple trees. The trees are one mesh per kind drawn with
 * thin instances, so the whole forest is two draw calls, and they stand only where they cannot hide the map: the camera
 * looks along -x -z, so a tree at x < 0 or z < 0 hides only land that is outside the map too.
 */
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { hash2 } from '../sprites';
import { cleanTreeMesh, type CleanKind } from './cleanTrees';

/** How far the land goes on past the map, tiles. */
const REACH = 80;
/** Grid step of the ground, tiles. */
const STEP = 2;
/** Unit vector from the ground towards the sun (the sun runs the other way: towards +x, down, and a little towards +z). */
const SUN_TO: [number, number, number] = (() => {
  const l = Math.hypot(0.88, 0.4, 0.3);
  return [-0.88 / l, 0.4 / l, -0.3 / l];
})();
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const smooth = (v: number): number => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
/** Smooth value noise in [0, 1]. */
function noise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
const fbm = (x: number, y: number): number => noise(x / 16, y / 16) * 0.65 + noise(x / 6.5 + 31, y / 6.5 + 17) * 0.35;

export interface Edge {
  /** Height of the land at (x, z) past the map: 0 at the map's edge and on the near sides. */
  heightAt(x: number, z: number): number;
}

/** Distance from (x, z) to the map's rectangle, 0 inside it. */
export const outsideMap = (x: number, z: number, width: number, height: number): number => Math.hypot(Math.max(0, -x, x - (width - 1)), Math.max(0, -z, z - (height - 1)));

/**
 * Height of the land past the map's edge. 1 on the far sides (x or z well below the map's origin), 0 on the near ones:
 * hills there would hide the map from the camera.
 */
export function edgeHeight(x: number, z: number, width: number, height: number): number {
  const far = Math.max(smooth((-x - 1) / 7), smooth((-z - 1) / 7));
  const d = outsideMap(x, z, width, height);
  const f = far * smooth((d - 3) / 16); // a long, gentle rise: no wall at the seam with the map
  // Three ridges one behind the other, each taller than the one in front, with a hollow between them: from the village
  // they read as layers that the haze then pales one by one. The ridge lines wander with noise so none is a straight wall.
  const wob = 5 * (noise(x / 23 + 3, z / 23 + 8) - 0.5);
  const dd = d + wob;
  const ridge = (at: number, w: number, h: number): number => h * Math.exp(-(((dd - at) / w) ** 2));
  const base = 0.8 + 1.6 * fbm(x, z) ** 1.3;
  const prof = base + ridge(13, 6, 3.2) + ridge(34, 8, 8.5) + ridge(60, 12, 14);
  return f * prof * (0.75 + 0.5 * fbm(x * 1.7 + 11, z * 1.7 + 4));
}

/**
 * Builds the apron and the tree belt under `parent`. `apron` is the ground material of the land past the map (its colour is
 * tinted by the hour and it may glow); `under` is a plain sheet below the map itself, for the places where the painted
 * ground is see-through, so nothing that glows shows through the map. Vertex colours multiply `apron`, so the meadow near
 * the map is brighter and the far land cooler and hazier.
 */
export function buildEdge(
  scene: Scene,
  parent: TransformNode,
  under: PBRMaterial,
  apron: PBRMaterial,
  treeMat: PBRMaterial,
  width: number,
  height: number,
  real?: { has(name: string): boolean; forest(name: string, trees: { x: number; y: number; z: number; h: number; ry: number }[]): boolean },
): Edge {
  const outside = (x: number, z: number): number => outsideMap(x, z, width, height);
  const heightAt = (x: number, z: number): number => edgeHeight(x, z, width, height);

  // ---- the ground: one grid, vertex colours carry the meadow-to-haze fade ----
  const x0 = -REACH;
  const z0 = -REACH;
  const nx = Math.ceil((width + 2 * REACH) / STEP);
  const nz = Math.ceil((height + 2 * REACH) / STEP);
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3);
  const col = new Float32Array((nx + 1) * (nz + 1) * 4);
  const idx: number[] = [];
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = x0 + i * STEP;
      const z = z0 + j * STEP;
      const v = j * (nx + 1) + i;
      const d = outside(x, z);
      const y = heightAt(x, z) - 0.02;
      pos[v * 3] = x;
      pos[v * 3 + 1] = y;
      pos[v * 3 + 2] = z;
      // near the map: the map's own meadow; far away: cooler, paler, a little darker (haze), with patches of tone
      const t = smooth(d / 55);
      const patch = (0.85 + 0.3 * noise(x / 9 + 5, z / 9 + 9)) * (0.92 + 0.16 * noise(x / 2.6 + 17, z / 2.6 + 3)); // broad patches and a finer grain, like the meadow it joins
      const hill = clamp01(y / 6);
      // the sun's light baked in, exaggerated: the sun runs nearly along the northern slopes, so the plain lighting leaves them flat
      const e = 1;
      const gx = (edgeHeight(x + e, z, width, height) - edgeHeight(x - e, z, width, height)) / (2 * e);
      const gz = (edgeHeight(x, z + e, width, height) - edgeHeight(x, z - e, width, height)) / (2 * e);
      const nl = (-gx * SUN_TO[0] + SUN_TO[1] - gz * SUN_TO[2]) / Math.hypot(gx, 1, gz) / SUN_TO[1]; // 1 on level ground
      const shade = 1 + (0.58 + 0.42 * Math.max(0, Math.min(1.6, nl)) - 1) * smooth((d - 2) / 12); // level with the map at the seam, shaded further out
      const lift = 0.85 + 0.3 * hill; // crests catch more light, hollows stay dim
      const k = shade * lift;
      col[v * 4] = (1.25 - 0.4 * t) * patch * k;
      col[v * 4 + 1] = (1.4 - 0.4 * t) * patch * k;
      col[v * 4 + 2] = (0.72 + 0.43 * t) * patch * (0.7 + 0.3 * k); // the map's meadow is yellow-green: less blue at the seam, cooler with distance
      col[v * 4 + 3] = 1;
    }
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      // a cell wholly under the map is left to the plain sheet below
      const cx0 = x0 + i * STEP;
      const cz0 = z0 + j * STEP;
      if (cx0 >= 0 && cx0 + STEP <= width - 1 && cz0 >= 0 && cz0 + STEP <= height - 1) continue;
      const a = j * (nx + 1) + i;
      const b = a + 1;
      const c = a + nx + 1;
      const e = c + 1;
      idx.push(a, b, c, b, e, c);
    }
  }
  const nor = new Float32Array(pos.length);
  VertexData.ComputeNormals(pos, idx, nor);
  const ground = new Mesh('apron', scene);
  const vd = new VertexData();
  vd.positions = pos;
  vd.indices = idx;
  vd.normals = nor;
  vd.colors = col;
  vd.applyToMesh(ground);
  ground.material = apron;
  ground.receiveShadows = false;
  ground.isPickable = false;
  ground.parent = parent;

  const sheet = new Mesh('apron.under', scene);
  const sv = new VertexData();
  sv.positions = [-1, -0.02, -1, width, -0.02, -1, width, -0.02, height, -1, -0.02, height];
  sv.indices = [0, 1, 2, 0, 2, 3];
  sv.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
  // the same tone as the apron at the seam: the map's outer ring is part see-through and shows this sheet
  sv.colors = [1.25, 1.4, 0.72, 1, 1.25, 1.4, 0.72, 1, 1.25, 1.4, 0.72, 1, 1.25, 1.4, 0.72, 1];
  sv.applyToMesh(sheet);
  sheet.material = under;
  sheet.receiveShadows = false;
  sheet.isPickable = false;
  sheet.parent = parent;

  // ---- the tree belt ----
  const kinds: CleanKind[] = ['oak', 'pine'];
  const lists: number[][] = [[], []];
  const colors: number[][] = [[], []];
  const CELL = 2.6;
  const m = new Matrix();
  const q = new Quaternion();
  const sc = new Vector3();
  const p = new Vector3();
  // Within REAL_REACH of the map the forest is the village's own scanned trees, so the edge does not change style
  // where the eye is; beyond it the cheap low-poly belt stands in for the far treeline.
  const REAL_REACH = 26;
  const realKinds = [['tree_real_oak', 'tree_real_birch'], ['tree_real_pine', 'tree_real_fir']];
  const realLists = new Map<string, { x: number; y: number; z: number; h: number; ry: number }[]>();
  for (let gz = Math.floor(z0 / CELL); gz * CELL < height + REACH * 0.6; gz++) {
    for (let gx = Math.floor(x0 / CELL); gx * CELL < width + REACH * 0.6; gx++) {
      const x = (gx + hash2(gx * 3 + 1, gz * 5 + 2)) * CELL;
      const z = (gz + hash2(gx * 7 + 3, gz * 11 + 4)) * CELL;
      if (x > -2.5 && z > -2.5) continue; // near sides: a tree there would hide the map
      const d = outside(x, z);
      if (d < 2.5 || d > 46) continue;
      const dens = noise(x / 11 + 3, z / 11 + 8); // clumps of forest with glades between
      if (dens < 0.36 + 0.3 * smooth((d - 24) / 22)) continue;
      const r = hash2(gx * 13 + 7, gz * 17 + 9);
      const k = dens > 0.58 ? (r < 0.65 ? 1 : 0) : r < 0.35 ? 1 : 0;
      const h = (1.5 + 1.4 * hash2(gx * 19 + 5, gz * 23 + 1)) * (0.8 + 0.4 * dens);
      if (real && d < REAL_REACH) {
        const names = realKinds[k];
        const name = names[Math.floor(hash2(gx * 37 + 9, gz * 41 + 3) * 997) % names.length];
        if (real.has(name)) {
          const full = (k === 1 ? 4.6 : 3.8) * (0.7 + 0.7 * hash2(gx * 43 + 1, gz * 47 + 8)) * (0.85 + 0.3 * dens);
          const list = realLists.get(name) ?? [];
          list.push({ x, y: heightAt(x, z) - 0.05, z, h: full, ry: hash2(gx + 40, gz + 41) * 6.28 });
          realLists.set(name, list);
          continue;
        }
      }
      sc.set(h, h, h);
      Quaternion.RotationYawPitchRollToRef(hash2(gx + 40, gz + 41) * 6.28, 0, 0, q);
      p.set(x, heightAt(x, z) - 0.05, z);
      Matrix.ComposeToRef(sc, q, p, m);
      lists[k].push(...m.toArray());
      const t = smooth(d / 52);
      const shade = 0.78 + 0.35 * hash2(gx * 29 + 2, gz * 31 + 6);
      // lighter and softer than the village's own trees, and bluer with distance: they read as a far treeline, not as props
      colors[k].push(2.3 * shade * (1 - 0.3 * t), 2.4 * shade * (1 - 0.08 * t), 2.3 * shade * (1 + 0.15 * t), 1);
    }
  }
  for (const [name, list] of realLists) real?.forest(name, list);
  kinds.forEach((kind, k) => {
    if (!lists[k].length) return;
    const tree = cleanTreeMesh(scene, kind);
    tree.name = `edge.${kind}`;
    tree.material = treeMat;
    tree.parent = parent;
    tree.isPickable = false;
    tree.receiveShadows = false;
    tree.alwaysSelectAsActiveMesh = true;
    tree.thinInstanceSetBuffer('matrix', new Float32Array(lists[k]), 16, true);
    tree.thinInstanceSetBuffer('color', new Float32Array(colors[k]), 4, true);
  });
  return { heightAt };
}
