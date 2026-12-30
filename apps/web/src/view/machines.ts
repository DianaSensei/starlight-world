import type { ConView, Mirror } from '@starlight/net';
import { add, addScaled, CELL, dot, isWheel, len, localCentre, localRot, partDef, qAxis, QID, qMul, rotate, sub, v3, type Part, type Quat, type Terrain, type Vec } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import type { Fire } from '../gfx/fire';
import type { Batch } from '../gfx/kit';
import { SEE } from '../gfx/material';
import type { Ripples } from '../gfx/ripple';
import type { Smoke } from '../gfx/smoke';
import type { Batches } from './batches';
import { BellView } from './bells';
import { dress, grows, type Piece } from './blocks';
import { drawEmbers } from './embers';
import type { Fx } from './fx';
import type { GearPose } from './gear';
import { POP, popIn, type Pops } from './pops';
import { lampColor } from './town';
import { Works } from './works';

const Y = v3(0, 1, 0);
/** How far a foundation stands out of the ground it is level with, metres. */
export const PROUD = 0.035;
/** Panes are drawn apart, as one sees through them anyway. */
const GLASS = 'glass.pane';
/** Something on a body, and where in the world that was last. */
interface Spot {
  p: Vec;
  q: Quat;
  at: Vec;
  turn: Quat;
}
interface Worn extends Spot {
  tint: Piece['tint'];
  model: string;
  /** The model and its light twins. */
  batches: readonly Batch[];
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
/** World place of a part as shown on screen. */
export function partPose(c: ConView, p: Part): { p: Vec; q: Quat } {
  const b = c.bodies.get(p.g);
  if (!b) return { p: v3(0, -99, 0), q: { x: 0, y: 0, z: 0, w: 1 } };
  return { p: add(b.p, rotate(b.q, localCentre(p))), q: qMul(b.q, localRot(p)) };
}

/** The player at the controls of a machine, and what is drawn see-through for them. */
export interface Pilot {
  con: number;
  eye: Vec;
  me: Vec;
  haze: Batches;
}
/** What the lens looks through on its way to the own bean: where that is, how much of it is gone, 0..1, and what draws parts that are in the way. */
export interface Through {
  at: Vec;
  k: number;
  parts: Batches;
}
/** A part reaches so far from its middle, m: blocks, all others, and bags of gas. */
export const WIDE = { grows: 0.5, others: 1.4, bags: 5 };
/** Whether a part, `wide` metres to every side, may be in the way of the lens. The shader tells for every point of it. */
export function between(p: Vec, wide: number, eye: Vec, at: Vec): boolean {
  const [px, py, pz, dx, dy, dz] = [p.x - eye.x, p.y - eye.y, p.z - eye.z, at.x - eye.x, at.y - eye.y, at.z - eye.z];
  const far = px * px + py * py + pz * pz;
  const long = Math.hypot(dx, dy, dz);
  const along = (px * dx + py * dy + pz * dz) / long;
  return along < long + wide && (far < (SEE.off + wide) ** 2 || (along > -wide && far - along * along < (SEE.bean * SEE.whole + wide) ** 2));
}
/** Radius of a gas bag and a bit, and how much more that is for one that is see-through already, metres: it must not flicker while it sways. */
const BALLOON = 2.7;
const STAYS = 0.6;
/** Does a gas bag stand in the line from the lens past its pilot, or hang so low over it that it fills the sky ahead? Looks along its string, from the knot to the middle of the bag. */
export function hides(knot: Vec, crown: Vec, p: Pick<Pilot, 'eye' | 'me'>, was: boolean): boolean {
  const w = sub(p.me, p.eye);
  const l = len(w) || 1;
  const string = sub(crown, knot);
  return [0, 0.25, 0.5, 0.75, 1].some((k) => {
    const d = sub(addScaled(knot, string, k), p.eye);
    const along = dot(d, w) / l;
    return along > 0 && along < l + 1.5 && len(d) ** 2 - along ** 2 < (BALLOON + (was ? STAYS : 0)) ** 2;
  });
}

export class MachineView {
  /** Construct ids whose joint loads are painted. */
  stressOn = 0;
  highlight: { c: number; p: number } | null = null;
  readonly bells = new BellView();
  private readonly geo = new Map<number, Geo>();
  private smoke = 0;
  private placed: { at: Vec; wait: number }[] = [];
  /** Gas bags that are see-through for their pilot now, by part. */
  private readonly thin = new Set<number>();
  /** Size of the part being drawn. */
  private k = 1;

  private readonly works: Works;

  /** `gears`: how pulleys and drums stand that have a rope on them, by part. */
  constructor(private readonly terrain: Terrain, private readonly wake: Ripples | null, gears: ReadonlyMap<number, GearPose>) {
    this.works = new Works(terrain, gears, this.bells);
  }

  draw(m: Mirror, all: Batches, clear: Batches, fx: Fx, stage: { fire: Fire; smoke: Smoke }, eye: Vec, dt: number, time: number, spots: LampSpot[], pilot?: Pilot, through?: Through): void {
    this.smoke += dt;
    Object.assign(this.works, { dt, time, now: m.shown, sky: m.sky });
    const puffNow = this.smoke > 0.09;
    if (puffNow) this.smoke = 0;
    this.learn(m, time);
    for (const c of m.cons.values()) {
      const g = this.geo.get(c.id)!;
      const stress = this.stressOn === c.id && c.anchored;
      // Cells that are still springing up stand by themselves.
      const anew = !g.skin;
      g.skin ??= this.wear(c, g, all, clear);
      strayed(g, c);
      // What drives about shakes the snow off.
      const bare = c.live && !c.anchored ? 1 : undefined;
      const thru = through && through.k > 0 && pilot?.con !== c.id ? through : undefined;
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
        const wall = grows(part.kind);
        const bag = part.kind === 'balloon' || part.kind === 'hydro';
        const b = thru && between(at, wall ? WIDE.grows : bag ? WIDE.bags : WIDE.others, eye, thru.at) ? thru.parts : all;
        b.over.bare = bare;
        b.mine(c.id * 17 + part.id, true);
        if (pop !== undefined) flash = Math.max(flash, 0.36 * (1 - (time - pop) / POP / 1.6));
        if (pop !== undefined && time - pop > POP * 1.6) {
          g.pop.delete(part.id);
          g.skin = undefined;
        }
        if (!stress && pop === undefined && wall) {
          for (const x of g.skin?.get(part.id) ?? []) {
            if (moved || anew) carry(body, x);
            b.over.tint = x.tint;
            for (const l of b === all || x.model === GLASS ? x.batches : b.levels(x.model)) l.add(x.at, x.turn);
          }
          b.over.tint = undefined;
          if (part.kind === 'foundation') this.pier(b, at, q);
          if (part.coat) this.smear(part, at, q, b, 0, 0);
          // What is chosen lights up as a cell of its own.
          if (!flash) continue;
          this.k = 1.006;
        }
        const thin = bag && pilot?.con === c.id && hides(at, this.works.crown(part, at), pilot, this.thin.has(part.id));
        if (thin) this.thin.add(part.id);
        else if (bag) this.thin.delete(part.id);
        this.part(c, part, at, q, e, raw ?? 0, heat, flash, thin ? pilot.haze : b, clear);
        if (part.kind === 'lamp' && e > 0.4) spots.push({ x: at.x, y: at.y, z: at.z, k: 1.2, c: lampColor(part.paint || 3), r: 12, halo: 0.8 });
        const dusk = part.kind === 'balloon' ? this.works.dusk() : 0;
        if (dusk > 0.02) spots.push({ ...this.works.crown(part, at), k: 1.1 * dusk, c: lampColor(part.paint), r: 10 });
        drawEmbers(stage, c, part, at, q, this.glow(c, part, e), eye, time, spots);
        if (puffNow) this.smokeOf(c, part, at, q, e, fx);
      }
    }
    for (const b of through ? [all, through.parts] : [all]) {
      b.over.bare = undefined;
      b.mine();
    }
  }

  /** Cuts boards, beams and poles for a machine. */
  private wear(c: ConView, g: Geo, b: Batches, clear: Batches): Map<number, Worn[]> {
    const all = new Map<number, Worn[]>();
    for (const [id, list] of dress(c.parts, g.pop)) {
      // The ground is level with floors: they show a little higher.
      const lift = g.parts.get(id)?.kind === 'foundation' ? PROUD : 0;
      all.set(id, list.map((x) => ({ ...spot(v3(x.p.x, x.p.y + lift, x.p.z), x.q), tint: x.tint, model: x.model, batches: (x.model === GLASS ? clear : b).levels(x.model) })));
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
    if (fresh) for (const x of [this.bells, this.works]) x.keep((id) => [...m.cons.values()].some((c) => c.byId.has(id)));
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
      const from = v3(at.x - dir.x * 0.2, 0.02, at.z - dir.z * 0.2);
      for (let i = 0; i < 5; i++) fx.drop(v3(from.x + (Math.random() - 0.5) * 0.4, 0.02, from.z + (Math.random() - 0.5) * 0.4), v3(-dir.x * (1.4 + Math.random() * 2.6) + Math.random() - 0.5, 0.7 + Math.random() * 1.9, -dir.z * (1.4 + Math.random() * 2.6) + Math.random() - 0.5), 0.012 + Math.random() ** 2 * 0.026, 0);
      fx.add({ p: from, v: v3(-dir.x * 2.2, 0.5, -dir.z * 2.2), size: 0.1, grow: 0.3, lit: 0, thin: 0.4, life: 0.7, g: 1.2 });
    } else if (p.kind === 'drill' && e > 0.3) {
      fx.add({ p: add(at, v3(dir.x * 0.6, dir.y * 0.6, dir.z * 0.6)), v: v3((Math.random() - 0.5) * 2, 1.5, (Math.random() - 0.5) * 2), size: 0.06, paint: 0, life: 0.5, g: 7 });
    }
  }

  /** The leg of a floor that stands over the ground or in the water, stone upon stone. */
  private pier(b: Batches, at: Vec, q: Quat, heat = 0, flash = 0): void {
    const deep = at.y - CELL / 2 - this.terrain.at(at.x, at.z);
    if (deep > 0.05) for (let y = 0; y < deep + 0.2; y += 0.5) b.lay('foundation.leg', v3(at.x, at.y - CELL / 2 - y, at.z), q, 1, 1, 1, 0, 1, heat, flash);
    if (at.y > 0.25 && at.y - CELL / 2 - deep < 0) this.wake?.box(v3(at.x, 0, at.z), q, 0.2, 0.3, 0.2);
  }
  private smear(p: Part, at: Vec, q: Quat, b: Batches, heat: number, flash: number): void {
    b.lay(p.coat === 'soap' ? 'coat.soap' : 'coat.glue', p.kind === 'foundation' ? v3(at.x, at.y + PROUD, at.z) : at, qMul(q, qAxis(Y, (p.id % 4) * (Math.PI / 2))), 1, 1, 1, 0, 1, heat, flash);
  }

  private part(c: ConView, p: Part, at: Vec, q: Quat, e: number, raw: number, heat: number, flash: number, b: Batches, clear: Batches): void {
    const { k } = this;
    const lit = this.glow(c, p, e);
    if (p.coat) this.smear(p, at, q, b, heat, flash);
    if (p.kind === 'ice') {
      const s = k * (0.55 + 0.45 * Math.cbrt(p.left ?? 1));
      b.get('ice').add(at, q, s, s, s, p.paint, lit, heat, flash);
      return clear.get('ice.shell').add(at, q, s, s, s, 0, 1, heat, flash);
    }
    // A floor level with the ground would share its surface with it: show it a little higher.
    b.lay(p.kind, p.kind === 'foundation' ? v3(at.x, at.y + PROUD, at.z) : at, q, k, k, k, p.paint, lit, heat, flash);
    if (p.kind === 'foundation') this.pier(b, at, q, heat, flash);
    else this.works.draw({ c, p, at, q, e, raw, k, lit, heat, flash }, b);
  }
  /** How brightly its lamps and its fire shine. */
  private glow(c: ConView, p: Part, e: number): number {
    // No two fires flicker alike.
    const fire = (): number => 1 + 0.13 * Math.sin(this.works.time * 9.1 + p.id * 2.3) + 0.09 * Math.sin(this.works.time * 23.7 + p.id);
    switch (p.kind) {
      case 'lamp':
        return 0.12 + e * 2.1;
      case 'heater':
        return (0.1 + e * 1.4) * fire();
      case 'generator':
        return (p.wh ?? 0) > 0 ? 1.4 * fire() : 0.05;
      case 'furnace':
      case 'stove':
        return fire();
      case 'battery':
      case 'saltcell':
        return c.stored > 1 ? 0.9 : 0.05;
      case 'charger':
        return c.anchored ? 1.2 : 0.1;
      case 'autopilot':
        return c.served > 0 ? 1.2 : 0.1;
      case 'gyro':
        return c.live ? 1.3 : 0.2;
      case 'clamp':
      case 'cooler':
        return 0.15 + e * 1.3;
      default:
        return partDef(p.kind).output ? 0.35 + e * 1.8 : 1;
    }
  }
}
