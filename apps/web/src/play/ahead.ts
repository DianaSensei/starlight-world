import type { Mirror, PlayerView } from '@starlight/net';
import { add, addScaled, clamp, idleInput, isWheel, LEGS, norm, onIce, PLAYER_STAND, qConj, rotate, RUN, scale, STEP_UP, sub, v3, WALK, weightOf, type PlayerInput, type ResourceNode, type Terrain, type Vec } from '@starlight/sim';
import { holds } from '../view/tug';
import type { Link } from './link';
import { myLion } from './lion';
import { Soften } from './soften';
import { bump, covered, floorAt, type Floor } from './solid';

/** Which way one looks is told so often, s. */
const SAYS = 0.033;
/** No news is ever later than that, s; on a worse line a part of the wait stays. */
const MOST = 0.5;
/** An input that came through quickly tells for so long how fast the line can be, s. */
const TELLS = 3;
/** On a machine that goes faster than the first of these the guess stays on board; it may leave it again when that is slower than the second, m/s. */
const GOES = 1.2;
const RESTS = 0.5;
/** So far below the feet that is still looked for: over a rail and in a hop the bean is on board, m. */
const BELOW = 2.5;
/** When the legs take over or let go, or the news has left such a machine, the picture goes over to where the bean is by that, softly, 1/s. */
const YIELDS = 7;
/** The edge that keeps the guess on board is found by halving a step so often. */
const HALVES = 4;
/** The spring in the legs brings the body up to a new height at this rate, and in the air a wrong height is put right at that, 1/s. */
const RISES = 14;
const DRIFTS = 5;
/** So much higher or lower the guess may be for every metre that it is ahead. */
const CLIMBS = 4;
/** Going down no floor is faster than that, m/s. */
const STEEP = 8;
/** A fall that the news lags behind by more than this is none, m, if it is slower there by so much as well, m/s: a deep one that began a little later there is as fast. */
const WRONG = 0.45;
const SLOWER = 3;
/** A guess that begins goes over the way it has behind it in such steps, s. */
const STRIDE = 1 / 120;
/** The way ahead is felt in such steps, m. */
const STEP = 0.3;
const TOES = 0.36;
/** So wide is a foot: with that much of it over an edge it still stands. */
const SOLE = 0.17;

/** Where the model has been: when, and how far the legs alone and with all that holds them up would have brought it by then. */
interface Mark {
  t: number;
  x: number;
  z: number;
  lx: number;
  lz: number;
}
/** Where the guess ends: how far off, how much higher the floor is there and how high it lies, and whether something stood in the way or the floor ended. */
interface Way {
  x: number;
  z: number;
  /** Null while the news or the picture has no floor under it. */
  rise: number | null;
  floor: number | null;
  stops: boolean;
  edge: boolean;
}

/** A hop or a fall in the picture that is ahead of the news. */
interface Fly {
  at: number;
  /** How fast upwards it began, m/s, and how much higher than the floor of the news. */
  up: number;
  from: number;
  /** The height it began at in the picture, for one that began on the floor. */
  y0?: number;
  /** The height of the news when that had come to where it began. */
  told?: number;
  /** When it was over, and on which floor. */
  over?: number;
  floor?: number;
  /** The one before: the news may still tell of that. */
  was?: Fly;
}

/** Whether the news has the feet on the floor. */
const down = (at: Vec, under: Floor | null, stood: boolean): boolean => stood && !!under && at.y - under.y < PLAYER_STAND + 0.12;
/** Whether nothing but its own legs moves the own bean. */
function walks(m: Mirror, p: PlayerView): boolean {
  return !(p.seated || p.held || p.lifting || p.haul || p.rope || p.glide || p.roll || p.swim || p.dive || p.rides || p.flies || p.soapy || p.sticky || p.away) && !holds(m.pull, p.id) && !myLion(m) && !onIce(p.track.p.x, p.track.p.z);
}

/**
 * In a shared town news of the own bean is late: what a key does goes to the server and back, and the picture waits a little more so that it
 * never stutters. Nobody minds that of others, but the own legs have to answer at once. So the own bean is shown where it will be once the server
 * has heard all that the keys have said: as far ahead of the news as its legs carry it in that time, by the same law as there.
 */
export class Ahead {
  private n = 0;
  private readonly sent = new Map<number, number>();
  private input: PlayerInput = idleInput();
  /** When the jump key went down without a hop so far. */
  private asked = -9;
  private said = 0;
  /** When news came, and by how much the clock of the town was past the moment the input it knows of had gone out. */
  private readonly trips: [at: number, off: number][] = [];
  private news = 0;
  private stood = false;
  private late = 0;
  /** The legs move the bean, and the picture shows the guess. */
  private on = false;
  private readonly v = v3();
  /** What holds the bean up or carries it on, for a bean that walks, m/s. */
  private readonly drag = v3();
  /** What the news did that the guess had not told by then, and how fast the picture goes by all of that, m/s. */
  private readonly extra = v3();
  private by = v3();
  private readonly way: Mark[] = [];
  /** The bean in the news a picture ago, and seen from the machine it stood on. */
  private last: Vec | null = null;
  private deck: { con: number; g: number; at: Vec } | null = null;
  /** The machine under the feet, and whether that carries the bean along. */
  private bed: { con: number; g: number; at: Vec; p: Vec } | null = null;
  private aboard = false;
  /** How fast the bean in the news goes on its floor, m/s, and whether that was the same a picture ago. */
  private readonly pace = v3();
  private knows = false;
  /** How fast that floor goes, m/s. */
  private tow = v3();
  /** Where the picture is, seen from the news, m, and how fast that changes, m/s. */
  private gap = v3();
  private slip = v3();
  /** The same from where it is on its way to, since the guess began or ended. */
  private off = v3();
  private pull = v3();
  private readonly soften = new Soften();
  /** The news has it on the edge of something, with its middle out over the side. */
  private rim = false;
  private rise = 0;
  private fly: Fly | null = null;
  /** The news has it in the air, but not in free fall. */
  private floats = false;
  private face = 0;

  /** What keys and stick ask of the body goes to the town: at once when that changes, or else every now and then, for where it looks. */
  say(link: Link, input: PlayerInput, now: number): void {
    const { input: old } = this;
    const same = old.jump === input.jump && old.run === input.run && old.slow === input.slow && old.roll === input.roll && old.drive.fwd === input.drive.fwd && old.drive.turn === input.drive.turn;
    if (link.online && same && now - this.said < SAYS) return;
    this.said = now;
    link.send({ t: 'input', input, n: link.online ? this.goes(input, now) : undefined });
  }
  /** An input goes out; tells its number. */
  goes(input: PlayerInput, now: number): number {
    if (input.jump && !this.input.jump) this.asked = now;
    this.input = input;
    this.sent.set(++this.n, now);
    if (this.sent.size > 200) this.sent.delete(this.sent.keys().next().value!);
    return this.n;
  }
  /** Moves the own bean in the picture ahead of the news. `now`: the clock of the pictures, s. */
  frame(m: Mirror, terrain: Terrain, nodes: readonly ResourceNode[], now: number, dt: number): void {
    const p = m.players.get(m.you);
    if (!p || dt <= 0) return this.forget();
    this.hear(m, p, now);
    const at = { ...p.track.p };
    const under = this.below(m, terrain, at, this.fly ? 6 : this.aboard ? BELOW : 0.9);
    const rode = this.aboard;
    this.ride(m, at, under, dt);
    // The town has put it somewhere else: that is no pace.
    if (!this.last || Math.hypot(at.x - this.last.x, at.y - this.last.y, at.z - this.last.z) > 3) this.forget();
    const { deck } = this;
    const { moved, carried } = this.since(m, at, under);
    // On another floor than a picture ago it is not known yet how fast it goes there.
    const same = deck?.con === this.deck?.con && deck?.g === this.deck?.g;
    const climbs = this.last ? (at.y - this.last.y) / dt : 0;
    for (const a of ['x', 'z'] as const) this.pace[a] += (moved[a] / dt - this.pace[a]) * (this.knows ? 1 - Math.exp(-dt / 0.05) : 1);
    // Whoever comes down on a cart that goes is as fast as before, but no longer on the floor below the feet.
    const tow = scale(carried, 1 / dt);
    if (!this.knows) this.shift(sub(this.tow, tow));
    this.tow = tow;
    this.knows = same;
    this.last = { ...at };
    const free = walks(m, p) && this.trips.length > 0;
    // Water or a rope may have it now. And who leaves a cart at speed flies on with it, from where it is by then and not from where the picture has it:
    // from there on the news knows better. The guess begins with the feet on the floor in the news, too: that it has come down is told before it does.
    const on = free && (this.on ? !rode || !!this.bed : same && down(at, under, this.stood));
    const turned = on !== this.on;
    if (turned) this.anew();
    if (turned && on) this.begin(m, p, now, dt, climbs);
    const to = on ? this.guess(m, terrain, nodes, p, at, under, { moved, carried, climbs }, now, dt) : v3();
    this.on = on;
    // Not all at once: the picture keeps the pace it had and comes over from there.
    const goes = on ? sub(this.v, this.pace) : v3();
    if (turned) [this.off, this.pull] = [add(sub(this.gap, to), scale(goes, dt)), sub(this.slip, goes)];
    const e = Math.exp(-YIELDS * dt);
    const c = add(this.pull, scale(this.off, YIELDS));
    [this.off, this.pull] = [scale(add(this.off, scale(c, dt)), e), scale(sub(this.pull, scale(c, YIELDS * dt)), e)];
    const gap = add(to, this.off);
    this.slip = scale(sub(gap, this.gap), 1 / dt);
    this.gap = gap;
    if (on || free) this.turn(p, dt);
    else this.face += Math.atan2(Math.sin(p.faceNow - this.face), Math.cos(p.faceNow - this.face)) * Math.min(1, dt * YIELDS);
    const there = !on && Math.hypot(gap.x, gap.y, gap.z) + Math.hypot(this.slip.x, this.slip.y, this.slip.z) * 0.1 < 0.01;
    this.show(m, p, at, free, there);
  }
  /** Where the bean is once the town has heard all the keys, seen from the news. */
  private guess(m: Mirror, terrain: Terrain, nodes: readonly ResourceNode[], p: PlayerView, at: Vec, under: Floor | null, { moved, carried, climbs }: { moved: Vec; carried: Vec; climbs: number }, now: number, dt: number): Vec {
    const { late } = this;
    this.walk(m, p, now, dt, moved);
    if (!this.aboard) this.hop(now, at.y);
    // As far as the legs go while the news is on its way.
    const was = this.mark(now - late);
    const here = this.way[this.way.length - 1];
    const far = v3(here.x - was.x, 0, here.z - was.z);
    const up = this.high(now) - this.high(now - late);
    const r = this.feel(m, terrain, nodes, p, at, far, under, up);
    const { soften } = this;
    // Down a slope that gets steeper and steeper the feet lose the floor where the guess had them on it: then it falls on from there.
    if (this.stood) this.floats = false;
    const lost = !r.edge && !this.aboard && !this.floats && under === null && !this.stood && climbs < 0 && soften.rises < -1;
    if ((r.edge || lost) && !this.fly) this.fly = { at: now, up: clamp(soften.rises, -STEEP, 0), from: 0, y0: at.y + this.rise + (lost ? (soften.rises - climbs) * dt : 0) };
    const { fly } = this;
    const to = v3(at.x + r.x, at.y + up, at.z + r.z);
    // On its way to where a hop began, the news still climbs or goes down there: that is behind the picture.
    if (fly?.y0 !== undefined && now - late < fly.at) this.rise = clamp(fly.y0 - at.y, -1.5, 1.5);
    else this.rise += ((fly ? 0 : r.rise ?? this.rise * 0.8) - this.rise) * (1 - Math.exp(-dt * (fly && fly.over === undefined ? DRIFTS : RISES)));
    to.y += this.rise;
    if (fly) this.land(fly, to, r.floor, at, under, now);
    if (fly) this.check(fly, to, at, climbs, now);
    const leaps = fly?.at === now ? fly.up : fly?.over === now ? 0 : undefined;
    return sub(soften.step(to, carried, this.by, r.stops, dt, leaps), at);
  }
  /** All that is known of speeds holds for another floor from now on. */
  private shift(d: Vec): void {
    for (const v of [this.drag, this.extra, this.soften.went]) for (const a of ['x', 'z'] as const) v[a] += d[a];
  }
  private forget(): void {
    this.last = this.deck = null;
    this.on = this.knows = false;
    [this.gap, this.slip, this.off, this.pull, this.tow] = [v3(), v3(), v3(), v3(), v3()];
    Object.assign(this.pace, v3());
    this.anew();
  }
  /** Nothing is left of the last guess. */
  private anew(): void {
    this.way.length = 0;
    this.fly = null;
    this.rise = 0;
    this.soften.forget();
    for (const v of [this.v, this.drag, this.extra]) Object.assign(v, v3());
  }
  /** The town has the bean on its legs already, and at a pace: from there on they have gone as the keys say, for as long as the news was on its way. */
  private begin(m: Mirror, p: PlayerView, now: number, dt: number, climbs: number): void {
    const { v, way, pace, late } = this;
    // Whoever gets up from a seat is put beside it, and that is no run either.
    Object.assign(pace, scale(pace, Math.min(1, RUN / Math.max(1e-6, Math.hypot(pace.x, pace.z)))));
    Object.assign(v, pace);
    const from = now - late;
    let [x, z] = [0, 0];
    way.push({ t: from - 0.1, x: -v.x * 0.1, z: -v.z * 0.1, lx: -v.x * 0.1, lz: -v.z * 0.1 }, { t: from, x, z, lx: x, lz: z });
    const n = Math.floor((late - dt) / STRIDE);
    for (let i = 1; i <= n; i++) {
      this.push(m, p, false, STRIDE);
      x += v.x * STRIDE;
      z += v.z * STRIDE;
      way.push({ t: from + i * STRIDE, x, z, lx: x, lz: z });
    }
    this.soften.forget(v, climbs);
  }

  /** How late the picture is behind the keys. The quickest way of an input there tells how far the two clocks are apart. */
  private hear(m: Mirror, p: PlayerView, now: number): void {
    const { trips, sent } = this;
    if (m.time !== this.news) {
      if (m.time < this.news) trips.length = 0;
      this.news = m.time;
      this.stood = p.grounded;
      const gone = sent.get(m.heard);
      if (gone !== undefined) trips.push([now, m.time - gone]);
      for (const n of sent.keys()) if (n < m.heard) sent.delete(n);
    }
    while (trips.length > 1 && trips[0][0] < now - TELLS) trips.shift();
    if (!trips.length) return;
    const late = clamp(now + Math.min(...trips.map((t) => t[1])) - m.shown, 0, MOST);
    this.late += Math.abs(late - this.late) > 0.2 ? late - this.late : (late - this.late) * 0.05;
  }
  /** The floor that the news has the feet on. At an edge that is not below the middle of the bean. */
  private below(m: Mirror, terrain: Terrain, at: Vec, down: number): Floor | null {
    const mid = floorAt(m, terrain, at, down);
    const f = this.stood ? this.sole(m, terrain, at, at.y - PLAYER_STAND, down, mid) : mid;
    this.rim = f !== mid;
    return f;
  }
  /** What holds up feet at some height: with a part of the sole over an edge they still stand. */
  private sole(m: Mirror, terrain: Terrain, at: Vec, feet: number, down: number, mid = floorAt(m, terrain, at, down)): Floor | null {
    if (mid && mid.y > feet - 0.15) return mid;
    let best = mid;
    for (let k = 0; k < 8; k++) {
      const f = floorAt(m, terrain, v3(at.x + Math.sin((k * Math.PI) / 4) * SOLE, at.y, at.z + Math.cos((k * Math.PI) / 4) * SOLE), down);
      if (f && f.y < feet + 0.15 && f.y > (best?.y ?? feet - 0.3)) best = f;
    }
    return best;
  }
  /** Finds the machine under the feet, and whether it is fast enough to carry whoever leaves it to another place than the picture would have thought. */
  private ride(m: Mirror, at: Vec, under: Floor | null, dt: number): void {
    const { bed } = this;
    const on = this.treads(under);
    const b = on?.con.bodies.get(on.part.g);
    const was = bed && m.cons.get(bed.con)?.bodies.get(bed.g);
    if (bed && was) {
      const p = add(was.p, rotate(was.q, bed.at));
      const pace = Math.hypot(p.x - bed.p.x, p.y - bed.p.y, p.z - bed.p.z) / dt;
      if (b && pace > GOES) this.aboard = true;
      else if (b && pace < RESTS) this.aboard = false;
    }
    // Both feet in the air change nothing: most hops end where they began.
    if (!b && under && this.stood) this.aboard = false;
    this.bed = on && b ? { con: on.con.id, g: on.part.g, at: rotate(qConj(b.q), sub(at, b.p)), p: at } : null;
  }
  /** The part of a machine that takes along who is on it. A wheel turns away below the feet: how it throws them off is learned from the news. */
  private treads(under: Floor | null): Floor['on'] {
    return under?.on?.con.live && !isWheel(under.on.part.kind) ? under.on : undefined;
  }
  /** How far the bean in the news has come since the last picture on the floor it stands on, and how far that has carried it. */
  private since(m: Mirror, at: Vec, under: Floor | null): { moved: Vec; carried: Vec } {
    const { deck, last } = this;
    const body = deck && m.cons.get(deck.con)?.bodies.get(deck.g);
    const from = deck && body ? add(body.p, rotate(body.q, deck.at)) : last ?? at;
    const on = this.treads(under);
    const b = on?.con.bodies.get(on.part.g);
    this.deck = on && b ? { con: on.con.id, g: on.part.g, at: rotate(qConj(b.q), sub(at, b.p)) } : null;
    return { moved: sub(at, from), carried: last ? sub(from, last) : v3() };
  }
  /** The legs get up to the pace that the keys ask for, by the law of the town. */
  private push(m: Mirror, p: PlayerView, air: boolean, dt: number): void {
    const { v, input: i } = this;
    const drive = Math.min(1, Math.hypot(i.mx, i.mz));
    const it = p.carry ? m.items.get(p.carry) : undefined;
    const load = it ? clamp(1 - weightOf(it) / 90, 0.6, 1) : 1;
    const speed = (i.slow ? LEGS.slow : i.run ? RUN : WALK) * load;
    const dx = i.mx * speed - v.x;
    const dz = i.mz * speed - v.z;
    const k = air && drive < 0.05 ? 0 : Math.min(1, ((air ? LEGS.steers : LEGS.grips) * dt) / Math.max(1e-6, Math.hypot(dx, dz)));
    v.x += dx * k;
    v.z += dz * k;
  }
  /** They take their step, and what they do not know of is learned from the news. */
  private walk(m: Mirror, p: PlayerView, now: number, dt: number, moved: Vec): void {
    const { v, drag, extra, way, late } = this;
    this.push(m, p, this.fly ? this.fly.over === undefined : !this.stood, dt);
    const old = this.mark(now - late - dt);
    const then = this.mark(now - late);
    const did = v3((then.lx - old.lx) / dt, 0, (then.lz - old.lz) / dt);
    const slow = 1 - Math.exp(-dt / 0.08);
    drag.x += (moved.x / dt - did.x - drag.x) * slow;
    drag.z += (moved.z / dt - did.z - drag.z) * slow;
    // That counts for as long as the legs still go the way they went then.
    const pace = did.x * did.x + did.z * did.z;
    const same = pace > 0.25 ? clamp((v.x * did.x + v.z * did.z) / pace, 0, 1) : 0;
    const here = way[way.length - 1] ?? { t: now, x: 0, z: 0, lx: 0, lz: 0 };
    const goes = addScaled(v, drag, same);
    way.push({ t: now, x: here.x + goes.x * dt, z: here.z + goes.z * dt, lx: here.lx + v.x * dt, lz: here.lz + v.z * dt });
    // Pushed by a cart the bean gets on without its legs.
    extra.x += (moved.x / dt - (then.x - old.x) / dt - extra.x) * slow;
    extra.z += (moved.z / dt - (then.z - old.z) / dt - extra.z) * slow;
    this.by = add(goes, extra);
    while (way.length > 2 && way[1].t < now - MOST - 0.1) way.shift();
  }
  /** Turns as fast as the town turns it. */
  private turn(p: PlayerView, dt: number): void {
    const { input: i } = this;
    const drives = Math.hypot(i.mx, i.mz) > 0.1;
    const to = drives ? Math.atan2(i.mx, i.mz) : p.carry ? i.yaw : this.face;
    this.face += Math.atan2(Math.sin(to - this.face), Math.cos(to - this.face)) * Math.min(1, dt * (drives ? 14 : 9));
  }
  private mark(t: number): Mark {
    const { way } = this;
    let i = way.length - 1;
    while (i > 0 && way[i].t > t) i--;
    const [a, b] = [way[i], way[i + 1]];
    if (!a) return { t, x: 0, z: 0, lx: 0, lz: 0 };
    if (!b || t <= a.t) return a;
    const k = (t - a.t) / (b.t - a.t);
    return { t, x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, lx: a.lx + (b.lx - a.lx) * k, lz: a.lz + (b.lz - a.lz) * k };
  }
  /** A jump begins for a key that went down a moment ago: from the floor, on landing, or just behind an edge. */
  private hop(now: number, y: number): void {
    const { fly } = this;
    if (now - this.asked >= LEGS.early) return;
    if (fly ? fly.over === undefined && (fly.up > 0 || now - fly.at >= LEGS.late) : !this.stood) return;
    this.asked = -9;
    this.fly = { at: now, up: LEGS.jump, from: this.high(now), y0: fly ? undefined : y + this.rise, was: fly ? { ...fly, was: undefined } : undefined };
  }
  /** How much higher than the floor of the news the picture was at a moment, by its hops and falls. */
  private high(at: number, f: Fly | null | undefined = this.fly): number {
    if (!f) return 0;
    if (at < f.at) return f.was ? this.high(at, f.was) : f.from;
    const t = Math.min(at, f.over ?? at) - f.at;
    return f.from + f.up * t - (LEGS.falls * t * t) / 2;
  }
  /** Goes that way step by step, up and down with the floor, round what stands in the way and along walls, as the body does. */
  private feel(m: Mirror, terrain: Terrain, nodes: readonly ResourceNode[], p: PlayerView, at: Vec, far: Vec, under: Floor | null, up: number): Way {
    let hop = this.fly ? this.fly.over === undefined : !under;
    const to = v3(at.x, at.y, at.z);
    let left = far;
    // One that has come down in the picture is still in the air in the news: it has passed over whatever is lower than its floor.
    const landed = this.fly?.over === undefined ? undefined : this.fly.floor;
    let floor = landed === undefined ? under : { y: landed };
    let [stops, edge] = [false, false];
    // Hopping on board the feet are above the deck, which still goes along below them.
    const air = this.aboard && !this.stood && !hop;
    const moves = Math.hypot(far.x, far.z) > 1e-3;
    for (let i = 0; i < 14; i++) {
      const long = Math.hypot(left.x, left.z);
      if (long < 1e-3) break;
      const dir = scale(left, 1 / long);
      // The feet of a hop are off the ground: only what is as high as they are is in the way.
      const feet = edge && floor ? floor.y : hop || air || !floor ? at.y + up - PLAYER_STAND : floor.y;
      const foot = (q: Vec): Floor | null => (air ? floorAt(m, terrain, v3(q.x, at.y, q.z), BELOW) : this.stair(m, terrain, q, dir, feet));
      const step = Math.min(long, STEP);
      const hit = bump(m, terrain, nodes, v3(to.x, feet, to.z), dir, step, p);
      let goes = hit ? Math.min(step, hit.d) : step;
      let next = addScaled(to, dir, goes);
      if (!hop) {
        let f = foot(next);
        if (this.aboard && !this.keeps(f)) {
          // No farther than the edge. That is no wall: the picture runs on over it a little, as the news is about to do.
          let [on, over] = [0, goes];
          for (let k = 0; k < HALVES; k++) {
            const mid = (on + over) / 2;
            const g = foot(addScaled(to, dir, mid));
            if (this.keeps(g)) [on, f] = [mid, g];
            else over = mid;
          }
          Object.assign(to, addScaled(to, dir, on));
          return { ...this.gone(at, to, this.keeps(f) ? f : floor, air ? null : under), stops: this.input.slow, edge: false };
        }
        if (f) floor = f;
        else if (landed !== undefined) floor = { y: feet };
        else if (this.input.slow) return { ...this.gone(at, to, floor, under), stops: true, edge: false };
        else edge = hop = true;
      }
      Object.assign(to, { x: next.x, z: next.z });
      left = addScaled(left, dir, -goes);
      if (!hit || goes === step) continue;
      stops = true;
      const into = left.x * hit.n.x + left.z * hit.n.z;
      if (into < 0) left = addScaled(left, hit.n, -into);
    }
    // The news has its toes on the next step already, too.
    const base = under && moves && !edge ? this.stair(m, terrain, at, norm(far), under.y) ?? under : under;
    if (hop) floor = floorAt(m, terrain, v3(to.x, (edge && floor ? floor.y + PLAYER_STAND : at.y + up) + 0.3, to.z), 6);
    return { ...this.gone(at, to, floor, edge || air ? null : base), stops, edge };
  }
  /** Whether that floor belongs to the machine that carries the bean. */
  private keeps(f: Floor | null): boolean {
    return this.treads(f)?.con.id === this.bed?.con;
  }
  private gone(at: Vec, to: Vec, floor: Floor | null, under: Floor | null): Pick<Way, 'x' | 'z' | 'rise' | 'floor'> {
    // So near the news a whole step up or down is no news yet.
    const most = Math.min(1.5, Math.hypot(to.x - at.x, to.z - at.z) * CLIMBS);
    return { x: to.x - at.x, z: to.z - at.z, rise: floor && under ? clamp(floor.y - under.y, -most, most) : null, floor: floor?.y ?? null };
  }
  /** The floor at the next step; a ledge in front of the toes counts already, as it does for the legs. */
  private stair(m: Mirror, terrain: Terrain, at: Vec, dir: Vec, last: number): Floor | null {
    const high = last + STEP_UP + 0.1;
    const q = v3(at.x, high, at.z);
    const here = this.rim ? this.sole(m, terrain, q, last, STEP_UP + 0.7) : floorAt(m, terrain, q, STEP_UP + 0.7);
    const toes = floorAt(m, terrain, v3(at.x + dir.x * TOES, high, at.z + dir.z * TOES), STEP_UP + 0.7);
    return here && toes && toes.y > here.y && toes.y - last < STEP_UP && !covered(m, at.x + dir.x * TOES, at.z + dir.z * TOES, toes, high) ? toes : here;
  }
  /** A hop ends on the floor it comes down to, a little before the news of that is here. */
  private land(fly: Fly, to: Vec, floor: number | null, at: Vec, under: Floor | null, now: number): void {
    const stand = floor === null ? -Infinity : floor + PLAYER_STAND;
    const falls = fly.up - LEGS.falls * (now - fly.at) < 0;
    if (fly.over === undefined && falls && to.y <= stand) [fly.over, fly.floor] = [now, floor!];
    if (fly.over !== undefined) to.y = stand > -Infinity ? stand : to.y;
    // The town may not have let it jump.
    if (down(at, under, this.stood) && now - this.late > (fly.over ?? fly.at + 0.2) + 0.03) {
      this.fly = null;
      this.rise = to.y - at.y;
    }
  }
  /** Down a slope too steep for feet, or below something that carries it, the news falls slower than anything free: then it knows better. */
  private check(fly: Fly, to: Vec, at: Vec, climbs: number, now: number): void {
    const then = now - this.late;
    if (then < fly.at || fly.was || this.fly !== fly) return;
    fly.told ??= at.y;
    if (then - fly.at < 0.15 || at.y - fly.told - this.high(then) + fly.from < WRONG) return;
    if (climbs < (then < (fly.over ?? now) ? fly.up - LEGS.falls * (then - fly.at) : 0) + SLOWER) return;
    this.fly = null;
    this.floats = true;
    this.rise = to.y - at.y;
  }
  /** `there`: the picture is where the news is. */
  private show(m: Mirror, p: PlayerView, at: Vec, free: boolean, there: boolean): void {
    const { gap } = this;
    if (there) this.face = p.faceNow;
    else p.faceNow = this.face;
    if (free && !there) p.strides = Math.hypot(this.input.mx, this.input.mz) > 0.1;
    p.feet = there || !free ? undefined : this.fly ? this.fly.over !== undefined : this.stood;
    if (p.feet !== undefined) p.grounded = p.feet;
    if (there) return;
    Object.assign(p.track.p, add(at, gap));
    const it = p.carry ? m.items.get(p.carry) : undefined;
    if (it) Object.assign(it.track.p, add(it.track.p, gap));
  }
}
