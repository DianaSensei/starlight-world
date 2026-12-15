/**
 * Light from the sky (image-based lighting) that follows the time of day.
 *
 * The hemispheric "sky" light only knows a top colour and a bottom colour. A real sky is brighter and warmer on the sun's
 * side, pale near the horizon and orange at dusk, and the ground throws some of its own colour back up. Here that sky is a
 * small function of direction; from it we build, on the CPU, what Babylon's PBR materials need:
 *
 * - spherical harmonics (the soft diffuse light every matte surface takes), with the sun-side warmth and the dusk band;
 * - a 16 px cube map with mips for reflections. It holds only the up/down gradient (zenith, horizon, ground): the
 *   materials are matte, so it shows as a faint sky tint at grazing angles and on the few metal parts.
 *
 * Nothing is loaded and nothing is rendered to build it: an update is a few hundred multiply-adds and a 6 KB upload, done
 * only when the sky has changed enough to see. It works the same on WebGL2 and WebGPU and costs a phone almost nothing.
 *
 * Colours are 0xRRGGBB numbers taken as raw light values, the way the lights' own colours are: a sky of uniform colour C
 * lights a surface exactly like a hemispheric light of colour C and intensity 1, so the IBL can take the hemispheric
 * light's place without changing the exposure or the painted palette.
 */
import '@babylonjs/core/Engines/Extensions/engine.rawTexture.js';
import '@babylonjs/core/Materials/Textures/baseTexture.polynomial.js';
import { Constants } from '@babylonjs/core/Engines/constants.js';
import { RawCubeTexture } from '@babylonjs/core/Materials/Textures/rawCubeTexture.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { SphericalHarmonics, SphericalPolynomial } from '@babylonjs/core/Maths/sphericalPolynomial.js';
import type { Scene } from '@babylonjs/core/scene.js';

export type RGB = readonly [number, number, number];

/** What the sky looks like at one moment. Colours are raw light values (0..~1.2). */
export interface SkyLook {
  /** Straight up. */
  zenith: RGB;
  /** At the horizon, all round. */
  horizon: RGB;
  /** Light bounced up from the ground. */
  ground: RGB;
  /** A broad warm lobe around the sun (or a faint cold one around the moon). */
  glow: RGB;
  glowStrength: number;
  /** The low band of colour on the sun's side of the horizon at dawn and dusk. */
  band: RGB;
  bandStrength: number;
}

export interface SkyWeather {
  /** 0 full daylight … 1 darkest night (the game clock's `night`). */
  night: number;
  /** 0 dry … 1 raining. */
  rain: number;
  /** 0 bare ground … 1 snow cover: the ground throws back a cold white. */
  snow: number;
}

const hex = (h: number, k = 1): RGB => [(((h >> 16) & 255) / 255) * k, (((h >> 8) & 255) / 255) * k, ((h & 255) / 255) * k];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const scale = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];
const luma = (a: RGB) => a[0] * 0.299 + a[1] * 0.587 + a[2] * 0.114;
const grey = (a: RGB, t: number): RGB => mix(a, [luma(a), luma(a), luma(a)], t);

/**
 * The three key skies. Day and night match the hemispheric light they replace (same top and ground colours at the same
 * strength), so switching the IBL on moves where the light comes from, not how bright the world is.
 */
export const SKY_KEYS: { day: SkyLook; dusk: SkyLook; night: SkyLook } = {
  day: {
    zenith: hex(0xcfdcff, 1.02),
    horizon: hex(0xe4ebf6, 1.02),
    ground: hex(0x8a7a5c, 1.02),
    glow: hex(0xffe6c0),
    glowStrength: 0.22,
    band: hex(0xffe0b0),
    bandStrength: 0,
  },
  dusk: {
    zenith: hex(0x8d9ad6, 0.86),
    horizon: hex(0xe7a98a, 0.86),
    ground: hex(0x6e5a56, 0.86),
    glow: hex(0xffb070),
    glowStrength: 0.35,
    band: hex(0xff8a4c),
    bandStrength: 0.75,
  },
  night: {
    zenith: hex(0x4a68d0, 0.72),
    horizon: hex(0x5b6cb4, 0.72),
    ground: hex(0x2e3c70, 0.72),
    glow: hex(0x6d8dff),
    glowStrength: 0.12,
    band: hex(0x6d8dff),
    bandStrength: 0,
  },
};

const SNOW_GROUND = hex(0xd8e2f0, 1);

function mixLook(a: SkyLook, b: SkyLook, t: number): SkyLook {
  return {
    zenith: mix(a.zenith, b.zenith, t),
    horizon: mix(a.horizon, b.horizon, t),
    ground: mix(a.ground, b.ground, t),
    glow: mix(a.glow, b.glow, t),
    glowStrength: a.glowStrength + (b.glowStrength - a.glowStrength) * t,
    band: mix(a.band, b.band, t),
    bandStrength: a.bandStrength + (b.bandStrength - a.bandStrength) * t,
  };
}

/** The sky for a time of day and weather. Dusk and dawn (night ≈ 0.5) pass through the warm dusk key. */
export function skyLook(w: SkyWeather): SkyLook {
  const n = Math.min(1, Math.max(0, w.night));
  let look = n < 0.5 ? mixLook(SKY_KEYS.day, SKY_KEYS.dusk, n * 2) : mixLook(SKY_KEYS.dusk, SKY_KEYS.night, (n - 0.5) * 2);
  const rain = Math.min(1, Math.max(0, w.rain));
  if (rain > 0) {
    // an overcast sky: greyer, a little darker (the hemispheric light took 0.92), no sun lobe, hardly any dusk colour
    const dim = 1 - 0.08 * rain;
    look = {
      zenith: scale(grey(look.zenith, 0.55 * rain), dim),
      horizon: scale(grey(look.horizon, 0.6 * rain), dim),
      ground: scale(grey(look.ground, 0.3 * rain), dim),
      glow: look.glow,
      glowStrength: look.glowStrength * (1 - 0.8 * rain),
      band: look.band,
      bandStrength: look.bandStrength * (1 - 0.7 * rain),
    };
  }
  const snow = Math.min(1, Math.max(0, w.snow));
  if (snow > 0) look = { ...look, ground: mix(look.ground, scale(SNOW_GROUND, luma(look.zenith) / luma(SKY_KEYS.day.zenith)), 0.55 * snow) };
  return look;
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** The sky's gradient only (up/down): zenith to horizon above, horizon to ground below. */
function gradient(look: SkyLook, y: number): RGB {
  const above = mix(look.horizon, look.zenith, Math.pow(Math.max(0, y), 0.6));
  return mix(look.ground, above, smooth(-0.12, 0.04, y));
}

/**
 * Light arriving from direction `d` (unit, world space, +Y up). `toSun` is the unit direction towards the sun.
 */
export function skyRadiance(look: SkyLook, d: { x: number; y: number; z: number }, toSun: { x: number; y: number; z: number }): RGB {
  const g = gradient(look, d.y);
  let r = g[0];
  let gg = g[1];
  let b = g[2];
  const cos = d.x * toSun.x + d.y * toSun.y + d.z * toSun.z;
  if (look.glowStrength > 0 && cos > 0) {
    const k = look.glowStrength * cos * cos * cos;
    r += look.glow[0] * k;
    gg += look.glow[1] * k;
    b += look.glow[2] * k;
  }
  if (look.bandStrength > 0) {
    // low on the horizon, on the sun's side of the sky
    const hs = Math.hypot(toSun.x, toSun.z) || 1;
    const hd = Math.hypot(d.x, d.z) || 1;
    const side = Math.max(0, (d.x * toSun.x + d.z * toSun.z) / (hs * hd));
    const k = look.bandStrength * side * side * Math.exp(-Math.abs(d.y - 0.05) * 5);
    r += look.band[0] * k;
    gg += look.band[1] * k;
    b += look.band[2] * k;
  }
  return [r, gg, b];
}

/** Evenly spread directions over the sphere (a Fibonacci spiral). */
function sphereDirections(n: number): Vector3[] {
  const out: Vector3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 2;
    const r = Math.sqrt(1 - y * y);
    const a = i * golden;
    out.push(new Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  return out;
}

const DIRS = sphereDirections(256);

/**
 * The diffuse light of a sky as Babylon's PBR shader wants it. In a right-handed scene Babylon flips z before it looks a
 * normal up in the environment (`REFLECTIONMAP_OPPOSITEZ`), so `rightHanded` stores each direction mirrored in z.
 */
export function skyPolynomial(look: SkyLook, toSun: { x: number; y: number; z: number }, rightHanded: boolean): SphericalPolynomial {
  const sh = new SphericalHarmonics();
  const solid = (4 * Math.PI) / DIRS.length;
  const at = new Vector3();
  const c = new Color3();
  for (const d of DIRS) {
    const L = skyRadiance(look, d, toSun);
    at.set(d.x, d.y, rightHanded ? -d.z : d.z);
    c.set(L[0], L[1], L[2]);
    sh.addLight(at, c, solid);
  }
  sh.convertIncidentRadianceToIrradiance();
  sh.convertIrradianceToLambertianRadiance();
  return SphericalPolynomial.FromHarmonics(sh);
}

/** Irradiance (already divided by π, as the shader uses it) a surface with normal `n` gets from a polynomial: the shader's own sum. */
export function evalPolynomial(p: SphericalPolynomial, n: { x: number; y: number; z: number }): RGB {
  const ch = (k: 'x' | 'y' | 'z') =>
    p.x[k] * n.x + p.y[k] * n.y + p.z[k] * n.z + p.xx[k] * n.x * n.x + p.yy[k] * n.y * n.y + p.zz[k] * n.z * n.z + p.xy[k] * n.x * n.y + p.yz[k] * n.y * n.z + p.zx[k] * n.z * n.x;
  return [ch('x'), ch('y'), ch('z')];
}

/** Cube face order the engines take raw data in: +X, −X, +Y, −Y, +Z, −Z. */
export const FACE_UP = 2;
export const FACE_DOWN = 3;

/**
 * The six faces of the reflection cube, RGBA8 in gamma space (the texture is marked gamma, so the shader turns each texel
 * back into the raw value). Only the up/down gradient is stored, so the faces need no orientation beyond "row 0 is the
 * top" on the four side faces, which holds for raw cube uploads on WebGL2 and WebGPU alike.
 */
export function skyFaces(look: SkyLook, size: number): Uint8Array[] {
  const enc = (v: number) => Math.round(Math.pow(Math.min(1, Math.max(0, v)), 1 / 2.2) * 255);
  const faces: Uint8Array[] = [];
  for (let f = 0; f < 6; f++) {
    const data = new Uint8Array(size * size * 4);
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const s = ((i + 0.5) / size) * 2 - 1;
        const t = ((j + 0.5) / size) * 2 - 1;
        const len = Math.sqrt(1 + s * s + t * t);
        // the y of the direction through this texel
        const y = f === FACE_UP ? 1 / len : f === FACE_DOWN ? -1 / len : -t / len;
        const c = gradient(look, y);
        const o = (j * size + i) * 4;
        data[o] = enc(c[0]);
        data[o + 1] = enc(c[1]);
        data[o + 2] = enc(c[2]);
        data[o + 3] = 255;
      }
    }
    faces.push(data);
  }
  return faces;
}

/** The numbers that decide what the sky looks like, to tell whether it changed enough to rebuild. */
function signature(look: SkyLook): number[] {
  return [...look.zenith, ...look.horizon, ...look.ground, ...scale(look.glow, look.glowStrength), ...scale(look.band, look.bandStrength)];
}

/**
 * How much of the sky's fill light comes from the IBL, read from the address: `?ibl=off` (or 0) keeps the old
 * hemispheric light only, `?ibl=0.5` blends the two, anything else is the default.
 */
export function iblFromQuery(search: string, fallback = 1): number {
  const v = new URLSearchParams(search).get('ibl');
  if (v === null || v === '' || v === 'on') return fallback;
  if (v === 'off') return 0;
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback;
}

export interface SkyLightOptions {
  /** Face size of the reflection cube (a power of two). */
  size?: number;
  /** How far the sky eases toward a new look per update (1: at once). */
  ease?: number;
}

/**
 * Owns the scene's environment texture. Call `update` every frame with the weather; it eases toward it and rebuilds the
 * light only when the change would show.
 */
export class SkyLight {
  readonly texture: RawCubeTexture;
  private look: SkyLook | null = null;
  /** The next update takes the sky as it is instead of easing toward it. */
  private snap = true;
  private applied: number[] = [];
  private strength = 1;
  /** How many times the light was rebuilt (for the stats line and tests). */
  rebuilds = 0;
  private readonly size: number;
  private readonly ease: number;

  constructor(
    private readonly scene: Scene,
    private readonly toSun: () => { x: number; y: number; z: number },
    o: SkyLightOptions = {},
  ) {
    this.size = o.size ?? 16;
    this.ease = o.ease ?? 0.06;
    const first = skyLook({ night: 0, rain: 0, snow: 0 });
    this.texture = new RawCubeTexture(scene, skyFaces(first, this.size), this.size, Constants.TEXTUREFORMAT_RGBA, Constants.TEXTURETYPE_UNSIGNED_BYTE, true, false, Constants.TEXTURE_TRILINEAR_SAMPLINGMODE);
    this.texture.name = 'skyLight';
    this.texture.gammaSpace = true;
    this.apply(first);
    scene.environmentTexture = this.texture;
    scene.environmentIntensity = this.strength;
  }

  /** 0 off … 1 full. The scene keeps the texture at 0 so no shader has to recompile when it comes back. */
  setStrength(k: number): void {
    this.strength = Math.max(0, k);
    this.scene.environmentIntensity = this.strength;
  }

  get level(): number {
    return this.strength;
  }

  /** The next update jumps straight to its sky (after a warm-up, or when the game loads at night). */
  reset(): void {
    this.snap = true;
  }

  /** Eases toward the sky for this weather; rebuilds the light when it moved enough to see. */
  update(w: SkyWeather): void {
    const want = skyLook(w);
    const cur = this.look && !this.snap ? mixLook(this.look, want, this.ease) : want;
    this.snap = false;
    this.look = cur;
    const sig = signature(cur);
    let moved = 0;
    for (let i = 0; i < sig.length; i++) moved = Math.max(moved, Math.abs(sig[i] - (this.applied[i] ?? -1)));
    if (moved > 0.004) this.apply(cur);
  }

  private apply(look: SkyLook): void {
    this.look = look;
    this.applied = signature(look);
    if (this.rebuilds > 0) this.texture.update(skyFaces(look, this.size), Constants.TEXTUREFORMAT_RGBA, Constants.TEXTURETYPE_UNSIGNED_BYTE, false);
    this.texture.sphericalPolynomial = skyPolynomial(look, this.toSun(), this.scene.useRightHandedSystem);
    this.rebuilds++;
  }

  dispose(): void {
    if (this.scene.environmentTexture === this.texture) this.scene.environmentTexture = null;
    this.texture.dispose();
  }
}
