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
/**
 * Two late ones within a quarter of a second, or three within one, end such a try at once: each late picture adds one, and every picture that
 * comes takes this share of the sum away. On a walk into a busier part of the town they came some 18 pictures apart.
 */
const FADE = 0.03;
const ENOUGH = 1.6;
/**
 * A card with too much to do takes the pictures in and lets them wait: for seconds none comes late, but the hand pulls at a view that lags a tenth
 * of a second behind. A queue is long when the oldest picture in it is from longer ago than this, ms, and at least the third.
 */
const QUEUE = 60;
const DEEP = 3;
/**
 * A browser may tell of a picture only some pictures later, though the card has long been through with it. So its word counts once so many pictures
 * in a row have come in time with hardly any waiting, and after each time that it has made the picture smaller it has to show that again.
 */
const CLEAR = 8;
/**
 * For so long, ms, every picture has to begin behind a long queue. In a new place the card is slow for a third of a second or half of one, or stands
 * still, as it takes in what it has not drawn before: that is no fault of the size, and passes. If it still does nearly all of them, it is not that.
 */
const HELD = 700;
const SOONER = 200;
const NEARLY = 0.85;
/** How many the card has done meanwhile tells by how much the size is too large. It has to be a little less at least, or the queue stays long. */
const LESS = 0.96;
/** So long nothing is learnt from a new size, ms: what waits was still drawn at the old one. */
const SETTLE = 700;
/** After so many smooth looks in a row, some 11 s, a larger size is tried. */
const SMOOTH = 15;
/** A size that proved too heavy is not tried again for so long, ms; if it fails again soon after it was, twice as long, up to the last. */
const AGAIN = 60000;
const NEVER = 900000;
/** So much smaller than one that was too heavy a size has to be, to be tried without waiting. */
const ROOM = 0.9;
/** When even the smallest size comes late: slower steps, as long as they cost no more than this share of the pictures. */
const CALM = 1.3;
/** With a picture at every refresh of a fast screen a late one is half as late: so many times more of them are forgiven in the long run. After so many bad looks at the smallest size edges are drawn with less care, and after as many more the pictures come at an even 60 again. */
const EASY = 3;
const STRAIN = 3;
/** So long, ms, until a picture at every refresh is tried again; each time it fails, twice as long. */
const REST = 900000;
/** What is told about the last pictures goes back so far, ms, with room for so many of them. */
const BACK = 10000;
const MANY = 4096;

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
  /** How many came late just now, the older the less. */
  private rush = 0;
  /** Asks how many pictures the card has not finished yet. */
  waits = (): number => 0;
  /** So many in a row have come in time with a short one, and whether what is told of it can be believed. */
  private clear = 0;
  private told = false;
  /** The last pictures in a row that began behind a long queue: how many waited, and how long after the one before each came, ms. */
  private behind: [waits: number, since: number][] = [];
  /** Nothing smaller is left to make the queue shorter. The card does no more pictures if more of them wait, so they are held back: the hand does better behind a short queue. */
  private holds = false;
  /** Refreshes for a picture on a card that cannot keep up; 0 as long as it can. */
  private calm = 0;
  private screen = 1000 / 60;
  private wish = false;
  /** Whether a picture comes at every refresh of a fast screen right now, and the size for each of the two ways. */
  private swift = false;
  private readonly sizes: [even: number, swift: number];
  /** The sizes that proved too heavy in each of them, now or on an earlier visit. */
  private readonly tops: [even: number, swift: number];
  private strain = 0;
  /** Edges have to do with less care. */
  lean = false;
  /** How long it still rests from that, ms, and how long the next time. */
  private rests = 0;
  private rest = REST;
  /** Looks in a row at a slower screen with a page that has time to spare. */
  private slower = 0;
  /** The last pictures: how long after the one before each came, ms, below 0 when that was later than it should. */
  private readonly past = new Float32Array(MANY);
  private count = 0;

  /** `most`: pixels that the screen can show; `even`, `swift`: what to begin with at 60 pictures a second, and at one for every refresh of a faster screen; `tops`: what was too heavy there. */
  constructor(readonly most: number, even = most, swift = even, tops: readonly [even?: number, swift?: number] = []) {
    this.tops = [tops[0] ?? Infinity, tops[1] ?? Infinity];
    this.sizes = [even, swift].map((r, i) => clamp(r < this.tops[i] ? r : this.tops[i] * ROOM, Math.min(1, most), most)) as [number, number];
    this.ratio = this.sizes[0];
    this.recall();
  }
  /** What was too heavy the last time is so now: to find it out again would cost a few seconds of stumbling at every visit. */
  private recall(): void {
    this.heavy = this.tops[Number(this.swift)];
    this.heavyFor = this.again = this.heavy === Infinity ? 0 : NEVER;
    this.again ||= AGAIN;
  }
  /** The size that has proved itself, and the one that was too heavy, if any: both are worth keeping for the next visit. */
  get proven(): { ratio: number; heavy: number | undefined } {
    const top = this.tops[Number(this.swift)];
    return { ratio: this.grown < SOON ? this.good : this.ratio, heavy: top === Infinity ? undefined : top };
  }

  /** From one refresh of the screen to the next, ms. */
  get beat(): number {
    return this.screen;
  }
  set beat(ms: number) {
    this.screen = ms;
    this.turn();
  }
  /** Is this screen so fast that one can choose between even 60 pictures a second and one at every refresh? */
  get choice(): boolean {
    return this.tired || this.screen * 2 <= STEP;
  }
  /** A picture at every refresh is wanted. */
  get all(): boolean {
    return this.wish;
  }
  set all(on: boolean) {
    if (on === this.wish) return;
    this.wish = on;
    this.rests = 0;
    this.rest = REST;
    this.turn();
  }
  /** It gets one, too. */
  get quick(): boolean {
    return this.swift;
  }
  /** It would, but the card or the page cannot keep up. */
  get tired(): boolean {
    return this.rests > 0;
  }
  private giveUp(): void {
    this.rests = this.rest;
    this.rest *= 2;
    this.turn();
  }
  /** Goes over to the other way when it is time, with the size that has proved itself there. */
  private turn(): void {
    const on = this.wish && !this.tired && this.choice;
    if (on === this.swift) return;
    this.sizes[Number(this.swift)] = this.ratio;
    this.swift = on;
    this.good = this.sizes[Number(on)];
    this.grown = Infinity;
    this.calm = this.strain = this.seen = this.sum = this.late = 0;
    this.recall();
    this.lean = false;
    this.resize(this.good, Math.max(this.wait, SETTLE));
  }

  /** At every refresh, with its time in ms: is it time for the next picture? */
  due(t: number): boolean {
    this.listen(t - this.at);
    this.at = t;
    const since = t - this.drawn;
    if (since < (this.every - 0.5) * this.beat) return false;
    const waits = this.waits();
    const long = this.told && waits >= DEEP && waits * this.every * this.beat > QUEUE;
    if (long && this.holds && since < 250) return false;
    this.clear = waits < DEEP && !this.tardy(since) ? this.clear + 1 : 0;
    this.told ||= this.clear >= CLEAR;
    this.step = since;
    this.drawn = this.now = t;
    // After a pause, such as another tab, there is nothing to learn.
    if (since < 250) {
      this.past[this.count++ % MANY] = this.tardy(since) ? -since : since;
      this.judge(since, long ? waits : 0);
    }
    return true;
  }
  /** No size is smaller than one pixel for one of the page. */
  private get least(): number {
    return Math.min(1, this.most);
  }
  private tardy(since: number): boolean {
    return since > (this.every + 0.5) * this.beat;
  }
  /** How the last ten seconds looked: pictures a second, and the share of them that came late; nothing before there is a second of them. */
  get lately(): { rate: number; late: number } | null {
    let [n, late, sum] = [0, 0, 0];
    while (n < Math.min(this.count, MANY) && sum < BACK) {
      const gap = this.past[(this.count - ++n) % MANY];
      sum += Math.abs(gap);
      late += Number(gap < 0);
    }
    return sum < 1000 ? null : { rate: (1000 * n) / sum, late: late / n };
  }
  /** Refreshes from one picture to the next. */
  get every(): number {
    return this.calm || (this.swift ? 1 : Math.max(1, Math.floor(STEP / this.beat)));
  }

  /** The window may go to another screen. A busy page misses some refreshes, so long gaps prove little: only when all of them fit a slower screen. */
  private listen(gap: number): void {
    if (gap < 3 || gap > 60) return;
    this.gaps.push(gap);
    if (this.gaps.length < 60) return;
    const l = this.gaps.sort((a, b) => a - b).slice(2, -2);
    this.gaps = [];
    if (l[0] < this.beat * 0.9) this.beat = l[0];
    else if (l[0] > this.beat * 1.1 && l.every((g) => Math.abs(g / l[0] - Math.round(g / l[0])) < 0.1)) {
      // With a picture at every refresh it may as well be a page that misses every second one. Without them the screen can be heard.
      if (this.swift) this.giveUp();
      else this.beat = l[0];
    }
    // It was the screen after all, some ten seconds say so: then there is nothing to rest from.
    this.slower = this.tired && this.screen * 2 > STEP && this.took < this.screen * 0.4 ? this.slower + 1 : 0;
    if (this.slower >= 10) {
      this.rests = 0;
      this.rest = REST;
    }
  }
  private judge(since: number, waits: number): void {
    this.heavyFor -= since;
    this.grown += since;
    if (this.rests > 0 && (this.rests -= since) <= 0) this.turn();
    if ((this.wait -= since) > 0) return;
    const plan = this.every * this.beat;
    const least = this.least;
    // What the page itself made late does not get better by fewer pixels. With half the time for each it often only waits for the card.
    const slow = this.tardy(since) && (this.swift || this.took < plan * 0.8);
    // While many wait, their number tells more than those that come late.
    this.rush = this.rush * (1 - FADE) + Number(slow && !waits);
    if (this.grown < SOON && this.rush > ENOUGH && this.ratio > this.good) return this.shrink(this.good);
    const heavy = this.overdone(since, waits, plan);
    if (heavy && this.ratio > least) {
      this.told = false;
      this.clear = 0;
      return this.shrink(Math.max(least, this.grown < SOON ? Math.min(this.ratio * heavy, this.good) : this.ratio * heavy));
    }
    this.holds ||= heavy > 0;
    this.seen++;
    this.sum += slow || since < plan ? since : plan;
    this.late += Number(slow);
    if (this.seen < (this.swift ? 2 * LOOK : LOOK)) return;
    const [share, mean] = [this.late / this.seen, this.sum / this.seen];
    this.seen = this.sum = this.late = 0;
    this.often += (share - this.often) * 0.12;
    this.smooth = share > 0.03 ? 0 : this.smooth + 1;
    if (this.smooth > 2) this.holds = false;
    if (this.swift && (this.strain = Math.max(0, this.strain + (share > LATE && this.ratio <= least ? 1 : -0.5))) >= STRAIN) {
      if (this.lean) return this.giveUp();
      this.lean = true;
      this.strain = 0;
      return this.resize(this.ratio, SETTLE);
    }
    if ((share > LATE || this.often > (this.grown < SOON ? FIRST : OFTEN) * (this.swift ? EASY : 1)) && this.ratio > least) {
      // Twice the time for a picture means twice too many pixels. A little less again leaves room for a busier view.
      const to = this.ratio * clamp(Math.sqrt(plan / mean) * 0.96, 0.6, 0.94);
      this.shrink(Math.max(least, this.grown < SOON ? Math.min(to, this.good) : to));
    } else if (share > 0.15 && !this.calm && !this.swift) {
      // Nothing smaller is left. One step slower and even is better than now this and now that, unless it costs too much.
      const n = Math.ceil(mean / this.beat - 0.1);
      if (n > this.every && n * this.beat < mean * CALM) this.calm = n;
      this.heavyFor = NEVER / 3;
      this.resize(this.ratio, SETTLE);
    } else if (this.smooth >= SMOOTH) {
      const next = Math.min(this.most, this.ratio * (this.heavy === Infinity ? 1.12 : 1.06));
      if (this.calm) {
        if (this.heavyFor <= 0) this.calm = 0;
      } else if (next > this.ratio && (next < this.heavy * ROOM || this.heavyFor <= 0)) {
        // It has gone past that size and stayed there: it is not too heavy any more.
        if (this.ratio >= this.heavy) this.heavy = this.tops[Number(this.swift)] = Infinity;
        this.good = this.ratio;
        this.grown = 0;
        this.resize(next, 250);
      }
      this.smooth = 0;
    }
  }
  /** How much smaller a picture has to be so that none waits any more, or 0 if the card keeps up. `waits`: so many are in the queue, if that is long. */
  private overdone(since: number, waits: number, plan: number): number {
    const { behind: l } = this;
    if (!waits || since > 4 * plan) l.length = 0;
    if (!waits) return 0;
    l.push([waits, since]);
    if (l.length > Math.ceil(HELD / plan)) l.shift();
    for (const [ms, least] of [[SOONER, NEARLY], [HELD, 0]]) {
      const n = Math.ceil(ms / plan);
      const last = l.slice(-n);
      // Or it gets shorter by itself.
      if (last.length < n || waits < Math.max(...last.map(([w]) => w)) - 1) continue;
      const took = last.slice(1).reduce((sum, [, gap]) => sum + gap, 0);
      const done = (plan * (last[0][0] + n - 1 - waits)) / took;
      if (done > least) return clamp(Math.sqrt(done), 0.6, LESS);
    }
    return 0;
  }
  /** This size is too heavy. */
  private shrink(to: number): void {
    this.heavy = this.tops[Number(this.swift)] = this.ratio;
    this.heavyFor = this.again = this.grown < SOON ? Math.min(NEVER, this.again * 2) : AGAIN;
    this.resize(to, SETTLE);
  }
  private resize(to: number, wait: number): void {
    if (to !== this.ratio) this.holds = false;
    this.ratio = to;
    this.wait = wait;
    this.behind.length = 0;
    this.smooth = this.often = this.rush = this.seen = this.sum = this.late = 0;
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
