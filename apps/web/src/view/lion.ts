import type { Mirror } from '@starlight/net';
import { BITES, clamp, FAIR, LIONS, lionStand, qAxis, qMul, qYaw, rotate, SHOULDERS, smoothstep, STAND, v3, type Quat, type Vec } from '@starlight/sim';
import type { Batches } from './batches';
import { drawBean } from './beans';

/** A lion of the festival as the page draws it: one bean wears its head, another one the end of its cloth. */
export interface LionPose {
  id: number;
  /** The middles of both beans, where they look, and which players they are, if any. */
  head: { at: Vec; face: number; id?: number };
  tail: { at: Vec; face: number; id?: number };
  /** How far it is through a bite, 0..1. */
  bite: number;
  /** Colour of the cloth. */
  paint: number;
  /** How merry it is, 0..1: it nods and shakes its head and brush the more. */
  mood: number;
  /** How far the knees of both are bent, 0..1. */
  low: readonly [number, number];
  /** Seconds since it leapt. */
  leapt: number;
  /** The head stands on the shoulders of whoever has the tail. */
  up: boolean;
}
/** What a lion does by itself, kept from frame to frame. */
interface Life {
  last: Vec;
  /** How fast it goes, and how far its steps have come. */
  speed: number;
  phase: number;
  /** The pompoms on their springs: how far they lean to a side and ahead, and how fast that changes. */
  pom: [x: number, z: number, vx: number, vz: number];
  v: Vec;
  nod: number;
  turn: number;
  /** How far the knees have bent, head and tail. */
  low: [number, number];
  /** How wide awake it is, 0..1: with nobody under it, it sleeps on its table. */
  awake: number;
  /** How far the head has climbed onto the shoulders, 0..1, and how far the tail lies below it for that, 0..1. */
  up: number;
  steep: number;
  /** Where the child under the tail is, if there is one, and whether it has thrown the head up and waits below. */
  kid?: Vec;
  threw?: boolean;
}
const faceOf = (q: Quat): number => ((f) => Math.atan2(f.x, f.z))(rotate(q, v3(0, 0, 1)));
/** Colours of the two. */
const PAINTS_OF = [1, 3] as const;
/** From farther away than this a lion is not drawn, and this near somebody wakes one that sleeps, m. */
const SEEN = 120;
const WAKES = 4.5;
/** The jaw hangs a little low, so that the bean sees out; turned that far up it is shut, rad. A bite lasts so long, s. */
const SHUT = -0.82;
const SNAP = BITES + 0.12;
/** Wide open, shut with a clap, and back to how it hangs. */
function chew(u: number, rest: number): number {
  if (u <= 0) return rest;
  const k = (a: number, b: number): number => smoothstep(a, b, u);
  return rest + (0.42 - rest) * k(0, 0.24) + (SHUT - 0.42) * k(0.24, 0.42) + (rest - SHUT) * k(0.66, 1);
}
/** So far down bent knees bring the lion, m. */
const DIPS = 0.13;
/** Colours of the two children who help out. */
const KIDS = [4, 6] as const;
/** So far behind the head the child walks, m. */
const BEHIND = 1.15;
/** All lions that are out, as they are seen now. `mine`: the way the player looks right now, which the world hears a moment later. */
export function lionsOf(m: Mirror, mine?: number): LionPose[] {
  return (m.lions?.out ?? []).flatMap((l) => {
    const h = m.players.get(l.head);
    const t = m.players.get(l.tail);
    if (!h) return [];
    const head = { at: h.track.p, face: h.id === m.you && mine !== undefined ? mine : faceOf(h.track.q), id: h.id };
    const u = m.shown - l.bit;
    const back = v3(h.track.p.x - Math.sin(head.face) * BEHIND, h.track.p.y, h.track.p.z - Math.cos(head.face) * BEHIND);
    return [{ id: l.i, head, tail: t ? { at: t.track.p, face: faceOf(t.track.q), id: t.id } : { at: back, face: head.face }, bite: u < 0 || u > SNAP ? 0 : u / SNAP, paint: PAINTS_OF[l.i], mood: l.mood, low: [l.low[0] ? 1 : 0, l.low[1] || (!t && l.low[0]) ? 1 : 0], leapt: m.shown - l.leapt, up: l.up > 0 }];
  });
}
const X = v3(1, 0, 0);
const Y = v3(0, 1, 0);
const Z = v3(0, 0, 1);
/** Pieces of cloth between the two, and how much they lie over each other. */
const BANDS = 8;
const OVER = 1.32;
/** Where the jaw hangs, where the eyes, ears and pompoms are, in the frame of the head. */
const JAW = v3(0, -0.08, 0.04);
const EYE = v3(0.227, 0.598, 0.398);
const EAR = v3(0.36, 0.56, -0.04);
const POM = v3(0.17, 0.7, 0.16);
const BRUSH = v3(0, 0.3, -0.33);

export class LionView {
  private readonly lives = new Map<number, Life>();
  /** Players under a lion: they wear no hat there. */
  readonly under = new Set<number>();

  /** `eye`: from where one looks; `beans`: whoever comes near a lion that sleeps wakes it. */
  draw(b: Batches, lions: readonly LionPose[], beans: Iterable<{ track: { p: Vec } }>, eye: Vec, time: number, dt: number): void {
    this.under.clear();
    for (const l of lions) this.under.add(l.head.id ?? 0).add(l.tail.id ?? 0);
    // Its models come with a file of their own, a moment after the first picture.
    if (Math.hypot(eye.x - FAIR.x, eye.z - FAIR.z) > SEEN + 40 || !b.has('d_lion_head')) return;
    for (const l of lions) if (Math.hypot(eye.x - l.head.at.x, eye.z - l.head.at.z) < SEEN) this.one(b, l, time, dt);
    const near = [...beans].map((p) => p.track.p);
    for (let i = 0; i < LIONS; i++) this.rest(b, i, !lions.some((l) => l.id === i), near, time, dt);
  }
  private life(id: number, at: Vec): Life {
    let s = this.lives.get(id);
    if (!s) this.lives.set(id, (s = { last: { ...at }, speed: 0, phase: 0, pom: [0, 0, 0, 0], v: v3(), nod: 0, turn: 0, low: [0, 0], awake: 0, up: 0, steep: 0 }));
    return s;
  }
  /** The table of a lion, and the lion on it with its cloth folded up behind, as long as nobody is under it. */
  private rest(b: Batches, i: number, home: boolean, near: readonly Vec[], time: number, dt: number): void {
    const p = lionStand(i);
    const yaw = qYaw(FAIR.yaw);
    b.lay('d_lion_stand', p, yaw);
    if (!home) return;
    const [fx, fz] = [Math.sin(FAIR.yaw), Math.cos(FAIR.yaw)];
    b.lay('d_lion_fold', v3(p.x - fx * 0.78, p.y, p.z - fz * 0.78), yaw, 1, 1, 1, PAINTS_OF[i], 0.9);
    const s = this.life(i, p);
    // It opens its eyes for whoever comes, and looks at them.
    const who = near.map((q) => ({ x: q.x - p.x, z: q.z - p.z })).sort((u, v) => Math.hypot(u.x, u.z) - Math.hypot(v.x, v.z))[0];
    const d = who ? Math.hypot(who.x, who.z) : 99;
    s.awake += (Number(d < WAKES) - s.awake) * Math.min(1, dt * (d < WAKES ? 5 : 1.2));
    const t = time + i * 3.7;
    let turn = 0;
    if (who && d < WAKES) {
      const a = Math.atan2(who.x, who.z) - FAIR.yaw;
      turn = clamp(Math.atan2(Math.sin(a), Math.cos(a)), -0.5, 0.5);
    }
    s.turn += (turn - s.turn) * Math.min(1, dt * 4);
    const breath = 0.03 * Math.sin(t * 1.5) * (1 - s.awake);
    const q = qMul(qYaw(FAIR.yaw + s.turn), qMul(qAxis(X, 0.05 * (1 - s.awake) + breath * 0.5 - 0.03), qAxis(Z, 0.05 * Math.sin(t * 2.3) * s.awake)));
    s.speed = 0;
    s.last = v3(p.x, p.y, p.z);
    this.head(b, v3(p.x, p.y + STAND.h + 0.19 + breath * 0.4, p.z), q, { paint: PAINTS_OF[i], jaw: SHUT + s.awake * (0.46 + 0.07 * Math.sin(t * 3)), mood: 0.25 * s.awake, go: 0, shut: 1 - s.awake }, s, v3(), t, Math.max(dt, 1e-3));
  }

  private one(b: Batches, l: LionPose, time: number, dt: number): void {
    const { head, paint, mood } = l;
    const s = this.life(l.id, head.at);
    s.awake = 1;
    s.threw = (s.threw || (s.up > 0.5 && !l.up && l.leapt < 0.3)) && l.leapt < 1.6 && head.at.y - (s.kid?.y ?? l.tail.at.y) > 0.3;
    s.up += (Number(l.up) - s.up) * Math.min(1, dt * 9);
    if (l.tail.id === undefined) this.child(b, l, s, time, dt);
    else s.kid = undefined;
    const step = Math.max(dt, 1e-3);
    const v = v3((head.at.x - s.last.x) / step, (head.at.y - s.last.y) / step, (head.at.z - s.last.z) / step);
    s.last = { ...head.at };
    s.speed += (Math.min(9, Math.hypot(v.x, v.z)) - s.speed) * Math.min(1, dt * 8);
    s.phase += s.speed * dt * 2.9;
    // It looks about while it stands, and throws its head from side to side as it goes.
    const go = Math.min(1, s.speed / 2.5);
    const t = time + l.id * 3.7;
    const [turn, nod, roll] = [
      (1 - go) * 0.34 * Math.sin(t * 0.7) * Math.max(0, Math.sin(t * 0.31)) + go * 0.24 * Math.sin(s.phase) + mood * 0.12 * Math.sin(t * 5.2),
      0.05 * Math.sin(t * 1.9) - 0.16 * go * Math.abs(Math.sin(s.phase)) + mood * 0.14 * Math.sin(t * 10.4) - 0.2 * Math.sin(l.bite * Math.PI),
      0.1 * go * Math.sin(s.phase + 0.8) + (0.05 + 0.12 * mood) * Math.sin(t * 2.6),
    ];
    s.turn += (turn - s.turn) * Math.min(1, dt * 12);
    s.nod += (nod - s.nod) * Math.min(1, dt * 14);
    const q = qMul(qYaw(head.face + s.turn), qMul(qAxis(X, s.nod), qAxis(Z, roll)));
    // Bent knees bring the head down over the bean, and a leap stretches the whole lion for a moment.
    for (const k of [0, 1] as const) s.low[k] += (l.low[k] - s.low[k]) * Math.min(1, dt * 14);
    const at = v3(head.at.x, head.at.y + 0.03 * go * Math.abs(Math.cos(s.phase)) - DIPS * s.low[0], head.at.z);
    this.head(b, at, q, { paint, jaw: chew(l.bite, -0.14 + 0.04 * Math.sin(t * 3.3) + 0.1 * go * Math.sin(s.phase * 2)) + (l.leapt < 0.6 ? 0.35 * Math.sin((l.leapt / 0.6) * Math.PI) : 0), mood, go, shut: 0 }, s, v, t, step);
    this.cloth(b, l, at, s, t, go);
  }

  /** The child that has the tail follows the head on a short leash, and stands under it when it lifts that up. */
  private child(b: Batches, l: LionPose, s: Life, time: number, dt: number): void {
    const { at, face } = l.head;
    const k = (s.kid ??= { ...l.tail.at });
    let [x, z] = [at.x - k.x, at.z - k.z];
    const far = Math.hypot(x, z) || 1e-6;
    [x, z] = [x / far, z / far];
    const was = { ...k };
    const want = l.up || s.threw ? 0.12 : clamp(far, BEHIND * 0.86, BEHIND);
    const go = Math.min(1, dt * (l.up ? 12 : s.threw ? 4 : 40));
    k.x += (at.x - x * want - k.x) * go;
    k.z += (at.z - z * want - k.z) * go;
    // While the head flies, whoever threw it stands there and looks up.
    if (!s.threw) k.y += (at.y - (l.up ? SHOULDERS : 0) - k.y) * Math.min(1, dt * 26);
    const pace = Math.min(8, Math.hypot(k.x - was.x, k.z - was.z) / Math.max(dt, 1e-3));
    const yaw = l.up ? face : Math.atan2(x, z);
    Object.assign(l.tail, { at: k, face: yaw });
    const s8 = 0.84;
    drawBean(b, { at: v3(k.x, k.y - 0.62 * (1 - s8), k.z), face: yaw, speed: pace, phase: s.phase * 1.9, grounded: s.threw || Math.abs(at.y - was.y - (l.up ? SHOULDERS : 0)) < 0.3, color: KIDS[l.id], carry: !l.up && !s.threw, lifting: l.up || s.threw, size: s8, time: time + l.id * 2.3 });
  }

  /** Head, fur, jaw, lids, ears and pompoms. `shut`: how far its eyes are closed. */
  private head(b: Batches, at: Vec, q: Quat, how: { paint: number; jaw: number; mood: number; go: number; shut: number }, s: Life, v: Vec, t: number, step: number): void {
    const { paint, mood, go } = how;
    const on = (o: Vec, side = 1): Vec => {
      const r = rotate(q, v3(o.x * side, o.y, o.z));
      return v3(at.x + r.x, at.y + r.y, at.z + r.z);
    };
    b.lay('d_lion_head', at, q, 1, 1, 1, paint, 0.9);
    b.lay('d_lion_mane', at, q, 1, 1, 1, paint, 0.9);
    b.lay('d_lion_jaw', on(JAW), qMul(q, qAxis(X, how.jaw)), 1, 1, 1, paint, 0.9);
    this.springs(s, v, q, step);
    // A blink now and then, two when it is merry.
    const wink = (t * (0.23 + 0.2 * mood)) % 1;
    const blink = wink < 0.045 ? Math.sin((wink / 0.045) * Math.PI) : mood > 0.6 && wink > 0.07 && wink < 0.11 ? Math.sin(((wink - 0.07) / 0.04) * Math.PI) : 0;
    const shut = Math.max(blink, how.shut);
    for (const side of [1, -1]) {
      const eye = qMul(q, qMul(qAxis(X, -0.28), qAxis(Y, side * 0.42)));
      // Rolled up under the brow it is out of sight.
      if (shut > 0.05) b.lay('d_lion_lid', on(EYE, side), qMul(eye, qAxis(X, 2.2 * shut - 1.35)), 1.03, 1.03, 1.03, paint, 0.9);
      const flap = 0.12 * Math.sin(t * 2.1 + side) + 0.35 * go * Math.sin(s.phase * 2 + side) + 0.3 * mood * Math.sin(t * 13 + side);
      b.lay('d_lion_ear', on(EAR, side), qMul(q, qMul(qAxis(Z, -side * (0.62 + flap)), qAxis(Y, side * 0.3))), 1, 1, 1, paint, 0.9);
      b.lay('d_lion_pom', on(POM, side), qMul(q, qMul(qAxis(X, 0.45 + s.pom[1]), qAxis(Z, -side * 0.3 + s.pom[0]))), 1, 1, 1, paint, 0.9);
    }
  }

  /** Pompoms stay behind when the head goes off, and swing on when it stops. */
  private springs(s: Life, v: Vec, q: Quat, dt: number): void {
    const back = rotate({ w: q.w, x: -q.x, y: -q.y, z: -q.z }, v3(clamp((v.x - s.v.x) / dt, -60, 60), 0, clamp((v.z - s.v.z) / dt, -60, 60)));
    s.v = v;
    const p = s.pom;
    const h = Math.min(dt, 0.03);
    p[2] += (back.x * 0.9 - 160 * p[0] - 5 * p[2]) * h;
    p[3] += (-back.z * 0.9 - 160 * p[1] - 5 * p[3]) * h;
    p[0] = clamp(p[0] + p[2] * h, -0.8, 0.8);
    p[1] = clamp(p[1] + p[3] * h, -0.8, 0.8);
  }

  /** The cloth runs from the nape along the way both beans look, so that it bends as the lion turns, and it ripples. */
  private cloth(b: Batches, l: LionPose, at: Vec, s: Life, t: number, go: number): void {
    const { tail, paint } = l;
    const [hx, hz] = [Math.sin(l.head.face), Math.cos(l.head.face)];
    const [tx, tz] = [Math.sin(tail.face), Math.cos(tail.face)];
    // With the head right above the tail the cloth hangs down behind both of them.
    s.steep = clamp((at.y - tail.at.y - 0.45) / 0.6, 0, 1) * clamp(1.7 - Math.hypot(at.x - tail.at.x, at.z - tail.at.z), 0, 1);
    const st = s.steep;
    const from = v3(at.x - hx * 0.16, at.y + 0.04 - 0.05 * st, at.z - hz * 0.16);
    const sinks = tail.at.y - DIPS * s.low[1];
    const to = v3(tail.at.x - tx * (0.12 + 0.12 * st), sinks + 0.12 * st, tail.at.z - tz * (0.12 + 0.12 * st));
    const long = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    const k = long * 0.42;
    const spot = (u: number): Vec => {
      const [a, c, d, e] = [(1 - u) ** 3, 3 * u * (1 - u) ** 2, 3 * u * u * (1 - u), u ** 3];
      // Loose cloth sags, and a wave runs back through it with every step.
      const wave = Math.sin(Math.PI * u) * ((0.025 + 0.035 * go) * Math.sin(t * 2.2 + s.phase * 2 - u * 7) - 0.05 * clamp(1.7 - long, 0, 1) * (1 - st));
      const [near, high] = [k * (1 - 1.35 * st), k * st];
      const [back, drop] = [k * (1 - 0.35 * st), k * 0.35 * st];
      return v3(a * from.x + c * (from.x - hx * back) + d * (to.x + tx * near) + e * to.x, a * from.y + c * (from.y - drop) + d * (to.y + high) + e * to.y + wave, a * from.z + c * (from.z - hz * back) + d * (to.z + tz * near) + e * to.z);
    };
    let p = spot(0);
    for (let i = 0; i < BANDS; i++) {
      const n = spot((i + 1) / BANDS);
      const [dx, dy, dz] = [p.x - n.x, p.y - n.y, p.z - n.z];
      const far = Math.hypot(dx, dy, dz);
      // Hanging straight down it keeps to the way the tail looks.
      const ahead = dx * tx + dz * tz;
      const turn = st > 0.3 ? qMul(qYaw(tail.face), qAxis(X, -Math.atan2(dy, ahead))) : qMul(qYaw(Math.atan2(dx, dz)), qAxis(X, -Math.atan2(dy, Math.hypot(dx, dz))));
      const sway = 0.03 * Math.sin(t * 2.7 - i * 0.9) + 0.05 * go * Math.sin(s.phase - i * 0.7);
      // Each piece opens over the next one, and its fringe hides where that begins.
      const wide = 1 + 0.03 * Math.sin((Math.PI * (i + 0.5)) / BANDS);
      b.lay('d_lion_band', v3((p.x + n.x) / 2, (p.y + n.y) / 2, (p.z + n.z) / 2), qMul(turn, qAxis(Z, sway)), wide, wide, far * OVER, paint, 0.9);
      p = n;
    }
    const wag = l.mood * 0.5 * Math.sin(t * 9) + 0.25 * Math.sin(t * 2.4) + 0.3 * go * Math.sin(s.phase);
    const back = qMul(qYaw(tail.face), qMul(qAxis(X, -0.95 * st), qAxis(Z, 0.05 * go * Math.sin(s.phase + 2))));
    b.lay('d_lion_tail', v3(tail.at.x, sinks + 0.02, tail.at.z), back, 1, 1, 1, paint, 0.9);
    const o = rotate(back, BRUSH);
    b.lay('d_lion_brush', v3(tail.at.x + o.x, sinks + o.y, tail.at.z + o.z), qMul(back, qMul(qAxis(Y, wag), qAxis(Z, wag * 0.5))), 1, 1, 1, paint, 0.9);
  }
}
