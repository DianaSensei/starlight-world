/** What a wheel or two fingers ask for. */
export interface Slid {
  /** Whole steps of a wheel, above 0 towards the player; fractions for a pinch. */
  steps: number;
  /** How far two fingers turn the view, as if a mouse had gone so far, px. */
  x: number;
  y: number;
}
/** What sliding and turning wheels do: told by the device that is used, or always the same. */
export type Slide = 'auto' | 'zoom' | 'look';
export const SLIDES: readonly Slide[] = ['auto', 'zoom', 'look'];

/** `momentum`: the fingers have left, the system lets it run out. Not every browser tells. */
export type Wheel = Pick<WheelEvent, 'deltaX' | 'deltaY' | 'deltaMode' | 'ctrlKey'> & { wheelDeltaY?: number; wheelDeltaX?: number; momentum?: boolean };

/** Without an event for so long the next one starts something new, ms; what still runs out of a swipe never pauses that long. */
const PAUSE = 250;
const STILL = 90;
/** Whole pixels that change from one event to the next as quickly as this are no knocks, ms and how many. */
const QUICK = 20;
const MANY = 3;
/** Two fingers do not go as far as one that sweeps over the whole pad. */
const GLIDE = 1.3;
/** A page runs on for a second after a swipe. The view comes softly to rest within this time, ms: where the hand stopped, and not somewhere further on. */
const RUNS = 180;
/** Where the browser does not tell: what has only fallen for so long, ms, and is still more than this part of its height, runs out. Fingers tremble, and stop sooner. */
const FALLS = 90;
const SLOWLY = 0.35;
/** A wheel moves a page at least so far at once, px; two fingers start with less. */
const KNOCK = 50;
/** Two fingers that make a step of a wheel, px, for those who want to zoom with them; and a pinch, in the units of the browser: 69 is twice as far apart. */
const STEP = 60;
export const PINCH = 17;

/** A slowly turned wheel on a Mac: a tenth of a line in 65536ths of it, 40 px a line. Fingers give whole pixels. */
const knocks = (d: number): boolean => !Number.isInteger(d * 8) && Math.abs((d / 40) * 65536 - Math.round((d / 40) * 65536)) < 1e-6;

/** Tells a wheel with knocks from two fingers on a trackpad: browsers report both as the same event. */
export class Scroll {
  /** Two fingers slide, as far as can be told from the last swipe. */
  pad = false;
  private known = false;
  private quick = 0;
  private last = 0;
  private at = -1e9;
  private hush = false;
  /** Largest of the last events, when it was, and the one before this, px and ms. */
  private top = 0;
  private topAt = 0;
  private size = 0;
  /** Since when the fingers have been gone, ms; 0 while they are there. */
  private gone = 0;

  /** Stops what still runs out of a swipe: a click is meant for what is under the reticle now. */
  stop(): void {
    this.hush = true;
  }

  /** `t`: ms; `ctrl`: the key is really down, so this is no pinch. */
  read(e: Wheel, t: number, how: Slide = 'auto', ctrl = false): Slid {
    const since = t - this.at;
    this.at = t;
    if (since > STILL) this.hush = false;
    if (since > PAUSE) this.known = false;
    // With Shift held a wheel is reported sideways.
    const d = e.deltaY || e.deltaX;
    if (since > QUICK) this.quick = 0;
    else if (e.deltaMode === 0 && Number.isInteger(d) && d % 20 !== 0 && d !== this.last) this.quick++;
    this.last = d;
    if (e.ctrlKey && !ctrl && e.deltaMode === 0) return { steps: d / PINCH, x: 0, y: 0 };
    if (e.momentum || (e.deltaMode === 0 && e.deltaX && e.deltaY) || this.quick >= MANY) this.pad = this.known = true;
    else if (!this.known) {
      const turned = (e.deltaY ? e.wheelDeltaY : e.wheelDeltaX) ?? 0;
      // On a Mac fingers give whole pixels, and three times as much in the old measure of wheels.
      const fingers = Number.isInteger(d) && turned === -3 * d;
      this.pad = e.deltaMode === 0 && (fingers || Math.abs(d) < KNOCK) && !knocks(d) && (turned === 0 || turned % 120 !== 0);
      this.known = true;
    }
    const k = this.pad ? this.rest(e, t, since) : 1;
    if (how === 'look' || (how === 'auto' && this.pad)) return { steps: 0, x: -e.deltaX * GLIDE * k, y: -e.deltaY * GLIDE * k };
    if (this.pad) return { steps: (d / STEP) * k, x: 0, y: 0 };
    // A wheel that is spun fast puts several knocks into one event.
    return { steps: Math.sign(d) * (e.deltaMode === 0 ? Math.min(4, Math.max(1, Math.round(Math.abs(d) / 100))) : 1), x: 0, y: 0 };
  }
  /** How much of an event of two fingers counts, 0..1: all of it as long as they are on the pad. */
  private rest(e: Wheel, t: number, since: number): number {
    const size = Math.hypot(e.deltaX, e.deltaY);
    if (since > STILL || size > this.size * 1.3 + 1) this.gone = this.top = 0;
    if (size > this.top || size > this.size) [this.top, this.topAt] = [size, t];
    this.size = size;
    const runs = e.momentum ?? (this.gone > 0 || (t - this.topAt > FALLS && size < this.top && size > this.top * SLOWLY));
    if (!runs) {
      this.gone = 0;
      // Fingers that are surely there were not meant by the click.
      if (e.momentum === false) this.hush = false;
    } else if (!this.gone) this.gone = t;
    if (this.hush) return 0;
    return runs ? Math.max(0, 1 - (t - this.gone) / RUNS) ** 2 : 1;
  }
}
