import { addScaled, qAxis, qMul, qYaw, rotate, v3, type Quat, type Vec } from '@starlight/sim';
import type { Batches } from './batches';

export interface BeanPose {
  /** Body centre as the simulation knows it. */
  at: Vec;
  face: number;
  /** Ground speed, m/s. */
  speed: number;
  /** Walk cycle, radians. */
  phase: number;
  grounded: boolean;
  swim?: boolean;
  seated?: boolean;
  carry?: boolean;
  /** Both hands up under a friend. */
  lifting?: boolean;
  pitch?: number;
  color: number;
  hat?: string;
  /** 0 none, 1 wave, 2 cheer, 3 dance, 4 sleep. */
  emote?: number;
  time: number;
  /** Up or down speed for stretch. */
  vy?: number;
  size?: number;
  glow?: number;
}
const X = v3(1, 0, 0);
const Z = v3(0, 0, 1);

/** Draws one paper-lantern bean from a few parts. */
export function drawBean(b: Batches, p: BeanPose): void {
  const s = p.size ?? 1;
  const t = p.time;
  const walk = Math.min(1, p.speed / 4);
  const e = p.emote ?? 0;
  const stretch = Math.max(-0.16, Math.min(0.2, (p.vy ?? 0) * 0.022));
  const bob = p.grounded ? Math.abs(Math.sin(p.phase)) * 0.07 * walk + Math.sin(t * 2.2) * 0.008 : 0;
  const hop = e === 2 ? Math.abs(Math.sin(t * 7)) * 0.28 : e === 3 ? Math.abs(Math.sin(t * 6)) * 0.12 : 0;
  const lean = p.seated ? 0 : p.swim ? 0.7 : walk * 0.14 + (p.speed > 5.5 ? 0.1 : 0);
  const sway = p.grounded ? Math.sin(p.phase) * 0.09 * walk : 0;
  const spin = e === 3 ? Math.sin(t * 6) * 0.6 : 0;
  const yaw = qYaw(p.face + spin);
  const q = qMul(yaw, qMul(qAxis(X, lean), qAxis(Z, sway + (e === 3 ? Math.sin(t * 6) * 0.22 : 0) + (e === 4 ? 0.35 : 0))));
  const sy = 1 + stretch + (p.grounded && walk < 0.1 ? Math.sin(t * 2.2) * 0.012 : 0);
  const sx = 1 - stretch * 0.55;
  const c = v3(p.at.x, p.at.y - 0.13 * s + (bob + hop) * s, p.at.z);
  const glow = p.glow ?? 1;
  b.get('b_body').add(c, q, s * sx, s * sy, s * sx, p.color, glow);
  b.get('b_face').add(c, q, s * sx, s * sy * (Math.sin(t * 0.9 + p.color * 2 + p.at.x) > 0.985 || e === 4 ? 0.9 : 1), s * sx, 0, 1);
  if (p.hat) b.get(p.hat).add(v3(c.x, c.y, c.z), q, s * sx, s * sy, s * sx);
  const local = (x: number, y: number, z: number, r: Quat = yaw): Vec => addScaled(c, rotate(r, v3(x, y, z)), s);
  for (const side of [1, -1]) {
    const ph = p.phase + (side > 0 ? 0 : Math.PI);
    let fz = Math.sin(ph) * 0.17 * walk;
    let fy = -0.42 - hop / s + Math.max(0, Math.cos(ph)) * 0.12 * walk;
    let tilt = Math.sin(ph) * 0.5 * walk;
    if (!p.grounded) {
      fy = -0.36;
      fz = side * 0.05;
      tilt = 0.5;
    }
    if (p.seated) {
      fy = -0.3;
      fz = 0.24;
      tilt = -0.8;
    } else if (p.swim) {
      fy = -0.34 + Math.sin(t * 9 + side) * 0.06;
      fz = -0.2;
    }
    b.get('b_foot').add(local(side * 0.115, fy, fz), qMul(yaw, qAxis(X, tilt)), s);
    let hx = side * 0.31;
    let hy = -0.02 + Math.sin(t * 2.2) * 0.01;
    let hz = -Math.sin(ph) * 0.16 * walk + 0.03;
    if (p.lifting) {
      hx = side * 0.2;
      hy = 0.46;
      hz = 0.02;
    } else if (p.carry) {
      hx = side * 0.2;
      hy = 0.02 + (p.pitch ?? 0) * 0.3;
      hz = 0.34;
    } else if (p.seated) {
      hx = side * 0.13;
      hy = 0.02;
      hz = 0.32;
    } else if (e === 1 && side > 0) {
      hx = 0.34;
      hy = 0.36;
      hz = Math.sin(t * 11) * 0.09;
    } else if (e === 2 || e === 3) {
      hx = side * 0.33;
      hy = 0.32 + Math.sin(t * 7 + side) * 0.08;
    } else if (!p.grounded && !p.swim) {
      hx = side * 0.36;
      hy = 0.16;
    } else if (p.swim) {
      hx = side * 0.24;
      hy = 0.12;
      hz = 0.25 + Math.sin(t * 5) * 0.12;
    }
    b.get('b_hand').add(local(hx, hy, hz, q), q, s);
  }
}
