import type { Mirror } from '@starlight/net';
import { add, ELDER_PACE, elderAt, qAxis, qMul, qYaw, rotate, SHELL, smoothstep, v3, type ElderPose, type Quat, type Vec } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import type { Ripples } from '../gfx/ripple';
import type { Batches } from './batches';
import type { Fx } from './fx';

const X = v3(1, 0, 0);
const Y = v3(0, 1, 0);
const Z = v3(0, 0, 1);
/** Seen from this far at the surface, and under it. */
const FAR = 190;
const DEEP = 52;
/** Where neck, flippers, tail and lantern are joined to the shell; the bell hangs from the neck. */
const NECK = v3(0, 0.03, 1.2);
const FIN = v3(0.74, -0.04, 0.78);
const PADDLE = v3(0.6, -0.06, -0.98);
const TAIL = v3(0, -0.02, -1.28);
const POLE = v3(0, 0.98, -1.5);
/** It turns its head to whoever is this near, m. */
const SEES = 6;

/** The old turtle: swims by its flippers, looks round for company and blows when it comes up. */
export class ElderView {
  private beat = 0;
  private yaw = 0;
  private pitch = 0;
  private low = false;
  private swing = 0;

  draw(b: Batches, fx: Fx, m: Mirror, eye: Vec, time: number, dt: number, night: number, spots: LampSpot[], wake: Ripples | null, bubble: (p: Vec, wild: number) => void): void {
    const e = elderAt(m.shown);
    const { p, q } = e;
    const far = Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z);
    const under = p.y < -0.9;
    const up = this.low && !under;
    this.low = under;
    if (far > (p.y > -0.6 && eye.y > 0 ? FAR : DEEP)) return;
    const at = (o: Vec): Vec => add(p, rotate(q, o));
    const go = e.speed / ELDER_PACE;
    // A long stroke down, a quick one back; at rest the flippers only keep it where it is.
    this.beat += dt * (0.75 + 1.35 * go);
    const s = Math.sin(this.beat + 0.35 * Math.sin(this.beat));
    const c = Math.cos(this.beat);
    b.get('elder').add(p, q, 1);
    for (const k of [1, -1]) {
      const flap = 0.06 + s * (0.1 + 0.42 * go);
      const twist = -c * (0.1 + 0.38 * go);
      const sweep = 0.12 + 0.2 * go * (0.5 + 0.5 * c);
      b.get('elder.fin').add(at(v3(FIN.x * k, FIN.y, FIN.z)), qMul(q, qMul(qAxis(Y, k * sweep), qMul(qAxis(Z, k * flap), qAxis(X, twist)))), k, 1, 1);
      const steer = 0.75 + 0.16 * Math.sin(this.beat * 0.5 + k) + 0.25 * go;
      b.get('elder.paddle').add(at(v3(PADDLE.x * k, PADDLE.y, PADDLE.z)), qMul(q, qMul(qAxis(Y, k * steer), qAxis(Z, k * (-0.12 + 0.1 * Math.sin(this.beat + 1.4 + k))))), k, 1, 1);
    }
    b.get('elder.tail').add(at(TAIL), qMul(q, qAxis(Y, 0.3 * Math.sin(this.beat * 0.5))), 1);
    const head = this.look(e, m, time, dt, go);
    b.get('elder.head').add(at(NECK), head, 1);
    // The bell hangs straight down whatever the turtle does, and swings behind.
    const cord = add(at(NECK), rotate(head, v3(0, -0.13, 0.24)));
    this.swing += (0.5 * go - this.swing) * Math.min(1, dt * 2);
    b.get('elder.bell').add(cord, qMul(qYaw(e.yaw), qMul(qAxis(X, this.swing + 0.16 * Math.sin(time * 3.1) * (0.4 + go)), qAxis(Z, 0.2 * Math.sin(time * 2.3)))), 1);
    this.lamp(b, at(POLE), e, time, night, spots);
    if (Math.abs(p.y) < 1.2) wake?.box(p, q, SHELL.x * 0.9, 0.3, SHELL.z * 0.95, 0.1 * go);
    const nose = add(at(NECK), rotate(head, v3(0, 0.2, 0.74)));
    if (up && far < 60) this.blow(fx, nose, e.yaw);
    if (under && Math.random() < dt * 1.6) bubble(nose, 0.3);
  }

  /** It looks at whoever is near; alone it holds its head over the water and looks about now and then. */
  private look(e: ElderPose, m: Mirror, time: number, dt: number, go: number): Quat {
    const neck = add(e.p, rotate(e.q, NECK));
    let [yaw, pitch] = [0.3 * Math.sin(time * 0.23) * Math.sin(time * 0.61) * (1 - 0.6 * go), -0.16 * (1 - go) - 0.05];
    let best = SEES;
    for (const o of m.players.values()) {
      const [dx, dy, dz] = [o.track.p.x - neck.x, o.track.p.y - neck.y, o.track.p.z - neck.z];
      const d = Math.hypot(dx, dy, dz);
      const a = Math.atan2(dx, dz) - e.yaw;
      const turn = Math.atan2(Math.sin(a), Math.cos(a));
      if (d > best || Math.abs(turn) > 2.2) continue;
      best = d;
      yaw = Math.max(-0.95, Math.min(0.95, turn));
      pitch = Math.max(-0.5, Math.min(0.35, -Math.atan2(dy, Math.hypot(dx, dz))));
    }
    const k = Math.min(1, dt * 1.8);
    this.yaw += (yaw - this.yaw) * k;
    this.pitch += (pitch - this.pitch) * k;
    return qMul(e.q, qMul(qAxis(Y, this.yaw), qAxis(X, this.pitch + 0.03 * Math.sin(time * 1.1))));
  }

  /** A paper lantern on a bamboo rod, so that nobody runs into the turtle at night. */
  private lamp(b: Batches, tip: Vec, e: ElderPose, time: number, night: number, spots: LampSpot[]): void {
    const wet = smoothstep(0.4, -0.4, tip.y);
    // In the air it hangs and swings; under water the air inside lifts it.
    const sway = 0.14 * Math.sin(time * 1.7) + 0.1 * Math.sin(time * 2.9);
    const q = qMul(qYaw(e.yaw), qMul(qAxis(X, (0.3 * e.speed) / ELDER_PACE + sway * 0.6), qAxis(Z, Math.PI * wet * 0.92 + sway)));
    const k = (0.25 + 0.75 * night) * (0.92 + 0.08 * Math.sin(time * 7.3) * Math.sin(time * 3.1));
    b.get('elder.lamp').add(tip, q, 1, 1, 1, 1, 0.5 + 2.4 * k);
    const mid = add(tip, rotate(q, v3(0, -0.24, 0)));
    if (night > 0.12 || e.p.y < -1.5) spots.push({ x: mid.x, y: mid.y, z: mid.z, k: 2.4 * Math.max(k * night, 0.35 * wet), c: [1, 0.62, 0.28], r: 9, halo: 1.6 * night });
  }

  private blow(fx: Fx, at: Vec, yaw: number): void {
    const [x, z] = [Math.sin(yaw), Math.cos(yaw)];
    for (let i = 0; i < 26; i++) fx.add({ p: v3(at.x, Math.max(0.1, at.y), at.z), v: v3(x * 0.8 + (Math.random() - 0.5) * 0.9, 1.4 + Math.random() * 1.8, z * 0.8 + (Math.random() - 0.5) * 0.9), size: 0.05 + Math.random() * 0.05, grow: 0.3, paint: 9, life: 0.6 + Math.random() * 0.5, g: 1.6, drag: 1.8 });
  }
}
