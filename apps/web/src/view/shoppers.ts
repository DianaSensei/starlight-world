import type { Mirror } from '@starlight/net';
import { qYaw, rotate, v3, type MatId, type Terrain, type Vec } from '@starlight/sim';
import type { Batches } from './batches';
import { drawBean, room } from './beans';
import { passer } from './wear';
import { lookOf } from './goods';
import { partPose } from './machines';

interface Shopper {
  /** Chooses what they wear. */
  no: number;
  from: Vec;
  /** Where they stand to buy, and the counter they look at. */
  spot: Vec;
  stall: Vec;
  t: number;
  walk: number;
  phase: number;
  color: number;
  hat: string;
  mat: MatId;
  xu: number;
  paid: boolean;
}
const HATS = ['h_cone', 'h_cap', 'h_band', 'h_wool', ''];
const PAY = 0.9;
const PACE = 2.6;
const MOST = 14;

/** Beans who walk up to a stall, pay and leave with what they bought. Only a picture: the sale is already made. */
export class Shoppers {
  private list: Shopper[] = [];
  onPay: (at: Vec, xu: number) => void = () => {};

  constructor(private readonly terrain: Terrain) {}

  /** Top of whatever is built under a point near the stall, or the ground. */
  private floor(m: Mirror, con: number, x: number, z: number, top: number): number {
    let y = this.terrain.ground(x, top, z);
    const c = m.cons.get(con);
    if (c) for (const p of c.parts) {
      const at = partPose(c, p).p;
      if (Math.abs(at.x - x) < 0.4 && Math.abs(at.z - z) < 0.4 && at.y + 0.25 < top && at.y + 0.25 > y) y = at.y + 0.25;
    }
    return y;
  }

  add(m: Mirror, con: number, part: number, mat: MatId, xu: number, eye: Vec): void {
    const c = m.cons.get(con);
    const p = c?.byId.get(part);
    if (!c || !p) return;
    const { p: stall, q } = partPose(c, p);
    if (Math.hypot(eye.x - stall.x, eye.z - stall.z) > 75 || this.list.length >= MOST) return this.onPay(stall, xu);
    const f = rotate(q, v3(0, 0, 1));
    const front = Math.atan2(f.x, f.z);
    const side = (Math.random() - 0.5) * 0.9;
    const near = v3(stall.x + Math.sin(front + side) * 1.05, 0, stall.z + Math.cos(front + side) * 1.05);
    near.y = this.floor(m, con, near.x, near.z, stall.y + 0.1);
    // Come from dry ground that is about as high, mostly from the front.
    let from = near;
    for (let i = 0; i < 12; i++) {
      const a = front + (Math.random() - 0.5) * (1.4 + i * 0.35);
      const r = 5.5 + Math.random() * 3;
      const x = stall.x + Math.sin(a) * r;
      const z = stall.z + Math.cos(a) * r;
      const y = this.terrain.ground(x, stall.y + 1, z);
      if (y > 0.3 && Math.abs(y - near.y) < 2.2) {
        from = v3(x, y, z);
        break;
      }
    }
    const walk = Math.max(0.4, Math.hypot(from.x - near.x, from.z - near.z) / PACE);
    const no = Math.floor(Math.random() * 50);
    this.list.push({ no, from, spot: near, stall, t: 0, walk, phase: Math.random() * 6, color: 1 + (no % 9), hat: HATS[no % HATS.length], mat, xu, paid: false });
  }

  draw(b: Batches, dt: number, time: number, eye: Vec, me?: Vec): void {
    for (const s of this.list) {
      s.t += dt;
      const back = s.t - s.walk - PAY;
      const u = back > 0 ? 1 - back / s.walk : Math.min(1, s.t / s.walk);
      if (!s.paid && s.t > s.walk + PAY * 0.4) {
        s.paid = true;
        this.onPay(s.stall, s.xu);
      }
      const moving = back > 0 || s.t < s.walk;
      if (moving) s.phase += dt * PACE * 3.6;
      const x = s.from.x + (s.spot.x - s.from.x) * u;
      const z = s.from.z + (s.spot.z - s.from.z) * u;
      // On open ground follow it; the last step may go up onto a floor.
      const last = Math.min(1, Math.max(0, (u - 0.72) / 0.12));
      const y = Math.max(this.terrain.ground(x, s.spot.y + 2, z), -9) * (1 - last) + s.spot.y * last;
      const to = Math.atan2(s.stall.x - s.from.x, s.stall.z - s.from.z);
      const face = back > 0 ? to + Math.PI : moving ? to : Math.atan2(s.stall.x - s.spot.x, s.stall.z - s.spot.z);
      const size = Math.min(1, s.t * 3, Math.max(0, (s.walk - back) * 3)) * room(v3(x, y + 0.62, z), eye, me);
      if (size <= 0.03) continue;
      const at = v3(x, y + 0.62 * size, z);
      drawBean(b, { at, face, speed: moving ? PACE : 0, phase: s.phase, grounded: true, carry: s.paid, color: s.color, hat: s.hat || undefined, wears: passer(s.no), time: time + s.walk * 9, emote: !moving && s.paid ? 2 : 0, glow: 0.8, size });
      if (s.paid) {
        const [model, paint] = lookOf(s.mat);
        const q = qYaw(face);
        const h = rotate(q, v3(0, 0, 0.4 * size));
        b.get(model).add(v3(at.x + h.x, at.y - 0.12 * size, at.z + h.z), q, 1.5 * size, 1.5 * size, 1.5 * size, paint);
      }
    }
    this.list = this.list.filter((s) => s.t < s.walk * 2 + PAY);
  }
}
