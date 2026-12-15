import { describe, expect, it } from 'vitest';
import { ISO_DISTANCE, ISO_ELEVATION, PX, isoFrustum, isoHalfWidth, isoPose, orbitPose } from './isoCamera';

describe('iso camera maths', () => {
  it('stands ISO_DISTANCE from the target at the iso elevation, whatever the turn', () => {
    for (const turn of [0, 0.7, Math.PI / 2, 3.3]) {
      const p = isoPose(10, 20, 0.5, turn);
      const dx = p.position.x - p.target.x;
      const dy = p.position.y - p.target.y;
      const dz = p.position.z - p.target.z;
      expect(Math.hypot(dx, dy, dz)).toBeCloseTo(ISO_DISTANCE, 6);
      expect(dy / ISO_DISTANCE).toBeCloseTo(Math.sin(ISO_ELEVATION), 6);
    }
  });

  it('looks at the target on the ground and keeps the ground height', () => {
    const p = isoPose(3, 4, 1.25, 0);
    expect(p.target).toEqual({ x: 3, y: 1.25, z: 4 });
    expect(p.position.y).toBeCloseTo(Math.sin(ISO_ELEVATION) * ISO_DISTANCE + 1.25, 6);
  });

  it('at turn 0 the camera is on the +x, +z side (the same view as the Pixi scene)', () => {
    const p = isoPose(0, 0, 0, 0);
    expect(p.position.x).toBeGreaterThan(0);
    expect(p.position.z).toBeGreaterThan(0);
    expect(p.position.x).toBeCloseTo(p.position.z, 9);
  });

  it('a quarter turn moves the camera a quarter of the way round the target', () => {
    const a = isoPose(0, 0, 0, 0).position;
    const b = isoPose(0, 0, 0, Math.PI / 2).position;
    // Rotating (x, z) by 90 degrees about the target: (x, z) -> (x', z') with the same length.
    expect(Math.hypot(a.x, a.z)).toBeCloseTo(Math.hypot(b.x, b.z), 6);
    expect(a.x * b.x + a.z * b.z).toBeCloseTo(0, 6);
  });

  it('frames the width like the Pixi camera: half the width in world units, zoom divides it', () => {
    expect(isoHalfWidth(1280, 1)).toBeCloseTo(1280 / 2 / PX, 9);
    expect(isoHalfWidth(1280, 2)).toBeCloseTo(isoHalfWidth(1280, 1) / 2, 9);
    const f = isoFrustum(10, 2);
    expect(f).toEqual({ left: -10, right: 10, top: 5, bottom: -5 });
  });

  it('the orbit pose stands `distance` from the target at `pitch` above the ground', () => {
    const p = orbitPose(10, 20, 0.5, { yaw: 2.1, pitch: 0.8, distance: 22 });
    const dx = p.position.x - p.target.x;
    const dy = p.position.y - p.target.y;
    const dz = p.position.z - p.target.z;
    expect(p.target).toEqual({ x: 10, y: 0.5, z: 20 });
    expect(Math.hypot(dx, dy, dz)).toBeCloseTo(22, 6);
    expect(Math.asin(dy / 22)).toBeCloseTo(0.8, 6);
    expect(Math.atan2(dz, dx)).toBeCloseTo(2.1, 6);
  });
});
