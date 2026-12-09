/**
 * Hand-painted storybook trees (Dofus look): a curved trunk, a crown of round clumps in three
 * flat tones, and a thick dark outline around the whole silhouette. Painted once on a canvas and
 * shown as a camera-facing sprite, so a tree reads the same from every angle.
 */
import { Texture } from 'pixi.js';

export type TreeLook = 'green' | 'gold' | 'rust' | 'pine';
const TONES: Record<TreeLook, [string, string, string, string]> = {
  green: ['#173d1e', '#2f7a2c', '#5eae3a', '#a6dc5c'],
  gold: ['#5a2a0c', '#b8661c', '#e8a02e', '#f8dc62'],
  rust: ['#4a1a10', '#a63a1c', '#d8742a', '#f4b84a'],
  pine: ['#10321f', '#20653c', '#3f9a54', '#82cc72'],
};
const INK = '#1e140c';
const W = 256;
const H = 320;

function trunk(g: CanvasRenderingContext2D, bend: number, top: number, base = 312): void {
  const path = () => {
    g.beginPath();
    g.moveTo(112, base);
    g.quadraticCurveTo(122 + bend * 0.2, base - 40, 118 + bend, top);
    g.lineTo(138 + bend, top);
    g.quadraticCurveTo(136 + bend * 0.2, base - 40, 146, base);
    g.quadraticCurveTo(129, base - 10, 112, base);
    g.closePath();
  };
  path();
  g.lineJoin = 'round';
  g.lineWidth = 9;
  g.strokeStyle = INK;
  g.stroke();
  g.fillStyle = '#8c5a30';
  g.fill();
  g.save();
  path();
  g.clip();
  g.fillStyle = '#6a3f22';
  g.fillRect(100, 150, 32, 180); // shaded side
  g.fillStyle = '#b07a46';
  g.fillRect(138, 150, 6, 180); // lit edge
  g.restore();
  g.strokeStyle = INK;
  g.lineWidth = 2.5;
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.moveTo(122 + i * 7, base - 8 - i * 6);
    g.quadraticCurveTo(124 + i * 7 + bend * 0.1, base - 50, 123 + i * 6 + bend * 0.6, base - 90 - i * 14);
    g.stroke();
  }
}

type Clump = [number, number, number];
/** Round clumps in three tones; the ink goes down first so only the outer rim of the union is outlined. */
function crown(g: CanvasRenderingContext2D, clumps: Clump[], tones: [string, string, string, string], ink = 5): void {
  for (const [x, y, r] of clumps) {
    g.fillStyle = INK;
    g.beginPath();
    g.arc(x, y, r + ink, 0, 7);
    g.fill();
  }
  for (const [x, y, r] of clumps) {
    g.fillStyle = tones[0];
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  }
  const layer = (k: number, dx: number, dy: number, col: string) => {
    for (const [x, y, r] of clumps) {
      g.fillStyle = col;
      g.beginPath();
      g.arc(x + dx * r, y + dy * r, r * k, 0, 7);
      g.fill();
    }
  };
  layer(0.84, -0.08, -0.14, tones[1]);
  layer(0.58, -0.2, -0.3, tones[2]);
  // sparkle of highlights on the lit side
  g.fillStyle = tones[3];
  for (const [x, y, r] of clumps) {
    g.beginPath();
    g.ellipse(x - r * 0.38, y - r * 0.46, r * 0.22, r * 0.13, -0.5, 0, 7);
    g.fill();
  }
}

function paint(look: TreeLook, seedN: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  let sd = seedN * 7919 + 17;
  const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const tones = TONES[look];
  if (look === 'pine') {
    trunk(g, (r() - 0.5) * 8, 250);
    // stacked tiers with scalloped hems, widest at the bottom
    const tiers = 4;
    for (let t = 0; t < tiers; t++) {
      const yb = 258 - t * 52; // hem
      const w = 112 - t * 20;
      const clumps: Clump[] = [];
      const n = 5 - Math.floor(t / 2);
      for (let i = 0; i < n; i++) clumps.push([128 + ((i - (n - 1) / 2) * (w * 2)) / n * 0.92, yb - 6 + (r() - 0.5) * 6, w / n + 6]);
      // the body of the tier: a triangle of clumps going up
      for (let i = 0; i < 3; i++) clumps.push([128 + (r() - 0.5) * w * 0.3, yb - 28 - i * 16, w * (0.42 - i * 0.1)]);
      crown(g, clumps, tones, 4.5);
    }
  } else {
    const bend = (r() - 0.5) * 14;
    trunk(g, bend, 168);
    const clumps: Clump[] = [];
    const cx = 128;
    const cy = 112;
    // big round clumps first, small ones along the rim for the scalloped edge
    clumps.push([cx, cy + 8, 62]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283 + r() * 0.5;
      clumps.push([cx + Math.cos(a) * 62, cy + 6 + Math.sin(a) * 46, 34 + r() * 8]);
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.283 + 0.4 + r() * 0.4;
      clumps.push([cx + Math.cos(a) * 36, cy - 6 + Math.sin(a) * 30, 28 + r() * 6]);
    }
    crown(g, clumps, tones);
  }
  return c;
}

const cache = new Map<string, Texture>();
/** One painted texture per look and variant (shared by every tree of that kind). */
export function treeTexture(look: TreeLook, variant: number): Texture {
  const key = `${look}${variant}`;
  let t = cache.get(key);
  if (!t) {
    t = Texture.from(paint(look, variant + 1));
    t.source.style.scaleMode = 'linear';
    t.source.style.update();
    cache.set(key, t);
  }
  return t;
}
export const TREE_ASPECT = W / H;
