import type { ItemView, Mirror, PlayerView, RopeRow } from '@starlight/net';
import { clamp, dist, gripAt, HANGS, isFish, lerp, norm, qAxis, qMul, qYaw, rotate, smoothstep, v3, wind, type CastState, type MatId, type Quat, type Terrain, type Vec, type WorldEvent } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import { swims } from '../gfx/swim';
import type { Batches } from './batches';
import { nosed, type FishView } from './fish';
import { endPoint, pegged } from './ropes';
import { rod as stick } from './town';

const X = v3(1, 0, 0);
const Y = v3(0, 1, 0);
/** The handle reaches this far ahead of the hands, m; the cane goes on from there in so many pieces. */
const HANDLE = 0.3;
const CANE = 1.62;
const PIECES = 11;
/** The reel hangs under the handle: its axle. */
const AXLE = v3(0, -0.094, 0.06);
/** Rings that the line runs through, by the length of the cane. */
const RINGS = [0.14, 0.36, 0.55, 0.71, 0.84, 0.94, 1] as const;
/** Round of the spool, m: so much line comes in with one turn. The crank is geared up, or it would be a blur. */
const TURN = 0.42;
/** How steeply the rod is held, radians: at rest, over the water, against a fish; and how far back it swings before a cast. */
const RESTS = 1;
const WAITS = 0.72;
const FIGHTS = 0.98;
const BACK = 2.15;
/** The same as one sees it through the own eyes. */
const OWN = { rests: 0.72, waits: 0.47, fights: 0.66, back: 1.75 } as const;
/** One that is left alone leans on a forked branch so far ahead of its foot, m; where the ground falls away there it is driven in by itself, more steeply. */
const LEANS = 0.68;
const STEEP = 1.05;
const FORK = 0.56;
/** A jerk at the rod, and the flick of a cast: how long they take, s. */
const JERK = 0.5;
const FLICK = 0.42;
/** Lines are drawn within this range, m. */
const SIGHT = 110;
/** From its middle up to the eye of the float where the line is tied, and down to where the hook goes on, m. */
const TOP = 0.055;
const EYE = -0.104;

interface Hold {
  /** How steeply it is held now, radians. */
  up: number;
  /** Which way the load at its end pulls, times how hard, 0..1. */
  bend: Vec;
  /** Turn of the spool, and the line it was last seen with. */
  turn: number;
  len: number;
  winds: number;
  struck: number;
  cast: number;
  /** What hangs from the tip while no line is out. */
  p: Vec;
  v: Vec;
  tip: Vec;
  seen: number;
  /** Which way one points that stands by itself. */
  yaw?: number;
}
const fresh = (at: Vec, up: number, time: number): Hold => ({ up, bend: v3(), turn: 0, len: 0, winds: 0, struck: -9, cast: -9, p: { ...at }, v: v3(), tip: { ...at }, seen: time });
/** What the player at this screen is about to do. */
export interface OwnRod {
  /** How far the arm is drawn back for a cast, 0..1. */
  charge: number;
  bait?: MatId;
}

const plus = (a: Vec, b: Vec, k = 1): Vec => v3(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k);
/** Whoever has a rod out and both hands on it. */
export const angles = (p: PlayerView): boolean => p.rod && !p.seated && !p.carry && !p.haul && !p.lifting && !p.held && !p.dive && !p.rides && !p.flies && !p.glide && !p.roll;

/** Rods in the hands of beans, their lines, floats and hooks. */
export class RodView {
  /** Rods in hands by player, and those left somewhere by the number of the line, below zero. */
  private readonly holds = new Map<number, Hold>();

  constructor(private readonly terrain: Terrain) {}

  /** How the hands of a bean are on its rod: how steeply it is held, how hard it pulls, 0..1, and where in its round the crank is; nothing without a rod. */
  hands(p: PlayerView): { up: number; pull: number; crank: number; winds: boolean } | undefined {
    const h = angles(p) ? this.holds.get(p.id) : undefined;
    return h && { up: h.up, pull: Math.hypot(h.bend.x, h.bend.y, h.bend.z), crank: h.turn, winds: h.winds > 0.2 };
  }
  event(e: WorldEvent, time: number): void {
    if (e.t !== 'cast' && e.t !== 'strike') return;
    const h = this.holds.get(e.who);
    if (h) h[e.t === 'cast' ? 'cast' : 'struck'] = time;
  }

  /** `own`: the rod of this player, seen through the own eyes if `yaw` is given. */
  draw(b: Batches, m: Mirror, fish: FishView, eye: Vec, own: OwnRod | undefined, yaw: number | undefined, time: number, dt: number, night: number, spots: LampSpot[]): void {
    fish.leads.clear();
    // One that has been tied to a rope hangs from whatever that runs to next.
    for (const r of m.ropes.values()) {
      if (r.line) continue;
      const [first, last] = [r.via?.[0], r.via?.at(-1)];
      for (const [e, next, other] of [[r.a, first, r.b], [r.b, last, r.a]] as const) {
        if (e?.k !== 'item' || !isFish(m.items.get(e.id)?.kind ?? 'crate')) continue;
        const to = next ? endPoint(m, { k: 'part', c: next[0], id: next[1], at: v3() }) : other ? endPoint(m, other) : m.players.get(r.hands[0]?.[0] ?? 0)?.track.p;
        if (to) fish.leads.set(e.id, to);
      }
    }
    for (const p of m.players.values()) {
      if (!angles(p) || dist(p.track.p, eye) > SIGHT) continue;
      const cast = m.casts.get(p.rope);
      const row = cast && m.ropes.get(cast.id);
      const mine = p.id === m.you;
      this.arm(b, m, p, cast, row, fish, eye, mine ? own : undefined, mine ? yaw : undefined, time, dt, night, spots);
    }
    // What is left somewhere, or in hands that hold no rod.
    for (const c of m.casts.values()) {
      const row = m.ropes.get(c.id);
      const by = row?.hands[0]?.[0];
      if (!row || (by && this.holds.get(by)?.seen === time)) continue;
      const p = by ? m.players.get(by) : undefined;
      const at = !p && row.b ? endPoint(m, row.b) : undefined;
      if (p) this.out(b, m, c, row, gripAt({ grounded: true, swim: false, face: p.faceNow }, p.track.p, true), fish, eye, time, night, spots);
      else if (at && dist(at, eye) < SIGHT) this.stand(b, m, c, row, at, fish, eye, time, dt, night, spots);
    }
    for (const [id, h] of this.holds) if (h.seen !== time) this.holds.delete(id);
  }
  /** A rod that somebody has left: its foot in the ground and its cane in the crotch of a branch, or bound to what it was tied to. */
  private stand(b: Batches, m: Mirror, cast: CastState, row: RopeRow, at: Vec, fish: FishView, eye: Vec, time: number, dt: number, night: number, spots: LampSpot[]): void {
    const end = this.end(m, cast, row, fish);
    if (!end) return;
    let h = this.holds.get(-cast.id);
    if (!h) this.holds.set(-cast.id, (h = fresh(at, STEEP, time)));
    h.seen = time;
    const to = Math.atan2(end.x - at.x, end.z - at.z);
    // It keeps pointing where the line first went; on something that turns it comes round.
    h.yaw ??= to;
    if (row.b?.k === 'part') h.yaw += Math.atan2(Math.sin(to - h.yaw), Math.cos(to - h.yaw)) * Math.min(1, dt * 1.5);
    this.reels(h, row.len, dt);
    const stuck = pegged(this.terrain, row.b, at);
    const ahead = v3(Math.sin(h.yaw), 0, Math.cos(h.yaw));
    const foot = stuck ? v3(at.x, this.terrain.ground(at.x, at.y + 0.4, at.z) - 0.03, at.z) : plus(at, ahead, 0.05);
    const way = (up: number): Vec => v3(ahead.x * Math.cos(up), Math.sin(up), ahead.z * Math.cos(up));
    const rest = plus(foot, way(LEANS), FORK);
    const forked = stuck && rest.y - this.terrain.ground(rest.x, rest.y, rest.z) < 0.9;
    const dir = way(forked ? LEANS : STEEP);
    if (forked) b.get('f_fork').add(v3(rest.x, rest.y - 0.016, rest.z), qYaw(h.yaw));
    const pull = clamp(row.load / 100, 0, 1);
    // Whoever looks at its tip sees what goes on below: a tremble, a deep bow, or a fight.
    const nerve = cast.k === 'bite' ? 0.42 + 0.12 * Math.sin(time * 27) : cast.k === 'wait' && cast.fish ? 0.09 * Math.max(0, Math.sin(time * 5.3 + cast.id)) ** 5 : 0;
    this.bows(h, end, (cast.k === 'fight' || cast.k === 'snag' ? 0.16 + 0.8 * pull : 0.07 + 0.5 * pull) + nerve, v3(), dt);
    const last = this.cane(b, h, plus(foot, dir, stuck ? 0.2 : 0.1), dir, v3(-ahead.x, 0, -ahead.z), eye);
    this.out(b, m, cast, row, last, fish, eye, time, night, spots, dist(at, end) - dist(last, end));
  }
  /** Line that comes in turns the spool, and so does line that runs out. */
  private reels(h: Hold, len: number, dt: number): void {
    const ran = h.len && len ? clamp(h.len - len, -0.6, 0.6) : 0;
    h.len = len;
    h.turn += (ran / TURN) * 6.283;
    h.winds += ((ran > 0 ? 1 : 0) - h.winds) * Math.min(1, dt * 8);
  }
  /** Bends it towards the end of its line, `much` 0..1, and by what still swings in it. */
  private bows(h: Hold, end: Vec | undefined, much: number, swing: Vec, dt: number): void {
    const way = end ? norm(v3(end.x - h.tip.x, end.y - h.tip.y, end.z - h.tip.z)) : v3(0, -1, 0);
    const k = 1 - Math.exp(-dt * 13);
    h.bend = v3(h.bend.x + (way.x * much + swing.x - h.bend.x) * k, h.bend.y + (way.y * much + swing.y - h.bend.y) * k, h.bend.z + (way.z * much + swing.z - h.bend.z) * k);
  }

  private arm(b: Batches, m: Mirror, p: PlayerView, cast: CastState | undefined, row: RopeRow | undefined, fish: FishView, eye: Vec, own: OwnRod | undefined, yaw: number | undefined, time: number, dt: number, night: number, spots: LampSpot[]): void {
    let h = this.holds.get(p.id);
    if (!h) this.holds.set(p.id, (h = fresh(p.track.p, RESTS, time)));
    h.seen = time;
    const eyes = yaw !== undefined;
    const face = yaw ?? p.faceNow;
    const how = eyes ? OWN : { rests: RESTS, waits: WAITS, fights: FIGHTS, back: BACK };
    // Which way the rod points up.
    const [flick, jerk] = [time - h.cast, time - h.struck];
    const fights = cast?.k === 'fight' || cast?.k === 'snag';
    let to: number = !cast ? how.rests : fights ? how.fights + 0.06 * Math.sin(time * 1.7 + p.id) : how.waits + 0.015 * Math.sin(time * 1.1 + p.id);
    let quick = 7;
    if (own?.charge) [to, quick] = [lerp(how.rests, how.back, own.charge ** 0.8), 16];
    if (flick < FLICK) [to, quick] = flick < 0.07 && !own ? [how.back, 60] : [flick < 0.2 ? 0.12 : how.waits, flick < 0.2 ? 34 : 9];
    if (jerk < JERK) [to, quick] = [to + 0.62 * (1 - smoothstep(0.1, JERK, jerk)), 26];
    h.up += (to - h.up) * (1 - Math.exp(-dt * quick));
    this.reels(h, row?.len ?? 0, dt);

    const flat = qYaw(face);
    const side = v3(-Math.cos(face), 0, Math.sin(face));
    const at = p.track.p;
    const hold = eyes ? plus(plus(v3(eye.x, eye.y - 0.3, eye.z), rotate(flat, v3(0, 0, 0.42))), side, 0.19) : plus(at, rotate(flat, v3(-0.03, -0.09, 0.36)));
    // The own rod leans in, so that its end is in the middle of the view.
    const base = eyes ? qMul(flat, qAxis(Y, 0.13)) : flat;
    const dir0 = rotate(base, v3(0, Math.sin(h.up), Math.cos(h.up)));
    const pull = clamp((row?.load ?? 0) / 100, 0, 1);
    const end = cast && row && this.end(m, cast, row, fish);
    // The load shows in how far the rod bends, most of all at its thin end.
    const much = !cast ? 0.05 : cast.k === 'air' ? 0.22 : fights ? 0.16 + 0.8 * pull : 0.07 + 0.5 * pull;
    // What is still swinging from a cast or a jerk bends it the other way.
    const swing = flick < 0.5 ? -0.5 * Math.sin(flick * 22) * Math.exp(-flick * 6) : jerk < 0.6 ? 0.35 * Math.exp(-jerk * 7) : own?.charge ? 0.12 * own.charge : 0;
    const back = rotate(base, v3(0, 0, -1));
    this.bows(h, end, much, v3(back.x * swing, 0, back.z * swing), dt);
    const last = this.cane(b, h, hold, dir0, back, eye);
    if (cast && row) return this.out(b, m, cast, row, last, fish, eye, time, night, spots);
    this.dangles(b, m, h, last, own?.bait, eye, time, dt, night, spots);
  }
  /** The rod itself, held at `hold` and pointing along `dir0`. `back`: away from the water, which is up for one that stands on end. Says where the line leaves it. */
  private cane(b: Batches, h: Hold, hold: Vec, dir0: Vec, back: Vec, eye: Vec): Vec {
    const q0 = nosed(dir0, Y);
    b.lay('f_grip', hold, q0);
    const reel = plus(hold, rotate(q0, AXLE));
    b.lay('f_reel', reel, q0);
    b.get('f_spool').add(reel, qMul(q0, qAxis(X, h.turn)));
    // Piece by piece towards the tip.
    let a = plus(hold, dir0, HANDLE);
    const spot: Vec[] = [a];
    const turns: Quat[] = [];
    const l = CANE / PIECES;
    const near = dist(hold, eye);
    for (let i = 0; i < PIECES; i++) {
      const w = ((i + 0.5) / PIECES) ** 1.9;
      const d = norm(v3(dir0.x + h.bend.x * w * 2.6, dir0.y + h.bend.y * w * 2.6, dir0.z + h.bend.z * w * 2.6));
      const q = nosed(d, dir0.y > 0.96 ? back : Y);
      // From afar it is never thinner than a hair on the screen.
      const r = Math.max(lerp(1.22, 0.36, (i + 0.3) / PIECES), (near * 0.0007) / 0.0095);
      b.get('f_cane').add(a, q, r, r, l * 1.015);
      turns.push(q);
      a = plus(a, d, l);
      spot.push(a);
    }
    h.tip = a;
    // The line runs from the reel through the rings.
    let last = plus(hold, rotate(q0, v3(0, -0.071, 0.075)));
    for (const u of RINGS) {
      const x = u * PIECES;
      const i = Math.min(PIECES - 1, Math.floor(x));
      const q = turns[i];
      const c = v3(lerp(spot[i].x, spot[i + 1].x, x - i), lerp(spot[i].y, spot[i + 1].y, x - i), lerp(spot[i].z, spot[i + 1].z, x - i));
      const big = lerp(1.5, 0.75, u);
      if (near < 14) b.get('f_eyelet').add(c, q, big, big, big);
      const ring = plus(c, rotate(q, v3(0, -0.0135 * big, 0)));
      if (near < 14) stick(b, last, ring, Math.max(0.0014, near * 0.0005), 9, 0.25);
      last = ring;
    }
    return last;
  }
  /** Float and hook hang from the tip and swing. */
  private dangles(b: Batches, m: Mirror, h: Hold, tip: Vec, bait: MatId | undefined, eye: Vec, time: number, dt: number, night: number, spots: LampSpot[]): void {
    const long = 0.62;
    if (dist(h.p, tip) > 3) Object.assign(h, { p: v3(tip.x, tip.y - long, tip.z), v: v3() });
    const air = wind(tip.x, tip.y, tip.z, m.shown, m.sky);
    const step = Math.min(dt, 0.04);
    const keep = Math.exp(-step * 1.5);
    h.v = v3((h.v.x + air.x * 0.12 * step) * keep, (h.v.y - 9.8 * step) * keep, (h.v.z + air.z * 0.12 * step) * keep);
    const free = plus(h.p, h.v, step);
    const d = norm(v3(free.x - tip.x, free.y - tip.y, free.z - tip.z));
    const p = plus(tip, d, long);
    if (step > 0) h.v = v3((p.x - h.p.x) / step, (p.y - h.p.y) / step, (p.z - h.p.z) / step);
    h.p = p;
    const up = v3(-d.x, -d.y, -d.z);
    const q = nosed(Math.abs(up.y) > 0.98 ? v3(Math.sin(time * 0.3), 0, Math.cos(time * 0.3)) : v3(0, -1, 0), up);
    const big = 1.15;
    const top = plus(p, up, TOP * big);
    stick(b, tip, top, Math.max(0.0016, dist(p, eye) * 0.0005), 9, 0.25);
    b.lay('c_bob', p, q, big, big, big, 0, 1);
    const low = plus(p, up, EYE * big);
    const hook = plus(low, d, 0.16);
    stick(b, low, hook, Math.max(0.0014, dist(p, eye) * 0.0005), 9, 0.25);
    this.hook(b, hook, q, bait, time, night, spots);
  }
  private hook(b: Batches, at: Vec, q: Quat, bait: MatId | undefined, time: number, night: number, spots: LampSpot[]): void {
    b.get('f_hook').add(at, q);
    if (!bait) return;
    if (bait === 'fish' || bait === 'squid') {
      const p = plus(at, rotate(q, v3(0, -0.12, 0.026)));
      b.get(bait === 'fish' ? 'c_fish_nuc' : 'c_fish_muc').add(p, qMul(q, qAxis(X, -1.4)), 0.13, 0.13, 0.13, 0, swims(0.25, time * 0.8));
      return;
    }
    b.get(`f_bait_${bait}`).add(at, q, 1, 1, 1, 0, 1);
    if (bait === 'spark') spots.push({ x: at.x, y: at.y - 0.08, z: at.z, k: 0.4 * Math.max(night, 0.2), c: [1, 0.78, 0.36], r: 3.5, halo: 0.25 * night });
  }

  /** Where the line of a cast ends: at the float, in the mouth of a fish, or on whatever it has caught. */
  private end(m: Mirror, c: CastState, row: RopeRow, fish: FishView): Vec | undefined {
    const bob = c.bob ? m.items.get(c.bob) : undefined;
    if (bob) return bob.track.p;
    return (row.a?.k === 'item' ? fish.mouths.get(row.a.id) : undefined) ?? (row.a && endPoint(m, row.a));
  }
  /** Far out a float is drawn larger, or nobody could tell whether it is still there. */
  private large(bob: ItemView, eye: Vec): number {
    return clamp(dist(bob.track.p, eye) / 8.5, 1.15, 3.4);
  }
  /** A line that is out, from the tip of a rod or from bare hands. `nearer`: how much closer that is to its end than where the rules let it begin, m. */
  private out(b: Batches, m: Mirror, c: CastState, row: RopeRow, from: Vec, fish: FishView, eye: Vec, time: number, night: number, spots: LampSpot[], nearer = 0): void {
    const bob = c.bob ? m.items.get(c.bob) : undefined;
    const pull = clamp(row.load / 100, 0, 1);
    let end: Vec | undefined;
    if (bob) {
      const big = this.large(bob, eye);
      const p = bob.track.p;
      if (dist(p, eye) > SIGHT) return;
      const v = bob.track.speed(m.shown);
      // It stands in the water, leans over where the line drags it, and rides on small waves.
      const drag = Math.min(1.1, Math.hypot(v.x, v.z) * 0.5);
      const flies = c.k === 'air';
      const to = norm(v3(v.x, 0, v.z));
      const up = flies ? norm(v3(v.x, v.y, v.z)) : norm(v3(to.x * drag + 0.09 * Math.sin(time * 1.9 + c.id), 1, to.z * drag + 0.09 * Math.cos(time * 1.6 + c.id)));
      const q = nosed(Math.abs(up.y) > 0.98 ? v3(0, 0, 1) : v3(0, -1, 0), up);
      const at = v3(p.x, p.y + (flies ? 0 : 0.012 * Math.sin(time * 2.3 + c.id) + 0.02 * (big - 1)), p.z);
      b.lay('c_bob', at, q, big, big, big, 0, 1);
      end = plus(at, up, TOP * big);
      const low = plus(at, up, EYE * big);
      const deep = flies ? 0.16 : Math.min(HANGS, Math.max(0.15, p.y - 0.2 - this.terrain.at(p.x, p.z)));
      const hook = flies ? plus(low, up, -deep) : v3(p.x, p.y - deep, p.z);
      stick(b, low, hook, Math.max(0.0014, dist(p, eye) * 0.0005), 9, 0.25);
      this.hook(b, hook, flies ? q : qYaw(time * 0.4 + c.id), c.bait, time, night, spots);
    } else end = this.end(m, c, row, fish);
    if (!end) return;
    if (row.a?.k === 'item' && !bob) fish.leads.set(row.a.id, from);
    this.string(b, from, end, row.len - nearer, pull, c.k !== 'air' && end.y < 0.4, eye);
  }
  /** The line hangs as deep as there is more of it than the way needs, and lies on the water with the rest, in loose bends. */
  private string(b: Batches, from: Vec, end: Vec, len: number, pull: number, floats: boolean, eye: Vec): void {
    const far = dist(from, end);
    if (far < 0.02) return;
    const slack = Math.max(0, len - far) * (1 - Math.min(1, pull * 3.2));
    const sag = Math.min(far * 0.5, Math.sqrt(0.375 * far * slack) + far * 0.018 * (1 - Math.min(1, pull * 2)));
    const n = Math.max(8, Math.min(44, Math.round(far / 0.45)));
    // Down to a fish that is under water it goes straight in: from this share of the way on.
    const dips = floats && end.y < -0.02 && from.y > 0 ? from.y / (from.y - end.y) : 1;
    const way = Math.max(0.01, Math.hypot(end.x - from.x, end.z - from.z));
    const loose = Math.min(0.12, slack * 0.05) / way;
    const spot = (u: number): Vec => {
      const v = Math.min(1, u / dips);
      const c = 4 * v * (1 - v);
      const bend = loose * c * (Math.sin(v * far * 0.8) + 0.5 * Math.sin(v * far * 1.9 + 1.7));
      const p = v3(lerp(from.x, end.x, u) - (end.z - from.z) * bend, lerp(from.y, end.y, u) - sag * c, lerp(from.z, end.z, u) + (end.x - from.x) * bend);
      const bed = this.terrain.at(p.x, p.z);
      const top = bed < -0.05 ? (floats && u <= dips ? 0.012 : -99) : bed + 0.02;
      return p.y < top ? v3(p.x, top, p.z) : p;
    };
    let a = spot(0);
    for (let i = 1; i <= n; i++) {
      const c = spot(i / n);
      const d = dist(v3((a.x + c.x) / 2, (a.y + c.y) / 2, (a.z + c.z) / 2), eye);
      // Under strain it flashes white.
      stick(b, a, c, clamp(d * 0.0007, 0.0016, 0.03), 9, 0.25 + 0.7 * pull);
      a = c;
    }
  }
}
