import { describe, expect, it } from 'vitest';
import { clampMouseSens, MOUSE_SENS_MAX, MOUSE_SENS_MIN } from './camera';

describe('clampMouseSens', () => {
  it('keeps values in range and defaults to 1', () => {
    expect(clampMouseSens('1.5')).toBe(1.5);
    expect(clampMouseSens(99)).toBe(MOUSE_SENS_MAX);
    expect(clampMouseSens(0)).toBe(MOUSE_SENS_MIN);
    expect(clampMouseSens(null)).toBe(1);
    expect(clampMouseSens('abc')).toBe(1);
  });
});
