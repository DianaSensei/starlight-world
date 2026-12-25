import { addScaled, cross, norm, qConj, QID, qAxis, qMul, qYaw, rotate, scale, smoothstep, v3, type Quat, type Vec } from '@starlight/sim';
import { aim } from './aim';
import type { Batches } from './batches';
import { basis } from './blocks';
import { drawFace, type Mood } from './face';
import { drawClothes, type Outfit } from './wear';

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
  /** A fishing rod in both hands: how steeply it goes up, rad, how hard it pulls, 0..1, where the crank of its reel is, rad, and whether that turns. */
  rod?: { up: number; pull: number; crank: number; winds: boolean };
  /** Something large hangs at its right side, held with both hands. */
  flank?: boolean;
  /** Something long lies across both hands: the middle of it from below, and how far from there each hand is, m. */
  cradle?: { at: Vec; wide: number };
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
  /** Colour of the scarf around its belly; none without. */
  sash?: number;
  /** What it wears besides a hat. */
  wears?: Outfit;
  /** Carries a basket with its tools on its back. */
  pack?: boolean;
  /** Is speaking just now. */
  says?: boolean;
  /** Sits with its hands in its lap, not at the controls of something. */
  rests?: boolean;
}
/** The stick of the blindfolded through a swing: how far it leans ahead, rad, and where the hands are, up and ahead. */
function strike(u: number, t: number): { lean: number; y: number; z: number } {
  const back = smoothstep(0, 0.3, u) - smoothstep(0.3, 0.62, u);
  const hit = u > 0.3 ? ((u - 0.3) / 0.32 < 1 ? ((u - 0.3) / 0.32) ** 1.2 : 1 - smoothstep(0.72, 1, u)) : 0;
  return { lean: 0.18 + 0.05 * Math.sin(t * 1.7) - 1.1 * back + 1.15 * hit, y: 0.08 + 0.34 * back + 0.16 * hit, z: 0.34 - 0.26 * back + 0.06 * hit };
}
/** From the middle of a hanging bean up to its hands, metres. */
export const HANG = 0.44;
/** How far the hands that hold a rope are above its middle, m, when they are raised by `up`: below its face, until they must go high. */
export const corded = (up: number): number => up - 0.15 * (1 - Math.min(1, up / 0.9));
/** The same for the reel of a kite whose line goes up at this angle. */
export const reeled = (up: number): number => -0.23 + 0.1 * Math.sin(up);
const X = v3(1, 0, 0);
const Y = v3(0, 1, 0);
const Z = v3(0, 0, 1);

/** Hands: flat, at rest with bent fingers, or closed around a bar. Their fingers point up and the palm looks ahead until they are turned. */
type Shape = 'palm' | 'rest' | 'fist';
const HAND: Readonly<Record<Shape, readonly [left: string, right: string]>> = { palm: ['b_palm.l', 'b_palm.r'], rest: ['b_rest.l', 'b_rest.r'], fist: ['b_fist.l', 'b_fist.r'] };
/** The turn of a hand whose fingers point along `f`, with the palm towards `p`. */
function open(f: Vec, p: Vec): Quat {
  const y = norm(f);
  const x = norm(cross(y, p));
  return basis(x, y, cross(x, y));
}
/** The turn of a fist around a bar: the thumb is where `up` points, the palm looks towards `p`. */
function grip(side: number, up: Vec, p: Vec): Quat {
  const x = scale(norm(up), -side);
  const y = norm(cross(p, x));
  return basis(x, y, cross(x, y));
}
/** The turns that never change, for the left and the right hand. */
const TURN = [1, -1].map((s) => ({
  carry: open(v3(-s * 0.12, 0.1, 1), v3(-s, 0, 0)),
  lift: open(v3(-s * 0.5, 0, 0.86), Y),
  spread: open(v3(s, 0.45, 0.12), v3(0, -0.8, 0.6)),
  cheer: open(v3(s * 0.32, 1, 0.1), Z),
  paddle: open(v3(-s * 0.1, 0.45, 1), v3(0, -1, 0.3)),
  lap: open(v3(-s * 0.3, -0.35, 1), v3(0, -1, 0)),
  post: grip(s, Y, v3(-s, 0, 0)),
  along: grip(s, Z, v3(-s, 0, 0)),
  over: grip(s, Z, v3(0, -1, 0)),
  wheel: grip(s, v3(s * 0.3, 1, -0.35), v3(-s, 0, 0)),
  side: open(v3(0, 1, 0.25), v3(-1, 0, 0)),
}));
/** Scarves that stand out from the colour of whoever wears them. */
const SASH = [2, 10, 3, 1, 10, 3, 2, 1, 5, 1, 3];
export const sashOf = (color: number): number => SASH[color % SASH.length];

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

/** What it feels shows in its face. */
function moodOf(p: BeanPose, vy: number, kite: number): Mood {
  const { time: t, emote: e = 0 } = p;
  if (e === 4) return { eyes: 'shut', mouth: 'oh', k: 0.62 + 0.14 * Math.sin(t * 1.7) };
  if (p.falls) return { eyes: 'shut', mouth: 'oh', brow: -0.7 };
  if (p.says) {
    const w = Math.sin(t * 17) + Math.sin(t * 11.3);
    return { eyes: 'open', mouth: w > 0.45 ? 'laugh' : w > -0.7 ? 'oh' : 'smile', k: w > 0.45 ? 0.85 : 0.8 };
  }
  if (e === 2 || e === 3) return { eyes: 'glad', mouth: 'laugh' };
  if (e === 1) return { eyes: 'open', mouth: 'laugh', brow: 0.6 };
  if (p.tug || p.lifting || p.cord?.pull || (p.spool?.pull ?? 0) > 0.45 || (p.rod?.pull ?? 0) > 0.42) return { eyes: 'open', lids: 0.6, mouth: 'grit', brow: -1 };
  if (!p.grounded && !p.swim && !p.dive && !p.hang && !p.seated && kite < 0.3 && vy < -7) return { eyes: 'open', lids: 1.14, mouth: 'oh', brow: 1.1, k: 1.25 };
  if (kite > 0.5) return { eyes: 'open', mouth: 'laugh' };
  if (p.dive) return { eyes: 'open', mouth: 'oh', k: 0.72 };
  return { eyes: 'open', mouth: 'smile' };
}

/** Draws one bean from a few parts: a body of folded paper, a face, gloves, boots, and what it wears. */
export function drawBean(b: Batches, p: BeanPose): void {
  b.mine(p.color * 3 + (p.size ?? 1) * 7);
  pose(b, p);
  b.mine();
}
function pose(b: Batches, p: BeanPose): void {
  const s = p.size ?? 1;
  const t = p.time;
  if (p.roll !== undefined) {
    const q = qMul(qYaw(p.face), qAxis(X, p.roll));
    const o = rotate(q, v3(0, -0.055, 0));
    const c = v3(p.at.x + o.x, p.at.y + 0.02 + o.y, p.at.z + o.z);
    b.lay('b_body', c, q, s * 1.1, s * 0.86, s * 1.1, p.color, p.glow ?? 1);
    b.lay('b_face', c, q, s * 1.1, s * 0.86, s * 1.1, p.color, 1);
    drawFace(b, c, q, s * 1.1, s * 0.86, { eyes: 'glad', mouth: 'laugh' }, t, p.color);
    if (p.sash !== undefined) b.lay('b_sash', c, q, s * 1.1, s * 0.86, s * 1.1, p.sash);
    for (const side of [1, -1]) b.lay('b_foot', addScaled(c, rotate(q, v3(side * 0.13, -0.3, 0.12)), s), q, s, s, s, p.color);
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
  const lean = fallen ? 1.42 * fallen : p.spool && p.grounded && walk < 0.3 ? -0.06 - 0.3 * p.spool.pull : p.rod && p.grounded && walk < 0.3 ? -0.03 - 0.42 * p.rod.pull : p.tug ? -(0.1 + 0.42 * p.tug.lean + 0.2 * p.tug.heave) : heave ? -0.2 + 0.07 * Math.sin(t * 12.8) : kite ? Math.min(0.62, p.speed * 0.055) * kite : p.seated ? 0 : p.dive ? tip : p.swim ? 0.7 : walk * 0.14 + (p.speed > 5.5 ? 0.1 : 0);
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
  b.lay('b_body', c, q, s * sx, s * sy, s * sx, p.color, glow);
  b.lay('b_face', c, q, s * sx, s * sy, s * sx, p.color, 1);
  drawFace(b, c, q, s * sx, s * sy, moodOf(p, vy, kite), t, p.color + (p.size ?? 0) * 3);
  if (p.sash !== undefined) b.lay('b_sash', c, q, s * sx, s * sy, s * sx, p.sash);
  if (p.pack) b.lay('b_gui', c, q, s * sx, s * sy, s * sx);
  if (p.wears) drawClothes(b, p.wears, c, q, s * sx, s * sy);
  if (kite) {
    // It fills with air as it opens, and swings a little on its cords.
    const k = kite * (2 - kite);
    const tilt = qMul(yaw, qMul(qAxis(X, lean * 0.55 + Math.sin(t * 1.9) * 0.05), qAxis(Z, Math.sin(t * 1.4) * 0.07)));
    b.get('b_kite').add(addScaled(c, rotate(q, v3(0, 0.56, 0.05)), s), tilt, s * (0.35 + 0.65 * k) * 1.12, s * (0.7 + 0.3 * k), s * (0.35 + 0.65 * k) * 1.12, p.color, 1.1);
  }
  if (p.hat) b.lay(p.hat, c, q, s * sx, s * sy, s * sx);
  if (p.whack !== undefined) b.get('t_blind').add(c, q, s * sx, s * sy, s * sx);
  const local = (x: number, y: number, z: number, r: Quat = yaw): Vec => addScaled(c, rotate(r, v3(x, y, z)), s);
  const hand = (side: number, shape: Shape, at: Vec, turn: Quat, r: Quat = q): void => b.lay(HAND[shape][side > 0 ? 0 : 1], at, qMul(r, turn), s, s, s, p.color);
  const foot = (at: Vec, turn: Quat): void => b.lay('b_foot', at, turn, s, s, s, p.color);
  if (p.dive) {
    for (const side of [1, -1]) {
      // Legs flutter behind; arms reach ahead, sweep out and back, and scull while it hangs in place.
      const kick = Math.sin(t * (5 + 6 * go) + (side > 0 ? 0 : Math.PI)) * (0.07 + 0.09 * go);
      foot(local(side * 0.115, -0.44, kick, q), qMul(q, qAxis(X, 0.9 + kick * 3)));
      const c0 = 0.5 - 0.5 * Math.cos(t * 4.4);
      const pull = go * c0;
      const idle = (1 - go) * Math.sin(t * 2.6) * 0.06;
      if (p.carry) hand(side, 'palm', local(side * 0.22, 0.05, 0.34, q), TURN[side > 0 ? 0 : 1].carry);
      else hand(side, 'palm', local(side * (0.15 + 0.2 * Math.sin(Math.PI * pull) + 0.16 * (1 - go)), 0.42 * go - 0.6 * pull + idle, 0.12 + 0.1 * (1 - pull), q), open(v3(side * (0.15 + 0.8 * Math.sin(Math.PI * pull)), Math.cos(Math.PI * pull), 0.2), Z));
    }
    return;
  }
  const blow = p.whack === undefined ? undefined : strike(p.whack, t);
  for (const side of [1, -1]) {
    const turns = TURN[side > 0 ? 0 : 1];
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
      foot(local(side * 0.13, -0.42 + 0.05 * Math.max(0, Math.sin(t * 9 + side)) * fallen, 0.02, q), q);
      hand(side, 'palm', local(side * (0.31 - 0.08 * fallen), 0.42 * fallen, 0.12, q), turns.cheer);
      continue;
    }
    if (p.tug) {
      // One foot ahead of the other, heels in the ground: they stay while the body goes back over them.
      const z = side * p.tug.side * 0.13 + 0.06;
      foot(v3(p.at.x + (Math.cos(p.face) * side * 0.115 + Math.sin(p.face) * z) * s, p.at.y - 0.55 * s, p.at.z + (Math.cos(p.face) * z - Math.sin(p.face) * side * 0.115) * s), qMul(yaw, qAxis(X, -0.3 * p.tug.lean)));
      // Both hands on the rope, the outer one ahead. A heave draws them in.
      const [ahead, out] = [(side === p.tug.side ? 0.2 : 0.44) - 0.16 * p.tug.heave - 0.1 * p.tug.lean, 0.34 * p.tug.side];
      hand(side, 'fist', v3(p.at.x + Math.cos(p.face) * out + Math.sin(p.face) * ahead, p.at.y - 0.62 * s + p.tug.up, p.at.z + Math.cos(p.face) * ahead - Math.sin(p.face) * out), turns.along, yaw);
      continue;
    }
    if (p.hang) {
      // The legs trail a little behind and never quite rest.
      fy = -0.4 + Math.max(0, Math.sin(t * 2.6 + side)) * 0.05;
      fz = -0.05 + Math.sin(t * 2.6 + side * 1.4) * 0.1;
      tilt = 0.7 + fz * 2;
      foot(local(side * 0.105, fy, fz, q), qMul(q, qAxis(X, tilt)));
      hand(side, 'fist', local(0, HANG + 0.13 + side * 0.06, 0.02, q), turns.post);
      continue;
    }
    foot(local(side * 0.115, fy, fz), qMul(yaw, qMul(qAxis(Y, side * 0.13), qAxis(X, tilt))));
    let shape: Shape = 'rest';
    let turn: Quat | undefined;
    let hx = side * 0.315;
    let hy = -0.02 + Math.sin(t * 2.2) * 0.01;
    let hz = -Math.sin(ph) * 0.16 * walk + 0.03;
    if (blow) {
      // One hand above the other on the stick.
      const along = side * 0.06;
      hx = side * 0.02;
      hy = blow.y + along * Math.cos(blow.lean);
      hz = blow.z + along * Math.sin(blow.lean);
      shape = 'fist';
      turn = grip(side, v3(0, Math.cos(blow.lean), Math.sin(blow.lean)), v3(-side, 0, 0));
      if (side > 0) b.get('t_whack').add(local(0, blow.y, blow.z, q), qMul(q, qAxis(X, blow.lean)), s);
    } else if (p.sticks) {
      const up = p.sticks[side > 0 ? 0 : 1];
      hx = side * (0.17 + 0.09 * up);
      hy = 0.3 + 0.2 * up;
      hz = 0.36 - 0.14 * up;
      // The head comes down on the middle of the skin.
      const lies = qMul(qAxis(X, 1.05 - 1.15 * up), qAxis(Z, side * (0.42 - 0.3 * up)));
      b.get('b_stick').add(local(hx, hy, hz, q), qMul(q, lies), s);
      shape = 'fist';
      turn = grip(side, rotate(lies, Y), v3(-side, 0, 0));
    } else if (p.taps) {
      const up = p.taps[side > 0 ? 0 : 1];
      hx = side * 0.29;
      hy = 0.1 + 0.05 * up;
      hz = 0.22;
      // From beside the drum to the middle of its skin.
      const [x, y, z] = [-side * (0.23 - 0.06 * up), -0.09 + 0.34 * up, 0.24 - 0.05 * up];
      const l = Math.hypot(x, y, z);
      b.get('b_stick').add(local(hx, hy, hz, q), qMul(q, aim(v3(x / l, y / l, z / l))), s);
      shape = 'fist';
      turn = grip(side, v3(x, y, z), v3(0, -1, 0.2));
    } else if (p.holds && side < 0) {
      hx = -0.3;
      hy = 0.09 + Math.sin(t * 2.2) * 0.01;
      hz = 0.25;
      p.holds(local(hx, hy, hz, q), yaw);
      shape = 'fist';
      turn = grip(side, v3(-0.32, 0.9, 0.3), Z);
    } else if (p.clap) {
      hx = (side * p.clap.apart) / s;
      hy = (0.24 + p.clap.up - (c.y - p.at.y) - 0.44 * s) / s;
      hz = 0.42 / s;
      shape = 'fist';
      turn = turns.over;
    } else if (kite > 0.2 && !p.carry) {
      hx = side * 0.2;
      hy = 0.56;
      hz = 0.05;
      shape = 'fist';
      turn = QID;
    } else if (p.lifting) {
      hx = side * 0.2;
      hy = 0.46;
      hz = 0.02;
      shape = 'palm';
      turn = turns.lift;
    } else if (p.spool) {
      hx = side * 0.27;
      hy = 0.13 + reeled(p.spool.up) + 0.02 * Math.sin(t * 5) * p.spool.pull;
      hz = 0.4;
      if (side > 0) b.get('t_kitespool').add(local(0, hy, hz, q), qMul(q, qAxis(X, t * 0.4)), s);
      shape = 'fist';
      turn = QID;
    } else if (p.rod) {
      // One hand on the cork, the other one ahead of it on the cane, or on the crank under it.
      const [sn, cs] = [Math.sin(p.rod.up), Math.cos(p.rod.up)];
      const winds = side > 0 && p.rod.winds;
      const [along, below] = side < 0 ? [-0.05, 0] : winds ? [0.06 + 0.03 * Math.cos(p.rod.crank), 0.09 + 0.03 * Math.sin(p.rod.crank)] : [0.2, 0];
      hx = 0.03 + (winds ? 0.08 : 0);
      hy = 0.04 + along * sn - below * cs;
      hz = 0.36 + along * cs + below * sn;
      shape = 'fist';
      turn = grip(side, v3(0, sn, cs), v3(-side, 0, 0));
    } else if (p.flank) {
      hx = side < 0 ? -0.46 : -0.2;
      hy = side < 0 ? 0.08 : 0.14;
      hz = side < 0 ? 0.12 : 0.34;
      shape = 'palm';
      turn = turns.side;
    } else if (p.cradle) {
      const o = rotate(qConj(q), v3(p.cradle.at.x - c.x, p.cradle.at.y - c.y, p.cradle.at.z - c.z));
      hx = o.x / s + (side * p.cradle.wide) / s;
      hy = o.y / s;
      hz = o.z / s;
      shape = 'palm';
      turn = turns.lift;
    } else if (p.cord && p.grounded && !p.seated) {
      // One hand behind the other on the rope; each goes ahead in turn when they pull.
      hx = side * 0.05;
      hy = 0.13 + corded(p.cord.up) + side * heave * 0.05;
      hz = 0.38 + (heave ? side * heave * 0.15 : side * 0.07);
      shape = 'fist';
      turn = turns.along;
    } else if (p.carry) {
      hx = side * 0.22;
      hy = 0.02 + (p.pitch ?? 0) * 0.3;
      hz = 0.34;
      shape = 'palm';
      turn = turns.carry;
    } else if (p.seated && p.rests) {
      hx = side * 0.16;
      hy = -0.13;
      hz = 0.27;
      turn = turns.lap;
    } else if (p.seated) {
      hx = side * 0.13;
      hy = 0.02;
      hz = 0.32;
      shape = 'fist';
      turn = turns.wheel;
    } else if (e === 1 && side > 0) {
      const w = Math.sin(t * 11);
      hx = 0.37 + 0.05 * w;
      hy = 0.33;
      hz = 0.05;
      shape = 'palm';
      turn = open(v3(0.18 + 0.42 * w, 1, 0), Z);
    } else if (e === 2 || e === 3) {
      hx = side * 0.35;
      hy = 0.32 + Math.sin(t * 7 + side) * 0.08;
      shape = 'palm';
      turn = turns.cheer;
    } else if (!p.grounded && !p.swim) {
      hx = side * 0.37;
      hy = 0.16;
      shape = 'palm';
      turn = turns.spread;
    } else if (p.swim) {
      hx = side * 0.24;
      hy = 0.12;
      hz = 0.25 + Math.sin(t * 5) * 0.12;
      shape = 'palm';
      turn = turns.paddle;
    }
    // Arms swing with the walk, the fingers a little ahead of them.
    turn ??= open(v3(0, -Math.cos(0.1 + hz * 3.4), Math.sin(0.1 + hz * 3.4)), v3(-side, 0, 0));
    hand(side, shape, local(hx, hy, hz, q), turn);
  }
}
