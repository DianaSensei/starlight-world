import { clamp } from '@starlight/sim';

/** Pictures are begun no further apart than this, ms, when the graphics card keeps up: an even 60 a second also on screens that show twice as many. */
const STEP = 16.9;
/** So many pictures are looked at together, and this share of them may come late: at once, and in the long run. One stumble is no reason. */
const LOOK = 45;
const LATE = 0.12;
const OFTEN = 0.02;
/** A larger size has to prove itself: less is forgiven for a while. Few late pictures can mean many that waited. */
const FIRST = 0.009;
const SOON = 30000;
/** After so many smooth looks in a row, some 11 s, a larger size is tried. */
const SMOOTH = 15;
/** A size that proved too heavy is not tried again for so long, ms; if it fails again soon after it was, twice as long, up to the last. */
const AGAIN = 60000;
const NEVER = 900000;
/** When even the smallest size comes late: slower steps, as long as they cost no more than this share of the pictures. */
const CALM = 1.3;

/**
 * Decides at every refresh of the screen whether a picture is drawn, and how large. A picture that comes after one refresh
 * now and after three next looks like a stumble, and the hand on the mouse feels it, as it feels those that wait in the
 * queue of a card with too much to do: even steps matter more than many, and more than the last pixel.
 */
export class Pace {
  /** Pixels drawn for one of the page, across. */
  ratio: number;
  /** Since the last picture, ms by the clock of the screen. */
  step = 0;
  /** How long the page itself needed for the last one, ms. */
  took = 0;
  /** From one refresh of the screen to the next, ms. */
  beat = 1000 / 60;
  /** The time of this picture by the clock of the screen, ms. */
  now = 0;
  private gaps: number[] = [];
  private at = 0;
  private drawn = -1e9;
  /** Until something may change, ms: the first seconds say nothing, the card still translates what it is to draw. */
  private wait = 3500;
  private seen = 0;
  private sum = 0;
  private late = 0;
  private often = 0;
  private smooth = 0;
  private heavy = Infinity;
  private heavyFor = 0;
  private again = AGAIN;
  /** Since the last larger size, ms, and the one before it. */
  private grown = Infinity;
  private good = 0;
  /** Refreshes for a picture on a card that cannot keep up; 0 as long as it can. */
  private calm = 0;

  /** `most`: pixels that the screen can show; `start`: what to begin with; `all`: a picture at every refresh, for looks that are light enough. */
  constructor(readonly most: number, start = most, private readonly all = false) {
    this.ratio = clamp(start, Math.min(1, most), most);
  }

  /** At every refresh, with its time in ms: is it time for the next picture? */
  due(t: number): boolean {
    this.listen(t - this.at);
    this.at = t;
    const since = t - this.drawn;
    if (since < (this.every - 0.5) * this.beat) return false;
    this.step = since;
    this.drawn = this.now = t;
    // After a pause, such as another tab, there is nothing to learn.
    if (since < 250) this.judge(since);
    return true;
  }
  /** Refreshes from one picture to the next. */
  get every(): number {
    return this.calm || (this.all ? 1 : Math.max(1, Math.floor(STEP / this.beat)));
  }

  /** The window may go to another screen. A busy page misses some refreshes, so long gaps prove little: only when all of them fit a slower screen. */
  private listen(gap: number): void {
    if (gap < 3 || gap > 60) return;
    this.gaps.push(gap);
    if (this.gaps.length < 60) return;
    const l = this.gaps.sort((a, b) => a - b).slice(2, -2);
    this.gaps = [];
    if (l[0] < this.beat * 0.9 || (l[0] > this.beat * 1.1 && l.every((g) => Math.abs(g / l[0] - Math.round(g / l[0])) < 0.1))) this.beat = l[0];
  }
  private judge(since: number): void {
    this.heavyFor -= since;
    this.grown += since;
    if ((this.wait -= since) > 0) return;
    const plan = this.every * this.beat;
    // What the page itself made late does not get better by fewer pixels.
    const slow = since > plan + this.beat / 2 && this.took < plan * 0.8;
    this.seen++;
    this.sum += slow || since < plan ? since : plan;
    this.late += Number(slow);
    if (this.seen < LOOK) return;
    const [share, mean] = [this.late / this.seen, this.sum / this.seen];
    this.seen = this.sum = this.late = 0;
    this.often += (share - this.often) * 0.12;
    this.smooth = share > 0.03 ? 0 : this.smooth + 1;
    const least = Math.min(1, this.most);
    if ((share > LATE || this.often > (this.grown < SOON ? FIRST : OFTEN)) && this.ratio > least) {
      const tried = this.grown < SOON;
      this.heavy = this.ratio;
      this.heavyFor = this.again = tried ? Math.min(NEVER, this.again * 2) : AGAIN;
      // Twice the time for a picture means twice too many pixels. A little less again leaves room for a busier view.
      const to = this.ratio * clamp(Math.sqrt(plan / mean) * 0.96, 0.6, 0.94);
      this.resize(Math.max(least, tried ? Math.min(to, this.good) : to), 700);
    } else if (share > 0.15 && !this.calm) {
      // Nothing smaller is left. One step slower and even is better than now this and now that, unless it costs too much.
      const n = Math.ceil(mean / this.beat - 0.1);
      if (n > this.every && n * this.beat < mean * CALM) this.calm = n;
      this.heavyFor = NEVER / 3;
      this.resize(this.ratio, 700);
    } else if (this.smooth >= SMOOTH) {
      const next = Math.min(this.most, this.ratio * (this.heavy === Infinity ? 1.12 : 1.06));
      if (this.calm) {
        if (this.heavyFor <= 0) this.calm = 0;
      } else if (next > this.ratio && (next < this.heavy * 0.9 || this.heavyFor <= 0)) {
        this.good = this.ratio;
        this.grown = 0;
        this.resize(next, 700);
      }
      this.smooth = 0;
    }
  }
  private resize(to: number, wait: number): void {
    this.ratio = to;
    this.wait = wait;
    this.smooth = this.often = 0;
  }
}

/** How fast the screen is, ms from one refresh to the next, asked while there is nothing to draw yet. */
export function refresh(): Promise<number> {
  return new Promise((ok) => {
    const at: number[] = [];
    const next = (t: number): void => {
      at.push(t);
      if (at.length < 14) return void requestAnimationFrame(next);
      const gaps = at.slice(1).map((x, i) => x - at[i]).filter((g) => g > 3).sort((a, b) => a - b);
      ok(clamp(gaps[2] ?? 1000 / 60, 4, 34));
    };
    requestAnimationFrame(next);
    // Out of sight there are no refreshes at all.
    setTimeout(() => ok(1000 / 60), 1500);
  });
}
