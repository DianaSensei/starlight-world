import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { InternalTexture, InternalTextureSource } from '@babylonjs/core/Materials/Textures/internalTexture.js';
import { Scene } from '@babylonjs/core/scene.js';
import { describe, expect, it } from 'vitest';
import { FACE_DOWN, FACE_UP, SKY_KEYS, SkyLight, evalPolynomial, iblFromQuery, skyFaces, skyLook, skyPolynomial, type SkyLook } from './skyLight';

const UP = { x: 0, y: 1, z: 0 };
const DOWN = { x: 0, y: -1, z: 0 };
const toSun = { x: 0.368, y: 0.84, z: 0.395 };
const lum = (c: readonly number[]) => c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114;
const warmth = (c: readonly number[]) => c[0] - c[2];

const flat = (c: [number, number, number]): SkyLook => ({ zenith: c, horizon: c, ground: c, glow: c, glowStrength: 0, band: c, bandStrength: 0 });

describe('sky light', () => {
  it('lights a surface under a uniform sky like a hemispheric light of the same colour', () => {
    const p = skyPolynomial(flat([0.8, 0.5, 0.2]), toSun, true);
    for (const n of [UP, DOWN, { x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }]) {
      const e = evalPolynomial(p, n);
      expect(e[0]).toBeCloseTo(0.8, 1);
      expect(e[1]).toBeCloseTo(0.5, 1);
      expect(e[2]).toBeCloseTo(0.2, 1);
    }
  });

  it('keeps the day sky as bright as the hemispheric light it replaces', () => {
    const p = skyPolynomial(skyLook({ night: 0, rain: 0, snow: 0 }), toSun, true);
    // hemispheric light by day: intensity 1.02, top 0xcfdcff, ground 0x8a7a5c
    expect(lum(evalPolynomial(p, UP))).toBeGreaterThan(0.75);
    expect(lum(evalPolynomial(p, UP))).toBeLessThan(1.05);
    expect(lum(evalPolynomial(p, DOWN))).toBeLessThan(lum(evalPolynomial(p, UP)));
  });

  it('is darker and bluer at night, warmer at dusk', () => {
    const at = (night: number) => evalPolynomial(skyPolynomial(skyLook({ night, rain: 0, snow: 0 }), toSun, true), { x: 0.6, y: 0.2, z: 0.77 });
    expect(lum(at(1))).toBeLessThan(lum(at(0)) * 0.8);
    expect(warmth(at(1))).toBeLessThan(0);
    expect(warmth(at(0.5))).toBeGreaterThan(warmth(at(0)));
  });

  it("puts the warm side of the sky towards the sun, mirrored in z for Babylon's right-handed lookup", () => {
    const look = skyLook({ night: 0.5, rain: 0, snow: 0 });
    const h = Math.hypot(toSun.x, toSun.z);
    const facing = { x: toSun.x / h, y: 0, z: toSun.z / h };
    const away = { x: -facing.x, y: 0, z: -facing.z };
    // the shader flips z before the lookup in a right-handed scene
    const rh = skyPolynomial(look, toSun, true);
    const lookup = (n: typeof facing) => evalPolynomial(rh, { x: n.x, y: n.y, z: -n.z });
    expect(warmth(lookup(facing))).toBeGreaterThan(warmth(lookup(away)) + 0.05);
    const lh = skyPolynomial(look, toSun, false);
    expect(warmth(evalPolynomial(lh, facing))).toBeGreaterThan(warmth(evalPolynomial(lh, away)) + 0.05);
  });

  it('greys the sky in the rain and whitens the ground under snow', () => {
    const dry = skyLook({ night: 0, rain: 0, snow: 0 });
    const wet = skyLook({ night: 0, rain: 1, snow: 0 });
    expect(Math.abs(wet.zenith[2] - wet.zenith[0])).toBeLessThan(Math.abs(dry.zenith[2] - dry.zenith[0]));
    expect(wet.glowStrength).toBeLessThan(dry.glowStrength);
    expect(lum(skyLook({ night: 0, rain: 0, snow: 1 }).ground)).toBeGreaterThan(lum(dry.ground) * 1.3);
  });

  it('matches the night key to the old night fill', () => {
    expect(skyLook({ night: 1, rain: 0, snow: 0 }).zenith).toEqual(SKY_KEYS.night.zenith);
  });

  it('stores the cube with the sky on the up face and the ground on the down face, top rows up', () => {
    const look = skyLook({ night: 0, rain: 0, snow: 0 });
    const f = skyFaces(look, 16);
    expect(f).toHaveLength(6);
    const px = (face: Uint8Array, i: number, j: number) => face[(j * 16 + i) * 4 + 2];
    expect(px(f[FACE_UP], 8, 8)).toBeGreaterThan(px(f[FACE_DOWN], 8, 8));
    for (const side of [0, 1, 4, 5]) expect(px(f[side], 8, 0)).toBeGreaterThan(px(f[side], 8, 15));
  });

  it('reads the IBL level from the address', () => {
    expect(iblFromQuery('')).toBe(1);
    expect(iblFromQuery('?ibl=off')).toBe(0);
    expect(iblFromQuery('?ibl=0')).toBe(0);
    expect(iblFromQuery('?renderer=webgpu&ibl=0.4')).toBeCloseTo(0.4);
    expect(iblFromQuery('?ibl=7')).toBe(1);
    expect(iblFromQuery('?ibl=nope')).toBe(1);
  });

  it('owns the environment texture and rebuilds only when the sky moves', () => {
    const engine = new NullEngine();
    // the null engine has no GL to hold a raw cube: stand in for the two calls the texture makes
    const raw = engine as unknown as Record<string, unknown>;
    raw.createRawCubeTexture = (_d: unknown, size: number) => {
      const t = new InternalTexture(engine, InternalTextureSource.CubeRaw);
      t.isCube = true;
      t.width = t.height = t.baseWidth = t.baseHeight = size;
      t.isReady = true;
      return t;
    };
    let uploads = 0;
    raw.updateRawCubeTexture = () => uploads++;
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    const sky = new SkyLight(scene, () => toSun, { ease: 0.5 });
    expect(scene.environmentTexture).toBe(sky.texture);
    expect(sky.texture.sphericalPolynomial).not.toBeNull();
    const n = sky.rebuilds;
    sky.update({ night: 0, rain: 0, snow: 0 });
    expect(sky.rebuilds).toBe(n);
    // the first update takes the sky at once
    sky.update({ night: 1, rain: 0, snow: 0 });
    expect(sky.rebuilds).toBe(n + 1);
    expect(uploads).toBe(1);
    // later ones ease toward it
    sky.update({ night: 0, rain: 0, snow: 0 });
    sky.update({ night: 0, rain: 0, snow: 0 });
    expect(sky.rebuilds).toBe(n + 3);
    sky.reset();
    sky.update({ night: 1, rain: 0, snow: 0 });
    sky.update({ night: 1, rain: 0, snow: 0 });
    expect(sky.rebuilds).toBe(n + 4);
    sky.setStrength(0);
    expect(scene.environmentIntensity).toBe(0);
    sky.dispose();
    expect(scene.environmentTexture).toBeNull();
    engine.dispose();
  });
});
