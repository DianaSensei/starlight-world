/**
 * The ground as one texture, painted per pixel: every kind of ground has its
 * own material (grass blades, cobbles, furrows, pebbles, ripples), the edges
 * between kinds wander instead of following the tile grid, and a darker rim
 * sits along each border so paths and water read at a glance.
 */
import { liteMode } from './quality';
import type { World } from '@starlight/sim/world/world';
import coastSandUrl from './ground/coast_sand_01.webp?inline';
import dryGroundUrl from './ground/dry_ground_01.webp?inline';
import farmSoilUrl from './ground/farm_soil.webp?inline';
import leafyGrassUrl from './ground/leafy_grass.webp?inline';
import rockWallUrl from './ground/rock_wall_08.webp?inline';
import witheredGrassUrl from './ground/withered_grass.webp?inline';

/** Texture pixels per tile: 32 (a tile is about 100 screen pixels on a Retina display; 24 showed as brush-stroke blotches), 24 in the memory-saving mode. */
export const texPerTile = (): number => (liteMode() ? 24 : 32);

type RGB = [number, number, number];

const h2 = (x: number, y: number): number => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return (((h ^ (h >>> 16)) >>> 0) % 100000) / 100000;
};
/** Smooth value noise. */
const vn = (x: number, y: number): number => {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = h2(xi, yi);
  const b = h2(xi + 1, yi);
  const c = h2(xi, yi + 1);
  const d = h2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const shade = (c: RGB, f: number): RGB => [c[0] * f, c[1] * f, c[2] * f];

const PAL: Record<string, [RGB, RGB]> = {
  grass: [[84, 146, 54], [122, 172, 64]],
  wild: [[46, 98, 50], [70, 124, 58]],
  dirt: [[132, 98, 64], [160, 122, 80]],
  field: [[104, 72, 48], [126, 90, 58]],
  stone: [[134, 122, 102], [176, 160, 132]],
  bridge: [[138, 100, 64], [172, 128, 82]],
  ash: [[58, 52, 52], [84, 74, 70]],
  mud: [[84, 80, 44], [112, 104, 56]],
  crag: [[112, 108, 108], [150, 146, 142]],
  sand: [[206, 178, 118], [232, 206, 146]],
  moss: [[52, 96, 58], [74, 128, 70]],
  snow: [[222, 230, 238], [246, 250, 252]],
  water: [[26, 120, 146], [70, 182, 190]],
};

/**
 * Real surface detail (Poly Haven CC0 photographs, shrunk to 256 px) for a few ground kinds. Only the
 * light and dark pattern is borrowed, so the painted palette stays in charge of the colour and the
 * ground keeps the game's warm look.
 */
interface Detail {
  /** The light/dark pattern at two scales, one value per painted pixel, standardised (mean 0, spread 1): `a` repeats every DETAIL_TILES tiles, `b` every DETAIL_TILES_FAR. */
  a: Float32Array;
  na: number;
  b: Float32Array;
  nb: number;
  /** Mean colour of the texture, to nudge the palette a little. */
  mean: RGB;
}
const DETAIL_URLS: Record<string, string> = { grass: leafyGrassUrl, wild: witheredGrassUrl, dirt: dryGroundUrl, mud: dryGroundUrl, field: farmSoilUrl, sand: coastSandUrl, crag: rockWallUrl };
let details: Map<string, Detail> | null = null;
let detailLoading: Promise<void> | null = null;
/** Texels covered by one repeat, in tiles: a few tiles per repeat reads as grain, not as a pattern. */
const DETAIL_TILES = 3;
/** The second, slower repeat, in tiles (not a multiple of the first, so the tiling does not show). */
const DETAIL_TILES_FAR = 7.3;
/** How far the pattern moves the brightness, per standard deviation of the texture (0.1 = ±10%; a real grass photo is only ±5% across its own mean, so it is stretched). */
const DETAIL_AMP = 0.1;
/** Softness: the pattern is blurred by this many texels, so it reads as soft patches of light and shade, not photo grain. */
const DETAIL_BLUR = 3;
/** Light patches lean warm and dark ones cool, by this much of the brightness change (the game's look is warm). */
const DETAIL_TINT = 0.3;

/** Averages an n×n map down to m×m (so every painted pixel gets the mean of the texels under it, not one noisy sample) and standardises it. */
function shrink(lum: Float32Array, n: number, m: number): Float32Array {
  const out = new Float32Array(m * m);
  const cnt = new Float32Array(m * m);
  for (let y = 0; y < n; y++) {
    const oy = Math.min(m - 1, Math.floor((y / n) * m));
    for (let x = 0; x < n; x++) {
      const k = oy * m + Math.min(m - 1, Math.floor((x / n) * m));
      out[k] += lum[y * n + x];
      cnt[k]++;
    }
  }
  let sum = 0;
  for (let i = 0; i < out.length; i++) {
    out[i] /= cnt[i] || 1;
    sum += out[i];
  }
  const mean = sum / out.length;
  let v = 0;
  for (let i = 0; i < out.length; i++) v += (out[i] - mean) ** 2;
  const sd = Math.sqrt(v / out.length) || 1;
  for (let i = 0; i < out.length; i++) out[i] = Math.max(-2.5, Math.min(2.5, (out[i] - mean) / sd));
  return out;
}

/** Box blur that wraps around, so a repeating pattern stays seamless; `r` in texels. */
function blurWrap(a: Float32Array, m: number, r: number): Float32Array {
  if (r <= 0) return a;
  const tmp = new Float32Array(m * m);
  const out = new Float32Array(m * m);
  const w = 2 * r + 1;
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { let t = 0; for (let k = -r; k <= r; k++) t += a[y * m + ((x + k + m * 4) % m)]; tmp[y * m + x] = t / w; }
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { let t = 0; for (let k = -r; k <= r; k++) t += tmp[((y + k + m * 4) % m) * m + x]; out[y * m + x] = t / w; }
  let sum = 0;
  for (let i = 0; i < out.length; i++) sum += out[i];
  const mean = sum / out.length;
  let v = 0;
  for (let i = 0; i < out.length; i++) v += (out[i] - mean) ** 2;
  const sd = Math.sqrt(v / out.length) || 1;
  for (let i = 0; i < out.length; i++) out[i] = Math.max(-2.5, Math.min(2.5, (out[i] - mean) / sd));
  return out;
}

function decode(url: string): Promise<Detail> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const n = img.naturalWidth;
      const c = document.createElement('canvas');
      c.width = c.height = n;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(img, 0, 0, n, n);
      const px = g.getImageData(0, 0, n, n).data;
      const lum = new Float32Array(n * n);
      let sum = 0;
      let r = 0;
      let gr = 0;
      let b = 0;
      for (let i = 0; i < n * n; i++) {
        const l = (px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114) / 255;
        lum[i] = l;
        sum += l;
        r += px[i * 4];
        gr += px[i * 4 + 1];
        b += px[i * 4 + 2];
      }
      const mean = sum / (n * n) || 1;
      for (let i = 0; i < n * n; i++) lum[i] /= mean;
      const na = Math.round(texPerTile() * DETAIL_TILES);
      const nb = Math.round(texPerTile() * DETAIL_TILES_FAR);
      resolve({ a: blurWrap(shrink(lum, n, na), na, DETAIL_BLUR), na, b: blurWrap(shrink(lum, n, nb), nb, DETAIL_BLUR), nb, mean: [r / (n * n), gr / (n * n), b / (n * n)] });
    };
    img.onerror = () => reject(new Error('ground detail failed to load'));
    img.src = url;
  });
}

/** Loads the detail textures once. Resolves either way: without them the ground is painted as before. */
export function loadGroundDetail(): Promise<void> {
  if (details) return Promise.resolve();
  detailLoading ??= (async () => {
    try {
      if (localStorage.getItem('starlight-world:pref:groundtex') === 'off') return;
      const out = new Map<string, Detail>();
      const cache = new Map<string, Detail>();
      for (const [kind, url] of Object.entries(DETAIL_URLS)) {
        let d = cache.get(url);
        if (!d) {
          d = await decode(url);
          cache.set(url, d);
        }
        out.set(kind, d);
      }
      details = out;
    } catch (e) {
      console.warn('[starlight-world] ground detail textures unavailable, painting the plain ground', e);
    }
  })();
  return detailLoading;
}

/** The ground painter as steps: it yields after each row of pixels so a caller can hand the thread back between rows. */
export function* paintGroundSteps(world: World): Generator<void, HTMLCanvasElement> {
  const T = texPerTile();
  const W = world.width * T;
  const H = world.height * T;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  // Painted in bands of rows: one full-map ImageData (about 48 MB) would sit in memory next to the canvas it is copied into.
  const BAND = 8;
  const img = g.createImageData(W, BAND);
  const d = img.data;
  const kindAt = (tx: number, ty: number): string => {
    const x = Math.max(0, Math.min(world.width - 1, tx));
    const y = Math.max(0, Math.min(world.height - 1, ty));
    return world.ground[y][x];
  };
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const u = px / T;
      const v = py / T;
      // wandering borders
      const wu = u + (vn(u * 2.6, v * 2.6) - 0.5) * 0.5 + (vn(u * 6.1 + 5, v * 6.1 + 5) - 0.5) * 0.22;
      const wv = v + (vn(u * 2.6 + 40, v * 2.6 + 40) - 0.5) * 0.5 + (vn(u * 6.1 + 70, v * 6.1 + 70) - 0.5) * 0.22;
      const kind = kindAt(Math.floor(wu), Math.floor(wv));
      const pal = PAL[kind] ?? PAL.grass;
      // broad colour drift plus fine grain
      const broad = vn(u * 0.7, v * 0.7);
      const mid = vn(u * 3.1 + 9, v * 3.1 + 9);
      const grain = h2(px, py);
      let col = mix(pal[0], pal[1], broad * 0.7 + mid * 0.3);
      if (kind === 'grass' || kind === 'wild') {
        // Painted look: big warm (yellow) and cool (teal) patches, then short slanted brush strokes of light and shade.
        const patch = vn(u * 0.2 + 3, v * 0.2 + 7);
        col = mix(col, [168, 184, 62], Math.max(0, Math.min(0.55, (patch - 0.42) * 1.5)));
        col = mix(col, [44, 118, 82], Math.max(0, Math.min(0.35, (0.36 - patch) * 1.4)));
        const stroke = vn((u * 1.0 + v * 0.55) * 3.4 + 20, (v * 1.0 - u * 0.2) * 9 + 20);
        col = shade(col, 0.9 + stroke * 0.2);
      }
      switch (kind) {
        case 'grass':
        case 'wild': {
          // blades: short dark and light strokes
          if (grain > 0.93) col = shade(col, 0.72);
          else if (grain < 0.05) col = mix(col, [190, 224, 120], 0.35);
          if (kind === 'grass' && h2(px >> 2, py >> 2) > 0.985) col = ([[235, 120, 150], [246, 214, 96], [255, 255, 255], [180, 150, 255]] as RGB[])[Math.floor(h2(px >> 3, py >> 3) * 4) % 4];
          break;
        }
        case 'dirt':
        case 'mud':
          if (grain > 0.95) col = shade(col, 0.6);
          else if (grain < 0.03) col = mix(col, [200, 170, 130], 0.4);
          break;
        case 'field': {
          const furrow = Math.sin((py / T) * Math.PI * 4);
          col = shade(col, 0.88 + furrow * 0.12);
          break;
        }
        case 'stone':
        case 'crag':
        case 'bridge': {
          if (kind === 'bridge') {
            const plank = (py % (T / 3)) < 1.5 ? 0.62 : 1;
            col = shade(col, plank * (0.92 + h2(px >> 3, py >> 2) * 0.14));
          } else {
            // cobbles: jittered cells, a dark grout between them, each stone its own tone
            const cu = u * 3.2;
            const cv = v * 3.2;
            const ci = Math.floor(cu);
            const cj = Math.floor(cv);
            let d1 = 9;
            let d2 = 9;
            let id = 0;
            for (let oy = -1; oy <= 1; oy++)
              for (let ox = -1; ox <= 1; ox++) {
                const fx = ci + ox + 0.2 + h2(ci + ox, cj + oy) * 0.6;
                const fy = cj + oy + 0.2 + h2(cj + oy + 77, ci + ox + 13) * 0.6;
                const dd = (cu - fx) ** 2 + (cv - fy) ** 2;
                if (dd < d1) {
                  d2 = d1;
                  d1 = dd;
                  id = (ci + ox) * 31 + (cj + oy);
                } else if (dd < d2) d2 = dd;
              }
            const edge = Math.sqrt(d2) - Math.sqrt(d1);
            const tone = 0.82 + h2(id, 5) * 0.34;
            col = shade(col, tone);
            if (edge < 0.1) col = shade(col, 0.45 + edge * 4);
            else if (edge < 0.2 && cu - ci < 0.5) col = shade(col, 1.08);
          }
          break;
        }
        case 'ash':
          if (grain > 0.985) col = [255, 130, 50];
          else if (grain > 0.9) col = shade(col, 0.7);
          break;
        case 'water': {
          const ripple = Math.sin(u * 9 + vn(u * 2, v * 2) * 6) * Math.sin(v * 7 + vn(u * 2 + 5, v * 2) * 6);
          if (ripple > 0.78) col = mix(col, [220, 244, 255], 0.55);
          break;
        }
      }
      const dt = details?.get(kind);
      if (dt) {
        // Borrow the pattern of a real surface: two repeats at different scales, so the tiling does not show.
        const ix = (t: number, m: number): number => (((Math.floor(t * T) % m) + m) % m);
        const za = dt.a[ix(v, dt.na) * dt.na + ix(u, dt.na)];
        const zb = dt.b[ix(v + 0.37, dt.nb) * dt.nb + ix(u + 0.61, dt.nb)];
        const z = (za * 0.65 + zb * 0.35) * DETAIL_AMP * 1.35;
        col = [col[0] * (1 + z * (1 + DETAIL_TINT)), col[1] * (1 + z), col[2] * (1 + z * (1 - DETAIL_TINT * 1.5))];
      }
      // a darker rim and a lighter fringe along borders between kinds
      const e = 0.07;
      const kr = kindAt(Math.floor(wu + e), Math.floor(wv));
      const kb = kindAt(Math.floor(wu), Math.floor(wv + e));
      if (kind === 'water') {
        // Foam: a bright line right at the shore and a broken, wavering band a little farther out (white foam edges as in Dofus).
        const e2 = 0.22;
        const near = kr !== kind || kb !== kind;
        const far = kindAt(Math.floor(wu - e2), Math.floor(wv)) !== kind || kindAt(Math.floor(wu), Math.floor(wv - e2)) !== kind || kindAt(Math.floor(wu + e2), Math.floor(wv)) !== kind || kindAt(Math.floor(wu), Math.floor(wv + e2)) !== kind;
        if (!near && far && vn(u * 11 + 3, v * 11 + 9) > 0.46) col = mix(col, [236, 250, 255], 0.62);
      }
      if (kr !== kind || kb !== kind) {
        if (kind === 'water') col = mix(col, [244, 252, 255], 0.85);
        else if (kr === 'water' || kb === 'water') col = shade(col, 0.7);
        else col = shade(col, kind === 'grass' || kind === 'wild' ? 0.94 : 0.86);
      }
      const i = ((py % BAND) * W + px) * 4;
      d[i] = col[0];
      d[i + 1] = col[1];
      d[i + 2] = col[2];
      d[i + 3] = 255;
    }
    if (py % BAND === BAND - 1 || py === H - 1) g.putImageData(img, 0, py - (py % BAND));
    yield;
  }
  return c;
}

export function paintGround(world: World): HTMLCanvasElement {
  const it = paintGroundSteps(world);
  for (;;) {
    const r = it.next();
    if (r.done) return r.value;
  }
}
