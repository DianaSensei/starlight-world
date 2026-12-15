import { describe, expect, it } from 'vitest';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { rgb, setRgb } from './colour';

describe('setRgb', () => {
  it('writes the same colour as rgb into the given object', () => {
    const target = new Color3(0, 0, 0);
    for (const hex of [0x000000, 0xffffff, 0x6d8dff, 0x2e3c70]) {
      expect(setRgb(target, hex)).toBe(target);
      expect(target.equals(rgb(hex))).toBe(true);
    }
  });
});
