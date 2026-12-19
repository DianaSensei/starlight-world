import { describe, expect, it } from 'vitest';
import { CAM3D, PerspectiveProjection } from './perspective';
import { easeAngle, headingDir, keysToTile, nextLockTarget, shortestTurn, yawLooking } from './thirdPerson';

describe('yawLooking', () => {
  it('points the camera along the given tile direction', () => {
    const p = new PerspectiveProjection();
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [-1, -1],
      [0.3, -0.8],
    ]) {
      p.rotateYaw(yawLooking(dx, dy) - CAM3D.yaw);
      const f = p.forward();
      const len = Math.hypot(dx, dy);
      expect(f.x).toBeCloseTo(dx / len, 6);
      expect(f.y).toBeCloseTo(dy / len, 6);
      p.rotateYaw(CAM3D.yaw - yawLooking(dx, dy)); // back to the start
    }
  });
});

describe('shortestTurn / easeAngle', () => {
  it('turns the short way across the ±π seam', () => {
    expect(shortestTurn(3.0, -3.0)).toBeCloseTo(Math.PI * 2 - 6.0, 6);
    expect(shortestTurn(-3.0, 3.0)).toBeCloseTo(-(Math.PI * 2 - 6.0), 6);
    expect(shortestTurn(0, 0.5)).toBeCloseTo(0.5, 9);
  });
  it('eases toward the goal without overshooting and not at all with no time', () => {
    expect(easeAngle(0, 1, 0, 5)).toBe(0);
    const a = easeAngle(0, 1, 0.1, 5);
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(1);
    expect(easeAngle(0, 1, 100, 5)).toBeCloseTo(1, 6);
  });
});

describe('headingDir', () => {
  it('is the inverse of heading = atan2(dx, dy)', () => {
    const h = Math.atan2(0.6, -0.8);
    const d = headingDir(h);
    expect(d.x).toBeCloseTo(0.6, 9);
    expect(d.y).toBeCloseTo(-0.8, 9);
  });
});

describe('nextLockTarget', () => {
  const me = { x: 0, y: 0 };
  const fwd = { x: 1, y: 0 };
  const front = { id: 'front', x: 4, y: 0 };
  const near_behind = { id: 'behind', x: -2, y: 0 };
  const far = { id: 'far', x: 30, y: 0 };
  it('prefers what the camera looks at over a closer monster behind it', () => {
    expect(nextLockTarget(me, fwd, [near_behind, front], 10, null)).toBe(front);
  });
  it('ignores monsters out of range, and returns null when none is left', () => {
    expect(nextLockTarget(me, fwd, [far], 10, null)).toBeNull();
    expect(nextLockTarget(me, fwd, [], 10, null)).toBeNull();
  });
  it('cycles on the next press, and wraps round', () => {
    const list = [front, near_behind];
    const first = nextLockTarget(me, fwd, list, 10, null);
    const second = nextLockTarget(me, fwd, list, 10, first);
    const third = nextLockTarget(me, fwd, list, 10, second);
    expect(first).toBe(front);
    expect(second).toBe(near_behind);
    expect(third).toBe(front);
  });
  it('starts again when the locked one is no longer a candidate', () => {
    expect(nextLockTarget(me, fwd, [front], 10, far)).toBe(front);
  });
});

describe('keysToTile', () => {
  it('walks the way the camera looks at any yaw, and matches the 2.5D mapping at the default view', () => {
    const p = new PerspectiveProjection();
    for (const yaw of [CAM3D.yaw, 0.3, 2.1, -1.7, 4]) {
      p.rotateYaw(yaw - CAM3D.yaw);
      const f = p.forward();
      const w = keysToTile(f, -1, -1);
      expect(w.x).toBeCloseTo(f.x, 6);
      expect(w.y).toBeCloseTo(f.y, 6);
      const s = keysToTile(f, 1, 1);
      expect(s.x).toBeCloseTo(-f.x, 6);
      expect(s.y).toBeCloseTo(-f.y, 6);
      // D is the camera's right: facing (fx, fy) on a y-down map, right is (-fy, fx)... checked against the default view below
      const d = keysToTile(f, 1, -1);
      expect(Math.hypot(d.x, d.y)).toBeCloseTo(1, 6);
      expect(d.x * f.x + d.y * f.y).toBeCloseTo(0, 6);
      p.rotateYaw(CAM3D.yaw - yaw);
    }
    const f0 = p.forward();
    const d0 = keysToTile(f0, 1, -1);
    expect(d0.x).toBeCloseTo(Math.SQRT1_2, 6);
    expect(d0.y).toBeCloseTo(-Math.SQRT1_2, 6);
  });
});
