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
    const [a0, b0, a1, b1, tip] = [at(0, -1, 0.62), at(0, 1, 0.62), at(0.55, -1, 0.88), at(0.55, 1, 0.88), at(1, 0, 1.02)];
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

/** A clump of tall straight leaves standing at the water's edge. */
export function reedMesh(scene: Scene): Mesh {
  const rnd = seeded(31);
  const s: Shape = { positions: [], colors: [], indices: [] };
  for (let b = 0; b < 9; b++) {
    const a = rnd() * Math.PI * 2;
    const foot = rnd() * 0.12;
    const [x, z] = [Math.cos(a) * foot, Math.sin(a) * foot];
    const h = 0.32 + rnd() * 0.28;
    const lean = 0.03 + rnd() * 0.09;
    // wide across the screen: the camera looks along -x -z
    const w = 0.022;
    const at = (t: number, side: number, light: number): number =>
      point(s, x + Math.cos(a) * lean * t * t + side * w * (1 - t * 0.6), h * t, z + Math.sin(a) * lean * t * t - side * w * (1 - t * 0.6), light);
    const [a0, b0, a1, b1, tip] = [at(0, -1, 0.6), at(0, 1, 0.6), at(0.65, -1, 0.95), at(0.65, 1, 0.95), at(1, 0, 1.2)];
    s.indices.push(a0, b0, b1, a0, b1, a1, a1, b1, tip);
  }
  return mesh('reed', scene, s);
}

/** The brown heads of the reeds, on their stalks. */
export function cattailMesh(scene: Scene): Mesh {
  const s: Shape = { positions: [], colors: [], indices: [] };
  for (const [x, z, h] of [[0.02, -0.03, 0.62], [-0.07, 0.05, 0.5], [0.09, 0.04, 0.44]]) {
    const ring = (y: number, r: number, light: number): number[] =>
      Array.from({ length: 6 }, (_, i) => point(s, x + Math.cos((i / 6) * 6.2832) * r, y, z + Math.sin((i / 6) * 6.2832) * r, light));
    const rings = [ring(0, 0.006, 0.7), ring(h - 0.14, 0.006, 0.8), ring(h - 0.12, 0.03, 0.85), ring(h - 0.01, 0.03, 1.15), ring(h + 0.05, 0.004, 1.2)];
    for (let k = 0; k + 1 < rings.length; k++)
      for (let i = 0; i < 6; i++) {
        const j = (i + 1) % 6;
        s.indices.push(rings[k][i], rings[k][j], rings[k + 1][j], rings[k][i], rings[k + 1][j], rings[k + 1][i]);
      }
  }
  return mesh('cattail', scene, s);
}

/** A lily pad lying on the water: a disc with its notch. */
export function lilyMesh(scene: Scene): Mesh {
  const s: Shape = { positions: [], colors: [], indices: [] };
  const mid = point(s, 0, 0.03, 0, 1.2);
  const rim = Array.from({ length: 12 }, (_, i) => {
    const a = 0.35 + (i / 11) * (Math.PI * 2 - 0.7);
    return point(s, Math.cos(a) * 0.17, 0.025, Math.sin(a) * 0.17, 0.82);
  });
  for (let i = 0; i + 1 < rim.length; i++) s.indices.push(mid, rim[i], rim[i + 1]);
  return mesh('lily', scene, s);
}

/** A low rounded stone, lighter on top. */
export function pebbleMesh(scene: Scene): Mesh {
  const rnd = seeded(53);
  const s: Shape = { positions: [], colors: [], indices: [] };
  const ring = (y: number, r: number, light: number): number[] =>
    Array.from({ length: 8 }, (_, i) => {
      const k = r * (0.82 + rnd() * 0.36);
      return point(s, Math.cos((i / 8) * 6.2832) * k, y, Math.sin((i / 8) * 6.2832) * k, light);
    });
  const rings = [ring(-0.01, 0.13, 0.55), ring(0.06, 0.12, 0.85), ring(0.11, 0.075, 1.12)];
  const top = point(s, 0, 0.13, 0, 1.25);
  for (let k = 0; k + 1 < rings.length; k++)
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      s.indices.push(rings[k][i], rings[k][j], rings[k + 1][j], rings[k][i], rings[k + 1][j], rings[k + 1][i]);
    }
  for (let i = 0; i < 8; i++) s.indices.push(rings[2][i], rings[2][(i + 1) % 8], top);
  return mesh('pebble', scene, s);
}
