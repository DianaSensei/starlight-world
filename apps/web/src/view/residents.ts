import type { Mirror } from '@starlight/net';
import { FOLKS, hourAt, PEOPLE, qYaw, RESIDENTS, rotate, stick, Townsfolk, v3, type Liking, type Person, type ResourceNode, type Stand, type Terrain, type Vec } from '@starlight/sim';
import { band } from './band';
import type { Batches } from './batches';
import { drawBean, room } from './beans';
import { CLOTHES, outfit } from './wear';

/** Everybody who can be spoken to right now, where they are drawn. Aiming, labels and signs read it. */
export const FOLK: Person[] = PEOPLE.map((p, no) => ({ ...p, no }));

interface Walker {
  p: Person;
  /** Seconds this one is behind the clock: it stops for whoever talks to it or stands in its way, and catches up afterwards. */
  lag: number;
  face: number;
  phase: number;
  /** 0 behind the door, 1 out in the street. */
  out: number;
  /** Height of what it stands on, m: it hops up and down. */
  up: number;
  at?: Vec;
}
/** How long somebody moves the mouth when a talk begins, seconds: about as long as it takes to read a line. */
const SPEECH = 2.4;
const turnTo = (a: number, b: number, k: number): number => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

/** Draws the people with names. */
export class ResidentView {
  private readonly folk: Townsfolk;
  private readonly walkers: Walker[] = RESIDENTS.map((r) => ({ p: { ...r }, lag: 0, face: 0, phase: 0, out: 0, up: 0 }));
  private readonly faces = PEOPLE.map((p) => p.yaw);
  /** Name of who is being spoken to, and what a present did to somebody. */
  talking = '';
  /** Whose mouth moves just now, and since when. */
  private speech = { of: '', from: 0 };
  /** Where somebody beats the drum just now. */
  drummer: Vec | undefined;
  private mood: { name: string; how: Liking; until: number } | undefined;
  private time = 0;

  constructor(private readonly terrain: Terrain, nodes: readonly ResourceNode[]) {
    this.folk = new Townsfolk(terrain, () => nodes);
  }

  react(p: Person, how: Liking): void {
    this.mood = { name: p.name, how, until: this.time + (how === 'love' ? 4 : 2.6) };
  }
  /** Joy over a present, or a shake of the head. */
  private feel(name: string): { emote: number; shake: number } | undefined {
    const m = this.mood;
    if (!m || m.name !== name || m.until < this.time) return undefined;
    return m.how === 'no' ? { emote: 0, shake: Math.sin(this.time * 13) * 0.5 } : { emote: m.how === 'love' ? 3 : 2, shake: 0 };
  }

  draw(b: Batches, m: Mirror, dt: number, time: number, eye: Vec, me: Vec | undefined, cheer: (at: Vec) => boolean): void {
    this.time = time;
    this.drummer = undefined;
    if (this.speech.of !== this.talking) this.speech = { of: this.talking, from: time };
    const says = time - this.speech.from < SPEECH;
    const cold = m.sky.season[3] > 0.5;
    const hour = hourAt(m.shown);
    const late = hour > 23 || hour < 5.2;
    FOLK.length = PEOPLE.length;
    PEOPLE.forEach((p, i) => {
      const near = me ? Math.hypot(me.x - p.x, me.z - p.z) : 99;
      const speaks = this.talking === p.name;
      this.faces[i] = turnTo(this.faces[i], near < 7 && me ? Math.atan2(me.x - p.x, me.z - p.z) : p.yaw, Math.min(1, dt * 6));
      const at = v3(p.x, p.y + 0.62, p.z);
      const k = speaks ? 1 : room(at, eye, me);
      if (Math.hypot(eye.x - p.x, eye.z - p.z) > 90 || k < 0.05) return;
      const f = this.feel(p.name);
      drawBean(b, { at: v3(at.x, at.y - 0.62 * (1 - k), at.z), face: this.faces[i] + (f?.shake ?? 0), speed: 0, phase: 0, grounded: true, color: p.color, hat: p.hat, wears: outfit(CLOTHES[p.name], i, false, cold), says: speaks && says, time: time + p.x, emote: f?.emote ?? (cheer(p) ? 2 : speaks ? 0 : late && near > 6 ? 4 : near < 9 && Math.sin(time * 0.5 + p.x) > 0.5 ? 1 : 0), glow: 0.8, size: 1.18 * k * (speaks ? 1 + 0.012 * Math.sin(time * 16) : 1) });
    });
    this.walkers.forEach((w, i) => this.walk(b, m, w, i, dt, time, eye, me, hour, cheer));
    band.lead(!!this.drummer, m.shown, time);
  }

  private walk(b: Batches, m: Mirror, w: Walker, i: number, dt: number, time: number, eye: Vec, me: Vec | undefined, hour: number, cheer: (at: Vec) => boolean): void {
    const r = RESIDENTS[i];
    const { p } = w;
    const wish = m.town?.wish;
    let s: Stand = this.folk.at(i, m.shown - w.lag, wish);
    const near = me ? Math.hypot(me.x - s.x, me.z - s.z) : 99;
    const speaks = this.talking === r.name;
    // Somebody is right in the way: wait a moment.
    const ahead = !!me && near < 1.05 && Math.sin(s.yaw) * (me.x - s.x) + Math.cos(s.yaw) * (me.z - s.z) > 0.3;
    const wait = s.speed > 0 && s.doing !== 'run' && ahead;
    if (speaks || wait) w.lag += dt;
    else if (w.lag > 0) w.lag = Math.max(0, w.lag - dt * 0.55);
    if (w.lag > 150) w.lag = 0;
    s = this.folk.at(i, m.shown - w.lag, wish);
    w.up += (s.on - w.up) * Math.min(1, dt * 9);
    const y = this.terrain.at(s.x, s.z) + w.up;
    // Another clock or another sky: they are simply somewhere else.
    if (w.at && Math.hypot(w.at.x - s.x, w.at.z - s.z) > 4) w.out = 0;
    const gone = w.at && dt > 0 ? Math.hypot(w.at.x - s.x, w.at.z - s.z) / dt : 0;
    w.at = v3(s.x, y, s.z);
    w.out = Math.max(0, Math.min(1, w.out + (s.out ? dt * 2.5 : -dt * 3)));
    Object.assign(p, { x: s.x, y: y + s.seat, z: s.z, no: FOLKS.length - RESIDENTS.length + i });
    if (w.out < 0.05) return;
    const speed = Math.min(6, gone);
    const moving = speed > 0.15;
    const looks = !!me && (speaks || (!moving && near < 5 && s.doing !== 'doze' && s.doing !== 'drum'));
    w.face = turnTo(w.face, looks ? Math.atan2(me!.x - s.x, me!.z - s.z) : s.yaw, Math.min(1, dt * 7));
    w.phase += dt * speed * 3.6;
    if (s.out) FOLK.push(p);
    const drums = s.doing === 'drum' && !moving && !speaks && w.out === 1;
    if (drums) this.drummer = v3(s.x, y + 1, s.z);
    const far = Math.hypot(eye.x - s.x, eye.z - s.z);
    if (far > 95) return;
    const sits = s.seat > 0;
    const size = r.size * w.out;
    const at = v3(s.x, y + (sits ? s.seat + 0.45 * size : 0.62 * size), s.z);
    const k = speaks ? 1 : room(at, eye, me);
    if (k < 0.05) return;
    const f = this.feel(r.name);
    const show = hour >= 20 && hour < 20.8 && !moving;
    const beat = Math.sin(time * 0.6 + i * 2.1);
    const emote = f?.emote ?? (speaks || moving ? 0 : cheer(at) ? 2 : !drums && s.doing !== 'doze' && band.dances(at, time) ? 3 : s.doing === 'doze' ? 4 : drums ? 0 : show && beat > 0 ? 2 : s.doing === 'sell' && near < 13 && beat > 0.35 ? 1 : s.doing === 'stand' && beat > 0.8 ? 3 : 0);
    const cold = m.sky.season[3] > 0.5;
    const wet = m.sky.rain > 0.2;
    const hat = wet ? 'h_leaf' : cold ? 'h_wool' : p.hat;
    drawBean(b, { at, face: w.face + (f?.shake ?? 0), speed, phase: w.phase, grounded: true, seated: sits, rests: sits, wears: outfit(CLOTHES[r.name], i, wet, cold), says: speaks && time - this.speech.from < SPEECH, carry: s.load, sticks: drums ? [stick(m.shown, 0), stick(m.shown, 1)] : undefined, color: r.color, hat, time: time + i * 3.7, emote, glow: 0.8, size: size * k * (speaks ? 1 + 0.012 * Math.sin(time * 16) : 1) });
    if (s.load) {
      const q = qYaw(w.face);
      const h = rotate(q, v3(0, 0, 0.42 * size));
      b.get('c_crate').add(v3(at.x + h.x, at.y - 0.06 * size, at.z + h.z), q, 0.85 * k * w.out);
    }
    if (s.doing === 'water' && !moving) {
      // Drops fall in an arc from the hands to the flowers.
      const q = qYaw(s.yaw);
      for (let n = 0; n < 7; n++) {
        const u = (time * 1.5 + n / 7) % 1;
        const d = rotate(q, v3(0.05 * Math.sin(n * 9), 0.42 + 0.25 * u - 0.62 * u * u, 0.32 + 0.5 * u));
        b.get('fx_bubble').add(v3(s.x + d.x, y + d.y, s.z + d.z), q, 0.05, 0.07, 0.05, 2, 0.6);
      }
    }
  }
}
