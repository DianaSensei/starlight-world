import type { Mirror, RopeRow } from '@starlight/net';
import { add, CELL, clamp, gripAt, isCritter, partDef, qConj, raised, ROPE_BREAK, rotate, sub, v3, type End, type Quat, type Terrain, type Vec } from '@starlight/sim';
import { groupBounds } from '../play/pick';
import { aim } from './aim';
import type { Batches } from './batches';
import { partPose } from './machines';

/** Radius of a rope and length of its model, metres. */
const R = 0.028;
const PIECE = 0.3;
/** Beads of one rope at most, passes over them in a step, and share of the speed they keep in a 60th of a second. */
const MOST = 132;
const PASSES = 7;
const CALM = 0.965;
/** Ropes swing and lie on things within this range, and are drawn within the other one, metres. */
const LIVE = 55;
const SIGHT = 170;
const STRAND = 26;
/** A hanging body is in line with this much of the rope above its hands. */
const ALONG = 1.1;
/** Hands take hold of a rope from this near. */
const GRAB = 2.5;

interface Bead extends Vec {
  /** Where it was a moment ago. */
  ox: number;
  oy: number;
  oz: number;
}
/** A place that holds the rope, this far along. */
interface Pin {
  s: number;
  p: Vec;
}
interface Strand {
  beads: Bead[];
  len: number;
  pins: Pin[];
  dt: number;
}
interface Block {
  p: Vec;
  q: Quat;
  inv: Quat;
  g: number;
  cells: { get(x: number, y: number, z: number): { g: number; kind: Parameters<typeof partDef>[0] } | undefined };
  mid: Vec;
  r: number;
}
/** A rope within reach of the hands: which one, how far along, where that is, and how far off the reticle, radians. */
export interface RopeSpot {
  id: number;
  s: number;
  at: Vec;
  off: number;
}

const gap = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const mix = (a: Vec, b: Vec, t: number): Vec => v3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);

/** Where an end is on the screen; nothing while what it is tied to is not known yet. */
export function endPoint(m: Mirror, e: End): Vec | undefined {
  if (e.k === 'still') return e.at;
  if (e.k === 'item') {
    const i = m.items.get(e.id);
    return i && add(i.track.p, rotate(i.track.q, e.at));
  }
  if (e.k === 'bean') {
    const p = m.players.get(e.id);
    return p && gripAt({ grounded: p.grounded, swim: p.swim, face: p.faceNow }, p.track.p, false);
  }
  let c = m.cons.get(e.c);
  if (!c?.byId.has(e.id)) c = [...m.cons.values()].find((x) => x.byId.has(e.id));
  const part = c?.byId.get(e.id);
  const body = part && c!.bodies.get(part.g);
  return body && add(partPose(c!, part!).p, rotate(body.q, e.at));
}

/** Draws ropes as strings of beads that hang, swing and come to rest on the ground. The rules know only how long they are. */
export class RopeView {
  private readonly strands = new Map<number, Strand>();
  /** Halves of ropes that tore, for a moment. */
  private torn: { s: Strand; until: number }[] = [];
  /** Where the rope of each hanging bean leads, as a unit vector from its hands. */
  readonly lead = new Map<number, Vec>();
  /** How far each bean who pulls a rope in has its hands up, metres. */
  readonly raise = new Map<number, number>();

  constructor(private readonly terrain: Terrain) {}

  draw(b: Batches, m: Mirror, eye: Vec, dt: number, time: number): void {
    this.lead.clear();
    for (const id of this.strands.keys()) if (!m.ropes.has(id)) this.strands.delete(id);
    for (const r of m.ropes.values()) {
      const s = this.strand(m, r, dt);
      if (!s) continue;
      if (s.pins.every((p) => gap(p.p, eye) > SIGHT)) continue;
      if (s.pins.some((p) => gap(p.p, eye) < LIVE + s.len * 0.5)) this.step(s, dt, this.near(m, s));
      else this.lay(s);
      this.knots(b, m, r, s);
      this.line(b, s, eye, time, r.load);
    }
    this.torn = this.torn.filter((t) => t.until > time);
    for (const t of this.torn) {
      this.step(t.s, dt, []);
      this.line(b, t.s, eye, time, 0, Math.min(1, (t.until - time) * 2));
    }
  }

  /** Two halves whip apart where a rope tore. */
  tear(id: number, time: number): void {
    const s = this.strands.get(id);
    if (!s || s.beads.length < 4) return;
    const half = s.beads.length >> 1;
    const h = s.len / (s.beads.length - 1);
    for (const beads of [s.beads.slice(0, half), s.beads.slice(half).reverse()]) {
      const top = beads[0];
      const kick = 0.05 + Math.random() * 0.05;
      beads.forEach((c, i) => {
        c.ox = c.x + (c.x - top.x) * kick * (i / beads.length);
        c.oy = c.y - 0.03 * (i / beads.length);
        c.oz = c.z + (c.z - top.z) * kick * (i / beads.length);
      });
      this.torn.push({ s: { beads, len: h * (beads.length - 1), pins: [{ s: 0, p: v3(top.x, top.y, top.z) }], dt: s.dt }, until: time + 1.6 });
    }
    this.strands.delete(id);
  }

  /** Finds the rope that somebody means to take hold of: near the reticle, or in the air simply near. */
  find(m: Mirror, eye: { pos: Vec; dir: Vec }, me: Vec, air: boolean, skip = 0): RopeSpot | null {
    let best: RopeSpot | null = null;
    let low = air ? 1.5 : 0.62;
    for (const [id, r] of this.strands) {
      if (id === skip || !m.ropes.has(id)) continue;
      const h = r.len / (r.beads.length - 1);
      r.beads.forEach((c, i) => {
        const far = gap(c, me);
        if (far > GRAB) return;
        const d = sub(c, eye.pos);
        const l = Math.hypot(d.x, d.y, d.z) || 1;
        const off = Math.acos(clamp((d.x * eye.dir.x + d.y * eye.dir.y + d.z * eye.dir.z) / l, -1, 1));
        const score = off * (air ? 0.4 : 1) + 0.22 * Math.max(0, far - 0.9);
        if (score >= low) return;
        low = score;
        best = { id, s: i * h, at: v3(c.x, c.y, c.z), off };
      });
    }
    return best;
  }

  private strand(m: Mirror, r: RopeRow, dt: number): Strand | undefined {
    const pins: Pin[] = [];
    const a = r.a && endPoint(m, r.a);
    const b = r.b && endPoint(m, r.b);
    if ((r.a && !a) || (r.b && !b)) return undefined;
    if (a) pins.push({ s: 0, p: a });
    const hung: [number, Vec, number][] = [];
    let hold = 0;
    for (const [who, s] of [...r.hands].sort((x, y) => x[1] - y[1])) {
      const p = m.players.get(who);
      if (!p) continue;
      const was = this.raise.get(who) ?? 0;
      const up = was + clamp((a && !b && p.pulls ? raised(s - hold) : 0) - was, -2.5 * dt, 1.2 * dt);
      this.raise.set(who, up);
      if (!p.grounded) hold = s;
      const at = gripAt({ grounded: p.grounded || p.seated, swim: p.swim, face: p.faceNow }, p.track.p, true, up);
      pins.push({ s: Math.min(s, r.len), p: at });
      if (!p.grounded && !p.swim && !p.seated && !p.held) hung.push([who, at, pins.length - 1]);
    }
    if (b) pins.push({ s: r.len, p: b });
    if (!pins.length) return undefined;
    // Arms and body are in line with the rope above them; under a line between two places the body hangs straight down.
    for (const [who, at, i] of hung) {
      const [back, ahead] = [pins[i - 1], pins[i + 1]];
      const up = back && (!ahead || back.p.y >= ahead.p.y) ? back : ahead;
      const last = this.strands.get(r.id)?.beads;
      let way = v3(0, 1, 0);
      if (up && last && !(a && b)) {
        // As it goes there, over an edge or not.
        const s = pins[i].s + clamp(up.s - pins[i].s, -ALONG, ALONG);
        const c = last[clamp(Math.round((s / r.len) * (last.length - 1)), 0, last.length - 1)];
        const d = sub(c, at);
        const l = Math.hypot(d.x, d.y, d.z);
        const flat = Math.hypot(d.x, d.z);
        // Never flatter than this, or it would lie in the air.
        const rise = Math.max(d.y / l, 0.5);
        const k = Math.sqrt(1 - rise * rise) / Math.max(flat, 1e-6);
        if (d.y > 0 && l > 0.2 && l > Math.abs(s - pins[i].s) * 0.8) way = v3(d.x * k, rise, d.z * k);
      }
      this.lead.set(who, way);
    }
    const n = clamp(Math.round(r.len / PIECE), 3, MOST - 1) + 1;
    let s = this.strands.get(r.id);
    if (!s) {
      s = { beads: [], len: r.len, pins, dt: 1 / 60 };
      for (let i = 0; i < n; i++) s.beads.push({ x: 0, y: 0, z: 0, ox: 0, oy: 0, oz: 0 });
      this.lay(s);
      this.strands.set(r.id, s);
    } else if (s.beads.length !== n) s.beads = resample(s.beads, n);
    s.len = r.len;
    s.pins = pins;
    return s;
  }

  /** Puts a rope down as it hangs at rest, without any swinging. */
  private lay(s: Strand): void {
    const h = s.len / (s.beads.length - 1);
    s.beads.forEach((c, i) => {
      const at = this.rest(s, i * h);
      c.x = c.ox = at.x;
      c.y = c.oy = Math.max(at.y, this.floor(at));
      c.z = c.oz = at.z;
    });
  }
  private rest(s: Strand, d: number): Vec {
    const k = s.pins.findIndex((p) => p.s >= d);
    const [a, b] = [s.pins[k < 0 ? s.pins.length - 1 : k - 1], s.pins[k]];
    if (!b || !a) {
      const from = a ?? b;
      return v3(from.p.x, from.p.y - Math.abs(d - from.s), from.p.z);
    }
    const l = Math.max(1e-3, b.s - a.s);
    const t = (d - a.s) / l;
    const way = gap(a.p, b.p);
    const sag = way < l ? Math.sqrt(0.375 * l * (l - way)) : 0;
    const p = mix(a.p, b.p, t);
    return v3(p.x, p.y - sag * 4 * t * (1 - t), p.z);
  }
  private floor(p: Vec): number {
    const g = this.terrain.ground(p.x, p.y + 0.4, p.z);
    return (g < 0 && p.y > -0.5 ? 0 : g) + R;
  }

  /** Machines and buildings of players near a rope. */
  private near(m: Mirror, s: Strand): Block[] {
    const mid = s.beads[s.beads.length >> 1];
    const out: Block[] = [];
    for (const c of m.cons.values())
      for (const [g, k] of groupBounds(c)) {
        const body = c.bodies.get(g);
        if (!body) continue;
        const at = add(body.p, rotate(body.q, k.c));
        if (gap(at, mid) < k.r + s.len * 0.6) out.push({ p: body.p, q: body.q, inv: qConj(body.q), g, cells: c.cells, mid: at, r: k.r + 0.1 });
      }
    return out;
  }

  private step(s: Strand, dt0: number, blocks: readonly Block[]): void {
    const dt = clamp(dt0, 1 / 144, 1 / 30);
    const { beads, pins } = s;
    const h = s.len / (beads.length - 1);
    const keep = (dt / s.dt) * CALM ** (dt * 60);
    s.dt = dt;
    for (const c of beads) {
      const [x, y, z] = [c.x, c.y, c.z];
      c.x += (x - c.ox) * keep;
      c.y += (y - c.oy) * keep - 9.81 * dt * dt;
      c.z += (z - c.oz) * keep;
      c.ox = x;
      c.oy = y;
      c.oz = z;
    }
    for (let k = 0; k < PASSES; k++) {
      for (let i = 1; i < beads.length; i++) {
        link(beads[i - 1], beads[i], h, true);
        // A rope does not fold flat.
        if (i > 1 && k % 2) link(beads[i - 2], beads[i], h * 1.3, false);
      }
      for (const p of pins) hold(beads, p.s / h, p.p);
    }
    let k = 0;
    beads.forEach((c, i) => {
      const d = i * h;
      while (k < pins.length && pins[k].s < d) k++;
      const [a, b] = [pins[k - 1], pins[k]];
      const l = a && b ? b.s - a.s : 0;
      if (a && b && gap(a.p, b.p) > l * 0.9985) {
        // Pulled straight.
        const p = mix(a.p, b.p, (d - a.s) / Math.max(l, 1e-6));
        c.x = c.ox = p.x;
        c.y = c.oy = p.y;
        c.z = c.oz = p.z;
        return;
      }
      // No piece of it is further from what holds it than there is rope between them.
      if (a) within(c, a.p, d - a.s);
      if (b) within(c, b.p, b.s - d);
      this.rests(c, blocks);
    });
  }
  /** Keeps a bead out of the ground and out of solid blocks, and slows it down where it touches. */
  private rests(c: Bead, blocks: readonly Block[]): void {
    const low = this.floor(c);
    if (c.y < low) {
      c.y = low;
      c.ox += (c.x - c.ox) * 0.55;
      c.oz += (c.z - c.oz) * 0.55;
      c.oy = c.y;
    }
    for (const k of blocks) {
      if (gap(c, k.mid) > k.r) continue;
      const l = rotate(k.inv, sub(c, k.p));
      const [x, y, z] = [Math.round(l.x / CELL), Math.round(l.y / CELL), Math.round(l.z / CELL)];
      const solid = (dx: number, dy: number, dz: number): boolean => {
        const p = k.cells.get(x + dx, y + dy, z + dz);
        return !!p && p.g === k.g && partDef(p.kind).cat === 'frame' && p.kind !== 'wedge';
      };
      if (!solid(0, 0, 0)) continue;
      const o = [l.x - x * CELL, l.y - y * CELL, l.z - z * CELL];
      // Out through the nearest side that is open.
      let way = -1;
      let up = 1;
      let least = 9;
      for (let i = 0; i < 3; i++)
        for (const sign of [1, -1]) {
          const deep = CELL / 2 - o[i] * sign;
          if (deep < least && !solid(i === 0 ? sign : 0, i === 1 ? sign : 0, i === 2 ? sign : 0)) [least, way, up] = [deep, i, sign];
        }
      if (way < 0) continue;
      o[way] = up * (CELL / 2 + R);
      const at = add(k.p, rotate(k.q, v3(x * CELL + o[0], y * CELL + o[1], z * CELL + o[2])));
      c.x = at.x;
      c.y = at.y;
      c.z = at.z;
      c.ox += (c.x - c.ox) * 0.55;
      c.oy += (c.y - c.oy) * 0.55;
      c.oz += (c.z - c.oz) * 0.55;
    }
  }

  private line(b: Batches, s: Strand, eye: Vec, time: number, load: number, size = 1): void {
    const { beads } = s;
    // It hums and reddens before it tears.
    const share = (load * 9.81) / ROPE_BREAK;
    const heat = clamp((share - 0.55) / 0.4, 0, 1);
    const hum = share > 0.45 ? 0.004 + 0.007 * heat : 0;
    const at = (i: number): Vec => {
      const c = beads[i];
      const k = hum * Math.sin((i / (beads.length - 1)) * Math.PI);
      return k ? v3(c.x + Math.sin(time * 71 + i) * k, c.y + Math.sin(time * 83 + i * 1.7) * k, c.z) : c;
    };
    const far = Math.min(...[0, 0.5, 1].map((t) => gap(beads[Math.round(t * (beads.length - 1))], eye)));
    const fine = far < STRAND;
    const by = fine ? 1 : far < 70 ? 2 : 4;
    for (let i = 0; i + 1 < beads.length; i += by) {
      const p = at(i);
      const q = at(Math.min(beads.length - 1, i + by));
      const d = sub(q, p);
      const l = Math.hypot(d.x, d.y, d.z);
      // Nobody wants a rope across the lens.
      if (l < 1e-3 || gap(p, eye) < 0.55) continue;
      const turn = aim(v3(d.x / l, d.y / l, d.z / l));
      if (fine) b.get('l_rope').add(p, turn, size, (l / PIECE) * 1.03, size, 0, 0, heat);
      else b.get('fx_rod').add(p, turn, R * size, l, R * size, 0, 0, heat);
    }
  }

  private knots(b: Batches, m: Mirror, r: RopeRow, s: Strand): void {
    const { beads } = s;
    const knot = (e: End | undefined, at: Bead, next: Bead): void => {
      const d = sub(next, at);
      const l = Math.hypot(d.x, d.y, d.z) || 1;
      const turn = aim(v3(d.x / l, d.y / l, d.z / l));
      if (e?.k === 'still' && Math.abs(this.terrain.ground(at.x, at.y + 0.4, at.z) - at.y) < 0.3) return b.get('l_peg').add(at, aim(v3(d.x / l / -3, 0.9, d.z / l / -3)), 1);
      if (e?.k === 'bean') {
        const p = m.players.get(e.id)!;
        if (!p.seated) b.get('l_coil').add(v3(p.track.p.x, p.track.p.y - 0.12, p.track.p.z), { x: 0, y: Math.sin(p.faceNow / 2), z: 0, w: Math.cos(p.faceNow / 2) }, 1.72, 0.8, 1.72);
        return;
      }
      const small = e?.k === 'item' && isCritter(m.items.get(e.id)?.kind ?? '');
      b.get('l_knot').add(at, turn, e ? (small ? 0.8 : 1) : 0.62);
    };
    knot(r.a, beads[0], beads[1]);
    const last = beads.length - 1;
    if (r.b || !r.hands.some(([, d]) => d > r.len - 0.2)) knot(r.b, beads[last], beads[last - 1]);
    const payer = r.pays === undefined ? undefined : m.players.get(r.pays);
    if (!payer) return;
    const f = payer.faceNow;
    const k = 1.05 - 0.4 * (r.len / 40);
    b.get('l_coil').add(v3(payer.track.p.x + Math.sin(f) * 0.36, payer.track.p.y - 0.02, payer.track.p.z + Math.cos(f) * 0.36), { x: 0, y: Math.sin(f / 2), z: 0, w: Math.cos(f / 2) }, k);
  }
}

function link(a: Bead, b: Bead, h: number, both: boolean): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
  if (!both && d >= h) return;
  const k = ((d - h) / d) * (both ? 0.5 : 0.12);
  a.x += dx * k;
  a.y += dy * k;
  a.z += dz * k;
  b.x -= dx * k;
  b.y -= dy * k;
  b.z -= dz * k;
}
/** Pulls the rope to where it is held, this many beads along. */
function hold(beads: readonly Bead[], f: number, to: Vec): void {
  const i = Math.min(beads.length - 2, Math.max(0, Math.floor(f)));
  const t = clamp(f - i, 0, 1);
  const [a, b] = [beads[i], beads[i + 1]];
  const all = (1 - t) * (1 - t) + t * t;
  const [ka, kb] = [(1 - t) / all, t / all];
  const [ex, ey, ez] = [to.x - a.x - (b.x - a.x) * t, to.y - a.y - (b.y - a.y) * t, to.z - a.z - (b.z - a.z) * t];
  a.x += ex * ka;
  a.y += ey * ka;
  a.z += ez * ka;
  b.x += ex * kb;
  b.y += ey * kb;
  b.z += ez * kb;
}
function within(c: Bead, o: Vec, most: number): void {
  const d = gap(c, o);
  if (d <= most || d < 1e-6) return;
  const k = most / d;
  c.x = o.x + (c.x - o.x) * k;
  c.y = o.y + (c.y - o.y) * k;
  c.z = o.z + (c.z - o.z) * k;
}
/** The same rope with more or fewer beads. */
function resample(old: readonly Bead[], n: number): Bead[] {
  return Array.from({ length: n }, (_, j) => {
    const f = (j / (n - 1)) * (old.length - 1);
    const i = Math.min(old.length - 2, Math.floor(f));
    const [a, b, t] = [old[i], old[i + 1], f - i];
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, ox: a.ox + (b.ox - a.ox) * t, oy: a.oy + (b.oy - a.oy) * t, oz: a.oz + (b.oz - a.oz) * t };
  });
}
