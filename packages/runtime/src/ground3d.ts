/**
 * The ground as one texture, painted per pixel: every kind of ground has its own material (grass blades, cobbles,
 * furrows, pebbles, ripples), the edges between kinds wander instead of following the tile grid, and a darker rim
 * sits along each border so paths and water read at a glance. The pixel maths lives in groundPaint.ts and runs in
 * parallel workers at startup; the main-thread generator stays as the fallback and for the rare pond repaint.
 */
import { liteMode } from './quality';
import type { World } from '@starlight/sim/world/world';
import coastSandUrl from './ground/coast_sand_01.webp';
import dryGroundUrl from './ground/dry_ground_01.webp';
import farmSoilUrl from './ground/farm_soil.webp';
import leafyGrassUrl from './ground/leafy_grass.webp';
import rockWallUrl from './ground/rock_wall_08.webp';
import roadCobbleUrl from './ground/road_cobble.webp';
import roadPlanksUrl from './ground/road_planks.webp';
import witherdGrassUrl from './ground/withered_grass.webp';
import {
  DETAIL_BLUR,
  DETAIL_TILES,
  DETAIL_TILES_FAR,
  MASK_T,
  brushGround,
  buildGroundSpec,
  paintBand,
  type Detail,
  type GroundSpec,
  type Road,
} from './groundPaint';

/** Texture pixels per tile: 32 (a tile is about 100 screen pixels on a Retina display; 24 showed as brush-stroke blotches), 24 in the memory-saving mode. */
export const texPerTile = (): number => (liteMode() ? 24 : 32);

/** The grain mask painted with each ground canvas. */
export const groundMaskOf = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

/** Texels covered by one repeat, in tiles: a few tiles per repeat reads as grain, not as a pattern. */
const DETAIL_URLS: Record<string, string> = { grass: leafyGrassUrl, wild: witherdGrassUrl, dirt: dryGroundUrl, mud: dryGroundUrl, field: farmSoilUrl, sand: coastSandUrl, crag: rockWallUrl };
/** Painted road surfaces (our own seamless pictures), taken with their own colours, not only their pattern. */
const ROAD_URLS: Record<string, { url: string; tiles: number; swap: boolean }> = { stone: { url: roadCobbleUrl, tiles: 5, swap: false }, bridge: { url: roadPlanksUrl, tiles: 2, swap: true } };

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

/** A road picture shrunk to the painted ground's resolution (the browser averages, so no noise). */
function decodeRoad(url: string, tiles: number, swap: boolean): Promise<Road> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const n = texPerTile() * tiles;
      const c = document.createElement('canvas');
      c.width = c.height = n;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, 0, 0, n, n);
      resolve({ px: g.getImageData(0, 0, n, n).data, n, swap });
    };
    img.onerror = () => reject(new Error('road picture failed to load'));
    img.src = url;
  });
}

let details: Map<string, Detail> | null = null;
let detailLoading: Promise<void> | null = null;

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
      const paved = new Map<string, Road>();
      for (const [kind, r] of Object.entries(ROAD_URLS)) paved.set(kind, await decodeRoad(r.url, r.tiles, r.swap));
      roads = paved;
      details = out;
    } catch (e) {
      console.warn('[starlight-world] ground detail textures unavailable, painting the plain ground', e);
    }
  })();
  return detailLoading;
}
let roads: Map<string, Road> | null = null;

function makeSpec(world: World, T: number): GroundSpec {
  return buildGroundSpec(world, T, roads ? Object.fromEntries(roads) : null, details ? Object.fromEntries(details) : null);
}

const yieldTask = (): Promise<void> =>
  new Promise<void>((r) => {
    // A message, not a timer: timers are held back at least 4 ms once nested.
    const ch = new MessageChannel();
    ch.port1.onmessage = () => {
      ch.port1.close();
      r();
    };
    ch.port2.postMessage(0);
  });

/** The ground painter as steps: it yields after a band of rows so a caller can hand the thread back. */
export function* paintGroundSteps(world: World): Generator<void, HTMLCanvasElement> {
  const T = texPerTile();
  const W = world.width * T;
  const H = world.height * T;
  const MW = world.width * MASK_T;
  const MH = world.height * MASK_T;
  const spec = makeSpec(world, T);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const mask = document.createElement('canvas');
  mask.width = MW;
  mask.height = MH;
  const mctx = mask.getContext('2d')!;
  const step = T / MASK_T;
  const bandRows = step * 2;
  for (let y0 = 0; y0 < H; y0 += bandRows) {
    const y1 = Math.min(H, y0 + bandRows);
    const band = paintBand(spec, y0, y1);
    g.putImageData(new ImageData(band.rgba as Uint8ClampedArray<ArrayBuffer>, W, y1 - y0), 0, y0);
    mctx.putImageData(new ImageData(band.maskRgba as Uint8ClampedArray<ArrayBuffer>, MW, band.maskRows), 0, band.my0);
    yield;
  }
  brushGround(g, spec);
  groundMaskOf.set(c, mask);
  return c;
}

export function paintGround(world: World): HTMLCanvasElement {
  const it = paintGroundSteps(world);
  for (;;) {
    const r = it.next();
    if (r.done) return r.value;
  }
}

/**
 * Paints the ground with a small pool of workers (one band per worker, transferred as RGBA buffers). Falls back to
 * the main-thread generator where workers are unavailable or fail. Output is pixel-identical to paintGroundSteps.
 */
export async function paintGroundFast(world: World): Promise<HTMLCanvasElement> {
  const T = texPerTile();
  const W = world.width * T;
  const H = world.height * T;
  const MW = world.width * MASK_T;
  const MH = world.height * MASK_T;
  const step = T / MASK_T;
  const hc = typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency ?? 0) : 0;
  if (typeof Worker !== 'undefined' && hc > 1) {
    const pool: Worker[] = [];
    try {
      const spec = makeSpec(world, T);
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d')!;
      const mask = document.createElement('canvas');
      mask.width = MW;
      mask.height = MH;
      const mctx = mask.getContext('2d')!;
      const totalSteps = H / step;
      const n = Math.min(Math.min(8, hc - 1), totalSteps);
      const jobs: { y0: number; y1: number }[] = [];
      for (let i = 0; i < n; i++) {
        const s0 = Math.floor((i * totalSteps) / n);
        const s1 = Math.floor(((i + 1) * totalSteps) / n);
        jobs.push({ y0: s0 * step, y1: s1 * step });
      }
      jobs.forEach(() => pool.push(new Worker(new URL('./groundPaint.worker.ts', import.meta.url), { type: 'module' })));
      await Promise.all(
        jobs.map(
          (job, i) =>
            new Promise<void>((resolve, reject) => {
              const w = pool[i];
              w.onmessage = (ev: MessageEvent) => {
                const b = ev.data as { y0: number; y1: number; rgba: Uint8ClampedArray; my0: number; maskRows: number; maskRgba: Uint8ClampedArray };
                g.putImageData(new ImageData(b.rgba as Uint8ClampedArray<ArrayBuffer>, W, b.y1 - b.y0), 0, b.y0);
                mctx.putImageData(new ImageData(b.maskRgba as Uint8ClampedArray<ArrayBuffer>, MW, b.maskRows), 0, b.my0);
                w.terminate();
                resolve();
              };
              w.onerror = (err) => {
                w.terminate();
                reject(new Error((err as ErrorEvent).message || 'ground paint worker failed'));
              };
              w.postMessage({ spec, y0: job.y0, y1: job.y1 });
            }),
        ),
      );
      brushGround(g, spec);
      groundMaskOf.set(c, mask);
      return c;
    } catch (e) {
      for (const w of pool) {
        try {
          w.terminate();
        } catch {
          // already terminated
        }
      }
      console.warn('[starlight-world] parallel ground paint unavailable, painting on the main thread', e);
    }
  }
  const it = paintGroundSteps(world);
  for (;;) {
    const r = it.next();
    if (r.done) return r.value;
    await yieldTask();
  }
}
