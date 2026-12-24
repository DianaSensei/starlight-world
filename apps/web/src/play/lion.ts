import type { Mirror } from '@starlight/net';
import { clamp, dist, FAIR, lionOf, LIONS, lionStand, luckAt, v3, type Command, type LionState, type Vec, type WorldEvent } from '@starlight/sim';
import { stringAt } from '../view/luck';
import type { Keys } from './keys';
import type { Voice } from './reel';
import type { Say } from './things';

/** A lion that waits is woken from this near, and the tail of one that is out is taken up from this near, m. */
const WAKES = 2.6;
const JOINS = 3.2;
/** So far off the reticle may be, rad; right beside it one need not look at it at all. */
const ASIDE = 0.75;
const SURE = 0.4;
const BESIDE = 1.4;
/** A metre nearer counts as much as so much less aside, rad: the reticle decides, unless neither is anywhere near it. */
const NEARER = 0.1;

/** The lion the player is in. */
export const myLion = (m: Mirror): LionState | undefined => lionOf(m.lions, m.you);
const named = (m: Mirror, id: number): string => m.players.get(id)?.name || 'bạn';

/** How far to the side of the way one looks a place is, rad. */
function off(eye: { pos: Vec; dir: Vec }, p: Vec): number {
  const a = Math.atan2(p.x - eye.pos.x, p.z - eye.pos.z) - Math.atan2(eye.dir.x, eye.dir.z);
  return Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
}
/** A lion one could get into, or how to get out of the own one. `sure`: it is this one that is looked at, whatever else is in reach; `waits`: nobody is in it yet. */
export function lioning(m: Mirror, me: Vec, eye: { pos: Vec; dir: Vec }): (Say & { at: Vec; sure?: boolean; waits?: boolean }) | null {
  const mine = myLion(m);
  if (mine) {
    const head = mine.head === m.you;
    const keys: [string, string][] = [['Chuột trái', head ? 'Đớp' : 'Vẫy đuôi'], ['E', 'Chui ra']];
    return { tip: { title: head ? 'Đầu lân' : 'Đuôi lân', lines: [], keys, quiet: true }, cmd: { c: 'lion', i: mine.i }, at: me };
  }
  if (!m.lions || Math.abs(me.y - FAIR.h) > 6) return null;
  let best: (Say & { at: Vec; sure: boolean; waits: boolean }) | null = null;
  let least = Infinity;
  for (let i = 0; i < LIONS; i++) {
    const out = m.lions.out.find((l) => l.i === i);
    if (out?.tail) continue;
    const at = out ? m.players.get(out.head)?.track.p : lionStand(i);
    if (!at) continue;
    const d = Math.hypot(at.x - me.x, at.z - me.z);
    const turn = off(eye, at);
    if (d > (out ? JOINS : WAKES) || (d > BESIDE && turn > ASIDE)) continue;
    // Of two that are in reach the one is meant that is looked at, or else the nearer one.
    const far = Math.min(turn, ASIDE) + d * NEARER;
    if (far >= least) continue;
    least = far;
    const other = m.lions.out.some((l) => l.tail);
    const tip = out
      ? { title: 'Con lân', lines: [`${named(m, out.head)} đang múa đầu, còn thiếu người múa đuôi.`], keys: [['E', 'Vào múa đuôi']] as [string, string][] }
      : { title: 'Con lân', lines: [m.players.size > 1 ? (other ? 'Đủ đôi nữa thì thi với con kia.' : 'Một bạn múa đầu, một bạn múa đuôi.') : 'Múa một mình thì có bé trong phố múa đuôi giúp.'], keys: [['E', 'Vào múa đầu']] as [string, string][] };
    best = { tip, cmd: { c: 'lion', i }, at: v3(at.x, at.y + (out ? 0.9 : 1.35), at.z), sure: turn < SURE, waits: !out };
  }
  return best;
}

/** Bends the knees of the lion while the key is down, and lets it jump when that comes up. */
class Prance {
  private down = false;
  frame(m: Mirror, keys: Keys, on: boolean, send: (c: Command) => void): void {
    const down = on && !!myLion(m) && keys.held('Space');
    if (this.down && !down && on && myLion(m)) send({ c: 'spring', t: m.shown });
    this.down = down;
  }
}
export const prance = new Prance();

/** Drums and cymbals are heard this far, m. */
const REACH = 60;
/** One round of the drum, a letter for each half beat: `D` a stroke in the middle of the skin, `d` a soft one, `k` the rim, `X` the cymbals with a stroke, `x` the cymbals alone. */
const CALM = 'D-k-D-k-DDk-D-x-';
const QUICK = 'DdkdDdkdDDkDXkx-';
/** Seconds of half a beat, and from which mood on it goes the quick way. */
const HALF = 0.148;
const MERRY = 0.42;

/** What sounds when a lion is out: a barrel drum and two pairs of cymbals, the jaw, and crackers. */
export class LionSound {
  private done = 0;
  /** When each lion was last heard to snap and to wag. */
  private readonly heard = new Map<number, [bit: number, wag: number]>();
  /** How loud it is at the ear, 0..1: other music makes way for it. */
  loud = 0;

  constructor(private readonly voice: Voice) {}

  frame(m: Mirror, ear: Vec, right: { x: number; z: number }): void {
    this.loud = 0;
    this.strings(m, ear);
    // The band walks along with the lion that is nearest.
    let near = REACH;
    let lion: LionState | undefined;
    let at: Vec | undefined;
    for (const l of m.lions?.out ?? []) {
      const p = m.players.get(l.head)?.track.p;
      const d = p ? dist(p, ear) : near;
      this.claps(l, Math.max(0, 1 - d / 26) ** 1.4);
      if (d < near) [near, lion, at] = [d, l, p];
    }
    // Everybody hears the same stroke at the same moment.
    const now = Math.floor(m.shown / HALF);
    if (!lion || !at) return void (this.done = now);
    this.loud = (1 - near / REACH) ** 1.2;
    if (now === this.done) return;
    const late = now - this.done > 3 || now < this.done;
    this.done = now;
    if (late) return;
    const v = (1 - near / REACH) ** 1.7;
    const what = (lion.mood > MERRY ? QUICK : CALM)[now % 16];
    const long = Math.max(4, near);
    this.voice.from((0.6 * ((at.x - ear.x) * right.x + (at.z - ear.z) * right.z)) / long, () => this.beat(what, v));
  }
  private beat(what: string, v: number): void {
    if (what === 'D' || what === 'X') {
      this.voice.tone(118, 0.34, 0.42 * v, 'sine', 62);
      this.voice.tone(236, 0.12, 0.13 * v, 'triangle', 120);
      this.voice.hiss(900, 0.05, 0.2 * v, 'lowpass', 260);
    } else if (what === 'd') {
      this.voice.tone(132, 0.16, 0.17 * v, 'sine', 84);
      this.voice.hiss(700, 0.03, 0.08 * v, 'lowpass', 300);
    } else if (what === 'k') {
      this.voice.tone(980, 0.04, 0.085 * v, 'triangle', 640);
      this.voice.hiss(2600, 0.028, 0.14 * v, 'bandpass', 1700);
    }
    if (what === 'X' || what === 'x') this.clash(v, 0.5);
  }
  /** Two plates of brass: a hard edge, then a shimmer of tones that do not belong together. */
  private clash(v: number, long: number): void {
    this.voice.hiss(6800, long, 0.17 * v, 'highpass', 5200);
    for (const [f, k] of [[2110, 0.03], [2957, 0.026], [3713, 0.022], [4871, 0.016]] as const) this.voice.tone(f, long * 0.9, k * v, 'square', f * 0.997);
  }
  /** Every string that burns: a crackle without any beat, and now and then a loud one. */
  private strings(m: Mirror, ear: Vec): void {
    const luck = m.lions?.luck ?? [];
    luck.forEach((l, n) => {
      if (!l.t || !stringAt(luck, n, m.shown).burns) return;
      const v = Math.max(0, 1 - dist(luckAt(l), ear) / REACH) ** 1.6;
      if (v < 0.01) return;
      this.loud = Math.max(this.loud, v);
      for (let i = 0; i < 2; i++) if (Math.random() < 0.45) this.crack(v * (0.35 + Math.random() * 0.65), Math.random() * 0.016);
    });
  }
  private crack(v: number, when: number): void {
    const f = 1400 + Math.random() * 1800;
    this.voice.hiss(f, 0.045 + Math.random() * 0.04, 0.42 * v, 'bandpass', f * 0.4, when);
    this.voice.tone(210 + Math.random() * 90, 0.05, 0.16 * v, 'triangle', 80, when);
  }
  /** Luck was eaten: the band answers with a roll and a clash. */
  event(e: Extract<WorldEvent, { t: 'luck' }>, v: number): void {
    for (let i = 0; i < 7; i++) this.voice.tone(150 + i * 6, 0.12, 0.2 * v * (0.5 + i / 12), 'sine', 90, i * 0.055);
    setTimeout(() => this.clash(clamp(v * 1.3, 0, 1), e.all ? 1.6 : 0.9), 390);
    [0, 4, 7, 12, ...(e.all ? [16, 19, 24] : [])].forEach((n, i) => this.voice.tone(523 * 2 ** (n / 12), 0.6, 0.075 * v, 'sine', 523 * 2 ** (n / 12), 0.4 + i * 0.075));
  }
  private claps(l: LionState, v: number): void {
    const was = this.heard.get(l.i);
    this.heard.set(l.i, [l.bit, l.wag]);
    if (!was || v < 0.01) return;
    if (l.bit > was[0]) this.snap(true, v);
    if (l.wag > was[1]) this.snap(false, v);
  }
  /** The jaw claps shut, or the little bells on the tail ring. */
  private snap(head: boolean, v: number): void {
    if (head) {
      this.voice.tone(620, 0.05, 0.2 * v, 'triangle', 300);
      this.voice.hiss(1900, 0.05, 0.28 * v, 'bandpass', 800);
      return;
    }
    for (let i = 0; i < 4; i++) this.voice.tone(2600 + Math.random() * 900, 0.16, 0.035 * v, 'sine', 2500, i * 0.05);
  }
}
