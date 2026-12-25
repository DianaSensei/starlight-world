import type { ItemView, Mirror, PlayerView } from '@starlight/net';
import { clamp, dist, isFish, lengthOf, lerp, norm, PUFF, qAxis, qMul, qNorm, qYaw, rotate, shoalsAt, sizeOf, smoothstep, v3, type FishKind, type Quat, type Shoal, type Terrain, type Vec, type WorldEvent } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import type { Ripples } from '../gfx/ripple';
import { flaps, swims } from '../gfx/swim';
import type { Batches } from './batches';
import { basis } from './blocks';
import type { Fx } from './fx';
import { lampColor } from './town';

const X = v3(1, 0, 0);
const Y = v3(0, 1, 0);
const Z = v3(0, 0, 1);
/** Where the mouth of a fish is, and the lantern that one of them carries before it, by the length of the fish. */
const MOUTH = 0.46;
const LAMP = v3(0, 0.262, 0.52);
/** How a kind lies on the ground: rolled over so far, radians, and its middle so high, by its length. Most lie on their side. */
const LIES: Partial<Record<FishKind, readonly [roll: number, high: number]>> = { fish_duoi: [0, 0.045], fish_dep: [0, 0.095], fish_muc: [0, 0.085] };
const SIDE = [1.45, 0.075] as const;
/** Half as thick as that, by its length, from the chest of whoever holds it. */
const THICK: Partial<Record<FishKind, number>> = { fish_duoi: 0.3, fish_muc: 0.12, fish_den: 0.18, fish_mu: 0.14, fish_tuyet: 0.14 };
const SLIM = 0.1;
/** The chest of a bean is this far ahead of its middle, m, and its face begins so far above a fish in the arms, more for a long one. */
const CHEST = 0.31;
const CHIN: readonly [number, number] = [0.08, 0.12];
/** Hands reach no higher than that above the middle of the body, m. */
const HIGH = 0.72;
/** From here on flies come to it, by how fresh it is. */
const SMELLS = 0.42;
/** Shoals are drawn within this range, m, and stir the water within the other one. */
const SEEN = 75;
const STIRS = 20;
/** How a shoal swims, m/s, and which of them show themselves above the water: every so many seconds, for so long, how high, m, how far ahead, m, and how many at once. */
const PACE: Partial<Record<FishKind, number>> = { fish_nuc: 1.3, fish_thu: 2.4, fish_ngu: 2.6, fish_muc: 0.6, fish_chuon: 2.2, fish_tuyet: 0.7 };
const LEAPS: Partial<Record<FishKind, { every: number; for: number; high: number; far: number; n: number }>> = {
  fish_nuc: { every: 1.7, for: 0.55, high: 0.38, far: 0.9, n: 2 },
  fish_thu: { every: 5.3, for: 0.8, high: 0.8, far: 2.6, n: 1 },
  fish_ngu: { every: 6.1, for: 1, high: 1.25, far: 4, n: 1 },
  fish_chuon: { every: 4.1, for: 2.6, high: 0.75, far: 17, n: 4 },
};

interface Body {
  q: Quat;
  /** Where in the beat it is, turns; how hard it beats just now, and what is left of its last jump on the ground, 0..1. */
  beat: number;
  hard: number;
  kick: number;
  /** How far from where the rules have it it is drawn, because somebody has it in the arms, m. */
  off: Vec;
  seen: number;
}
/** Part of the way from one turn to another, 0..1. */
function towards(a: Quat, b: Quat, k: number): Quat {
  const s = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -k : k;
  return qNorm({ x: a.x * (1 - k) + b.x * s, y: a.y * (1 - k) + b.y * s, z: a.z * (1 - k) + b.z * s, w: a.w * (1 - k) + b.w * s });
}
const cross = (a: Vec, b: Vec): Vec => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
/** Its nose that way, its back as near to `up` as that allows. */
export function nosed(front: Vec, up: Vec): Quat {
  const z = norm(front);
  let x = cross(up, z);
  if (Math.hypot(x.x, x.y, x.z) < 1e-3) x = cross(X, z);
  x = norm(x);
  return basis(x, cross(z, x), z);
}
const frac = (x: number): number => x - Math.floor(x);
/** A number that looks drawn by lot, always the same for the same two, 0..1. */
const dice = (a: number, b: number): number => frac(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453);

/** Everything with fins, wherever it is: in the water, on a hook, in the arms, on the ground; and the shoals out at sea. */
export class FishView {
  /** Where the line leads from the mouth of each fish that hangs on one. Whoever draws the rods fills this in. */
  readonly leads = new Map<number, Vec>();
  /** Those that hang on a gaff: around their middle, where a line would hold the mouth. */
  readonly gaffed = new Set<number>();
  /** Where the mouth of each fish was drawn. */
  readonly mouths = new Map<number, Vec>();
  /** Where the hands of each bean go that has a fish in its arms: under its belly, so far from the middle; and when that was, s. */
  readonly arms = new Map<number, { at: Vec; wide: number; time: number }>();
  private readonly bodies = new Map<number, Body>();
  /** The last leap of each shoal that has splashed. */
  private readonly fell = new Map<number, number>();

  constructor(private readonly terrain: Terrain) {}

  /** A place on a fish as it was last drawn, by its length from the middle: 0.46 is the mouth. */
  on(i: ItemView, u: number): Vec {
    const [mouth, s] = [this.mouths.get(i.id), this.bodies.get(i.id)];
    const o = s && rotate(s.q, v3(0, 0, (u - MOUTH) * lengthOf(i)));
    return mouth && o ? v3(mouth.x + o.x, mouth.y + o.y, mouth.z + o.z) : i.track.p;
  }
  /** What happened to a fish a moment ago. */
  event(e: WorldEvent, m: Mirror, fx: Fx): void {
    switch (e.t) {
      case 'flop': {
        const near = [...m.items.values()].filter((i) => isFish(i.kind)).sort((a, b) => dist(a.track.p, e.at) - dist(b.track.p, e.at))[0];
        const b = near && this.bodies.get(near.id);
        if (b) b.kick = 1;
        // It shakes the water off.
        for (let i = 0, n = 6 + Math.round(9 * e.k); i < n; i++) {
          const [a, out] = [Math.random() * 6.283, 0.5 + 1.2 * Math.random()];
          fx.drop(v3(e.at.x + Math.cos(a) * 0.08, e.at.y + 0.03, e.at.z + Math.sin(a) * 0.08), v3(Math.cos(a) * out, 0.6 + 1.7 * Math.random(), Math.sin(a) * out), 0.006 + 0.009 * Math.random(), undefined, 0.55);
        }
        break;
      }
      case 'puffs':
        for (let i = 0; i < 16; i++) fx.drop({ ...e.at }, v3((Math.random() - 0.5) * 2.6, 0.6 + Math.random() * 1.6, (Math.random() - 0.5) * 2.6), 0.01 + Math.random() * 0.014, undefined, 0.6);
        break;
      case 'ink':
        fx.puff(e.at, 34, 2.4, 10, 0.17, 1.5);
        break;
      case 'zap':
        fx.sparks(e.at, 34, 4.6, 7, 0.45, 1, 0.05);
        fx.sparks(e.at, 16, 2.4, 3, 0.35, 0, 0.06);
        fx.flashes.push({ p: { ...e.at }, k: 3 });
        break;
      case 'gut':
        fx.puff(v3(e.at.x, e.at.y + 0.35, e.at.z), 8, 1.1, 9, 0.06, 0.5);
        break;
    }
  }

  draw(b: Batches, fx: Fx, m: Mirror, i: ItemView, holder: PlayerView | undefined, eye: Vec, time: number, dt: number, night: number, spots: LampSpot[], target: boolean, own: boolean): void {
    const kind = i.kind as FishKind;
    const fin = i.fin;
    const puffed = !!fin?.puffed;
    const long = lengthOf({ kind, r: puffed ? sizeOf(i) / PUFF : i.r });
    let s = this.bodies.get(i.id);
    if (!s) this.bodies.set(i.id, (s = { q: { ...i.track.q }, beat: dice(i.id, 1), hard: 0, kick: 0, off: v3(), seen: time }));
    s.seen = time;
    s.kick = Math.max(0, s.kick - dt * 1.5);
    const alive = !!fin?.alive && kind !== 'fish_dep';
    const lead = this.leads.get(i.id);
    const v = i.track.speed(m.shown);
    const go = Math.hypot(v.x, v.y, v.z);
    const r = sizeOf(i);
    let p = v3(i.track.p.x, i.track.p.y, i.track.p.z);
    const wet = !holder && p.y < r * 0.6 && this.terrain.at(p.x, p.z) < -0.05;
    const ahead = rotate(i.track.q, Z);
    const way = Math.atan2(ahead.x, ahead.z);
    let to: Quat;
    let lit: number;
    let quick = 16;
    if (wet) {
      const jets = kind === 'fish_muc' && !!fin?.runs;
      // A squid flees backwards, its arms towards whatever it flees from.
      to = jets ? qMul(i.track.q, qAxis(Y, Math.PI)) : i.track.q;
      const slow = !alive || !!fin?.spent;
      const pace = go / long;
      s.beat += dt * (slow ? 0.35 : kind === 'fish_muc' ? (jets ? 2.6 : 1.1) : clamp(0.8 + pace * 1.05, 0.8, 7) + (fin?.runs ? 1.6 : 0));
      const hard = !alive ? 0 : slow ? 0.08 : clamp(0.24 + pace * 0.1 + (fin?.runs ? 0.34 : 0), 0, 1);
      s.hard += (hard - s.hard) * Math.min(1, dt * 8);
      lit = swims(s.hard, s.beat);
      quick = 26;
    } else if (holder) {
      // Across both arms, its flank turned up a little towards whoever carries it. Now and then it tries to get away.
      const f = holder.faceNow;
      to = qMul(qYaw(f - Math.PI / 2), qAxis(Z, 0.42));
      const fit = alive ? smoothstep(0.55, 0.95, Math.sin(time * 1.9 + i.id * 2.3) * 0.6 + Math.sin(time * 3.1 + i.id) * 0.5) : 0;
      s.beat += dt * (1.2 + 5 * fit);
      s.hard += ((alive ? 0.12 + 0.6 * fit : 0) - s.hard) * Math.min(1, dt * 12);
      lit = flaps(s.hard, s.beat);
      p.y += 0.02 * fit * Math.sin(time * 31);
    } else if (lead && lead.y > p.y + 0.25) {
      // It hangs by its mouth and twists on the line.
      const o = this.gaffed.has(i.id) ? Y : ahead;
      const mouth = v3(p.x + o.x * MOUTH * long, p.y + o.y * MOUTH * long, p.z + o.z * MOUTH * long);
      const d = norm(v3(lead.x - mouth.x, lead.y - mouth.y, lead.z - mouth.z));
      const twist = o === Y ? way + 0.3 * Math.sin(time * 1.7) : time * 0.5 + i.id + 0.7 * Math.sin(time * 1.3 + i.id);
      to = nosed(d, v3(Math.cos(twist), 0, Math.sin(twist)));
      const wild = alive && !fin?.spent ? 0.45 + 0.5 * Math.sin(time * 2.7 + i.id) ** 2 : alive ? 0.14 : 0;
      s.beat += dt * (1.5 + 4.5 * wild);
      s.hard += (wild - s.hard) * Math.min(1, dt * 10);
      lit = swims(s.hard, s.beat);
      const nose = rotate(s.q, Z);
      p = v3(mouth.x - nose.x * MOUTH * long, mouth.y - nose.y * MOUTH * long, mouth.z - nose.z * MOUTH * long);
    } else {
      // On its side, on the ground or on whatever it lies. Each jump throws it round.
      const [roll, high] = puffed ? [0.5, 0.38] : (LIES[kind] ?? SIDE);
      const up = smoothstep(0.4, 1.6, Math.abs(v.y));
      to = qMul(qMul(qYaw(way), qAxis(X, -0.5 * up * Math.sign(v.y))), qAxis(Z, roll + 0.9 * s.kick * Math.sin(s.kick * 9 + i.id)));
      p.y -= r - high * long;
      s.beat += dt * (0.9 + 5.2 * s.kick);
      const gasps = alive ? (fin?.spent ? 0.05 : 0.13) : 0;
      s.hard += (Math.max(gasps, alive ? s.kick : 0) - s.hard) * Math.min(1, dt * 18);
      lit = flaps(s.hard, s.beat);
    }
    const off = holder && !own ? cradled(p, holder.track.p, long, puffed ? r : (THICK[kind] ?? SLIM) * long) : v3();
    const soon = 1 - Math.exp(-dt * 14);
    s.off = v3(lerp(s.off.x, off.x, soon), lerp(s.off.y, off.y, soon), lerp(s.off.z, off.z, soon));
    p = v3(p.x + s.off.x, p.y + s.off.y, p.z + s.off.z);
    if (holder && !own && Math.hypot(p.x - holder.track.p.x, p.z - holder.track.p.z) < 0.9) this.arms.set(holder.id, { at: v3(p.x, p.y - (puffed ? r : 0.12 * long), p.z), wide: clamp(0.2 * long, 0.1, 0.24), time });
    s.q = towards(s.q, to, 1 - Math.exp(-dt * quick));
    const q = s.q;
    const nose = rotate(q, v3(0, 0, MOUTH * long));
    this.mouths.set(i.id, v3(p.x + nose.x, p.y + nose.y, p.z + nose.z));
    const glint = target ? -0.5 - 0.15 * Math.sin(time * 5) : 0;
    const one = puffed ? 'f_noc_puff' : `c_${kind}`;
    b.lay(one, p, q, long, long, long, 0, lit, 0, glint);
    if (kind === 'fish_chuon') b.lay(!wet && !holder && (!!lead || s.kick > 0.2) ? 'c_fish_chuon.wings' : 'f_chuon_shut', p, q, long, long, long, 0, lit, 0, glint);
    if (kind === 'fish_den') this.lantern(b, p, q, long, alive, time, night, spots);
    if (!alive && fin && kind !== 'fish_dep' && fin.fresh < SMELLS && !holder && Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z) < 14) this.flies(b, p, long, 1 - fin.fresh / SMELLS, i.id, time);
  }
  private lantern(b: Batches, p: Vec, q: Quat, long: number, alive: boolean, time: number, night: number, spots: LampSpot[]): void {
    const o = rotate(q, v3(LAMP.x * long, LAMP.y * long, LAMP.z * long));
    const at = v3(p.x + o.x, p.y + o.y, p.z + o.z);
    const k = alive ? 1 + 0.12 * Math.sin(time * 2.3) : 0;
    // It hangs down whichever way the fish lies, and swings a little.
    const f = rotate(q, Z);
    b.lay('c_fish_den.lamp', at, qMul(qYaw(Math.atan2(f.x, f.z)), qAxis(X, 0.16 * Math.sin(time * 2.1))), long, long, long, 3, alive ? 0.9 + 1.2 * k * Math.max(night, at.y < -1 ? 0.8 : 0) : 0.05);
    if (k) spots.push({ x: at.x, y: at.y - 0.05 * long, z: at.z, k: 0.85 * k * Math.max(night, 0.15), c: lampColor(3), r: 6, halo: 0.55 * k * night });
  }
  private flies(b: Batches, p: Vec, long: number, much: number, id: number, time: number): void {
    for (let i = 0, n = 1 + Math.round(3 * much); i < n; i++) {
      const t = time * (2.1 + 0.5 * dice(id, i)) + i * 2.4;
      const o = v3(p.x + (0.12 + 0.3 * long) * Math.sin(t) * Math.cos(t * 0.37 + i), p.y + 0.16 + 0.1 * Math.sin(t * 1.7 + i), p.z + (0.12 + 0.3 * long) * Math.cos(t * 0.83));
      b.get('fx_spark').add(o, qYaw(t), 0.012, 0.009, 0.016, 10, 0.1);
    }
  }

  /** The shoals of this hour. They cost nothing on the way here: everybody works out alike where each fish of them is. */
  shoals(b: Batches, fx: Fx, m: Mirror, eye: Vec, wake: Ripples | null): void {
    const t = m.shown;
    for (const s of shoalsAt(this.terrain, t, m.town?.wish)) {
      const far = Math.hypot(s.x - eye.x, s.z - eye.z);
      if (far > SEEN + s.r || s.k <= 0) continue;
      const n = Math.max(1, Math.round(s.n * s.k));
      const long = lengthOf({ kind: s.kind });
      const pace = PACE[s.kind] ?? 1;
      const leap = LEAPS[s.kind];
      for (let j = 0; j < n; j++) {
        const [a, c] = [dice(s.id, j), dice(j, s.id + 0.5)];
        const size = long * (0.72 + 0.5 * c);
        const u = leap && this.leaps(b, fx, s, leap, j, n, size, t, far);
        if (u) continue;
        const { p, way, tilt } = place(s, j, t, pace, a, c);
        const beat = t * clamp(0.8 + (pace / size) * 1.05, 0.8, 7) + a;
        b.mine(j);
        const q = qMul(qYaw(s.kind === 'fish_muc' && a > 0.5 ? way + Math.PI : way), qAxis(X, -tilt));
        const lit = swims(0.3, beat);
        b.lay(`c_${s.kind}`, p, q, size, size, size, 0, lit);
        if (s.kind === 'fish_chuon') b.lay('f_chuon_shut', p, q, size, size, size, 0, lit);
        // The nearest to the surface are seen by what they do to it.
        if (far < STIRS + s.r && j < 9 && s.kind !== 'fish_tuyet') wake?.box(v3(p.x, -0.09, p.z), q, 0.07, 0.07, 0.16 + size * 0.1);
      }
      b.mine();
    }
  }
  /** One of a shoal on its way through the air, if this is its turn. */
  private leaps(b: Batches, fx: Fx, s: Shoal, l: { every: number; for: number; high: number; far: number; n: number }, j: number, n: number, size: number, t: number, far: number): boolean {
    const slot = Math.floor(t / l.every + dice(s.id, 9));
    const first = Math.floor(dice(slot, s.id) * n);
    const no = (j - first + n) % n;
    if (no >= l.n) return false;
    const start = (slot - dice(s.id, 9)) * l.every + no * 0.22;
    const u = (t - start) / l.for;
    if (u < 0 || u > 1) return false;
    const [a, c] = [dice(s.id, j), dice(j, s.id + 0.5)];
    const from = place(s, j, start, PACE[s.kind] ?? 1, a, c);
    const glides = s.kind === 'fish_chuon';
    const way = from.way + (glides ? (dice(slot, 3) - 0.5) * 1.2 : 0);
    const d = l.far * (0.8 + 0.4 * a);
    // A flying fish leaves the water steeply and then sinks all the way back to it.
    const high = l.high * (0.7 + 0.6 * c);
    const h = glides ? high * Math.min(1, u * 7) * (1 - u ** 2.2) : high * 4 * u * (1 - u);
    const rise = glides ? (u < 0.14 ? 0.35 : -0.08) : Math.atan2(high * 4 * (1 - 2 * u), d);
    const p = v3(from.p.x + Math.sin(way) * d * u, h, from.p.z + Math.cos(way) * d * u);
    if (this.terrain.at(p.x, p.z) > -1) return false;
    const q = qMul(qMul(qYaw(way), qAxis(X, -rise)), qAxis(Z, glides ? 0.2 * Math.sin(t * 2.3 + j) : (c - 0.5) * 1.2));
    const lit = swims(glides ? 0.1 : 0.75, t * (glides ? 2 : 5) + a);
    b.lay(`c_${s.kind}`, p, q, size, size, size, 0, lit);
    if (glides) b.lay('c_fish_chuon.wings', p, q, size, size, size, 0, 0);
    // Once on the way out of the water and once on the way back.
    const key = s.id * 64 + j;
    const mark = slot * 2 + (u > 0.93 ? 1 : 0);
    if (far < 60 && (u < 0.1 || u > 0.93) && this.fell.get(key) !== mark) {
      this.fell.set(key, mark);
      fx.splash(p, clamp(size * 0.75, 0.15, 1));
    }
    return true;
  }
  /** Forgets those that are gone. */
  end(time: number): void {
    if (this.fell.size > 400) this.fell.clear();
    for (const [id, a] of this.arms) if (a.time !== time) this.arms.delete(id);
    for (const [id, s] of this.bodies)
      if (s.seen !== time) {
        this.bodies.delete(id);
        this.mouths.delete(id);
      }
  }
}
/** The rules hold everything at the length of an arm. A fish lies in the crook of both, against the chest and below the face: so far from where they have it. */
function cradled(p: Vec, h: Vec, long: number, thick: number): Vec {
  const d = Math.max(0.01, Math.hypot(p.x - h.x, p.z - h.z));
  // Not while it is only on its way to the hands, or is being set down.
  const near = 1 - smoothstep(0.95, 1.3, d);
  const k = near * Math.max(0, 1 - (CHEST + thick) / d);
  // Whoever looks up holds it over the head for everybody to see.
  const up = p.y - h.y;
  const y = lerp(Math.min(up - 0.1, -CHIN[0] - CHIN[1] * long), Math.min(up, HIGH), smoothstep(0.35, 0.7, up));
  return v3((h.x - p.x) * k, (y - up) * near, (h.z - p.z) * k);
}
/** Where one of a shoal is: they go round together, each on a ring of its own, some a little higher than others. */
function place(s: Shoal, j: number, t: number, pace: number, a: number, c: number): { p: Vec; way: number; tilt: number } {
  const ring = s.r * (0.3 + 0.68 * Math.sqrt((j + 0.5) / s.n));
  const turn = (s.id % 2 ? 1 : -1) * (pace / Math.max(0.8, ring));
  const at = turn * t + j * 2.39996 + 0.16 * Math.sin(t * 0.6 + j);
  const wide = 0.72 + 0.1 * Math.sin(t * 0.21 + s.id);
  const y = s.y - 0.5 * c + 0.14 * Math.sin(t * 0.8 + a * 6.28);
  const p = v3(s.x + Math.cos(at) * ring, y, s.z + Math.sin(at) * ring * wide);
  return { p, way: Math.atan2(-Math.sin(at) * turn, Math.cos(at) * wide * turn), tilt: 0.11 * Math.cos(t * 0.8 + a * 6.28) };
}
