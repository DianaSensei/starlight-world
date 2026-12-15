import { afterEach, describe, expect, it } from 'vitest';
import {
  TILE_H,
  TILE_W,
  getViewAngle,
  getZoom,
  groundHeight,
  screenToTile,
  setElevation,
  setViewAngle,
  setViewPivot,
  setZoom,
  sideOf,
  tileToScreen,
  unrotateDelta,
} from '@starlight/sim/world/iso';
import { isoProjection } from './view';

const reset = (): void => {
  setViewAngle(0);
  setZoom(1);
  setViewPivot(47.5, 35.5);
  setElevation(null);
};

afterEach(reset);

describe('isoProjection', () => {
  it('keeps the 2:1 isometric golden numbers at the default view', () => {
    reset();
    expect(isoProjection.tileToScreen(48, 36)).toEqual({ x: 384, y: 1344 });
    expect(isoProjection.tileToScreen(48.5, 36)).toEqual({ x: 400, y: 1352 });
    expect(isoProjection.screenToTile(400, 1352)).toEqual({ x: 48.5, y: 36 });
    expect(isoProjection.rotateDelta(1, 0)).toEqual({ x: 1, y: 0 });
    expect(isoProjection.sideOf(1, 0)).toBe(1);
    expect(isoProjection.tileWidth).toBe(TILE_W);
    expect(isoProjection.tileHeight).toBe(TILE_H);
  });

  it('follows the angle, zoom, pivot and elevation the iso module holds', () => {
    setViewPivot(40, 30);
    setElevation((x, y) => 0.05 * x + 0.02 * y);
    setViewAngle(Math.PI / 2);
    setZoom(2.5);
    expect(isoProjection.tileToScreen(12.25, 60.75)).toEqual(tileToScreen(12.25, 60.75));
    expect(isoProjection.screenToTile(-37, 91)).toEqual(screenToTile(-37, 91));
    const rotated = isoProjection.rotateDelta(1, 0);
    expect(rotated.x).toBeCloseTo(0, 10);
    expect(rotated.y).toBeCloseTo(1, 10);
    expect(isoProjection.sideOf(1, 0)).toBeCloseTo(-1, 10);
    expect(isoProjection.unrotateDelta(0, 1)).toEqual({ x: 1, y: 0 });
    expect(isoProjection.viewAngle()).toBe(getViewAngle());
    expect(isoProjection.zoom()).toBe(getZoom());
    expect(isoProjection.groundHeight(12, 8)).toBe(groundHeight(12, 8));
    expect(isoProjection.unrotateDelta(2, 3)).toEqual(unrotateDelta(2, 3));
  });

  it('round-trips ground points through screen space on hills', () => {
    setViewPivot(40, 30);
    setElevation((x, y) => 0.4 * Math.sin(x / 7) + 0.2 * Math.cos(y / 5));
    setViewAngle(0.7);
    setZoom(0.8);
    for (const [x, y] of [
      [0, 0],
      [40, 30],
      [12.25, 60.75],
      [100, 10],
    ]) {
      const s = isoProjection.tileToScreen(x, y);
      const back = isoProjection.screenToTile(s.x, s.y);
      expect(back.x).toBeCloseTo(x, 4);
      expect(back.y).toBeCloseTo(y, 4);
    }
  });
});
