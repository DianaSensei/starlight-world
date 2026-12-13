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
import roadCobbleUrl from './ground/road_cobble.webp?inline';
import roadPlanksUrl from './ground/road_planks.webp?inline';
import witheredGrassUrl from './ground/withered_grass.webp?inline';

/** Texture pixels per tile: 32 (a tile is about 100 screen pixels on a Retina display; 24 showed as brush-stroke blotches), 24 in the memory-saving mode. */
export const texPerTile = (): number => (liteMode() ? 24 : 32);

type RGB = [number, number, number];

/** Pixels a tile of the grain mask: red where grass grows, green on bare earth, blue on the paved road. */
const MASK_T = 8;
const MASK: Record<string, number> = { grass: 0, wild: 0, moss: 0, dirt: 1, mud: 1, field: 1, sand: 1, ash: 1, crag: 1, stone: 2 };
/** The grain mask painted with each ground canvas. */
export const groundMaskOf = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

/** The blurred water map's value at the drawn shore: above 0.5, so the water stops short of its tiles' edges. */
const SHORE = 0.56;
/** Water by depth. */
const SHALLOW: RGB = [108, 186, 170];
const DEEP: RGB = [30, 102, 134];

const h2 = (x: number, y: number): number => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return (((h ^ (h >>> 16)) >>> 0) % 100000) / 100000;
};
/** 0 below `a`, 1 above `b`, eased between. */
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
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
  grass: [[96, 128, 64], [116, 144, 72]],
  wild: [[62, 96, 56], [78, 110, 62]],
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
/**
 * Painted road surfaces (our own seamless pictures), taken with their own colours, not only their pattern.
 * `tiles` is how many map tiles one repeat covers; `swap` turns the picture a quarter (planks lie across the bridge).
 */
const ROAD_URLS: Record<string, { url: string; tiles: number; swap: boolean }> = { stone: { url: roadCobbleUrl, tiles: 5, swap: false }, bridge: { url: roadPlanksUrl, tiles: 2, swap: true } };
interface Road {
  px: Uint8ClampedArray;
  n: number;
  swap: boolean;
}
let roads: Map<string, Road> | null = null;
/** The road colours are warmed a little to sit with the rest of the painted ground. */
const ROAD_WARM: RGB = [1.05, 1, 0.92];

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
  // Water is drawn from a blurred map of the water tiles, not from the tiles themselves: a pond of whole tiles keeps its walking
  // area but its shore is round and uneven, and a river keeps its straight banks.
  const waterAt = (x: number, y: number): number => (x < 0 || y < 0 || x >= world.width || y >= world.height ? 0 : world.ground[y][x] === 'water' ? 1 : 0);
  const SIG = 0.9;
  const reach = 2;
  const nearWater = new Uint8Array(world.width * world.height);
  const soft = new Float32Array(world.width * world.height);
  const land: string[] = new Array(world.width * world.height).fill('grass');
  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) {
      let hit = false;
      let sum = 0;
      let norm = 0;
      const votes = new Map<string, number>();
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const wgt = Math.exp(-(dx * dx + dy * dy) / (2 * SIG * SIG));
          const w = waterAt(x + dx, y + dy);
          norm += wgt;
          sum += wgt * w;
          if (w) hit = true;
          else if (x + dx >= 0 && y + dy >= 0 && x + dx < world.width && y + dy < world.height) {
            const k = world.ground[y + dy][x + dx];
            votes.set(k, (votes.get(k) ?? 0) + wgt);
          }
        }
      }
      const i = y * world.width + x;
      nearWater[i] = hit ? 1 : 0;
      soft[i] = sum / norm;
      let best = 'grass';
      let top = 0;
      for (const [k, n] of votes) if (n > top && k !== 'bridge' && k !== 'stone') (best = k), (top = n);
      land[i] = best;
    }
  }
  /** The blurred water map at a point in tiles (the values sit at the tile centres). */
  const softAt = (x: number, y: number): number => {
    const fx = x - 0.5;
    const fy = y - 0.5;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const at = (xx: number, yy: number): number => soft[Math.max(0, Math.min(world.height - 1, yy)) * world.width + Math.max(0, Math.min(world.width - 1, xx))];
    return (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
  };
  /**
   * The kind of ground at a point in tiles, with the shore of the water drawn round. Water is only ever cut back from
   * its tiles (SHORE is above one half), never spread past them: nobody can stand where water is painted.
   */
  const kindF = (x: number, y: number): string => {
    const tx = Math.max(0, Math.min(world.width - 1, Math.floor(x)));
    const ty = Math.max(0, Math.min(world.height - 1, Math.floor(y)));
    const i = ty * world.width + tx;
    const k = world.ground[ty][tx];
    if (!nearWater[i] || k === 'bridge' || k === 'stone') return k;
    if (k !== 'water') return k;
    return softAt(x, y) > SHORE ? 'water' : land[i];
  };
  const MW = world.width * MASK_T;
  const MH = world.height * MASK_T;
  const maskData = g.createImageData(MW, MH);
  for (let i = 3; i < maskData.data.length; i += 4) maskData.data[i] = 255;
  const step = T / MASK_T;
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const u = px / T;
      const v = py / T;
      // wandering borders
      const wu = u + (vn(u * 2.6, v * 2.6) - 0.5) * 0.5 + (vn(u * 6.1 + 5, v * 6.1 + 5) - 0.5) * 0.22;
      const wv = v + (vn(u * 2.6 + 40, v * 2.6 + 40) - 0.5) * 0.5 + (vn(u * 6.1 + 70, v * 6.1 + 70) - 0.5) * 0.22;
      let kind = kindF(wu, wv);
      // the wandering border may reach into a water tile from the land, never the other way
      if (kind === 'water' && world.ground[Math.floor(v)][Math.floor(u)] !== 'water') kind = land[Math.floor(v) * world.width + Math.floor(u)];
      if (px % step === 0 && py % step === 0) {
        const ch = MASK[kind];
        if (ch !== undefined) maskData.data[((py / step) * MW + px / step) * 4 + ch] = 255;
      }
      const pal = PAL[kind] ?? PAL.grass;
      // broad colour drift plus fine grain
      const broad = vn(u * 0.7, v * 0.7);
      const mid = vn(u * 3.1 + 9, v * 3.1 + 9);
      const grain = h2(px, py);
      let col = mix(pal[0], pal[1], broad * 0.7 + mid * 0.3);
      if (kind === 'grass' || kind === 'wild') {
        // only a faint drift toward dry straw and damp green, over many tiles
        const patch = vn(u * 0.16 + 3, v * 0.16 + 7);
        col = mix(col, [148, 146, 82], Math.max(0, Math.min(0.28, (patch - 0.5) * 0.9)));
        col = mix(col, [72, 112, 72], Math.max(0, Math.min(0.22, (0.42 - patch) * 0.9)));
      }
      switch (kind) {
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
          // pale over the sand at the shore, darker toward the middle
          const depth = smooth(SHORE, 0.97, softAt(wu, wv));
          col = mix(mix(SHALLOW, DEEP, depth), col, 0.18);
          // short glints lying level on the screen (the map's +x -y)
          const glint = vn((u - v) * 1.5 + 11, (u + v) * 5.5 + 3);
          col = mix(col, [190, 232, 232], smooth(0.74, 0.86, glint) * 0.45);
          break;
        }
      }
      const road = roads?.get(kind);
      if (road) {
        const wrap = (t: number): number => (((Math.floor(t * T) % road.n) + road.n) % road.n);
        // (a bridge with water east or west of it runs north-south, so its planks lie the other way)
        const ew = road.swap && (world.ground[Math.floor(v)][Math.floor(u) - 1] === 'water' || world.ground[Math.floor(v)][Math.floor(u) + 1] === 'water');
        const k = (road.swap !== ew ? wrap(u) * road.n + wrap(v) : wrap(v) * road.n + wrap(u)) * 4;
        const light = 0.9 + broad * 0.2;
        col = [road.px[k] * ROAD_WARM[0] * light, road.px[k + 1] * ROAD_WARM[1] * light, road.px[k + 2] * ROAD_WARM[2] * light];
        // the picture's inked joints are lifted toward the stones' own tone, so the road reads as stone, not as a drawing
        if (kind === 'stone') col = mix(col, [138, 124, 104], 0.24);
        if (kind === 'stone') {
          // the joints are the dark part of the photograph: moss grows in them, and drifts of pale earth lie over some stretches
          const joint = 1 - smooth(92, 134, road.px[k] * 0.3 + road.px[k + 1] * 0.6 + road.px[k + 2] * 0.1);
          const moss = smooth(0.42, 0.6, vn(u * 0.9 + 51, v * 0.9 + 17));
          col = mix(col, [100, 116, 70], joint * moss * 0.6);
          col = mix(col, [176, 146, 104], smooth(0.52, 0.78, vn(u * 0.45 + 13, v * 0.45 + 61)) * (0.12 + joint * 0.3));
          col = shade(col, 0.98 + vn(u * 2.1 + 7, v * 2.1 + 29) * 0.06);
        }
      }
      const dt = details?.get(kind);
      if (dt) {
        // Borrow the pattern of a real surface: two repeats at different scales, so the tiling does not show.
        const ix = (t: number, m: number): number => (((Math.floor(t * T) % m) + m) % m);
        const za = dt.a[ix(v, dt.na) * dt.na + ix(u, dt.na)];
        const zb = dt.b[ix(v + 0.37, dt.nb) * dt.nb + ix(u + 0.61, dt.nb)];
        // on grass the photograph's grain reads as dirt: only a trace of it stays
        const z = (za * 0.65 + zb * 0.35) * DETAIL_AMP * (kind === 'grass' || kind === 'wild' ? 0 : 0.8);
        col = [col[0] * (1 + z * (1 + DETAIL_TINT)), col[1] * (1 + z), col[2] * (1 + z * (1 - DETAIL_TINT * 1.5))];
      }
      // a darker rim and a lighter fringe along borders between kinds
      const e = 0.07;
      const kr = kindF(wu + e, wv);
      const kb = kindF(wu, wv + e);
      if (kind === 'water') {
        // a soft lip of foam along the shore and one faint ripple ring farther out
        const s = softAt(wu, wv);
        col = mix(col, [226, 244, 236], (1 - smooth(SHORE + 0.015, SHORE + 0.06, s)) * 0.6);
        const ring = 1 - smooth(0.008, 0.028, Math.abs(s - SHORE - 0.14));
        col = mix(col, [200, 236, 232], ring * smooth(0.45, 0.62, vn(u * 1.7 + 3, v * 1.7 + 9)) * 0.5);
      } else {
        if (kind !== 'stone' && kind !== 'bridge') {
          // the bank: a sandy rim, wet and dark where the water laps it
          const s = softAt(wu, wv);
          const bank = smooth(0.2, 0.34, s + (vn(u * 3.3 + 2, v * 3.3 + 8) - 0.5) * 0.12);
          if (bank > 0) {
            const sand = shade(mix([184, 156, 104], [210, 186, 130], mid), grain > 0.93 ? 0.82 : 1);
            col = mix(col, mix(sand, [108, 88, 62], smooth(SHORE - 0.12, SHORE, s)), bank);
          }
        }
        if ((kr !== kind || kb !== kind) && kr !== 'water' && kb !== 'water') col = shade(col, kind === 'grass' || kind === 'wild' ? 0.94 : 0.86);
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
  // Brush tufts: a few curved strokes from one foot, pointing to the top of the screen (the map's -x -y).
  g.lineCap = 'round';
  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) {
      for (let n = 0; n < 1; n++) {
        const u = x + h2(x * 3 + n, y * 5 + 1);
        const v = y + h2(x * 7 + 2, y * 3 + n);
        const kind = kindF(u, v);
        if ((kind !== 'grass' && kind !== 'wild') || softAt(u, v) > 0.24) continue;
        const wild = kind === 'wild';
        const light = h2(x + n * 41, y + 13) > 0.45;
        g.strokeStyle = light ? (wild ? 'rgba(128,158,88,0.35)' : 'rgba(160,184,100,0.35)') : wild ? 'rgba(30,62,40,0.3)' : 'rgba(58,90,44,0.3)';
        for (let b = -1; b <= 1; b++) {
          const len = T * (0.13 + h2(x + b * 17 + n, y - b) * 0.12);
          const a = -Math.PI * 0.75 + b * 0.55 + (h2(x, y + n * 9 + b) - 0.5) * 0.4;
          g.lineWidth = T * (b === 0 ? 0.07 : 0.05);
          g.beginPath();
          g.moveTo(u * T + b, v * T);
          g.quadraticCurveTo(u * T + Math.cos(a) * len * 0.3, v * T + Math.sin(a) * len * 0.8, u * T + Math.cos(a) * len, v * T + Math.sin(a) * len);
          g.stroke();
        }
      }
    }
    yield;
  }
  const mask = document.createElement('canvas');
  mask.width = MW;
  mask.height = MH;
  mask.getContext('2d')!.putImageData(maskData, 0, 0);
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
