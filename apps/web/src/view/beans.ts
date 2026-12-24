import { addScaled, qAxis, qMul, qYaw, rotate, smoothstep, v3, type Quat, type Vec } from '@starlight/sim';
import { aim } from './aim';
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
  /** Under water: it lies along its way and kicks. */
  dive?: boolean;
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
  /** How far the lantern overhead is open, 0..1. */
  kite?: number;
  /** Curled up into a ball, turned by this many radians. */
  roll?: number;
  /** Hangs by its hands from something in this direction. */
  hang?: Vec;
  /** Holds a rope, with its hands raised this far, m, and pulls it in hand over hand. */
  cord?: { up: number; pull: boolean };
  /** A reel with the line of a kite in both hands: how steeply it goes up, rad, and how hard it pulls, 0..1. */
  spool?: { up: number; pull: number };
  /** Something large hangs at its right side, held with both hands. */
  flank?: boolean;
  /** Holds two poles right ahead, this far from the middle and this much raised, m. */
  clap?: { apart: number; up: number };
  /** Pulls on a rope beside it: how far it lies back and how hard it heaves just now, 0..1, and on which side of it the rope is, -1 or 1, and how high, m. */
  tug?: { lean: number; heave: number; side: number; up: number };
  /** Holds something up in its right hand: gets the place of the hand and the way it faces. */
  holds?: (hand: Vec, turn: Quat) => void;
  /** Beats a small drum on its belt: how far the left and the right stick are off it, 0..1. */
  taps?: readonly [number, number];
  /** Has fallen on its face, 0..1. */
  falls?: number;
  /** Drums on something right ahead: how far the left and the right stick are off it, 0..1. */
  sticks?: readonly [number, number];
  /** Wears the cloth over its eyes and holds the stick with both hands: 0 ready, up to 1 through a swing. */
  whack?: number;
}
/** The stick of the blindfolded through a swing: how far it leans ahead, rad, and where the hands are, up and ahead. */
function strike(u: number, t: number): { lean: number; y: number; z: number } {
  const back = smoothstep(0, 0.3, u) - smoothstep(0.3, 0.62, u);
  const hit = u > 0.3 ? ((u - 0.3) / 0.32 < 1 ? ((u - 0.3) / 0.32) ** 1.2 : 1 - smoothstep(0.72, 1, u)) : 0;
  return { lean: 0.18 + 0.05 * Math.sin(t * 1.7) - 1.1 * back + 1.15 * hit, y: 0.08 + 0.34 * back + 0.16 * hit, z: 0.34 - 0.26 * back + 0.06 * hit };
}
/** From the middle of a hanging bean up to its hands, metres. */
export const HANG = 0.44;
const X = v3(1, 0, 0);
const Z = v3(0, 0, 1);

/** A bystander right in front of the camera would cover half the picture, so it is left out. */
export const inFace = (at: Vec, eye: Vec): boolean => Math.hypot(at.x - eye.x, at.y + 0.15 - eye.y, at.z - eye.z) < 1.2;

/** How much of a thing may be shown, 0..1: what comes near the lens or stands between it and the player draws in until the view has passed. */
export function room(at: Vec, eye: Vec, me?: Vec): number {
  const d = v3(at.x - eye.x, at.y - eye.y, at.z - eye.z);
  const far = Math.hypot(d.x, d.y, d.z);
  if (far > 9) return 1;
  let k = smoothstep(0.9, 2.6, far);
  if (me) {
    const w = v3(me.x - eye.x, me.y - eye.y, me.z - eye.z);
    const l = Math.hypot(w.x, w.y, w.z) || 1;
    const along = (d.x * w.x + d.y * w.y + d.z * w.z) / l;
    const off = Math.sqrt(Math.max(0, far * far - along * along));
    if (along > 0) k *= Math.max(smoothstep(0.45, 1.15, off), smoothstep(l - 0.4, l + 0.5, along));
  }
  return k;
}

/** Draws one paper-lantern bean from a few parts. */
export function drawBean(b: Batches, p: BeanPose): void {
  const s = p.size ?? 1;
  const t = p.time;
  if (p.roll !== undefined) {
    const q = qMul(qYaw(p.face), qAxis(X, p.roll));
    const o = rotate(q, v3(0, -0.055, 0));
    const c = v3(p.at.x + o.x, p.at.y + 0.02 + o.y, p.at.z + o.z);
    b.get('b_body').add(c, q, s * 1.1, s * 0.86, s * 1.1, p.color, p.glow ?? 1);
    b.get('b_face').add(c, q, s * 1.1, s * 0.86, s * 1.1, 0, 1);
    for (const side of [1, -1]) b.get('b_foot').add(addScaled(c, rotate(q, v3(side * 0.13, -0.3, 0.12)), s), q, s);
    return;
  }
  const kite = p.kite ?? 0;
  const walk = Math.min(1, p.speed / 4);
  const vy = p.vy ?? 0;
  // How hard it swims, 0..1, and how far it is tipped forward: head up on the way up, head down on the way down.
  const go = p.dive ? smoothstep(0.3, 2.2, Math.hypot(p.speed, vy)) : 0;
  const tip = p.dive ? 0.3 + go * (Math.PI / 2 - Math.atan2(vy, Math.max(0.2, p.speed)) - 0.3) + 0.07 * Math.sin(t * 1.6) : 0;
  const e = p.emote ?? 0;
  const stretch = p.dive ? 0.03 * go : Math.max(-0.16, Math.min(0.2, vy * 0.022));
  const bob = p.grounded ? Math.abs(Math.sin(p.phase)) * 0.07 * walk + Math.sin(t * 2.2) * 0.008 : 0;
  const hop = e === 2 ? Math.abs(Math.sin(t * 7)) * 0.28 : e === 3 ? Math.abs(Math.sin(t * 6)) * 0.12 : 0;
  const heave = p.cord?.pull && p.grounded ? Math.sin(t * 6.4) : 0;
  const fallen = p.falls ?? 0;
  const lean = fallen ? 1.42 * fallen : p.spool && p.grounded && walk < 0.3 ? -0.06 - 0.3 * p.spool.pull : p.tug ? -(0.1 + 0.42 * p.tug.lean + 0.2 * p.tug.heave) : heave ? -0.2 + 0.07 * Math.sin(t * 12.8) : kite ? Math.min(0.62, p.speed * 0.055) * kite : p.seated ? 0 : p.dive ? tip : p.swim ? 0.7 : walk * 0.14 + (p.speed > 5.5 ? 0.1 : 0);
  const sway = p.grounded ? Math.sin(p.phase) * 0.09 * walk : p.dive ? 0.1 * Math.sin(t * 5) * go : 0;
  const spin = e === 3 ? Math.sin(t * 6) * 0.6 : 0;
  const yaw = qYaw(p.face + spin);
  const q = p.hang ? qMul(aim(p.hang), yaw) : qMul(yaw, qMul(qAxis(X, lean), qAxis(Z, sway + (e === 3 ? Math.sin(t * 6) * 0.22 : 0) + (e === 4 ? 0.35 : 0))));
  const sy = 1 + stretch + (p.grounded && walk < 0.1 ? Math.sin(t * 2.2) * 0.012 : 0);
  const sx = 1 - stretch * 0.55;
  // The hands of whoever hangs stay on the rope.
  const c = p.hang ? addScaled(p.at, p.hang, -0.13 * s) : v3(p.at.x, p.at.y - 0.13 * s + (bob + hop) * s, p.at.z);
  // Flat on the ground, with its arms ahead.
  c.y -= 0.31 * s * fallen;
  if (p.tug) {
    // Its feet stay where they are, so whoever leans back comes down a little and away from them.
    c.x += Math.sin(p.face) * 0.42 * s * lean;
    c.y -= 0.42 * s * (1 - Math.cos(lean));
    c.z += Math.cos(p.face) * 0.42 * s * lean;
  }
  const glow = p.glow ?? 1;
  b.get('b_body').add(c, q, s * sx, s * sy, s * sx, p.color, glow);
  b.get('b_face').add(c, q, s * sx, s * sy * (Math.sin(t * 0.9 + p.color * 2 + p.at.x) > 0.985 || e === 4 ? 0.9 : 1), s * sx, 0, 1);
  if (kite) {
    // It fills with air as it opens, and swings a little on its cords.
    const k = kite * (2 - kite);
    const tilt = qMul(yaw, qMul(qAxis(X, lean * 0.55 + Math.sin(t * 1.9) * 0.05), qAxis(Z, Math.sin(t * 1.4) * 0.07)));
    b.get('b_kite').add(addScaled(c, rotate(q, v3(0, 0.56, 0.05)), s), tilt, s * (0.35 + 0.65 * k) * 1.12, s * (0.7 + 0.3 * k), s * (0.35 + 0.65 * k) * 1.12, p.color, 1.1);
  }
  if (p.hat) b.get(p.hat).add(v3(c.x, c.y, c.z), q, s * sx, s * sy, s * sx);
  if (p.whack !== undefined) b.get('t_blind').add(c, q, s * sx, s * sy, s * sx);
  const local = (x: number, y: number, z: number, r: Quat = yaw): Vec => addScaled(c, rotate(r, v3(x, y, z)), s);
  if (p.dive) {
    for (const side of [1, -1]) {
      // Legs flutter behind; arms reach ahead, sweep out and back, and scull while it hangs in place.
      const kick = Math.sin(t * (5 + 6 * go) + (side > 0 ? 0 : Math.PI)) * (0.07 + 0.09 * go);
      b.get('b_foot').add(local(side * 0.115, -0.44, kick, q), qMul(q, qAxis(X, 0.9 + kick * 3)), s);
      const c0 = 0.5 - 0.5 * Math.cos(t * 4.4);
      const pull = go * c0;
      const idle = (1 - go) * Math.sin(t * 2.6) * 0.06;
      if (p.carry) b.get('b_hand').add(local(side * 0.2, 0.05, 0.34, q), q, s);
      else b.get('b_hand').add(local(side * (0.15 + 0.2 * Math.sin(Math.PI * pull) + 0.16 * (1 - go)), 0.42 * go - 0.6 * pull + idle, 0.12 + 0.1 * (1 - pull), q), q, s);
    }
    return;
  }
  const blow = p.whack === undefined ? undefined : strike(p.whack, t);
  for (const side of [1, -1]) {
    const ph = p.phase + (side > 0 ? 0 : Math.PI);
    let fz = Math.sin(ph) * 0.17 * walk;
    let fy = -0.42 - hop / s + Math.max(0, Math.cos(ph)) * 0.12 * walk;
    let tilt = Math.sin(ph) * 0.5 * walk;
    if (!p.grounded) {
      fy = kite ? -0.4 : -0.36;
      fz = kite ? -0.12 + Math.sin(t * 3 + side) * 0.05 : side * 0.05;
      tilt = kite ? 0.9 : 0.5;
    }
    if (p.seated) {
      fy = -0.3;
      fz = 0.24;
      tilt = -0.8;
    } else if (p.swim) {
      fy = -0.34 + Math.sin(t * 9 + side) * 0.06;
      fz = -0.2;
    }
    if (fallen) {
      b.get('b_foot').add(local(side * 0.13, -0.42 + 0.05 * Math.max(0, Math.sin(t * 9 + side)) * fallen, 0.02, q), q, s);
      b.get('b_hand').add(local(side * (0.31 - 0.08 * fallen), 0.42 * fallen, 0.12, q), q, s);
      continue;
    }
    if (p.tug) {
      // One foot ahead of the other, heels in the ground: they stay while the body goes back over them.
      const z = side * p.tug.side * 0.13 + 0.06;
      b.get('b_foot').add(v3(p.at.x + (Math.cos(p.face) * side * 0.115 + Math.sin(p.face) * z) * s, p.at.y - 0.55 * s, p.at.z + (Math.cos(p.face) * z - Math.sin(p.face) * side * 0.115) * s), qMul(yaw, qAxis(X, -0.3 * p.tug.lean)), s);
      // Both hands on the rope, the outer one ahead. A heave draws them in.
      const [ahead, out] = [(side === p.tug.side ? 0.2 : 0.44) - 0.16 * p.tug.heave - 0.1 * p.tug.lean, 0.34 * p.tug.side];
      b.get('b_hand').add(v3(p.at.x + Math.cos(p.face) * out + Math.sin(p.face) * ahead, p.at.y - 0.62 * s + p.tug.up, p.at.z + Math.cos(p.face) * ahead - Math.sin(p.face) * out), yaw, s);
      continue;
    }
    if (p.hang) {
      // The legs trail a little behind and never quite rest.
      fy = -0.4 + Math.max(0, Math.sin(t * 2.6 + side)) * 0.05;
      fz = -0.05 + Math.sin(t * 2.6 + side * 1.4) * 0.1;
      tilt = 0.7 + fz * 2;
      b.get('b_foot').add(local(side * 0.105, fy, fz, q), qMul(q, qAxis(X, tilt)), s);
      b.get('b_hand').add(local(side * 0.035, HANG + 0.13 + side * 0.06, 0.02, q), q, s);
      continue;
    }
    b.get('b_foot').add(local(side * 0.115, fy, fz), qMul(yaw, qAxis(X, tilt)), s);
    let hx = side * 0.31;
    let hy = -0.02 + Math.sin(t * 2.2) * 0.01;
    let hz = -Math.sin(ph) * 0.16 * walk + 0.03;
    if (blow) {
      // One hand above the other on the stick.
      const along = side * 0.06;
      hx = side * 0.02;
      hy = blow.y + along * Math.cos(blow.lean);
      hz = blow.z + along * Math.sin(blow.lean);
      if (side > 0) b.get('t_whack').add(local(0, blow.y, blow.z, q), qMul(q, qAxis(X, blow.lean)), s);
    } else if (p.sticks) {
      const up = p.sticks[side > 0 ? 0 : 1];
      hx = side * (0.17 + 0.09 * up);
      hy = 0.3 + 0.2 * up;
      hz = 0.36 - 0.14 * up;
      // The head comes down on the middle of the skin.
      b.get('b_stick').add(local(hx, hy, hz, q), qMul(q, qMul(qAxis(X, 1.05 - 1.15 * up), qAxis(Z, side * (0.42 - 0.3 * up)))), s);
    } else if (p.taps) {
      const up = p.taps[side > 0 ? 0 : 1];
      hx = side * 0.29;
      hy = 0.1 + 0.05 * up;
      hz = 0.22;
      // From beside the drum to the middle of its skin.
      const [x, y, z] = [-side * (0.23 - 0.06 * up), -0.09 + 0.34 * up, 0.24 - 0.05 * up];
      const l = Math.hypot(x, y, z);
      b.get('b_stick').add(local(hx, hy, hz, q), qMul(q, aim(v3(x / l, y / l, z / l))), s);
    } else if (p.holds && side < 0) {
      hx = -0.3;
      hy = 0.09 + Math.sin(t * 2.2) * 0.01;
      hz = 0.25;
      p.holds(local(hx, hy, hz, q), yaw);
    } else if (p.clap) {
      hx = (side * p.clap.apart) / s;
      hy = (0.24 + p.clap.up - (c.y - p.at.y) - 0.44 * s) / s;
      hz = 0.42 / s;
    } else if (kite > 0.2 && !p.carry) {
      hx = side * 0.2;
      hy = 0.54;
      hz = 0.05;
    } else if (p.lifting) {
      hx = side * 0.2;
      hy = 0.46;
      hz = 0.02;
    } else if (p.spool) {
      hx = side * 0.27;
      hy = 0.04 + 0.16 * Math.sin(p.spool.up) + 0.03 * Math.sin(t * 5) * p.spool.pull;
      hz = 0.37;
      if (side > 0) b.get('t_kitespool').add(local(0, hy, hz, q), qMul(q, qAxis(X, t * 0.4)), s);
    } else if (p.flank) {
      hx = side < 0 ? -0.46 : -0.2;
      hy = side < 0 ? 0.08 : 0.14;
      hz = side < 0 ? 0.12 : 0.34;
    } else if (p.cord && p.grounded && !p.seated) {
      // One hand behind the other on the rope; each goes ahead in turn when they pull.
      hx = side * 0.05;
      hy = 0.13 + p.cord.up + side * heave * 0.05;
      hz = 0.36 + (heave ? side * heave * 0.15 : side * 0.07);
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
