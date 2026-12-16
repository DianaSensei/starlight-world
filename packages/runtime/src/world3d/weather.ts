/**
 * Weather on the ground of the 3D world: snow settling, rain wetting the earth and standing in puddles, sunlight lying
 * in warm pools. Each is a thin see-through layer laid just over the terrain, with a tiling noise texture drawn here,
 * so there are no files to ship. The layers fade in and out as the weather changes: rain wets the ground quickly and
 * it dries slowly, snow settles over a minute and melts away, sunlight follows the sun.
 */
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { MAX_LIGHTS_PER_MATERIAL, canvasTexture, rgb } from '@starlight/render-babylon/world/index';
import { K } from './ctx';

/** What the weather wants the ground to be (each 0..1). */
export interface GroundWeatherTarget {
  /** Rain falling here. */
  wet: number;
  /** Snow cover (a blizzard fills it; winter keeps a dusting). */
  snow: number;
  /** Open, bright sunshine. */
  sun: number;
}

let preview: GroundWeatherTarget | null = null;
/** For the test dialog: show this ground weather whatever the real weather is (null goes back to the real one). */
export function previewGroundWeather(w: GroundWeatherTarget | null): void {
  preview = w;
}

/** Tiles covered by one repeat of a noise texture. */
const REPEAT_TILES = 28;
const LIFT = 0.035;

function hash(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Value noise that wraps every `period` cells, smoothly interpolated. */
function tileNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const w = (k: number): number => ((k % period) + period) % period;
  const a = hash(w(x0), w(y0), seed);
  const b = hash(w(x0 + 1), w(y0), seed);
  const c = hash(w(x0), w(y0 + 1), seed);
  const d = hash(w(x0 + 1), w(y0 + 1), seed);
  return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
}

/** Tileable fractal noise, 0..1. */
function fbm(u: number, v: number, seed: number): number {
  return tileNoise(u, v, 4, seed) * 0.5 + tileNoise(u, v, 8, seed + 1) * 0.3 + tileNoise(u, v, 16, seed + 2) * 0.2;
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function makeCanvas(size: number, pixel: (u: number, v: number) => [number, number, number, number]): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const [r, gr, b, a] = pixel(x / size, y / size);
      const i = (y * size + x) * 4;
      img.data[i] = r;
      img.data[i + 1] = gr;
      img.data[i + 2] = b;
      img.data[i + 3] = Math.round(a * 255);
    }
  g.putImageData(img, 0, 0);
  return c;
}

/** A soft round shadow for a cloud: dark in the middle, fading to nothing at the edge. */
export function softShadowCanvas(): HTMLCanvasElement {
  return makeCanvas(64, (u, v) => {
    const d = Math.hypot(u - 0.5, v - 0.5) * 2;
    const a = 1 - smooth(0.15, 1, d);
    return [20, 28, 40, a * 0.1];
  });
}

interface Layer {
  mesh: Mesh;
  mat: PBRMaterial;
  /** Drift of the texture, in repeats per second. */
  drift: [number, number];
  /** UV offset now, in repeats. */
  off: [number, number];
  scale: number;
  tex: ReturnType<typeof canvasTexture> | null;
}

export class GroundWeather {
  private readonly layers: { snow: Layer; wet: Layer; puddle: Layer; sunA: Layer; sunB: Layer };
  /** How wet / snowy / sunny the ground is right now (eased). */
  level: GroundWeatherTarget = { wet: 0, snow: 0, sun: 0 };
  private t = 0;

  /** @param terrain the ground's own mesh (hills included): every layer shares its geometry. */
  constructor(parent: TransformNode, terrain: Mesh, worldTiles: number) {
    const scale = worldTiles / REPEAT_TILES;
    const scene = K().scene;
    const mk = (canvas: HTMLCanvasElement | null, color: number, rough: number, drift: [number, number], rep = 1, glow?: { color: number; strength: number }): Layer => {
      const mat = new PBRMaterial('weather', scene);
      mat.maxSimultaneousLights = MAX_LIGHTS_PER_MATERIAL;
      mat.albedoColor = rgb(color);
      mat.roughness = rough;
      mat.metallic = 0;
      mat.backFaceCulling = false;
      mat.alpha = 0;
      mat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
      let tex: Layer['tex'] = null;
      if (canvas) {
        tex = canvasTexture(scene, canvas, { repeat: scale * rep });
        tex.hasAlpha = true;
        mat.albedoTexture = tex;
        mat.useAlphaFromAlbedoTexture = true;
      }
      mat.metallicF0Factor = 0.3; // these sheets only tint the ground: no mirror-like sun glint
      if (glow) {
        mat.emissiveColor = rgb(glow.color);
        mat.emissiveIntensity = glow.strength;
      }
      const mesh = terrain.clone('weather');
      mesh.material = mat;
      mesh.receiveShadows = false;
      mesh.isPickable = false;
      mesh.isVisible = true;
      mesh.position.y = LIFT;
      mesh.parent = parent;
      mesh.setEnabled(false);
      return { mesh, mat, drift, off: [0, 0], scale: scale * rep, tex };
    };
    const snowTex = makeCanvas(256, (u, v) => {
      const n = fbm(u, v, 11);
      const cover = 0.5 + 0.45 * smooth(0.36, 0.62, n); // patchy: the ground and paving still show through
      // a little sparkle in the snow, and blue-grey in the hollows
      const sp = hash(Math.floor(u * 256), Math.floor(v * 256), 3) > 0.985 ? 1 : 0;
      const shade = 0.9 + 0.1 * n + sp * 0.2;
      return [Math.min(255, 238 * shade), Math.min(255, 245 * shade), Math.min(255, 255 * shade), cover];
    });
    const puddleTex = makeCanvas(256, (u, v) => {
      const n = fbm(u, v, 41);
      const a = smooth(0.68, 0.74, n) * 0.2;
      const rim = smooth(0.66, 0.675, n) * (1 - smooth(0.675, 0.7, n));
      return [104 + 40 * rim, 122 + 44 * rim, 134 + 46 * rim, a];
    });
    const sunTexA = makeCanvas(256, (u, v) => [255, 214, 130, smooth(0.5, 0.72, fbm(u, v, 71)) * 0.34]);
    const sunTexB = makeCanvas(256, (u, v) => [255, 226, 150, smooth(0.5, 0.72, fbm(u, v, 91)) * 0.34]);
    this.layers = {
      // snow is bright even in shade, and a little of it glows after dark
      snow: mk(snowTex, 0xf4f8ff, 0.9, [0, 0], 1, { color: 0xdfe9ff, strength: 0.12 }),
      // an even darkening of the whole ground, no texture
      wet: mk(null, 0x16222f, 1, [0, 0]),
      // a puddle is dark water that mirrors the sky; the sun's glint on a flat, glossy sheet would burn out to a white blot, so it is kept rough and with little reflectance
      puddle: mk(puddleTex, 0x5f6e7b, 0.4, [0, 0], 2),
      sunA: mk(sunTexA, 0xfff0c8, 1, [0.004, 0.0015], 0.8, { color: 0xffd27a, strength: 0.5 }),
      sunB: mk(sunTexB, 0xfff0c8, 1, [0.0025, 0.0035], 1.1, { color: 0xffd27a, strength: 0.5 }),
    };
  }

  private show(l: Layer, alpha: number): void {
    const on = alpha > 0.01;
    l.mesh.setEnabled(on);
    if (on) l.mat.alpha = alpha;
  }

  private drift(l: Layer, dt: number): void {
    if ((!l.drift[0] && !l.drift[1]) || !l.tex) return;
    l.off[0] = (l.off[0] + l.drift[0] * dt) % 1;
    l.off[1] = (l.off[1] + l.drift[1] * dt) % 1;
    l.tex.uOffset = l.off[0] * l.scale;
    l.tex.vOffset = l.off[1] * l.scale;
  }

  private priming = false;

  /** Shows every layer faintly (on) or hides them again (off), so a drawing pass can compile their shaders before the first rain. */
  prime(on: boolean): void {
    this.priming = on;
    for (const l of Object.values(this.layers)) {
      l.mesh.setEnabled(on);
      if (on) l.mat.alpha = 0.02;
    }
  }

  update(dt: number, real: GroundWeatherTarget): void {
    if (this.priming) return;
    this.t += dt;
    const want = preview ?? real;
    const k = preview ? 12 : 1; // a preview should show at once, not over a minute
    const ease = (cur: number, goal: number, up: number, down: number): number => (goal > cur ? Math.min(goal, cur + up * k * dt) : Math.max(goal, cur - down * k * dt));
    // rain wets in about 6 s and dries in about 90 s; snow settles over ~70 s and melts in ~50 s; sun comes and goes over ~8 s
    this.level.wet = ease(this.level.wet, want.wet, 0.16, 0.011);
    this.level.snow = ease(this.level.snow, want.snow, 0.014, 0.02);
    this.level.sun = ease(this.level.sun, want.sun, 0.12, 0.2);
    const { wet, snow, sun } = this.level;
    const L = this.layers;
    // snow covers the wetness and the sunlight is dimmer on it, but still shows
    this.show(L.snow, snow * 0.85);
    this.show(L.wet, wet * 0.2 * (1 - snow * 0.8));
    this.show(L.puddle, wet * wet * (1 - snow));
    // the two sun patterns trade places slowly, so the pools of light seem to move
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 0.18);
    const sunAmt = sun * (1 - snow * 0.5);
    this.show(L.sunA, sunAmt * (0.45 + 0.55 * pulse));
    this.show(L.sunB, sunAmt * (0.45 + 0.55 * (1 - pulse)));
    for (const l of [L.puddle, L.sunA, L.sunB]) if (l.mesh.isEnabled(false)) this.drift(l, dt);
  }
}
