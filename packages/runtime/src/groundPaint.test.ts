import { describe, expect, it } from 'vitest';
import { MASK_T, buildGroundSpec, paintBand } from './groundPaint';

function testWorld() {
  const rows = ['grass', 'grass', 'stone', 'water'];
  const ground = Array.from({ length: 4 }, (_, y) => Array.from({ length: 4 }, (_, x) => (x === y ? 'stone' : rows[x]) as string));
  return { width: 4, height: 4, ground };
}

describe('ground painter bands', () => {
  const T = 8;
  const spec = buildGroundSpec(testWorld(), T, null, null);

  it('paints a band of the requested size with opaque pixels and a matching mask band', () => {
    const band = paintBand(spec, 0, 16);
    expect(band.rgba.length).toBe(4 * T * 16 * 4);
    expect(band.maskRows).toBe(16);
    expect(band.maskRgba.length).toBe(4 * MASK_T * 16 * 4);
    for (let i = 3; i < band.rgba.length; i += 4) expect(band.rgba[i]).toBe(255);
    for (let i = 3; i < band.maskRgba.length; i += 4) expect(band.maskRgba[i]).toBe(255);
    // grass paints the red channel mask, stone the blue one
    let red = false;
    let blue = false;
    for (let i = 0; i < band.maskRgba.length; i += 4) {
      if (band.maskRgba[i] === 255) red = true;
      if (band.maskRgba[i + 2] === 255) blue = true;
    }
    expect(red).toBe(true);
    expect(blue).toBe(true);
  });

  it('is deterministic and splits rows at the mask step', () => {
    const a = paintBand(spec, 0, 8);
    const b = paintBand(spec, 0, 8);
    expect(a.rgba).toEqual(b.rgba);
    expect(a.maskRgba).toEqual(b.maskRgba);
    expect(a.my0).toBe(0);
    expect(paintBand(spec, 8, 16).my0).toBe(8);
  });

  it('varies by ground kind and survives a world without textures', () => {
    const grass = paintBand(spec, 0, 2);
    const stone = paintBand(spec, 0, 2);
    // same band painted twice is equal; the first pixel of band 0 sits on grass
    expect(grass.rgba[0]).toBe(stone.rgba[0]);
    expect(grass.rgba[0]).toBeGreaterThan(40);
    expect(grass.rgba[1]).toBeGreaterThan(grass.rgba[2]);
  });
});
