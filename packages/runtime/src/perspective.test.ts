import { describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { createStage } from '@starlight/render-babylon/stage';
import { groundHeight } from '@starlight/sim/world/iso';
import { CAM3D, PerspectiveProjection } from './perspective';

function make(): PerspectiveProjection {
  const p = new PerspectiveProjection();
  p.setViewport(1440, 813);
  p.snap(10, 20);
  return p;
}

describe('PerspectiveProjection', () => {
  it('aims at shoulder height above the followed tile, so the hero stands below the centre', () => {
    const p = make();
    const s = p.tileToScreenH(10, 20, CAM3D.lift);
    expect(p.tileToScreen(10, 20).y).toBeGreaterThan(20);
    // Babylon's matrices are 32-bit floats: a thousandth of a pixel is far below anything drawn.
    expect(Math.abs(s.x)).toBeLessThan(1e-3);
    expect(Math.abs(s.y)).toBeLessThan(1e-3);
  });
  it('puts labels exactly where the Babylon camera aimed by the stage draws the world', () => {
    const engine = new NullEngine({ renderWidth: 1200, renderHeight: 700, textureSize: 256, deterministicLockstep: false, lockstepMaxSteps: 1 });
    const stage = createStage(engine);
    const p = new PerspectiveProjection();
    p.setViewport(1200, 700);
    p.snap(12.5, 30.25);
    p.yaw = 2.1;
    p.pitch = 0.8;
    p.distance = 22;
    stage.setView(p.targetX, p.targetY, { groundHeight: groundHeight(p.targetX, p.targetY) + CAM3D.lift, orbit: { yaw: p.yaw, pitch: p.pitch, distance: p.distance, fov: CAM3D.fov } });
    stage.scene.onBeforeRenderObservable.notifyObservers(stage.scene);
    const cam = stage.camera;
    const transform = cam.getViewMatrix(true).multiply(cam.getProjectionMatrix(true));
    const viewport = cam.viewport.toGlobal(1200, 700);
    for (const [x, y, h] of [[12.5, 30.25, 0], [15, 28, 1.7], [8, 33, 0]] as const) {
      const real = Vector3.Project(new Vector3(x, groundHeight(x, y) + h, y), Matrix.Identity(), transform, viewport);
      const ours = p.tileToScreenH(x, y, h);
      expect(ours.x).toBeCloseTo(real.x - 600, 2);
      expect(ours.y).toBeCloseTo(real.y - 350, 2);
    }
    stage.dispose();
    engine.dispose();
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
    const mid = p.tileToScreen(10, 20).y;
    const far = p.tileToScreen(8, 18);
    expect(far.y).toBeLessThan(mid - 10);
    // a point closer to the camera projects below the centre
    const near = p.tileToScreen(12, 22);
    expect(near.y).toBeGreaterThan(mid + 10);
  });
  it('height projects upward and reports a positive pixel-per-unit scale', () => {
    const p = make();
    const ground = p.tileToScreen(10, 20);
    const head = p.tileToScreenH(10, 20, 1.7);
    expect(head.y).toBeLessThan(ground.y - 20);
    expect(p.heightPx(10, 20)).toBeGreaterThan(20);
  });
  it('follows the hero rigidly and snaps on the first frame', () => {
    const p = new PerspectiveProjection();
    p.setViewport(1440, 813);
    p.follow(5, 6, 1 / 60);
    expect(p.targetX).toBe(5);
    expect(p.targetY).toBe(6);
    p.follow(15, 16, 1 / 60);
    expect(p.targetX).toBe(15);
  });
  it('clamps tilt and maps zoom to orbit distance', () => {
    const p = make();
    p.tilt(100);
    p.follow(10, 20, 1);
    expect(p.pitch).toBeLessThanOrEqual(CAM3D.pitchMax + 1e-6);
    p.tilt(-100);
    p.follow(10, 20, 1);
    expect(p.pitch).toBeGreaterThanOrEqual(CAM3D.pitchMin - 1e-6);
    p.setZoom(2);
    p.follow(10, 20, 1);
    expect(p.distance).toBeCloseTo(CAM3D.distance / 2, 1);
    expect(p.zoomValue()).toBeGreaterThan(1);
  });
  it('turns the view angle opposite the camera yaw', () => {
    const p = make();
    const a0 = p.viewAngle();
    p.rotateYaw(Math.PI / 2);
    p.follow(10, 20, 1);
    expect(p.viewAngle()).toBeCloseTo(a0 - Math.PI / 2, 3);
  });
  it('comes in when a solid body stands behind the hero, and goes back out when it clears', () => {
    const p = make();
    p.follow(10, 20, 1);
    const open = p.distance;
    // a wall right behind the hero, on the camera's side
    p.solid = (x, z) => x > 10 + Math.cos(CAM3D.yaw) * 3 && z > 20 + Math.sin(CAM3D.yaw) * 3 - 0.2;
    for (let i = 0; i < 40; i++) p.follow(10, 20, 0.05);
    expect(p.distance).toBeLessThan(open - 3);
    expect(p.distance).toBeGreaterThanOrEqual(1.6);
    p.solid = null;
    for (let i = 0; i < 400; i++) p.follow(10, 20, 0.05);
    expect(p.distance).toBeCloseTo(open, 1);
  });
  it('never pumps: walking past a wall edge changes the distance gently, every frame', () => {
    const p = make();
    p.solid = (x, z) => z > 22 && x > 12 && x < 16; // a wall block the camera's ray clips as the hero passes
    p.follow(10, 20, 1);
    let prev = p.distance;
    let worst = 0;
    let flips = 0;
    let dir = 0;
    for (let i = 0; i < 600; i++) {
      p.follow(8 + i * 0.02, 20, 1 / 60);
      const d = p.distance - prev;
      worst = Math.max(worst, Math.abs(d));
      const s = Math.abs(d) > 1e-4 ? Math.sign(d) : 0;
      if (s && dir && s !== dir) flips++;
      if (s) dir = s;
      prev = p.distance;
    }
    expect(worst).toBeLessThan(0.12);
    expect(flips).toBeLessThanOrEqual(4);
  });
});
