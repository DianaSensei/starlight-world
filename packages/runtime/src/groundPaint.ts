/**
 * Pure ground-painting core shared by the main thread and the paint workers. It has no DOM access: the caller
 * decodes the texture atlases, produces the band of rows it wants, and draws the returned RGBA into a canvas.
 */
export type RGB = [number, number, number];

export interface Detail {
  a: Float32Array;
  na: number;
  b: Float32Array;
  nb: number;
  mean: RGB;
}
export interface Road {
  px: Uint8ClampedArray;
  n: number;
  swap: boolean;
}

export const MASK_T = 8;
export const MASK: Record<string, number> = { grass: 0, wild: 0, moss: 0, dirt: 1, mud: 1, field: 1, sand: 1, ash: 1, crag: 1, stone: 2 };
export const SHORE = 0.56;
const SHALLOW: RGB = [96, 160, 150];
const DEEP: RGB = [22, 84, 108];
export const DETAIL_TILES = 3;
export const DETAIL_TILES_FAR = 7.3;
export const DETAIL_AMP = 0.1;
export const DETAIL_BLUR = 3;
export const DETAIL_TINT = 0.3;
const ROAD_WARM: RGB = [1.05, 1, 0.92];

const PAL: Record<string, [RGB, RGB]> = {
  grass: [[96, 128, 64], [116, 144, 72]],
  wild: [[82, 108, 58], [98, 122, 64]],
  dirt: [[132, 98, 64], [160, 122, 80]],
  field: [[104, 72, 48], [126, 90, 58]],
  stone: [[134, 122, 102], [176, 160, 132]],
  bridge: [[138, 100, 64], [172, 128, 82]],
  ash: [[58, 52, 52], [84, 74, 70]],
  mud: [[84, 80, 44], [112, 104, 56]],
  crag: [[112, 108, 108], [150, 146, 142]],
  sand: [[206, 178, 118], [232, 206, 146]],
  moss: [[70, 100, 54], [90, 120, 62]],
  snow: [[222, 230, 238], [246, 250, 252]],
  water: [[26, 120, 146], [70, 182, 190]],
};

export const h2 = (x: number, y: number): number => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return (((h ^ (h >>> 16)) >>> 0) % 100000) / 100000;
};
export const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const vn = (x: number, y: number): number => {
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

/** Everything the pixel loop needs; plain data so it can be cloned into a worker. */
export interface GroundSpec {
  width: number;
  height: number;
  /** Texture pixels per tile. */
  T: number;
  ground: readonly (readonly string[])[];
  nearWater: Uint8Array;
  soft: Float32Array;
  land: readonly string[];
  roads: Record<string, Road> | null;
  details: Record<string, Detail> | null;
}

export function buildGroundSpec(
  world: { width: number; height: number; ground: readonly (readonly string[])[] },
  T: number,
  roads: Record<string, Road> | null,
  details: Record<string, Detail> | null,
): GroundSpec {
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
  return { width: world.width, height: world.height, T, ground: world.ground, nearWater, soft, land, roads, details };
}

interface Samplers {
  softAt: (x: number, y: number) => number;
  kindF: (x: number, y: number) => string;
}

function samplers(spec: GroundSpec): Samplers {
  const { width, height, ground, nearWater, soft, land } = spec;
  const at = (xx: number, yy: number): number => soft[Math.max(0, Math.min(height - 1, yy)) * width + Math.max(0, Math.min(width - 1, xx))];
  const softAt = (x: number, y: number): number => {
    const fx = x - 0.5;
    const fy = y - 0.5;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    return (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
  };
  const kindF = (x: number, y: number): string => {
    const tx = Math.max(0, Math.min(width - 1, Math.floor(x)));
    const ty = Math.max(0, Math.min(height - 1, Math.floor(y)));
    const i = ty * width + tx;
    const k = ground[ty][tx];
    if (!nearWater[i] || k === 'bridge' || k === 'stone') return k;
    if (k !== 'water') return k;
    return softAt(x, y) > SHORE ? 'water' : land[i];
  };
  return { softAt, kindF };
}

export interface PaintedBand {
  rgba: Uint8ClampedArray;
  my0: number;
  maskRows: number;
  maskRgba: Uint8ClampedArray;
}

/** Paint rows [y0, y1) of the ground plus their share of the 8-px grain mask (y0 and y1 aligned to the mask step). */
export function paintBand(spec: GroundSpec, y0: number, y1: number): PaintedBand {
  const { width: worldW, height: worldH, T, ground, roads, details } = spec;
  const W = worldW * T;
  const H = worldH * T;
  const MW = worldW * MASK_T;
  const MH = worldH * MASK_T;
  const step = T / MASK_T;
  const my0 = Math.round(y0 / step);
  const maskRows = Math.round((y1 - y0) / step);
  const maskRgba = new Uint8ClampedArray(MW * maskRows * 4);
  for (let i = 3; i < maskRgba.length; i += 4) maskRgba[i] = 255;
  const rows = y1 - y0;
  const rgba = new Uint8ClampedArray(W * rows * 4);
  const d = rgba;
  const { softAt, kindF } = samplers(spec);
  const e = 0.07;
  for (let py = y0; py < y1; py++) {
    const v = py / T;
    for (let px = 0; px < W; px++) {
      const u = px / T;
      const wu = u + (vn(u * 2.6, v * 2.6) - 0.5) * 0.5 + (vn(u * 6.1 + 5, v * 6.1 + 5) - 0.5) * 0.22;
      const wv = v + (vn(u * 2.6 + 40, v * 2.6 + 40) - 0.5) * 0.5 + (vn(u * 6.1 + 70, v * 6.1 + 70) - 0.5) * 0.22;
      let kind = kindF(wu, wv);
      if (kind === 'water' && ground[Math.floor(v)][Math.floor(u)] !== 'water') kind = spec.land[Math.floor(v) * worldW + Math.floor(u)];
      if (px % step === 0 && py % step === 0) {
        const ch = MASK[kind];
        if (ch !== undefined) maskRgba[((py / step - my0) * MW + px / step) * 4 + ch] = 255;
        // the alpha channel is the water's share (0 = water): the ground shader gives it moving waves and a mirror-like sheen
        else if (kind === 'water') maskRgba[((py / step - my0) * MW + px / step) * 4 + 3] = 0;
      }
      const pal = PAL[kind] ?? PAL.grass;
      const broad = vn(u * 0.7, v * 0.7);
      const mid = vn(u * 3.1 + 9, v * 3.1 + 9);
      const grain = h2(px, py);
      let col = mix(pal[0], pal[1], broad * 0.7 + mid * 0.3);
      if (kind === 'grass' || kind === 'wild') {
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
            const plank = py % (T / 3) < 1.5 ? 0.62 : 1;
            col = shade(col, plank * (0.92 + h2(px >> 3, py >> 2) * 0.14));
          } else {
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
          const depth = smooth(SHORE, 0.97, softAt(wu, wv));
          col = mix(mix(SHALLOW, DEEP, depth), col, 0.18);
          const glint = vn((u - v) * 1.5 + 11, (u + v) * 5.5 + 3);
          col = mix(col, [190, 232, 232], smooth(0.74, 0.86, glint) * 0.1); // the moving waves in the shader carry the shimmer
          break;
        }
      }
      const road = roads?.[kind];
      if (road) {
        const wrap = (t: number): number => (((Math.floor(t * T) % road.n) + road.n) % road.n);
        const ew = road.swap && (ground[Math.floor(v)][Math.floor(u) - 1] === 'water' || ground[Math.floor(v)][Math.floor(u) + 1] === 'water');
        const k = (road.swap !== ew ? wrap(u) * road.n + wrap(v) : wrap(v) * road.n + wrap(u)) * 4;
        const light = 0.9 + broad * 0.2;
        col = [road.px[k] * ROAD_WARM[0] * light, road.px[k + 1] * ROAD_WARM[1] * light, road.px[k + 2] * ROAD_WARM[2] * light];
        if (kind === 'stone') col = mix(col, [138, 124, 104], 0.24);
        if (kind === 'stone') {
          const joint = 1 - smooth(92, 134, road.px[k] * 0.3 + road.px[k + 1] * 0.6 + road.px[k + 2] * 0.1);
          const moss = smooth(0.42, 0.6, vn(u * 0.9 + 51, v * 0.9 + 17));
          col = mix(col, [100, 116, 70], joint * moss * 0.6);
          col = mix(col, [176, 146, 104], smooth(0.52, 0.78, vn(u * 0.45 + 13, v * 0.45 + 61)) * (0.12 + joint * 0.3));
          col = shade(col, 0.98 + vn(u * 2.1 + 7, v * 2.1 + 29) * 0.06);
        }
      }
      const dt = details?.[kind];
      if (dt) {
        const ix = (t: number, m: number): number => (((Math.floor(t * T) % m) + m) % m);
        const za = dt.a[ix(v, dt.na) * dt.na + ix(u, dt.na)];
        const zb = dt.b[ix(v + 0.37, dt.nb) * dt.nb + ix(u + 0.61, dt.nb)];
        const z = (za * 0.65 + zb * 0.35) * DETAIL_AMP * (kind === 'grass' || kind === 'wild' ? 0 : 0.8);
        col = [col[0] * (1 + z * (1 + DETAIL_TINT)), col[1] * (1 + z), col[2] * (1 + z * (1 - DETAIL_TINT * 1.5))];
      }
      const kr = kindF(wu + e, wv);
      const kb = kindF(wu, wv + e);
      if (kind === 'water') {
        const s = softAt(wu, wv);
        col = mix(col, [226, 244, 236], (1 - smooth(SHORE + 0.015, SHORE + 0.06, s)) * 0.6);
        const ring = 1 - smooth(0.008, 0.028, Math.abs(s - SHORE - 0.14));
        col = mix(col, [200, 236, 232], ring * smooth(0.45, 0.62, vn(u * 1.7 + 3, v * 1.7 + 9)) * 0.25);
      } else {
        if (kind !== 'stone' && kind !== 'bridge') {
          const s = softAt(wu, wv);
          const bank = smooth(0.2, 0.34, s + (vn(u * 3.3 + 2, v * 3.3 + 8) - 0.5) * 0.12);
          if (bank > 0) {
            const sand = shade(mix([184, 156, 104], [210, 186, 130], mid), grain > 0.93 ? 0.82 : 1);
            col = mix(col, mix(sand, [108, 88, 62], smooth(SHORE - 0.12, SHORE, s)), bank);
          }
        }
        if ((kr !== kind || kb !== kind) && kr !== 'water' && kb !== 'water') col = shade(col, kind === 'grass' || kind === 'wild' ? 0.94 : 0.86);
      }
      const i = ((py - y0) * W + px) * 4;
      d[i] = col[0];
      d[i + 1] = col[1];
      d[i + 2] = col[2];
      d[i + 3] = 255;
    }
  }
  void H;
  void MH;
  return { rgba, my0, maskRows, maskRgba };
}

/** Brush tufts: a few curved strokes from one foot, pointing to the top of the screen (the map's -x -y). */
export function brushGround(g: CanvasRenderingContext2D, spec: Pick<GroundSpec, 'width' | 'height' | 'T' | 'ground' | 'nearWater' | 'soft' | 'land'>): void {
  const { T } = spec;
  const { softAt, kindF } = samplers(spec as GroundSpec);
  g.lineCap = 'round';
  for (let y = 0; y < spec.height; y++) {
    for (let x = 0; x < spec.width; x++) {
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
  }
}
