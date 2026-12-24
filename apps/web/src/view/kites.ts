import type { Mirror } from '@starlight/net';
import { clamp, FAIR, fairAt, fairOf, hourAt, KITE_RACK, noteOf, qAxis, qMul, qYaw, RACK_SLOTS, rotate, smoothstep, v3, wind, type KiteKind, type Quat, type Terrain, type Vec } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import type { Batches } from './batches';
import { drawBean, inFace, reeled, room } from './beans';
import { lampColor, rod } from './town';
import { passer } from './wear';

/** A kite as the mirror tells it. */
export interface KiteView {
  id: number;
  /** Whoever holds the line, 0 for nobody. */
  who: number;
  kind: KiteKind;
  p: Vec;
  v: Vec;
  /** The other end of the line, and how much of it is let out, m. */
  from: Vec;
  line: number;
  /** Pull on the line, as a share of what tears it. */
  pull: number;
  /** It flies. */
  up: boolean;
  /** Whoever carries it, 0 or nothing for nobody. */
  held?: number;
  /** Larger than those for players. */
  big?: number;
}
interface Look {
  model: string;
  size: number;
  /** Where ribbons are tied, in the frame of the model, how many pieces each has and how long these are, m. */
  tails: readonly Vec[];
  n: number;
  piece: number;
  /** Which way it is carried, edge-on beside the bean: 1 nose first, 0 a wing first. And how far it then reaches down from its middle, m. */
  first: 0 | 1;
  low: number;
}
const LOOKS: Record<KiteKind, Look> = {
  kite_sao: { model: 't_kitesao', size: 1.3, tails: [v3(-1.42, 0.12, -0.22), v3(1.42, 0.12, -0.22)], n: 6, piece: 0.5, first: 0, low: 0.62 },
  kite_ca: { model: 't_kiteca', size: 1.35, tails: [v3(-0.44, -0.86, 0), v3(0.44, -0.86, 0)], n: 5, piece: 0.34, first: 1, low: 1.32 },
  kite_den: { model: 't_kiteden', size: 1.35, tails: [v3(-0.34, -0.56, 0), v3(0.34, -0.56, 0)], n: 6, piece: 0.34, first: 0, low: 0.82 },
};
/** Where the line is tied to it, in front of the paper. */
const KNOT = v3(0, 0.1, 0.62);
/** How the kites on the rack stand: how far in front of its beam, how they lean back and to a side, and their colour. */
const WAITING: Readonly<Record<KiteKind, { out: number; lean: number; tip: number; paint: number }>> = {
  kite_sao: { out: -0.1, lean: 0.2, tip: 0, paint: 2 },
  kite_ca: { out: 0.42, lean: 0.24, tip: 0.1, paint: 6 },
  kite_den: { out: 0.5, lean: 0.26, tip: -0.12, paint: 1 },
};
/** Children of the town who fly kites on summer afternoons: where they stand, with which kite of which colour, and how much line they let out, m. */
const FLIERS: readonly { at: Vec; kind: KiteKind; paint: number; line: number; color: number; hat: string; size: number }[] = [
  { at: fairAt3(-11.4, 6.6), kind: 'kite_sao', paint: 3, line: 40, color: 1, hat: 'h_cone', size: 0.92 },
  { at: fairAt3(11.2, -6.4), kind: 'kite_ca', paint: 1, line: 27, color: 6, hat: 'h_cap', size: 0.78 },
  { at: v3(31, 0, -50), kind: 'kite_sao', paint: 7, line: 46, color: 5, hat: 'h_leaf', size: 0.95 },
  { at: v3(-84, 0, 62), kind: 'kite_den', paint: 8, line: 30, color: 8, hat: 'h_flower', size: 0.8 },
  { at: v3(116, 0, 58), kind: 'kite_ca', paint: 4, line: 33, color: 3, hat: 'h_cone', size: 0.86 },
  { at: v3(121, 0, 62), kind: 'kite_den', paint: 2, line: 25, color: 2, hat: 'h_cat', size: 0.76 },
];
/** They run up between these hours and wind them in between those. */
const RISE = [15.9, 16.5] as const;
const FALL = [21.5, 22] as const;
/** Nobody sees a ribbon from further away, m. */
const RIBBONS = 170;

/** The edges of what is pointed at light up. */
const glint = (time: number): number => -0.5 - 0.15 * Math.sin(time * 6);
function fairAt3(a: number, b: number): Vec {
  const p = fairAt(a, b);
  return v3(p.x, FAIR.h, p.z);
}
const cross = (a: Vec, b: Vec): Vec => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const unit = (a: Vec): Vec => {
  const l = Math.hypot(a.x, a.y, a.z) || 1;
  return v3(a.x / l, a.y / l, a.z / l);
};
/** The rotation that takes X, Y and Z to three directions at right angles. */
function basis(x: Vec, y: Vec, z: Vec): Quat {
  const t = x.x + y.y + z.z;
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2;
    return { w: s / 4, x: (y.z - z.y) / s, y: (z.x - x.z) / s, z: (x.y - y.x) / s };
  }
  if (x.x > y.y && x.x > z.z) {
    const s = Math.sqrt(1 + x.x - y.y - z.z) * 2;
    return { w: (y.z - z.y) / s, x: s / 4, y: (y.x + x.y) / s, z: (z.x + x.z) / s };
  }
  if (y.y > z.z) {
    const s = Math.sqrt(1 + y.y - x.x - z.z) * 2;
    return { w: (z.x - x.z) / s, x: (y.x + x.y) / s, y: s / 4, z: (z.y + y.z) / s };
  }
  const s = Math.sqrt(1 + z.z - x.x - y.y) * 2;
  return { w: (x.y - y.x) / s, x: (z.x + x.z) / s, y: (z.y + y.z) / s, z: s / 4 };
}
/** Looks along `front` with the nose as near to `up` as that allows. */
function facing(front: Vec, up: Vec): Quat {
  const z = unit(front);
  const x = unit(cross(up, z));
  return basis(x, cross(z, x), z);
}
/** The kite of a child of the town: it follows from the clock and the wind alone. */
function flown(i: number, from: Vec, t: number, line: number, gale: { gale: number }): Vec {
  const w = wind(from.x, 40, from.z, t, gale);
  const a = Math.atan2(w.z, w.x) + 0.17 * Math.sin(t * 0.19 + i * 2.1) + 0.06 * Math.sin(t * 0.67 + i);
  const e = clamp(0.5 + 0.045 * w.speed, 0.5, 1.1) + 0.07 * Math.sin(t * 0.27 + i * 1.7) + 0.02 * Math.sin(t * 1.1 + i);
  return v3(from.x + Math.cos(a) * Math.cos(e) * line, from.y + Math.sin(e) * line, from.z + Math.sin(a) * Math.cos(e) * line);
}

/** Paper kites in the wind, their ribbons and lines, and the children of the town who fly some on summer afternoons. */
export class KitesView {
  /** Those with a flute that fly just now, for the ear: where, and how fast the air goes past. */
  readonly singing: { id: number; p: Vec; air: number; note: number }[] = [];
  /** The kind on the rack that is pointed at. */
  aim?: KiteKind;
  private readonly tails = new Map<number, Vec[][]>();
  private readonly heights: number[] = [];

  constructor(private readonly terrain: Terrain) {}

  draw(b: Batches, m: Mirror, kites: readonly KiteView[], time: number, dt: number, eye: Vec, me: Vec | undefined, night: number, spots: LampSpot[], target = 0): void {
    this.singing.length = 0;
    this.children(b, m, time, dt, eye, me, night, spots);
    this.rack(b, m, time, eye, night, spots);
    for (const k of kites) this.kite(b, m, k, 1 + ((k.id * 5) % 8), time, dt, eye, night, spots, k.id === target);
    for (const id of this.tails.keys()) if (id >= 0 && !kites.some((k) => k.id === id)) this.tails.delete(id);
  }

  private children(b: Batches, m: Mirror, time: number, dt: number, eye: Vec, me: Vec | undefined, night: number, spots: LampSpot[]): void {
    const fair = fairOf(m.shown, m.town?.wish);
    const h = hourAt(m.shown);
    const out = fair?.kind === 'kite' && !fair.off ? smoothstep(RISE[0], RISE[1], h) * (1 - smoothstep(FALL[0], FALL[1], h)) : 0;
    if (out <= 0) return;
    FLIERS.forEach((f, i) => {
      const y = (this.heights[i] ??= this.terrain.at(f.at.x, f.at.z));
      const hand = v3(f.at.x, y + 0.48 * f.size, f.at.z);
      const line = 3 + (f.line - 3) * out;
      const p = flown(i, hand, m.shown, line, m.sky);
      const q = flown(i, hand, m.shown - 0.1, line, m.sky);
      const v = v3((p.x - q.x) * 10, (p.y - q.y) * 10, (p.z - q.z) * 10);
      const face = Math.atan2(p.x - hand.x, p.z - hand.z);
      const at = v3(f.at.x, y + 0.62 * f.size, f.at.z);
      const r = room(at, eye, me);
      if (r > 0.05 && !inFace(at, eye) && Math.hypot(at.x - eye.x, at.z - eye.z) < 150) {
        const pull = 0.35 + 0.25 * Math.sin(m.shown * 0.6 + i * 2);
        drawBean(b, { at: v3(at.x, at.y - 0.62 * f.size * (1 - r), at.z), face, speed: 0, phase: 0, grounded: true, color: f.color, hat: f.hat, wears: passer(i * 3 + 1), size: f.size * r, time: time + i * 1.3, emote: 0, spool: { up: Math.atan2(p.y - hand.y, Math.hypot(p.x - hand.x, p.z - hand.z)), pull } });
      }
      hand.x += Math.sin(face) * 0.36 * f.size;
      hand.z += Math.cos(face) * 0.36 * f.size;
      this.kite(b, m, { id: -1 - i, who: 0, kind: f.kind, p, v, from: hand, line: line * 1.0006, pull: 0.5, up: true, big: 1.5 }, f.paint, time, dt, eye, night, spots);
    });
  }

  private rack(b: Batches, m: Mirror, time: number, eye: Vec, night: number, spots: LampSpot[]): void {
    const o = fairAt3(KITE_RACK.a, KITE_RACK.b);
    if (Math.hypot(eye.x - o.x, eye.z - o.z) > 160) return;
    const turn = qYaw(KITE_RACK.yaw);
    b.get('t_kiterack').add(o, turn);
    const w = wind(o.x, 4, o.z, m.shown, m.sky);
    RACK_SLOTS.forEach(({ kind, right, up }, i) => {
      const { out, lean, tip, paint } = WAITING[kind];
      const at = rotate(turn, v3(right, up, out));
      const { model, size } = LOOKS[kind];
      const stir = 0.006 * Math.min(6, w.speed) * Math.sin(time * (1.6 + i * 0.3) + i * 2);
      const q = qMul(turn, qMul(qAxis(v3(1, 0, 0), stir - lean), qAxis(v3(0, 0, 1), tip)));
      const p = v3(o.x + at.x, o.y + at.y, o.z + at.z);
      const lamps = kind === 'kite_den';
      b.get(model).add(p, q, size, size, size, paint, lamps ? 0.8 + 1.1 * night : 0.8 - 0.62 * night, 0, this.aim === kind ? glint(time) : 0);
      if (lamps && night > 0.1) spots.push({ x: p.x, y: p.y, z: p.z, k: 1.1 * night, c: lampColor(3), r: 9, halo: 0.8 });
    });
  }

  private kite(b: Batches, m: Mirror, k: KiteView, paint: number, time: number, dt: number, eye: Vec, night: number, spots: LampSpot[], target = false): void {
    const look = LOOKS[k.kind];
    const size = look.size * (k.big ?? 1);
    const w = wind(k.p.x, k.p.y, k.p.z, m.shown, m.sky);
    // Behind the bean that carries it there is little wind.
    const lee = k.held ? 0.3 : 1;
    const air = v3((w.x - k.v.x) * lee, -k.v.y * lee, (w.z - k.v.z) * lee);
    const flow = Math.hypot(air.x, air.y, air.z);
    const id = k.id * 1.7;
    let q: Quat;
    let { p } = k;
    const bearer = k.held ? m.players.get(k.held) : undefined;
    if (bearer) {
      // Edge-on beside the bean, which then neither covers the view nor catches the wind, and high enough not to scrape over the ground.
      const go = v3(Math.sin(bearer.faceNow), 0, Math.cos(bearer.faceNow));
      const right = v3(-go.z, 0, go.x);
      q = look.first ? facing(right, go) : facing(right, v3(0, 1, 0));
      // Seen through the eyes of the bearer it would take a quarter of the picture.
      const aside = Math.hypot(eye.x - bearer.track.p.x, eye.z - bearer.track.p.z) < 0.5 ? 0.2 : 0;
      p = v3(p.x + (right.x - go.x) * aside, Math.max(p.y, bearer.track.p.y - 0.6 + look.low), p.z + (right.z - go.z) * aside);
    } else if (k.up) {
      const h = unit(v3(k.from.x - k.p.x, k.from.y - k.p.y, k.from.z - k.p.z));
      const into = 0.4 / Math.max(1, w.speed);
      // It looks down its line and a little into the wind, leans the way it slides, and is never quite still.
      const shake = Math.min(1, flow / 8);
      const front = v3(h.x - w.x * into + 0.05 * shake * Math.sin(time * 5.3 + id), h.y + 0.05 * shake * Math.sin(time * 4.1 + id * 2), h.z - w.z * into + 0.05 * shake * Math.cos(time * 4.7 + id));
      const side = unit(v3(-h.z, 0, h.x));
      const slide = clamp((k.v.x * side.x + k.v.z * side.z) * 0.12, -0.8, 0.8) + 0.1 * Math.sin(time * 1.3 + id) + 0.05 * shake * Math.sin(time * 3.7 + id);
      q = facing(front, v3(side.x * slide, 1, side.z * slide));
    } else q = facing(v3(0.12 * Math.sin(id), 1, 0.12 * Math.cos(id)), v3(Math.sin(id), 0, Math.cos(id)));
    const lamps = k.kind === 'kite_den';
    const lit = lamps ? 0.8 + 1.1 * night : 0.8 - 0.62 * night;
    // The eye may ride on it.
    if (Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z) > 0.8) b.get(look.model).add(p, q, size, size, size, paint, lit, 0, target ? glint(time) : 0);
    if (lamps && night > 0.1) spots.push({ x: p.x, y: p.y, z: p.z, k: 1.3 * night, c: lampColor(3), r: 12, halo: 1.1 });
    const on = (o: Vec): Vec => {
      const r = rotate(q, o);
      return v3(p.x + r.x * size, p.y + r.y * size, p.z + r.z * size);
    };
    if (k.kind === 'kite_sao' && k.up) this.singing.push({ id: k.id, p: { ...p }, air: flow, note: noteOf(k.line) });
    if (k.line > 0) this.string(b, m, k, this.hands(b, m, k, eye, time) ?? k.from, on(KNOT), eye);
    if (Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z) < RIBBONS) this.ribbons(b, k, look, size, on, q, air, flow, paint, lit, time, dt, eye);
  }

  /** The reel in the hands of whoever flies it, where the line ends; their own eyes see it as well, at the lower edge of the view. */
  private hands(b: Batches, m: Mirror, k: KiteView, eye: Vec, time: number): Vec | undefined {
    const p = k.who ? m.players.get(k.who) : undefined;
    if (!p) return undefined;
    const at = p.track.p;
    const [s, c] = [Math.sin(p.faceNow), Math.cos(p.faceNow)];
    const up = Math.max(0, k.p.y - at.y) / Math.max(1, Math.hypot(k.p.x - at.x, k.p.y - at.y, k.p.z - at.z));
    const own = Math.hypot(at.x - eye.x, at.z - eye.z) < 0.5;
    const far = own ? 0.52 : 0.4;
    const hold = v3(at.x + s * far, own ? eye.y - 0.34 + 0.12 * up : at.y + reeled(Math.asin(up)), at.z + c * far);
    if (own) {
      const q = qYaw(p.faceNow);
      b.get('t_kitespool').add(hold, qMul(q, qAxis(v3(1, 0, 0), time * 0.4)), 0.9);
      for (const side of [-1, 1]) b.get(side > 0 ? 'b_fist.l' : 'b_fist.r').add(v3(hold.x + c * 0.24 * side, hold.y, hold.z - s * 0.24 * side), q, 0.95, 0.95, 0.95, p.color);
    }
    return hold;
  }

  /** The line hangs as deep as there is more of it than the straight way needs, and the wind bows it. */
  private string(b: Batches, m: Mirror, k: KiteView, from: Vec, end: Vec, eye: Vec): void {
    const far = Math.hypot(end.x - from.x, end.y - from.y, end.z - from.z);
    if (far < 0.2) return;
    const sag = Math.min(far * 0.5, Math.sqrt(0.375 * far * Math.max(0, k.line - far)) + far * 0.012);
    const w = wind(from.x, (from.y + end.y) / 2, from.z, m.shown, m.sky);
    const bow = (0.5 * sag) / Math.max(1, w.speed);
    const n = Math.max(12, Math.min(36, Math.round(far / 1.2)));
    const spot = (u: number): Vec => {
      const c = 4 * u * (1 - u);
      const [x, z] = [from.x + (end.x - from.x) * u + w.x * bow * c, from.z + (end.z - from.z) * u + w.z * bow * c];
      return v3(x, Math.max(from.y + (end.y - from.y) * u - sag * c, this.terrain.at(x, z) + 0.03), z);
    };
    let a = spot(0);
    for (let i = 1; i <= n; i++) {
      const c = spot(i / n);
      // Never thinner than a hair on the screen, or it would come and go.
      const d = Math.hypot((a.x + c.x) / 2 - eye.x, (a.y + c.y) / 2 - eye.y, (a.z + c.z) / 2 - eye.z);
      rod(b, a, c, clamp(d * 0.0006, 0.0028, 0.03), 9, 0.25);
      a = c;
    }
  }

  private ribbons(b: Batches, k: KiteView, look: Look, size: number, on: (o: Vec) => Vec, q: Quat, air: Vec, flow: number, paint: number, lit: number, time: number, dt: number, eye: Vec): void {
    const { piece, n } = look;
    const long = piece * size;
    let ts = this.tails.get(k.id);
    if (!ts) this.tails.set(k.id, (ts = look.tails.map((o) => Array.from({ length: n + 1 }, (_, i) => v3(on(o).x, on(o).y - i * long, on(o).z)))));
    const front = rotate(q, v3(0, 0, 1));
    const calm = 2.6 / (1 + flow * 0.5);
    look.tails.forEach((o, no) => {
      const nodes = ts[no];
      const start = on(o);
      // After a jump they begin anew behind the kite.
      if (Math.hypot(nodes[0].x - start.x, nodes[0].y - start.y, nodes[0].z - start.z) > 6) nodes.forEach((p, i) => Object.assign(p, v3(start.x, start.y - i * long, start.z)));
      Object.assign(nodes[0], start);
      for (let i = 1; i <= n; i++) {
        const [a, p] = [nodes[i - 1], nodes[i]];
        const wave = Math.sin(time * (3 + flow * 0.7) - i * 1.25 + no * 1.9 + k.id) * Math.min(0.55, 0.1 + flow * 0.045);
        const way = unit(v3(air.x + front.x * wave * flow, air.y - calm + front.y * wave * flow, air.z + front.z * wave * flow));
        const s = 1 - Math.exp(-dt * (16 - i));
        const to = v3(p.x + (a.x + way.x * long - p.x) * s, Math.max(p.y + (a.y + way.y * long - p.y) * s, k.up ? -1e9 : k.held ? this.terrain.at(p.x, p.z) + 0.04 : a.y - 0.02), p.z + (a.z + way.z * long - p.z) * s);
        const d = unit(v3(to.x - a.x, to.y - a.y, to.z - a.z));
        Object.assign(p, v3(a.x + d.x * long, a.y + d.y * long, a.z + d.z * long));
        // The model hangs down from its origin.
        const y = v3(-d.x, -d.y, -d.z);
        const x = unit(cross(y, front));
        const wide = size * (1.5 - (0.7 * i) / n);
        // A ribbon that blows right past the lens would cover half the picture.
        if (Math.hypot(a.x - eye.x, a.y - eye.y, a.z - eye.z) < 1.2 + long) continue;
        b.get('t_kitetail').add(a, basis(x, y, cross(x, y)), wide, long, wide, i % 2 ? paint : 9, lit);
      }
    });
  }
}
