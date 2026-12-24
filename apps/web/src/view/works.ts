import type { ConView } from '@starlight/net';
import { add, airTemp, AXLE, bellSize, CALM, clamp, frontOf, helmAngle, hourAt, lerp, localCentre, localRot, qAxis, qConj, qMul, rotate, smoothstep, trimOf, v3, wind, yawOf, type Climate, type Dir, type MatId, type Part, type PartKind, type Quat, type Terrain, type Vec } from '@starlight/sim';
import type { Batches } from './batches';
import type { BellView } from './bells';
import { idle, type GearPose } from './gear';
import { lookOf } from './goods';
import { piecesOf } from './pieces';

const X = v3(1, 0, 0);
const Y = v3(0, 1, 0);
const Z = v3(0, 0, 1);
const { PI } = Math;

/** One part of a machine that is to be drawn. */
export interface Job {
  c: ConView;
  p: Part;
  at: Vec;
  q: Quat;
  /** How hard it works with the power it gets, 0..1, and what its signal asks for, -1..1. */
  e: number;
  raw: number;
  /** Size, while it springs up. */
  k: number;
  lit: number;
  heat: number;
  flash: number;
}

/** Height of the boom above the middle of the cell a sail stands on, metres. */
const BOOM = 0.64;
/** Turns a sail or a rudder from the way it was put on to the way the driver looks. */
function facing(c: ConView, p: Part): Quat {
  const f = rotate(qConj(localRot(p)), frontOf(c.parts, p));
  return qAxis(Y, Math.atan2(f.x, f.z));
}

/** Speed of a belt, m/s, how far its arrows are apart, how high its rubber lies above the middle, and where it bends round its rollers: from the middle, and how sharply, metres. */
const BELT = 2.5;
const GAP = 0.25;
const RUBBER = 0.2125;
const FLAT = 0.175;
const BEND = 0.0735;
/** Each arm of an arrow is cut into so many strips, that it can bend. Every one lies beside and behind the last, metres. */
const STRIPS = 3;
const ASIDE = 0.13 / STRIPS;
const BEHIND = 0.075 / STRIPS;
/** A strip that is `s` past the middle of its belt: along it, up from the rubber, and how far it leans over the edge, radians. It sinks into the rubber where it comes and goes. */
export function arrow(s: number): { z: number; y: number; a: number } {
  const way = Math.sign(s);
  const a = Math.max(0, Math.abs(s) - FLAT) / BEND;
  const r = BEND - 0.02 * smoothstep(GAP - 0.05, GAP, Math.abs(s));
  return { z: way * (Math.min(Math.abs(s), FLAT) + r * Math.sin(a)), y: r * Math.cos(a) - BEND, a: way * a };
}
/** Length of the red thread in a thermometer that shows `t` °C, metres. */
export const thread = (t: number): number => clamp(0.02 + (t + 20) * 0.002, 0.012, 0.268);
/** Part of the dial an altimeter goes over for `h` metres, which are all it has. */
export const dial = (h: number): number => clamp(h / 50, 0, 1);
/** How far the eyes of a watching machine are shut, 0..1: a blink every few seconds, no two at the same time. */
export function blink(now: number, id: number): number {
  const every = 3.1 + ((id * 0.618034) % 1) * 2.7;
  const t = (now + id * 1.7) % every;
  return t < 0.2 ? Math.sin((t / 0.2) * PI) : 0;
}

/** Moves whatever moves on a machine. */
export class Works {
  dt = 0;
  time = 0;
  /** Time in the world, the same for everybody, and its weather. */
  now = 0;
  sky: Climate = CALM;
  private b!: Batches;
  private j!: Job;
  private readonly state = new Map<number, number>();

  constructor(private readonly ground: Terrain, private readonly gears: ReadonlyMap<number, GearPose>, private readonly bells: BellView) {}

  /** The pieces of a part, as they are right now. */
  draw(j: Job, b: Batches): void {
    this.j = j;
    this.b = b;
    const move = MOVES[j.p.kind];
    if (move) move(this, j);
    else for (const f of piecesOf(b.kit, j.p.kind)) this.piece(f.model);
  }
  /** Forgets parts that are gone. */
  keep(has: (id: number) => boolean): void {
    for (const key of this.state.keys()) if (!has(key >> 3)) this.state.delete(key);
  }

  /** Draws a piece where it rests on its part, turned about its own origin, so much longer, and moved along the Y of the part. */
  piece(name: string, turn?: Quat, i = 0, long = 1, up = 0, wide = 1): void {
    const { at, q, k, p, lit, heat, flash } = this.j;
    const r = this.b.kit.get(name)!.rest![i];
    const o = rotate(q, v3(r.p.x * k, (r.p.y + up) * k, r.p.z * k));
    this.b.lay(name, add(at, o), qMul(q, turn ? qMul(r.q, turn) : r.q), k * wide, k * r.long * long, k * wide, p.paint, lit, heat, flash);
  }
  /** Draws any model at a place on the part, turned in its frame. */
  put(name: string, o: Vec, turn: Quat, sx = 1, sy = sx, sz = sx, paint = this.j.p.paint): void {
    const { at, q, k, lit, heat, flash } = this.j;
    this.b.lay(name, add(at, rotate(q, v3(o.x * k, o.y * k, o.z * k))), qMul(q, turn), sx * k, sy * k, sz * k, paint, lit, heat, flash);
  }

  /** A number that a part remembers under one of its eight slots. */
  private slot(i: number): number {
    return this.j.p.id * 8 + i;
  }
  /** Goes after `to`, by at most `rate` a second. */
  ease(i: number, to: number, rate: number): number {
    const key = this.slot(i);
    const was = this.state.get(key) ?? to;
    const v = was + clamp(to - was, -rate * this.dt, rate * this.dt);
    this.state.set(key, v);
    return v;
  }
  /** Something that goes round and round, radians. */
  spin(rate: number): number {
    const key = this.slot(0);
    const a = ((this.state.get(key) ?? 0) + rate * this.dt) % (PI * 2);
    this.state.set(key, a);
    return a;
  }
  /** Rings out after every new signal: 1 at once, then less and less. */
  rung(on: boolean, fade: number): number {
    const [was, key] = [this.state.get(this.slot(1)), this.slot(2)];
    this.state.set(this.slot(1), Number(on));
    const v = on && was === 0 ? 1 : (this.state.get(key) ?? 0) * Math.exp(-fade * this.dt);
    this.state.set(key, v);
    return v;
  }
  /** How far a belt has gone, metres past an arrow. All that run at full speed are in step. */
  gone(v: number): number {
    const key = this.slot(0);
    const s = ((((this.state.get(key) ?? this.now * v) + v * this.dt) % GAP) + GAP) % GAP;
    this.state.set(key, s);
    return s;
  }
  /** How fast this part turns with its machine, rad/s, to the left. */
  yaw(): number {
    const key = this.slot(3);
    const a = yawOf(this.j.q);
    const d = a - (this.state.get(key) ?? a);
    this.state.set(key, a);
    return this.dt > 0 ? Math.atan2(Math.sin(d), Math.cos(d)) / this.dt : 0;
  }

  /** The body that hangs on this joint, if it is free to move. */
  private child(): { p: Vec; q: Quat } | undefined {
    const { c, p } = this.j;
    return p.cg === undefined || p.cg === p.g ? undefined : c.bodies.get(p.cg);
  }
  /** How that body has turned, in the frame of the part. */
  swung(): Quat | undefined {
    const child = this.child();
    return child && qMul(qConj(this.j.q), qMul(child.q, localRot(this.j.p)));
  }
  /** How far it has been pushed away, metres. */
  pushed(): number {
    const { c, p } = this.j;
    const [child, own] = [this.child(), c.bodies.get(p.g)];
    if (!child || !own) return 0;
    const l = localCentre(p);
    const [a, b] = [rotate(own.q, l), rotate(child.q, l)];
    return Math.hypot(child.p.x + b.x - own.p.x - a.x, child.p.y + b.y - own.p.y - a.y, child.p.z + b.z - own.p.z - a.z);
  }
  /** Is a signal coming in? Undefined without a wire. */
  fed(): boolean | undefined {
    const { c, p } = this.j;
    let v: number | undefined;
    for (const w of c.wires) if (w.b === p.id) v = (v ?? 0) + (c.effort.get(w.a) ?? 0) * w.s;
    return v === undefined ? undefined : v > 0;
  }
  /** Metres above the ground or the water. */
  height(): number {
    const { at } = this.j;
    return at.y - Math.max(0, this.ground.ground(at.x, at.y, at.z));
  }
  /** What a thermometer reads, °C. Of a cold box only is told whether it is warmer than the mark. */
  warmth(): number {
    const { c, p, at, raw } = this.j;
    for (let d = 0; d < 6; d++) if (c.cells.next(p, d as Dir)?.kind === 'icebox') return p.cfg + (raw > 0 ? 9 : -9);
    return airTemp(at.x, at.y, at.z, hourAt(this.now), this.sky);
  }
  /** The wind at a place on the part. */
  breeze(o: Vec): ReturnType<typeof wind> {
    const { at, q } = this.j;
    const p = add(at, rotate(q, o));
    return wind(p.x, p.y, p.z, this.now, this.sky);
  }
  rope(): GearPose | undefined {
    return this.gears.get(this.j.p.id);
  }
  toll(): { a: number; c: number } {
    const { c, p, at, q } = this.j;
    return this.bells.pose(p, c.effort.get(-p.id) ?? 0, at, q, this.now, this.sky, this.dt);
  }
}

/** How the pieces of each kind of part move. Parts that are not named here have none, or theirs lie still. */
const MOVES: Partial<Record<PartKind, (w: Works, j: Job) => void>> = {
  hinge: (w) => w.piece('hinge.leaf', w.swung()),
  rotor(w) {
    const turn = w.swung();
    w.piece('rotor.top', turn);
    // Forty teeth drive nine.
    w.piece('rotor.pinion', turn && qAxis(Y, (Math.atan2(turn.y, turn.w) * -2 * 40) / 9));
  },
  piston(w) {
    const out = w.pushed();
    w.put('piston.rod', v3(0, 0.18, 0), qAxis(Y, 0), 1, out + 0.06, 1);
    w.piece('piston.head', undefined, 0, 1, out);
  },
  belt(w, { raw, e }) {
    w.piece('belt.top');
    const gone = w.gone(BELT * Math.sign(raw) * e);
    for (let i = -2; i < 2; i++)
      for (let k = 0; k < STRIPS; k++) {
        const s = gone + i * GAP + (1 - k) * BEHIND;
        if (Math.abs(s) >= GAP) continue;
        const { z, y, a } = arrow(s);
        w.put('belt.rib', v3(k * ASIDE, RUBBER + y, z), qAxis(X, a));
        w.put('belt.rib2', v3(-k * ASIDE, RUBBER + y, z), qAxis(X, a));
      }
  },
  clamp(w, { c, p, e }) {
    // Before a machine is let go the jaws stand ready.
    const hold = w.ease(4, c.live ? Number(e > 0.05) : p.on === false ? 0 : 0.6, 6);
    for (let i = 0; i < 4; i++) w.piece('clamp.jaw', qAxis(Z, lerp(-0.34, 0.16, hold)), i);
  },
  fan: (w, { e }) => w.piece('fan.spin', qAxis(Y, w.spin(w.ease(4, e, 2.4) * 46))),
  prop: (w, { e, raw }) => w.piece('prop.spin', qAxis(Y, w.spin(w.ease(4, Math.sign(raw) * e, 2.4) * 26))),
  drill: (w, { e }) => w.piece('drill.spin', qAxis(Y, w.spin(w.ease(4, e, 3) * 14))),
  gyro: (w, { c }) => w.piece('gyro.spin', qAxis(Y, w.spin(w.ease(4, c.live ? 22 : 1, 12)))),
  turbine: (w, { e }) => w.piece('turbine.spin', qAxis(Z, w.spin(0.4 + w.ease(4, e, 1.2) * 11))),
  cooler: (w, { e }) => w.piece('cooler.spin', qAxis(Z, w.spin(w.ease(4, e, 1.6) * 15))),
  sail(w, { c, p, q, raw }) {
    // The cloth folds down onto its boom like a fan. While a machine is being built the sail stands for show.
    const t = c.live ? trimOf(raw) : { open: 1, a: 0 };
    w.put('sail.cloth', v3(0, BOOM, 0), qMul(facing(c, p), qAxis(Y, t.a)), 1, 0.1 + 0.9 * t.open, 1);
    const top = v3(0, 3.22, 0);
    const b = w.breeze(top);
    w.put('sail.tell', top, qMul(qConj(q), qAxis(Y, Math.atan2(-b.z, b.x) + 0.12 * Math.sin(w.time * 5 + p.id))), 1, 1, 1, 0);
  },
  rudder: (w, { c, p, raw }) => w.piece('rudder.blade', qMul(facing(c, p), qAxis(Y, c.live ? helmAngle(raw) : 0))),
  pulley(w, { q }) {
    const g = w.rope() ?? idle(q);
    w.put('pulley.block', g.p, g.q);
    w.put('pulley.wheel', g.p, qMul(g.q, qAxis(X, g.a)));
  },
  winch(w) {
    const g = w.rope();
    const turn = qAxis(X, g?.a ?? 0);
    w.piece('winch.drum', turn);
    if (g) w.put('winch.rope', v3(), turn, 1, g.k, g.k);
  },
  bell(w, { p }) {
    const s = bellSize(p.cfg);
    const t = w.toll();
    w.put('bell.cup', v3(0, AXLE, 0), qAxis(X, t.a), s);
    w.put('bell.tongue', v3(0, AXLE, 0), qAxis(X, t.c), s);
  },
  lever: (w, { p }) => w.piece('lever.arm', qAxis(X, 1.2 * w.ease(4, p.on ? 1 : 0, 8))),
  plate: (w, { raw }) => w.piece('plate.top', undefined, 0, 1, -0.017 * w.ease(4, Number(raw > 0), 9)),
  eye(w, { p, raw }) {
    // It dozes until something comes near.
    const open = lerp(0.62, 1.24, w.ease(4, Number(raw > 0), 6)) * (1 - blink(w.now, p.id));
    for (let i = 0; i < 2; i++) w.piece('eye.lid', qAxis(X, 0.62 - open), i);
  },
  altimeter(w, { p }) {
    // Both rest at places of their own on the dial, which goes three quarters round.
    w.piece('altimeter.hand', qAxis(Y, PI * 1.5 * (0.3 - w.ease(4, dial(w.height()), 0.7))));
    w.piece('altimeter.mark', qAxis(Y, PI * 1.5 * (0.2 - dial(p.cfg))));
  },
  thermo(w, { p }) {
    w.piece('thermo.column', undefined, 0, w.ease(4, thread(w.warmth()), 0.03) / 0.15);
    w.piece('thermo.mark', undefined, 0, 1, thread(p.cfg) - 0.16);
  },
  memory: (w, { raw }) => w.piece('memory.flap', qAxis(X, PI * w.ease(4, Number(raw > 0), 6))),
  timer(w, { raw }) {
    // Turned over while the sand runs: what came in has not come out yet.
    const runs = !!w.fed() !== raw > 0;
    w.piece('timer.glass', qAxis(X, PI * smoothstep(0, 1, w.ease(4, Number(runs), 3.4))));
  },
  pulse(w, { p }) {
    const swing = 0.44 * w.ease(4, Number(w.fed() !== false), 1.5);
    w.piece('pulse.arm', qAxis(Z, swing * Math.sin((w.now / p.cfg) * PI * 2) - 0.3));
  },
  autopilot: (w, { c, p }) => w.piece('autopilot.head', qAxis(Y, w.ease(5, c.served > 0.05 ? 0.6 * Math.sin(w.now * 0.8 + p.id) * Math.sin(w.now * 0.31 + p.id) : 0, 1.4))),
  seat: (w, { c }) => w.piece('seat.wheel', qAxis(Y, w.ease(4, c.live ? clamp(w.yaw() * 1.6, -1.7, 1.7) : 0, 4.5))),
  horn(w, { raw }) {
    const r = w.rung(raw > 0, 5) * 0.07 * Math.sin(w.time * 74);
    w.piece('horn.cone', undefined, 0, 1 + r, 0, 1 - r);
  },
  firework(w, { p }) {
    if (!p.used) w.piece('firework.cap');
  },
  stall(w, { p }) {
    (Object.keys(p.stock ?? {}) as MatId[]).slice(0, 6).forEach((k, i) => {
      const [model, tint] = lookOf(k);
      w.put(model, v3(-0.17 + (i % 3) * 0.15, 0.21, i < 3 ? 0.12 : -0.08), qAxis(Y, i), 1.15, 1.15, 1.15, tint);
    });
  },
};
