/**
 * The hand-painted meadow: tufts of curved blades and small five-petal flowers as real meshes, sharp at every zoom
 * where the painted ground texture is too coarse to hold up.
 */
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import type { Scene } from '@babylonjs/core/scene.js';

/** A small deterministic sequence, so every build of a mesh is the same. */
const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

interface Shape {
  positions: number[];
  colors: number[];
  indices: number[];
}

/** Adds a point shaded `light` times the material's colour. */
function point(s: Shape, x: number, y: number, z: number, light: number): number {
  s.positions.push(x, y, z);
  s.colors.push(light, light, light, 1);
  return s.positions.length / 3 - 1;
}

/** Every face is lit as if it were the ground: a blade never turns black because it faces away from the sun. */
function mesh(name: string, scene: Scene, s: Shape): Mesh {
  const data = new VertexData();
  data.positions = s.positions;
  data.colors = s.colors;
  data.indices = s.indices;
  data.normals = s.positions.map((_, i) => (i % 3 === 1 ? 1 : 0));
  const m = new Mesh(name, scene);
  data.applyToMesh(m);
  m.isVisible = false;
  m.position.y = -1000;
  m.isPickable = false;
  return m;
}

/** Eight blades bending out from one foot, dark at the root and light at the tip. */
export function tuftMesh(scene: Scene): Mesh {
  const rnd = seeded(77);
  const s: Shape = { positions: [], colors: [], indices: [] };
  for (let b = 0; b < 8; b++) {
    const a = (b / 8) * Math.PI * 2 + rnd() * 0.6;
    const h = 0.14 + rnd() * 0.14;
    const lean = 0.06 + rnd() * 0.1;
    const w = 0.028 + rnd() * 0.014;
    const [dx, dz, sx, sz] = [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a)];
    const at = (t: number, side: number, light: number): number => {
      const out = 0.03 + lean * t * t;
      return point(s, dx * out + sx * side * w * (1 - t), h * t, dz * out + sz * side * w * (1 - t), light);
    };
    const [a0, b0, a1, b1, tip] = [at(0, -1, 0.62), at(0, 1, 0.62), at(0.55, -1, 0.95), at(0.55, 1, 0.95), at(1, 0, 1.22)];
    s.indices.push(a0, b0, b1, a0, b1, a1, a1, b1, tip);
  }
  return mesh('tuft', scene, s);
}

/** Five rounded petals lying open, a little above the grass. */
export function flowerMesh(scene: Scene): Mesh {
  const s: Shape = { positions: [], colors: [], indices: [] };
  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * Math.PI * 2;
    const at = (r: number, turn: number, y: number, light: number) => point(s, Math.cos(a + turn) * r, y, Math.sin(a + turn) * r, light);
    const [root, left, end, right] = [at(0.016, 0, 0.15, 0.75), at(0.078, -0.42, 0.165, 1), at(0.112, 0, 0.17, 1.15), at(0.078, 0.42, 0.165, 1)];
    s.indices.push(root, left, end, root, end, right);
  }
  return mesh('flower', scene, s);
}

/** The flower's round middle. */
export function budMesh(scene: Scene): Mesh {
  const s: Shape = { positions: [], colors: [], indices: [] };
  const top = point(s, 0, 0.19, 0, 1.2);
  const ring = Array.from({ length: 7 }, (_, i) => point(s, Math.cos((i / 7) * 6.2832) * 0.037, 0.172, Math.sin((i / 7) * 6.2832) * 0.037, 0.85));
  ring.forEach((v, i) => s.indices.push(top, v, ring[(i + 1) % 7]));
  return mesh('bud', scene, s);
}
