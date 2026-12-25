/** Longer without news and the hand has rested, ms. */
const RESTED = 40;
/** The view comes no later than this after the hand, ms. */
const MOST = 14;
/** How quickly the wait gets shorter again when news comes sooner, ms a picture. */
const EASES = 0.05;

interface Stroke {
  /** From when to when, ms. */
  from: number;
  to: number;
  x: number;
  y: number;
}

/**
 * The way of the hand, told by the clock of the mouse instead of that of the pictures. A mouse that speaks 125 times a second
 * says two things during one picture and three during the next: a hand that goes evenly would turn the view by fits and starts.
 * So each picture gets what the hand did in a stretch of time as long as its own. Nothing is lost and nothing added.
 */
export class Hand {
  private readonly l: Stroke[] = [];
  private last = -1e9;
  /** How old the news was at the last picture, and how much older than the picture what it shows has to be, ms. */
  private age = 0;
  wait = 0;

  /** The hand went so far, and that was known at `t`, ms. */
  push(t: number, x: number, y: number): void {
    const gap = t - this.last;
    if (gap > 0 && gap < RESTED) this.wait = Math.min(MOST, Math.max(this.wait, this.age));
    this.age = 0;
    const from = gap > 0 && gap < RESTED ? this.last : t - 1;
    this.last = Math.max(this.last, t);
    this.l.push({ from, to: Math.max(t, from), x, y });
  }
  /** What of it belongs to the picture of the time `t`. */
  take(t: number): { x: number; y: number } {
    const out = { x: 0, y: 0 };
    this.age = Math.max(0, t - this.last);
    this.wait = Math.max(0, this.wait - EASES);
    const until = t - this.wait;
    while (this.l.length) {
      const s = this.l[0];
      const k = s.to <= until ? 1 : Math.max(0, (until - s.from) / (s.to - s.from));
      out.x += s.x * k;
      out.y += s.y * k;
      if (k >= 1) {
        this.l.shift();
        continue;
      }
      if (k > 0) Object.assign(s, { from: until, x: s.x * (1 - k), y: s.y * (1 - k) });
      break;
    }
    return out;
  }
  drop(): void {
    this.l.length = 0;
  }
}
