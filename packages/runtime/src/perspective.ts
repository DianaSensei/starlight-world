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

export const CAM3D = {
  fov: Math.PI / 4,
  yaw: Math.PI / 4,
  pitch: 0.6,
  distance: 30,
  pitchMin: 0.42,
  pitchMax: 1.25,
  distanceMin: 7,
  distanceMax: 75,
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
    const k = smooth(dt, 7);
    this.targetX += (x - this.targetX) * k;
    this.targetY += (y - this.targetY) * k;
    const a = smooth(dt, 10);
    this.yaw += (this.yawGoal - this.yaw) * a;
    this.pitch += (this.pitchGoal - this.pitch) * a;
    this.distance += (this.distanceGoal - this.distance) * a;
  }

  /** Orbit around the target by a yaw step (radians; positive turns the camera counter-clockwise around the hero). */
  rotateYaw(delta: number): void {
    this.yawGoal += delta;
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
    const ty = this.groundHeight(this.targetX, this.targetY);
    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);
    const cy = Math.cos(this.yaw);
    const sy = Math.sin(this.yaw);
    return {
      eye: { x: this.targetX + cp * cy * this.distance, y: ty + sp * this.distance, z: this.targetY + cp * sy * this.distance },
      target: { x: this.targetX, y: ty, z: this.targetY },
      fov: CAM3D.fov,
    };
  }

  /** Project a world point (tile x, height above ground, tile y) to CSS px offsets from the viewport centre. */
  projectPoint(x: number, y: number, h: number): Vec2 {
    const { eye, target, fov } = this.pose();
    const wx = x;
    const wy = this.groundHeight(x, y) + h;
    const wz = y;
    // Camera basis: forward, right, up (right-handed world, +Y up).
    let fx = target.x - eye.x;
    let fy = target.y - eye.y;
    let fz = target.z - eye.z;
    const fl = Math.hypot(fx, fy, fz) || 1;
    fx /= fl;
    fy /= fl;
    fz /= fl;
    // right = normalize(cross(forward, worldUp))
    let rx = -fz;
    let rz = fx;
    const rl = Math.hypot(rx, rz) || 1;
    rx /= rl;
    rz /= rl;
    // up = cross(right, forward)
    const ux = -rz * fy;
    const uy = rz * fx - rx * fz;
    const uz = rx * fy;
    const dx = wx - eye.x;
    const dy = wy - eye.y;
    const dz = wz - eye.z;
    const zc = dx * fx + dy * fy + dz * fz;
    if (zc < 0.05) return { x: 0, y: -1e4 }; // behind the camera: far above the screen
    const xc = dx * rx + dz * rz;
    const yc = dx * ux + dy * uy + dz * uz;
    const tan = Math.tan(fov / 2);
    const aspect = this.width / this.height;
    return {
      x: (xc / (zc * tan * aspect)) * (this.width / 2),
      y: -(yc / (zc * tan)) * (this.height / 2),
    };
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
    const { eye, target, fov } = this.pose();
    let fx = target.x - eye.x;
    let fy = target.y - eye.y;
    let fz = target.z - eye.z;
    const fl = Math.hypot(fx, fy, fz) || 1;
    fx /= fl;
    fy /= fl;
    fz /= fl;
    let rx = -fz;
    let rz = fx;
    const rl = Math.hypot(rx, rz) || 1;
    rx /= rl;
    rz /= rl;
    const ux = -rz * fy;
    const uy = rz * fx - rx * fz;
    const uz = rx * fy;
    const tan = Math.tan(fov / 2);
    const aspect = this.width / this.height;
    const ndcX = sx / (this.width / 2);
    const ndcY = -sy / (this.height / 2);
    let dx = fx + rx * (ndcX * tan * aspect) + ux * (ndcY * tan);
    let dy = fy + uy * (ndcY * tan);
    let dz = fz + rz * (ndcX * tan * aspect) + uz * (ndcY * tan);
    const dl = Math.hypot(dx, dy, dz) || 1;
    dx /= dl;
    dy /= dl;
    dz /= dl;
    if (dy >= -1e-4) return { x: this.targetX, y: this.targetY };
    // Fixed-point refinement onto the terrain (flat ground converges in one step).
    let t = Math.max(0.5, -eye.y / dy);
    let x = eye.x + dx * t;
    let z = eye.z + dz * t;
    for (let i = 0; i < 8; i++) {
      const h = groundHeight(x, z);
      const nt = Math.max(0.5, (h - eye.y) / dy);
      x = eye.x + dx * nt;
      z = eye.z + dz * nt;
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
