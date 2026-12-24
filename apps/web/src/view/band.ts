import type { Mirror } from '@starlight/net';
import { clamp, DRUM_AT, MUSIC, strokes, type Vec, type WorldEvent } from '@starlight/sim';

/** After this long without a stroke the sticks are put away and the music is over, s. */
const RESTS = 2.6;
/** Lanterns this near to the drum glow with it, and people this near dance, m. */
const GLOWS = 48;
const DANCES = 30;
/** Strokes closer together than this keep the lanterns bright instead of making them flicker: three flashes a second are the most that is safe for everybody. */
const CALM = 0.34;
/** One strikes together with a friend whose stroke came this long ago at most, s. */
const AT_ONCE = 0.15;

/** The drum of the night market while players beat it: sticks in their hands, lanterns that flare with it, and people who dance. */
export class Band {
  /** When each hand of a player struck last, and which one it was. */
  private readonly arms = new Map<number, { t: [number, number]; hand: 0 | 1 }>();
  /** Everybody at the drum with strokes in time, as the last stroke found them. */
  private chains: readonly [number, number][] = [];
  private last = -9;
  /** The last stroke of somebody else, and when it was heard here. */
  private other = { who: 0, t: -9 };
  private flash = { t: -9, k: 0, hold: 0 };
  private led = 0;
  private leads = false;
  private now = 0;

  /** A stroke is seen as soon as it is made, or when the news of it comes. */
  strike(who: number, now = this.now): void {
    const a = this.arms.get(who) ?? { t: [-9, -9], hand: 0 };
    a.hand = a.hand ? 0 : 1;
    a.t[a.hand] = now;
    this.arms.set(who, a);
    this.flash = { t: now, k: 0.25 + 0.75 * this.swing(now), hold: now - this.flash.t < CALM ? CALM : 0 };
  }
  /** What the rules make of a stroke. True when all together have come round once more. */
  heard(e: Extract<WorldEvent, { t: 'beat' }>, you: number, now: number): boolean {
    const was = this.sum(now);
    this.chains = e.band;
    this.last = now;
    if (e.who !== you) {
      this.strike(e.who, now);
      this.other = { who: e.who, t: now };
    }
    return Math.floor(this.sum(now) / MUSIC) > Math.floor(was / MUSIC);
  }
  /** The friend whose stroke is heard at this moment. */
  ear(now = this.now): number | undefined {
    return now - this.other.t < AT_ONCE ? this.other.who : undefined;
  }
  private sum(now: number): number {
    return now - this.last < RESTS ? this.chains.reduce((s, [, n]) => s + n, 0) : 0;
  }
  /** How much of music it is by now, 0..1. */
  swing(now: number): number {
    return clamp(this.sum(now) / MUSIC, 0, 1);
  }
  /** Tí leads: his strokes make the lanterns glow a little too. */
  lead(drums: boolean, shown: number, now: number): void {
    this.leads = drums;
    this.now = now;
    const h = drums ? strokes(shown - 0.6, shown).filter((x) => x.kind === 'tung').at(-1) : undefined;
    this.led = h ? 0.3 * Math.exp((h.t - shown) * 6) : 0;
  }
  /** Flare of a lantern here, 0..1. */
  glow(at: Vec, now: number): number {
    const k = Math.max(this.led, this.flash.k * Math.exp(Math.min(0, this.flash.t + this.flash.hold - now) * 6));
    return k < 0.01 ? 0 : k * clamp(2 - (2 * Math.hypot(at.x - DRUM_AT.x, at.z - DRUM_AT.z)) / GLOWS, 0, 1);
  }
  dances(at: { x: number; z: number }, now: number): boolean {
    return this.swing(now) > 0.5 && Math.hypot(at.x - DRUM_AT.x, at.z - DRUM_AT.z) < DANCES;
  }
  /** How far both sticks of a player are off the skin; nothing while it has none in its hands. */
  sticks(who: number, now: number): [number, number] | undefined {
    const a = this.arms.get(who);
    if (!a || now - Math.max(...a.t) > RESTS) return undefined;
    return a.t.map((t) => Math.min(1, Math.max(0, now - t) / 0.1) * 0.75) as [number, number];
  }
  /** What the label of the drum says. */
  says(m: Mirror): string[] {
    const on = this.now - this.last < RESTS ? this.chains.filter(([, n]) => n > 1) : [];
    if (!on.length) return [this.leads ? 'Gõ theo Tí cho khớp.' : 'Gõ cho đều tay. Bạn khác gõ được ở mặt bên kia.'];
    return [...on].sort((a, b) => Number(b[0] === m.you) - Number(a[0] === m.you)).map(([id, n]) => `${id === m.you ? 'Đúng nhịp' : m.players.get(id)?.name || 'Bạn'} ×${n}`);
  }
}
export const band = new Band();
