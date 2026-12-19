/**
 * The 3D camera's projection: an orbiting perspective camera around the hero. It implements the same
 * `ViewProjection` contract as the 2.5D iso view so labels, health bars, telegraphs, floating text and
 * picking stay on their tiles in both camera modes.
 *
 * World coordinates match the Babylon scene: tile x → world X, tile y → world Z, height above ground → world Y.
 * `tileToScreen` returns CSS pixel offsets from the viewport centre; the renderer adds the centre itself.
 */
import { ELEV_PX, TILE_H, TILE_W, groundHeight } from '@starlight/sim/world/iso';
import type { Vec2 } from '@starlight/sim/data/model';
import type { ViewProjection } from './view';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Viewport } from '@babylonjs/core/Maths/math.viewport.js';
import { ORBIT_FAR, ORBIT_NEAR, orbitPose } from '@starlight/render-babylon/isoCamera';
import { easeAngle } from './thirdPerson';

/** Scratch vector for projections (never held across calls). */
const PROBE = new Vector3();

export const CAM3D = {
  fov: 0.85,
  yaw: Math.PI / 4,
  pitch: 0.42,
  distance: 10,
  /** The camera aims this far above the ground under the hero (about shoulder height), so the hero stands in the lower third. */
  lift: 1.2,
  pitchMin: 0.08,
  pitchMax: 1.2,
  distanceMin: 3,
  distanceMax: 40,
} as const;

export interface CameraPose {
  eye: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
  fov: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const smooth = (dt: number, rate: number): number => 1 - Math.exp(-Math.max(0, dt) * rate);

export class PerspectiveProjection implements ViewProjection {
  readonly tileWidth = TILE_W;
  readonly tileHeight = TILE_H;
  readonly elevPx = ELEV_PX;
  readonly screenSpace = true;

  width = 1440;
  height = 813;

  /** Smoothed look-at tile (the hero's tile, chased over time). */
  targetX = 0;
  targetY = 0;

  /** Current and goal orbit angles / distance. */
  yaw: number = CAM3D.yaw;
  pitch: number = CAM3D.pitch;
  distance: number = CAM3D.distance;
  private yawGoal: number = CAM3D.yaw;
  private pitchGoal: number = CAM3D.pitch;
  private distanceGoal: number = CAM3D.distance;
  private primed = false;

  setViewport(width: number, height: number): void {
    if (width > 0) this.width = width;
    if (height > 0) this.height = height;
  }

  /** Snap the camera straight onto a tile (first frame, scene rebuild, teleport). */
  snap(x: number, y: number): void {
    this.targetX = x;
    this.targetY = y;
    this.primed = true;
  }

  /** Let the next follow() snap instead of easing (used after the build-time warm-up frames). */
  resetFollow(): void {
    this.primed = false;
  }

  /** Ease the look-at tile toward the hero. */
  follow(x: number, y: number, dt: number): void {
    if (!this.primed) {
      this.snap(x, y);
      return;
    }
    // Rigid: any lag between the camera and the hero shows as the hero drifting on screen, and varies with frame timing (judder).
    this.targetX = x;
    this.targetY = y;
    const a = smooth(dt, 10);
    this.yaw += (this.yawGoal - this.yaw) * a;
    this.pitch += (this.pitchGoal - this.pitch) * a;
    // Never inside the ground or a building: comes in fast when something is in the way, goes back out slowly.
    // The clear distance is itself low-passed (in quickly, out slowly), so a bump in the ground or a wall edge sliding past never makes the camera pump.
    const clear = Math.min(this.distanceGoal, this.clearDistance());
    this.reach = Math.min(this.distanceGoal, this.reach + (clear - this.reach) * smooth(dt, clear < this.reach ? 9 : 1.2));
    this.distance += (Math.min(this.distanceGoal, this.reach) - this.distance) * a;
  }

  /** The smoothed room behind the hero (never above the zoom goal). */
  private reach: number = CAM3D.distance;

  /** Whether a world point (tile x, tile y, height) is inside something solid: set by the scene (buildings, cliffs). */
  solid: ((x: number, y: number, h: number) => boolean) | null = null;

  /** How far the camera can stand back along its goal direction before the ground or a solid body gets between it and the hero. */
  private clearDistance(): number {
    const cp = Math.cos(this.pitchGoal);
    const dx = cp * Math.cos(this.yawGoal);
    const dh = Math.sin(this.pitchGoal);
    const dz = cp * Math.sin(this.yawGoal);
    const eh = this.groundHeight(this.targetX, this.targetY) + CAM3D.lift;
    for (let t = 1.2; t <= this.distanceGoal; t += 0.2) {
      const x = this.targetX + dx * t;
      const z = this.targetY + dz * t;
      const h = eh + dh * t;
      if (h < this.groundHeight(x, z) + 0.35 || this.solid?.(x, z, h)) return Math.max(1.6, t - 0.5);
    }
    return Infinity;
  }

  /** Orbit around the target by a yaw step (radians; positive turns the camera counter-clockwise around the hero). */
  rotateYaw(delta: number): void {
    this.yawGoal += delta;
  }

  /** Ease the camera's yaw goal toward `yaw` the short way (`rate` per second): used to swing it behind the hero or onto a target. */
  steerYaw(yaw: number, dt: number, rate: number): void {
    this.yawGoal = easeAngle(this.yawGoal, yaw, dt, rate);
  }

  /** The ground direction the camera looks along, as a unit tile vector (x = tile column, y = tile row). */
  forward(): { x: number; y: number } {
    return { x: -Math.cos(this.yawGoal), y: -Math.sin(this.yawGoal) };
  }

  /** Tilt the camera up/down within the playable pitch limits. */
  tilt(delta: number): void {
    this.pitchGoal = clamp(this.pitchGoal + delta, CAM3D.pitchMin, CAM3D.pitchMax);
  }

  /** Map the 2.5D zoom factor (0.6 far … 4 close) to a 3D orbit distance. */
  setZoom(zoom: number): void {
    this.distanceGoal = clamp(CAM3D.distance / Math.max(0.1, zoom), CAM3D.distanceMin, CAM3D.distanceMax);
  }

  /** Current zoom-equivalent of the orbit distance (used for culling and fallback scaling). */
  zoomValue(): number {
    return CAM3D.distance / this.distance;
  }

  pose(): CameraPose {
    const p = orbitPose(this.targetX, this.targetY, this.groundHeight(this.targetX, this.targetY) + CAM3D.lift, this);
    return { eye: p.position, target: p.target, fov: CAM3D.fov };
  }

  /** The camera's view and projection matrices, built with Babylon's own helpers the way its FreeCamera builds them. */
  private readonly viewM = new Matrix();
  private readonly projM = new Matrix();
  private readonly transformM = new Matrix();
  private readonly viewport = new Viewport(0, 0, 1, 1);
  private readonly eye = new Vector3();
  private readonly at = new Vector3();
  private readonly tmp = new Vector3();
  /** The camera state the matrices were built for; they are rebuilt only when it changes. */
  private built = [NaN, NaN, NaN, NaN, NaN, NaN, NaN];

  private matrices(): void {
    const b = this.built;
    if (b[0] === this.targetX && b[1] === this.targetY && b[2] === this.yaw && b[3] === this.pitch && b[4] === this.distance && b[5] === this.width && b[6] === this.height) return;
    b[0] = this.targetX;
    b[1] = this.targetY;
    b[2] = this.yaw;
    b[3] = this.pitch;
    b[4] = this.distance;
    b[5] = this.width;
    b[6] = this.height;
    const { eye, target } = this.pose();
    this.eye.set(eye.x, eye.y, eye.z);
    this.at.set(target.x, target.y, target.z);
    // The scene is right-handed (see render-babylon/stage.ts), and the camera keeps its vertical field of view fixed.
    Matrix.LookAtRHToRef(this.eye, this.at, Vector3.UpReadOnly, this.viewM);
    Matrix.PerspectiveFovRHToRef(CAM3D.fov, this.width / this.height, ORBIT_NEAR, ORBIT_FAR, this.projM, true, false);
    this.viewM.multiplyToRef(this.projM, this.transformM);
    this.viewport.width = this.width;
    this.viewport.height = this.height;
  }

  /** Project a world point (tile x, height above ground, tile y) to CSS px offsets from the viewport centre. */
  projectPoint(x: number, y: number, h: number): Vec2 {
    this.matrices();
    const p = this.tmp.set(x, this.groundHeight(x, y) + h, y);
    // A right-handed camera looks down its own -Z: a point must be in front of it to land on the screen.
    if (-Vector3.TransformCoordinatesToRef(p, this.viewM, PROBE).z < 0.05) return { x: 0, y: -1e4 }; // behind the camera: far above the screen
    Vector3.ProjectToRef(p, Matrix.IdentityReadOnly, this.transformM, this.viewport, PROBE);
    return { x: PROBE.x - this.width / 2, y: PROBE.y - this.height / 2 };
  }

  /** Whether a figure standing at a tile could be seen: in front of the camera and within `margin` CSS px of the screen. */
  inView(x: number, y: number, margin: number): boolean {
    const p = this.projectPoint(x, y, 0.9);
    return Math.abs(p.x) < this.width / 2 + margin && Math.abs(p.y) < this.height / 2 + margin;
  }

  tileToScreen(x: number, y: number): Vec2 {
    return this.projectPoint(x, y, 0);
  }

  tileToScreenH(x: number, y: number, h: number): Vec2 {
    return this.projectPoint(x, y, h);
  }

  heightPx(x: number, y: number): number {
    const a = this.projectPoint(x, y, 0).y;
    const b = this.projectPoint(x, y, 1).y;
    return Number.isFinite(a) && Number.isFinite(b) ? Math.max(0.5, Math.abs(a - b)) : 32;
  }

  /** Cast a ray through a CSS-pixel offset from the centre and find the terrain tile under it. */
  screenToTile(sx: number, sy: number): Vec2 {
    this.matrices();
    // The point on the far plane under the pointer, unprojected with the same matrices; the ray runs from the eye to it.
    Vector3.UnprojectFloatsToRef(sx + this.width / 2, sy + this.height / 2, 1, this.width, this.height, Matrix.IdentityReadOnly, this.viewM, this.projM, PROBE, false);
    const eye = this.eye;
    const dir = PROBE.subtractInPlace(eye).normalize();
    if (dir.y >= -1e-4) return { x: this.targetX, y: this.targetY };
    // Fixed-point refinement onto the terrain (flat ground converges in one step).
    let t = Math.max(0.5, -eye.y / dir.y);
    let x = eye.x + dir.x * t;
    let z = eye.z + dir.z * t;
    for (let i = 0; i < 8; i++) {
      const h = groundHeight(x, z);
      const nt = Math.max(0.5, (h - eye.y) / dir.y);
      x = eye.x + dir.x * nt;
      z = eye.z + dir.z * nt;
      if (Math.abs(nt - t) < 1e-4) break;
      t = nt;
    }
    return { x, y: z };
  }

  rotateDelta(dx: number, dy: number): Vec2 {
    const a = this.viewAngle();
    const c = Math.cos(a);
    const s = Math.sin(a);
    return { x: dx * c - dy * s, y: dx * s + dy * c };
  }

  unrotateDelta(a: number, b: number): Vec2 {
    const ang = this.viewAngle();
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const x = a * c + b * s;
    const y = -a * s + b * c;
    return { x: Math.abs(x) < 1e-9 ? 0 : x, y: Math.abs(y) < 1e-9 ? 0 : y };
  }

  sideOf(dx: number, dy: number): number {
    const r = this.rotateDelta(dx, dy);
    return r.x - r.y;
  }

  /** Matches the iso module's angle convention so the renderer's occluder test walks toward the camera. */
  viewAngle(): number {
    return Math.PI / 4 - this.yaw;
  }

  /** Tile-size equivalent of the orbit distance (1 would be the 2.5D zoom at 64 px per tile). */
  zoom(): number {
    const a = this.tileToScreen(this.targetX + 0.5, this.targetY - 0.5);
    const b = this.tileToScreen(this.targetX - 0.5, this.targetY + 0.5);
    const w = Math.abs(a.x - b.x);
    return Number.isFinite(w) ? clamp(w / TILE_W, 0.05, 10) : 0.6;
  }

  groundHeight(x: number, y: number): number {
    return groundHeight(x, y);
  }
}
