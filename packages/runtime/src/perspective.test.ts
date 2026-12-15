import { describe, expect, it } from 'vitest';
import { CAM3D, PerspectiveProjection } from './perspective';

function make(): PerspectiveProjection {
  const p = new PerspectiveProjection();
  p.setViewport(1440, 813);
  p.snap(10, 20);
  return p;
}

describe('PerspectiveProjection', () => {
  it('projects the followed tile to the centre of the screen', () => {
    const p = make();
    const s = p.tileToScreen(10, 20);
    expect(Math.abs(s.x)).toBeLessThan(1e-6);
    expect(Math.abs(s.y)).toBeLessThan(1e-6);
  });
  it('round-trips a tile through screen and back (flat ground)', () => {
    const p = make();
    for (const [x, y] of [[10, 20], [13.5, 17.25], [6, 23], [10, 15]] as const) {
      const s = p.tileToScreen(x, y);
      const back = p.screenToTile(s.x, s.y);
      expect(back.x).toBeCloseTo(x, 3);
      expect(back.y).toBeCloseTo(y, 3);
    }
  });
  it('puts a point farther from the camera higher on screen', () => {
    const p = make();
    // camera sits toward +X/+Z (yaw 45°); a tile beyond the target is farther away and projects upward.
    const far = p.tileToScreen(8, 18);
    expect(far.y).toBeLessThan(-10);
    // a point closer to the camera projects below the centre
    const near = p.tileToScreen(12, 22);
    expect(near.y).toBeGreaterThan(10);
  });
  it('height projects upward and reports a positive pixel-per-unit scale', () => {
    const p = make();
    const ground = p.tileToScreen(10, 20);
    const head = p.tileToScreenH(10, 20, 1.7);
    expect(head.y).toBeLessThan(ground.y - 20);
    expect(p.heightPx(10, 20)).toBeGreaterThan(20);
  });
  it('follows the hero smoothly and snaps on the first frame', () => {
    const p = new PerspectiveProjection();
    p.setViewport(1440, 813);
    p.follow(5, 6, 1 / 60);
    expect(p.targetX).toBe(5);
    expect(p.targetY).toBe(6);
    p.follow(15, 16, 1 / 60);
    expect(p.targetX).toBeGreaterThan(5);
    expect(p.targetX).toBeLessThan(15);
  });
  it('clamps tilt and maps zoom to orbit distance', () => {
    const p = make();
    p.tilt(100);
    p.follow(10, 20, 1);
    expect(p.pitch).toBeLessThanOrEqual(CAM3D.pitchMax + 1e-6);
    p.tilt(-100);
    p.follow(10, 20, 1);
    expect(p.pitch).toBeGreaterThanOrEqual(CAM3D.pitchMin - 1e-6);
    p.setZoom(4);
    p.follow(10, 20, 1);
    expect(p.distance).toBeCloseTo(CAM3D.distance / 4, 1);
    expect(p.zoomValue()).toBeGreaterThan(1);
  });
  it('turns the view angle opposite the camera yaw', () => {
    const p = make();
    const a0 = p.viewAngle();
    p.rotateYaw(Math.PI / 2);
    p.follow(10, 20, 1);
    expect(p.viewAngle()).toBeCloseTo(a0 - Math.PI / 2, 3);
  });
});
