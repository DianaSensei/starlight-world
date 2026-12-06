import { describe, expect, it } from 'vitest';
import { HEAD_WORLD, PX_PER_UNIT, TAG_GAP, headAnchorY } from './tagAnchor';

describe('name tag anchor', () => {
  it('keeps the same pixel gap above the head at every zoom and render scale', () => {
    for (const scale of [1, 2])
      for (const zoom of [0.6, 1, 1.5, 2.4]) {
        const headTop = 500 - HEAD_WORLD * PX_PER_UNIT * zoom * scale;
        expect(headTop - headAnchorY(500, zoom, scale)).toBeCloseTo(TAG_GAP * scale, 6);
      }
  });
  it('lifts bubbles and marks by a constant pixel amount', () => {
    expect(headAnchorY(300, 2, 1) - headAnchorY(300, 2, 1, 16)).toBeCloseTo(16, 6);
  });
});
