/**
 * One tile of dug water, painted like the natural ponds: a sandy bank on each edge that faces dry land, rounded at the
 * corners, a soft lip of foam, and water darkening away from the shore. Neighbouring tiles join into one pond.
 */
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder.js';
import type { Shape } from '@starlight/render-babylon/world/index';
import { lilyMesh, pebbleMesh, reedMesh } from './meadow';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { Scene } from '@babylonjs/core/scene.js';

/** Which edges of the tile face land, as bits. */
export const LAND = { west: 1, east: 2, north: 4, south: 8 } as const;

const N = 64;
/** How far in from a land edge the water begins, and how round the pond's corners are (shares of a tile). */
const SHORE = 0.2;
const ROUND = 0.6;

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number[], b: number[], t: number): number[] => a.map((v, i) => v + (b[i] - v) * t);

const canvases: HTMLCanvasElement[] = [];

/** The painted tile for a set of land edges. The canvas's top row lies toward +z (south). */
export function dugCanvas(mask: number): HTMLCanvasElement {
  if (canvases[mask]) return canvases[mask];
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const img = g.createImageData(N, N);
  for (let py = 0; py < N; py++) {
    for (let px = 0; px < N; px++) {
      const u = (px + 0.5) / N;
      const z = 1 - (py + 0.5) / N;
      const dx = Math.min(mask & LAND.west ? u : 9, mask & LAND.east ? 1 - u : 9);
      const dz = Math.min(mask & LAND.north ? z : 9, mask & LAND.south ? 1 - z : 9);
      let d = Math.min(dx, dz);
      if (dx < ROUND && dz < ROUND) d = Math.min(d, ROUND - Math.hypot(ROUND - dx, ROUND - dz));
      // waves in the shore line, repeating from tile to tile
      d += Math.sin(u * Math.PI * 4) * 0.018 + Math.sin(z * Math.PI * 6) * 0.014;
      const grain = ((px * 73 + py * 151) % 17) / 17;
      let col: number[];
      if (d < SHORE) {
        col = mix([204, 180, 128], [112, 92, 66], smooth(SHORE - 0.1, SHORE, d));
        if (grain > 0.82) col = mix(col, [120, 100, 70], 0.25);
      } else {
        col = mix([108, 186, 170], [30, 102, 134], smooth(SHORE, 0.75, d));
        col = mix(col, [226, 244, 236], (1 - smooth(SHORE + 0.02, SHORE + 0.07, d)) * 0.6);
        const glint = Math.sin((u * 2 + z * 3) * Math.PI * 2) * Math.sin((z * 2 - u) * Math.PI * 4);
        col = mix(col, [190, 232, 232], smooth(0.55, 0.9, glint) * 0.3);
      }
      const i = (py * N + px) * 4;
      img.data.set([col[0], col[1], col[2], 255], i);
    }
  }
  g.putImageData(img, 0, 0);
  return (canvases[mask] = c);
}

export const dugTile: Shape = { key: 'dugtile', make: (s) => CreateGround('dugtile', { width: 1, height: 1 }, s) };

const shore = (key: string, make: (s: Scene) => Mesh): Shape => ({
  key,
  make: (s) => {
    const m = make(s);
    m.isVisible = true;
    return m;
  },
});
export const reedShape = shore('dugreed', reedMesh);
export const pebbleShape = shore('dugpebble', pebbleMesh);
export const lilyShape = shore('duglily', lilyMesh);
