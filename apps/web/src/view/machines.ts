import type { ConView, Mirror } from '@starlight/net';
import { add, AXLE, bellSize, CALM, CELL, dot, frontOf, helmAngle, isWheel, len, localCentre, localRot, partDef, qAxis, qConj, QID, qMul, rotate, sub, trimOf, v3, wind, type MatId, type Part, type Quat, type Terrain, type Vec } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import type { Batch } from '../gfx/kit';
import type { Ripples } from '../gfx/ripple';
import type { Batches } from './batches';
import { BellView } from './bells';
import { dress, grows, type Piece } from './blocks';
import type { Fx } from './fx';
import { idle, type GearPose } from './gear';
import { lookOf } from './goods';
import { POP, popIn, type Pops } from './pops';
import { lampColor } from './town';

const Y = v3(0, 1, 0);
const Z = v3(0, 0, 1);
const X = v3(1, 0, 0);
/** How far a foundation stands out of the ground it is level with, metres. */
export const PROUD = 0.035;
/** Something on a body, and where in the world that was last. */
interface Spot {
  p: Vec;
  q: Quat;
  at: Vec;
  turn: Quat;
}
interface Worn extends Spot {
  tint: Piece['tint'];
  batch: Batch;
}
interface Geo {
  rev: number;
  /** The machine as it was drawn last, also after it is gone. */
  con: ConView;
  parts: Map<number, Part>;
  local: Map<number, Spot>;
  /** How each body stood when its parts were last placed: what stands still is not worked out again. */
  stood: Map<number, { p: Vec; q: Quat; moved: boolean }>;
  /** When each part was first drawn, and when it is to spring up. */
  seen: Map<number, number>;
  pop: Map<number, number>;
  /** What walls and frames wear, by part. Undefined while it has to be cut anew. */
  skin?: Map<number, Worn[]>;
}
const spot = (p: Vec, q: Quat): Spot => ({ p, q, at: v3(0, -99, 0), turn: { x: 0, y: 0, z: 0, w: 1 } });
/** Places it anew on its body. There are thousands of these: nothing is thrown away here. */
function carry(b: { p: Vec; q: Quat }, s: Spot): void {
  const { x, y, z, w } = b.q;
  const { p, q, at, turn } = s;
  const tx = 2 * (y * p.z - z * p.y);
  const ty = 2 * (z * p.x - x * p.z);
  const tz = 2 * (x * p.y - y * p.x);
  at.x = b.p.x + p.x + w * tx + y * tz - z * ty;
  at.y = b.p.y + p.y + w * ty + z * tx - x * tz;
  at.z = b.p.z + p.z + w * tz + x * ty - y * tx;
  turn.w = w * q.w - x * q.x - y * q.y - z * q.z;
  turn.x = w * q.x + x * q.w + y * q.z - z * q.y;
  turn.y = w * q.y - x * q.z + y * q.w + z * q.x;
  turn.z = w * q.z + x * q.y - y * q.x + z * q.w;
}
/** Has this body moved since its parts were placed? */
function strayed(g: Geo, c: ConView): void {
  for (const [id, b] of c.bodies) {
    const s = g.stood.get(id);
    if (!s) g.stood.set(id, { p: { ...b.p }, q: { ...b.q }, moved: true });
    else {
      s.moved = s.p.x !== b.p.x || s.p.y !== b.p.y || s.p.z !== b.p.z || s.q.x !== b.q.x || s.q.y !== b.q.y || s.q.z !== b.q.z || s.q.w !== b.q.w;
      if (!s.moved) continue;
      Object.assign(s.p, b.p);
      Object.assign(s.q, b.q);
    }
  }
}
/** Height of the boom above the middle of the cell a sail stands on, metres. */
export const BOOM = 0.64;
/** Turns a sail or a rudder from the way it was put on to the way the driver looks. */
function facing(c: ConView, p: Part): Quat {
  const f = rotate(qConj(localRot(p)), frontOf(c.parts, p));
  return qAxis(Y, Math.atan2(f.x, f.z));
}
/** World place of a part as shown on screen. */
export function partPose(c: ConView, p: Part): { p: Vec; q: Quat } {
  const b = c.bodies.get(p.g);
  if (!b) return { p: v3(0, -99, 0), q: { x: 0, y: 0, z: 0, w: 1 } };
  return { p: add(b.p, rotate(b.q, localCentre(p))), q: qMul(b.q, localRot(p)) };
}

/** The player at the controls of a machine, and what is drawn see-through for them. */
interface Pilot {
  con: number;
  eye: Vec;
  me: Vec;
  haze: Batches;
}
/** Radius of a balloon and a bit, metres. */
const BALLOON = 2.7;
/** Does a balloon stand in the line from the lens past its pilot? */
function hides(at: Vec, p: Pilot): boolean {
  const w = sub(p.me, p.eye);
  const l = len(w) || 1;
  const d = sub(at, p.eye);
  const along = dot(d, w) / l;
  return along > 0 && along < l + 1.5 && len(d) ** 2 - along ** 2 < BALLOON ** 2;
}

export class MachineView {
  /** Construct ids whose joint loads are painted. */
  stressOn = 0;
  highlight: { c: number; p: number } | null = null;
  readonly bells = new BellView();
  private readonly geo = new Map<number, Geo>();
  private readonly spin = new Map<number, number>();
  private smoke = 0;
  /** Time in the world, which the wind goes by. */
  private now = 0;
  private sky = CALM;
  private placed: { at: Vec; wait: number }[] = [];
  /** Size of the part being drawn. */
  private k = 1;

  /** `gears`: how pulleys and drums stand that have a rope on them, by part. */
  constructor(private readonly terrain: Terrain, private readonly wake: Ripples | null, private readonly gears: ReadonlyMap<number, GearPose>) {}

  draw(m: Mirror, b: Batches, clear: Batches, fx: Fx, dt: number, time: number, spots: LampSpot[], pilot?: Pilot): void {
    this.smoke += dt;
    this.now = m.shown;
    this.sky = m.sky;
    const puffNow = this.smoke > 0.09;
    if (puffNow) this.smoke = 0;
    this.learn(m, time);
    for (const c of m.cons.values()) {
      const g = this.geo.get(c.id)!;
      const stress = this.stressOn === c.id && c.anchored;
      // Cells that are still springing up stand by themselves.
      const anew = !g.skin;
      g.skin ??= this.wear(c, g, b, clear);
      strayed(g, c);
      // What drives about shakes the snow off.
      b.over.bare = c.live && !c.anchored ? 1 : undefined;
      for (const part of c.parts) {
        const body = c.bodies.get(part.g);
        const l = g.local.get(part.id);
        if (!body || !l) continue;
        const { moved } = g.stood.get(part.g)!;
        if (moved || l.at.y === -99) carry(body, l);
        const { at, turn: q } = l;
        const raw = c.effort.get(part.id);
        const e = Math.abs(raw ?? 0) * (partDef(part.kind).use ? c.served : 1);
        if (Math.abs(at.y) < 0.8) this.wet(part, at, q, e);
        const heat = stress && !isWheel(part.kind) ? 0.02 + Math.min(1, c.stress.get(part.id) ?? 0) * 0.98 : 0;
        let flash = this.highlight?.c === c.id && this.highlight.p === part.id ? 0.55 : 0;
        const pop = g.pop.get(part.id);
        this.k = pop === undefined ? 1 : popIn(time - pop);
        if (this.k === 0) continue;
        b.mine(c.id * 17 + part.id);
        if (pop !== undefined) flash = Math.max(flash, 0.36 * (1 - (time - pop) / POP / 1.6));
        if (pop !== undefined && time - pop > POP * 1.6) {
          g.pop.delete(part.id);
          g.skin = undefined;
        }
        if (!stress && pop === undefined && grows(part.kind)) {
          for (const x of g.skin?.get(part.id) ?? []) {
            if (moved || anew) carry(body, x);
            b.over.tint = x.tint;
            x.batch.add(x.at, x.turn);
          }
          b.over.tint = undefined;
          if (part.kind === 'foundation') this.pier(b, at, q);
          if (part.coat) this.smear(part, at, q, b, 0, 0);
          // What is chosen lights up as a cell of its own.
          if (!flash) continue;
          this.k = 1.006;
        }
        const thin = pilot?.con === c.id && (part.kind === 'balloon' || part.kind === 'hydro') && hides(add(at, rotate(q, v3(0, 2.4, 0))), pilot);
        this.part(c, part, at, q, e, raw ?? 0, heat, flash, thin ? pilot.haze : b, clear, dt, time);
        if (part.kind === 'lamp' && e > 0.4) spots.push({ x: at.x, y: at.y, z: at.z, k: 1.2, c: lampColor(part.paint || 3), r: 12, halo: 0.8 });
        if (puffNow) this.smokeOf(c, part, at, q, e, fx);
      }
    }
    b.over.bare = undefined;
    b.mine();
  }

  /** Cuts boards, beams and poles for a machine. */
  private wear(c: ConView, g: Geo, b: Batches, clear: Batches): Map<number, Worn[]> {
    const all = new Map<number, Worn[]>();
    for (const [id, list] of dress(c.parts, g.pop)) {
      // The ground is level with floors: they show a little higher.
      const lift = g.parts.get(id)?.kind === 'foundation' ? PROUD : 0;
      all.set(id, list.map((x) => ({ ...spot(v3(x.p.x, x.p.y + lift, x.p.z), x.q), tint: x.tint, batch: (x.model === 'glass.pane' ? clear : b).get(x.model) })));
    }
    return all;
  }

  /** Parts at the surface push the water aside; a turning propeller churns it. */
  private wet(p: Part, at: Vec, q: Quat, e: number): void {
    if (p.kind !== 'prop') return this.wake?.box(at, q, 0.25, 0.25, 0.25);
    const back = rotate(q, v3(0, -0.45, 0));
    if (at.y < 0.2 && e > 0.05) this.wake?.box(v3(at.x + back.x, 0, at.z + back.z), QID, 0.22, 0.2, 0.22, Math.min(1, e));
  }

  /** Something was built here: whatever just appeared around this point springs up. */
  hello(at: Vec, wait = 0): void {
    this.placed.push({ at, wait });
  }
  /** A part was taken away here: it shrinks instead of blinking out. */
  bye(m: Mirror, at: Vec, pops: Pops): void {
    for (const [id, g] of this.geo)
      for (const [no, l] of g.local) {
        const p = g.parts.get(no)!;
        const body = g.con.bodies.get(p.g);
        if (!body || m.cons.get(id)?.byId.has(no)) continue;
        const c = add(body.p, rotate(body.q, l.p));
        if (Math.hypot(c.x - at.x, c.y - at.y, c.z - at.z) < 0.3) return pops.leave(p.kind, at, qMul(body.q, l.q), p.paint);
      }
  }
  /** Notices new shapes, and which of their parts were just built. */
  private learn(m: Mirror, time: number): void {
    for (const id of this.geo.keys()) if (!m.cons.has(id)) this.geo.delete(id);
    let fresh = false;
    for (const c of m.cons.values()) {
      const old = this.geo.get(c.id);
      if (old?.rev === c.rev) continue;
      fresh = true;
      this.geo.set(c.id, {
        rev: c.rev, con: c, parts: new Map(c.parts.map((p) => [p.id, p])), local: new Map(c.parts.map((p) => [p.id, spot(localCentre(p), localRot(p))])), stood: new Map(),
        seen: new Map(c.parts.map((p) => [p.id, old?.seen.get(p.id) ?? time])), pop: old?.pop ?? new Map(),
      });
    }
    if (fresh) this.bells.keep((id) => [...m.cons.values()].some((c) => c.byId.has(id)));
    const row = this.placed.some((x) => x.wait);
    for (const { at, wait } of this.placed)
      for (const g of this.geo.values()) {
        const fresh = g.con.parts.filter((p) => time - g.seen.get(p.id)! < 0.2);
        const near = fresh.filter((p) => {
          const c = partPose(g.con, p).p;
          return Math.hypot(c.x - at.x, c.y - at.y, c.z - at.z) < 0.35;
        });
        // A whole plan rises from its feet; a single part stands for itself.
        const all = !row && fresh.length > 1 && fresh.length === g.con.parts.length;
        if (!near.length && !(all && Math.hypot(partPose(g.con, fresh[0]).p.x - at.x, partPose(g.con, fresh[0]).p.z - at.z) < 24)) continue;
        const low = Math.min(...fresh.map((p) => p.y));
        const high = Math.max(...fresh.map((p) => p.y));
        const pace = Math.min(0.075, 0.9 / (high - low + 1));
        for (const p of all ? fresh : near) g.pop.set(p.id, time + (all ? (p.y - low) * pace + ((p.x * 7 + p.z * 3) & 3) * 0.02 : wait));
        break;
      }
    this.placed = [];
  }

  private smokeOf(c: ConView, p: Part, at: Vec, q: Quat, e: number, fx: Fx): void {
    const dir = rotate(q, Y);
    if (p.coat === 'soap' && p.kind === 'fan' && e > 0.12) {
      // Light, slow and drifting: bubbles hardly fall.
      const s = 0.7 + Math.random() * 1.6;
      fx.add({ model: 'fx_bubble', p: add(at, rotate(q, v3((Math.random() - 0.5) * 0.3, -0.3, (Math.random() - 0.5) * 0.3))), v: v3(-dir.x * (1 + e * 3) + (Math.random() - 0.5) * 1.4, -dir.y * (1 + e * 3) + 0.3, -dir.z * (1 + e * 3) + (Math.random() - 0.5) * 1.4), size: 0.07 * s, grow: 0.02, paint: 0, life: 3 + Math.random() * 3, g: -0.25 });
    } else if (p.kind === 'fan' && e > 0.12) {
      // Specks in the jet show which way it blows; air leaves against the push.
      const o = rotate(q, v3((Math.random() - 0.5) * 0.4, -0.35, (Math.random() - 0.5) * 0.4));
      fx.add({ model: 'fx_spark', p: add(at, o), v: v3(-dir.x * 11 * e, -dir.y * 11 * e, -dir.z * 11 * e), size: 0.03, paint: 9, lit: 0.9, life: 0.7, drag: 1.4 });
    } else if (p.kind === 'heater' && e > 0.3) {
      fx.add({ model: 'fx_spark', p: add(at, v3((Math.random() - 0.5) * 0.4, 0.3, (Math.random() - 0.5) * 0.4)), v: v3((Math.random() - 0.5) * 0.4, 2.2, (Math.random() - 0.5) * 0.4), size: 0.035, paint: 6, lit: 1.6, life: 1.4, drag: 0.2 });
    } else if (p.kind === 'generator' && (p.wh ?? 0) > 0 && c.live) {
      const o = add(at, rotate(q, v3(-0.14, 0.4, -0.12)));
      fx.add({ p: o, v: v3(0.2, 0.9 + Math.random() * 0.4, 0.1), size: 0.07, grow: 0.22, paint: 10, life: 1.3 });
    } else if (p.kind === 'rocket' && e > 0.1) {
      for (let i = 0; i < 4; i++) fx.add({ p: add(at, v3(-dir.x * 0.3, -dir.y * 0.3, -dir.z * 0.3)), v: v3(-dir.x * 9 + (Math.random() - 0.5) * 2, -dir.y * 9 + (Math.random() - 0.5) * 2, -dir.z * 9 + (Math.random() - 0.5) * 2), size: 0.16, grow: 0.5, paint: 9, life: 0.8 });
    } else if (p.kind === 'prop' && e > 0.1 && at.y < 0.15) {
      fx.add({ p: v3(at.x, Math.min(0.05, at.y + 0.15), at.z), v: v3(-dir.x * 2.4, 0.7, -dir.z * 2.4), size: 0.09, grow: 0.12, paint: 9, life: 0.6, g: 3 });
    } else if (p.kind === 'drill' && e > 0.3) {
      fx.add({ p: add(at, v3(dir.x * 0.6, dir.y * 0.6, dir.z * 0.6)), v: v3((Math.random() - 0.5) * 2, 1.5, (Math.random() - 0.5) * 2), size: 0.06, paint: 0, life: 0.5, g: 7 });
    }
  }

  private turn(id: number, rate: number, dt: number): number {
    const a = ((this.spin.get(id) ?? 0) + rate * dt) % (Math.PI * 2);
    this.spin.set(id, a);
    return a;
  }

  /** The leg of a floor that stands over the ground or in the water, stone upon stone. */
  private pier(b: Batches, at: Vec, q: Quat, heat = 0, flash = 0): void {
    const deep = at.y - CELL / 2 - this.terrain.at(at.x, at.z);
    if (deep > 0.05) for (let y = 0; y < deep + 0.2; y += 0.5) b.get('foundation.leg').add(v3(at.x, at.y - CELL / 2 - y, at.z), q, 1, 1, 1, 0, 1, heat, flash);
    if (at.y > 0.25 && at.y - CELL / 2 - deep < 0) this.wake?.box(v3(at.x, 0, at.z), q, 0.2, 0.3, 0.2);
  }
  private smear(p: Part, at: Vec, q: Quat, b: Batches, heat: number, flash: number): void {
    b.get(p.coat === 'soap' ? 'coat.soap' : 'coat.glue').add(p.kind === 'foundation' ? v3(at.x, at.y + PROUD, at.z) : at, qMul(q, qAxis(Y, (p.id % 4) * (Math.PI / 2))), 1, 1, 1, 0, 1, heat, flash);
  }

  private part(c: ConView, p: Part, at: Vec, q: Quat, e: number, raw: number, heat: number, flash: number, b: Batches, clear: Batches, dt: number, time: number): void {
    const { k } = this;
    const paint = p.paint;
    let lit = 1;
    if (p.kind === 'lamp') lit = 0.12 + e * 2.1;
    else if (p.kind === 'heater') lit = 0.1 + e * 1.4;
    else if (p.kind === 'generator') lit = (p.wh ?? 0) > 0 ? 1.4 : 0.05;
    else if (p.kind === 'battery') lit = c.stored > 1 ? 0.9 : 0.05;
    else if (p.kind === 'autopilot') lit = c.served > 0 ? 1.2 : 0.1;
    else if (partDef(p.kind).output) lit = 0.35 + e * 1.8;
    const put = (n: string, pp: Vec, qq: Quat, sx = 1, sy = sx, sz = sx): void => b.get(n).add(pp, qq, sx * k, sy * k, sz * k, paint, lit, heat, flash);
    const off = (x: number, y: number, z: number): Vec => add(at, rotate(q, v3(x * k, y * k, z * k)));
    if (p.coat) this.smear(p, at, q, b, heat, flash);
    if (p.kind === 'ice') {
      const s = 0.55 + 0.45 * Math.cbrt(p.left ?? 1);
      put('ice', at, q, s);
      return clear.get('ice.shell').add(at, q, s * k, s * k, s * k, 0, 1, heat, flash);
    }
    // A floor level with the ground would share its surface with it: show it a little higher.
    put(p.kind, p.kind === 'foundation' ? v3(at.x, at.y + PROUD, at.z) : at, q);
    switch (p.kind) {
      case 'foundation':
        this.pier(b, at, q, heat, flash);
        break;
      case 'belt':
        put('belt.top', at, q);
        break;
      case 'fan':
        put('fan.spin', at, qMul(q, qAxis(Y, this.turn(p.id, e * 46, dt))));
        break;
      case 'prop':
        put('prop.spin', at, qMul(q, qAxis(Y, this.turn(p.id, Math.sign(raw) * e * 26, dt))));
        break;
      case 'sail': {
        // The cloth folds down onto its boom like a fan. While a machine is being built the sail stands for show.
        const t = c.live ? trimOf(raw) : { open: 1, a: 0 };
        const turn = qMul(q, qMul(facing(c, p), qAxis(Y, t.a)));
        const open = 0.1 + 0.9 * t.open;
        b.get('sail.cloth').add(off(0, BOOM, 0), turn, k, open * k, k, paint, 1, heat, flash);
        const top = off(0, 3.22, 0);
        const w = wind(top.x, top.y, top.z, this.now, this.sky);
        b.get('sail.tell').add(top, qAxis(Y, Math.atan2(-w.z, w.x) + 0.12 * Math.sin(time * 5 + p.id)), k, k, k, 0, 1, heat, flash);
        break;
      }
      case 'rudder':
        put('rudder.blade', at, qMul(q, qMul(facing(c, p), qAxis(Y, c.live ? helmAngle(raw) : 0))));
        break;
      case 'drill':
        put('drill.spin', at, qMul(q, qAxis(Y, this.turn(p.id, e * 14, dt))));
        break;
      case 'gyro':
        put('gyro.spin', off(0, 0.01, 0), qMul(q, qAxis(Y, this.turn(p.id, c.live ? 22 : 1, dt))));
        break;
      case 'turbine':
        put('turbine.spin', off(0, 0.22, 0.16), qMul(q, qAxis(Z, this.turn(p.id, 0.4 + e * 11, dt))));
        break;
      case 'pulley': {
        const g = this.gears.get(p.id) ?? idle(q);
        const [gp, gq] = [off(g.p.x, g.p.y, g.p.z), qMul(q, g.q)];
        put('pulley.block', gp, gq);
        put('pulley.wheel', gp, qMul(gq, qAxis(X, g.a)));
        break;
      }
      case 'bell': {
        const s = bellSize(p.cfg);
        const turn = this.bells.pose(p, c.effort.get(-p.id) ?? 0, at, q, this.now, this.sky, dt);
        put('bell.cup', off(0, AXLE, 0), qMul(q, qAxis(X, turn.a)), s);
        put('bell.tongue', off(0, AXLE, 0), qMul(q, qAxis(X, turn.c)), s);
        break;
      }
      case 'winch': {
        const g = this.gears.get(p.id);
        const turn = qMul(q, qAxis(X, g?.a ?? 0));
        put('winch.drum', at, turn);
        if (g) put('winch.rope', at, turn, 1, g.k, g.k);
        break;
      }
      case 'lever':
        put('lever.arm', off(0, -0.11, 0), qMul(q, qAxis(X, p.on ? 0.6 : -0.6)));
        break;
      case 'piston': {
        const child = p.cg === undefined ? undefined : c.bodies.get(p.cg);
        const own = c.bodies.get(p.g);
        if (child && own && p.cg !== p.g) {
          const a = add(own.p, rotate(own.q, localCentre(p)));
          const d = add(child.p, rotate(child.q, localCentre(p)));
          const ext = Math.hypot(d.x - a.x, d.y - a.y, d.z - a.z);
          if (ext > 0.02) put('piston.rod', off(0, 0.18, 0), q, 1, ext + 0.09, 1);
        }
        break;
      }
      case 'stall':
        (Object.keys(p.stock ?? {}) as MatId[]).slice(0, 6).forEach((k, i) => {
          const [model, tint] = lookOf(k);
          b.get(model).add(off(-0.17 + (i % 3) * 0.15, 0.21, i < 3 ? 0.12 : -0.08), qMul(q, qAxis(Y, i)), 1.15, 1.15, 1.15, tint);
        });
        break;
      case 'float':
      default:
        void time;
    }
  }
}
