import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mirror } from '@starlight/net';
import { add, addScaled, BUILDINGS, clamp, dist, dot, isMachine, norm, scale, smoothstep, sub, v3, type ResourceNode, type Terrain, type Vec, type WorldEvent } from '@starlight/sim';
import { Feet, Follow, Hang, Height, Spring } from './calm';
import { along, around, beside, floorUnder, free, groundOf, halt, indoors, lane, slides } from './lane';
import { pick } from './pick';

/** Heads of leaves: middle, half width and half height. */
interface Crown {
  at: Vec;
  r: number;
  h: number;
}
const CROWNS: readonly Crown[] = BUILDINGS.filter((b) => b.kind === 'banyan' || b.kind === 'blossom').map((b) => (b.kind === 'banyan' ? { at: v3(b.x, b.y + 5.7, b.z), r: 4.7, h: 2.4 } : { at: v3(b.x, b.y + 2.75, b.z), r: 1.75, h: 1.3 }));
/** Where the way back enters leaves that the lens would end up in; `max` when it does not. */
function leaves(nodes: readonly ResourceNode[], from: Vec, dir: Vec, max: number): number {
  let best = max;
  const test = (at: Vec, r: number, h: number): void => {
    const d = v3(from.x - at.x, ((from.y - at.y) * r) / h, from.z - at.z);
    if (Math.hypot(d.x, d.y, d.z) > max * (r / h) + r) return;
    const e = v3(dir.x, (dir.y * r) / h, dir.z);
    const a = e.x * e.x + e.y * e.y + e.z * e.z;
    const b = d.x * e.x + d.y * e.y + d.z * e.z;
    const c = d.x * d.x + d.y * d.y + d.z * d.z - r * r;
    const q = b * b - a * c;
    // A bean among the leaves itself has no way out of them.
    if (q <= 0 || c <= 0) return;
    const [t0, t1] = [(-b - Math.sqrt(q)) / a, (-b + Math.sqrt(q)) / a];
    if (t0 > 0 && t0 < best && t1 > max) best = t0;
  };
  for (const c of CROWNS) test(c.at, c.r, c.h);
  for (const n of nodes) if (n.mat === 'wood') test(v3(n.x, n.y + 2.45 * n.s, n.z), 1.6 * n.s, 1.3 * n.s);
  return best;
}

/** Usual width of the view up and down, rad. */
const FOV = 1.08;
/** Nearest place behind the bean, the usual and the furthest one, m. */
const NEAREST = 1.8;
const USUAL = 4.6;
const FURTHEST = 16;
/** A step of the wheel makes the way so much longer. */
const STEP = 1.17;
/** Going on through the eyes takes a turn of the wheel of its own: so long after the last one, s, and so much of a step, as fingers tremble. */
const RESTS = 0.35;
const PUSH = 0.5;
/** Or going on and on: so many steps more, when the lens has been at the nearest place for so long, s. Whoever holds a key down has time to let go. */
const INSIST = 3;
const LINGERS = 0.6;
/** The lens glides after the wheel, in and out alike, 1/s, and makes room for a machine in about this time, s. */
const GLIDES = 15;
const EASES = 0.35;
/** As soft as it gets, the view comes so much later than the hand, and the zoom than the wheel, s. */
const DRIFTS = 0.14;
const FLOATS = 0.2;
/** Something holds the lens so much nearer than it is wanted before the wheel counts from where it is, m. */
const HELD = 0.15;
/** The ground may lift the lens so far off the line of sight, m, before it has to come nearer: the head of the bean stays in the picture. */
const LIFTS = 0.5;
/** The lens comes in this much later than it is told to, s. */
const LAGS = 0.09;
/** From close behind the lens looks over the head, so much higher, m. */
const OVER = 0.42;

/** Over the shoulder and over the head the lens goes from one place to the other in about this time, s. */
const SHIFTS = 0.2;
/** Ground that lifts the lens and lets it go again does so in about this time, s; meanwhile the lens may come so much closer to it than usual, m. */
const BUMPS = 0.16;
/** The lens stays so high above the water, m. */
const AFLOAT = 0.32;
/** Whoever jumps in from high up goes down so far, m, or for a moment farther. The lens goes after it once it has stayed there so long, s. */
const SUNK = -2.6;
const STAYS = 0.6;
/** A bean stands so high above its feet, m, and falls so fast, m/s². */
const STANDS = 0.55;
const FALLS = 26;
/** In the water, too, it goes on down as long as it is faster than that, m/s. */
const SINKS = -2;
/** What brings the lens in sets off no faster than this, m/s². */
const STARTS = 250;
/** Where a wall gives the way free the lens goes back out, and gathers speed for that no faster than this, m/s². */
const LEAVES = 60;
/** What the lens asks of the sides of its way lies no further off that way than this, m. */
const ROOMY = 3;
/** The lens looks so far ahead of a bean in the air, s, and goes down after it by so much later. */
const TRAILS = 0.03;
const AHEAD = [0.04, 0.08, 0.12, 0.17, 0.23, 0.3, 0.38, 0.47, 0.57, 0.68];
const BRUSHES = 0.2;
/** While the hand turns the view, or the bean goes on, the lens sees walls coming so long before, s, up to so far round, rad, and looks every so many rad; it comes in fast at first and arrives slowly, the more so above 1. */
const SEES = 0.33;
const ROUND = 1.6;
const EVERY = 0.2;
const ARRIVES = 1.5;
/** A view that turns more slowly than that, rad/s, has time enough. */
const TURNING = 0.3;
/** A bean that is faster than that, m/s, takes the lens past walls just as well; it is slower than the hand, and the lens has time to arrive more softly. */
const PASSING = 1;
const GENTLY = 2;
/** Legs that push so much harder than the bean goes, m/s, are held up by something. */
const HELD_UP = 1.5;
/** Leaves come behind the bean all of a sudden and stop nobody: the lens leaves them in about this time, s. */
const RUSTLES = 0.3;

const lerpV = (a: Vec, b: Vec, t: number): Vec => v3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
/** It takes the lens so long up to a kite, s. */
const RISES = 0.8;

/** Camera behind the shoulder: the reticle is where hands and tools point. */
export class Eye {
  yaw = 2.6;
  pitch = -0.16;
  /** Wanted distance behind the bean; 0 looks through its eyes. */
  zoom = USUAL;
  /** How much more than usual the player wants to see to all sides. */
  wide = 1;
  /** How much further than usual a step of the wheel goes, and how softly the view follows, 0..1. */
  pace = 1;
  soft = 0;
  /** How much of what shakes and stretches the picture is shown, 0..1: blasts, landings, a wider view at speed. */
  stir = 0;
  readonly pos: Vec = v3(0, 5, 0);
  dir: Vec = v3(0, 0, 1);
  /** Distance along the ray to the bean, so tools skip what is behind it. */
  near = 0;
  /** The bean is under water, and the lens goes there with it. */
  diving = false;
  private sunk = 0;
  /** A cloth is over the eyes of the bean: the lens goes behind it, too, and stays there. */
  blind = false;
  shake = 0;
  /** A short pull closer, as a nod to something well done. */
  nod = 0;
  /** How many times closer the lens of the pocket camera brings things. */
  tele = 1;
  /** That camera looks back at whoever holds it. */
  self = false;
  /** Something else worth seeing, such as the hook of a crane for its driver: the view moves over to have both in it. */
  heed: Vec | null = null;
  /** How fast the legs push the bean, and which way, m/s. */
  legs: Vec = v3();
  /** From the bean to what stands still while it goes round in circles, m. */
  hub: Vec = v3();
  /** What the hand has turned and the view has not yet, rad. */
  private readonly owed = { yaw: 0, pitch: 0 };
  private readonly lean: Vec = v3();
  private dip = 0;
  private dipV = 0;
  private dist = USUAL;
  private mid = v3();
  /** How far out the zoom and what is added to it have come, and both of them, m. */
  private far = USUAL;
  private readonly more = new Spring(0);
  private goal = USUAL;
  /** Since the wheel rested: steps, and the zoom it began with. */
  private push = 0;
  private from = USUAL;
  /** How long the zoom has been at the nearest place, s. */
  private close = 0;
  private readonly focus: Vec = v3(0, 4, 0);
  private readonly height = new Height();
  private readonly feet = new Feet();
  private readonly hang = new Hang();
  private readonly after = new Follow();
  private started = false;
  private readonly lift = new Spring(0);
  private readonly side = new Spring(0);
  /** How far the ground lifts the lens off its line. */
  private readonly raise = new Spring(0);
  /** How much of its way leaves take from the lens, m. */
  private readonly shade = new Spring(0);
  /** How much of the shoulder walls leave room for, 0..1. */
  private room = 1;
  /** How fast the view turns, rad/s. */
  private turns = 0;
  private yaw0 = 2.6;
  /** How fast the bean goes, m/s, and how high it was. */
  private readonly goes: Vec = v3();
  private high = 0;
  /** How fast the lens comes in before a fall takes the bean out of sight, or a turn brings a wall, m/s; below 0 so fast it may go out. */
  private hasty = 0;
  /** How fast it goes out by itself, or in, below 0, m/s. */
  private outs = 0;
  /** Since the wheel was last turned, s. */
  private rests = 9;
  /** Field of view without the pocket camera, and how far its lens has come. */
  private base = FOV;
  private near1 = 1;

  constructor(private readonly cam: FreeCamera) {}

  /** The hand has gone so far, px of a mouse. */
  look(dx: number, dy: number): void {
    const k = 0.0023 / Math.max(1, this.tele);
    this.owed.yaw -= dx * k;
    this.owed.pitch -= dy * k;
    if (!this.soft) this.follow(1);
  }
  /** Turns the view by this part of what it owes the hand. */
  private follow(part: number): void {
    const { owed } = this;
    this.yaw += owed.yaw * part;
    this.pitch = clamp(this.pitch + owed.pitch * part, -1.45, 1.4);
    owed.yaw *= 1 - part;
    owed.pitch *= 1 - part;
  }
  /** `d`: steps of the wheel, out above 0; parts of one are fine. A step is small near the bean and large far away. */
  wheel(d: number): void {
    if (this.blind || !d) return;
    // With a wall behind the bean the lens is nearer than asked for: what counts is what the player sees.
    const held = this.zoom > 0 && this.goal - this.dist > HELD;
    const seen = held ? clamp(this.dist - this.more.at, NEAREST, this.zoom) : this.zoom;
    if (this.rests >= RESTS) [this.push, this.from] = [0, seen];
    this.rests = 0;
    this.push += d;
    if (this.zoom <= 0) {
      if (this.from <= 0 && this.push >= PUSH) this.zoom = NEAREST;
    } else if (d < 0) {
      const on = this.zoom <= NEAREST && (this.from <= NEAREST ? this.push <= -PUSH : this.push <= -INSIST && this.close > LINGERS);
      this.zoom = on || (held && this.from <= NEAREST && this.push <= -PUSH) ? 0 : Math.max(NEAREST, seen * STEP ** (d * this.pace));
      // What it took to get here does not count for the way on.
      if (this.zoom === NEAREST && this.close === 0) [this.push, this.close] = [0, 1e-3];
    }
    // Nor does it run up steps there that nobody sees, to leap out when the wall ends.
    else this.zoom = Math.min(held ? Math.max(USUAL, this.zoom) : FURTHEST, this.zoom * STEP ** (d * this.pace));
  }

  /** What happens nearby is felt, and seen in the picture. */
  feel(events: readonly WorldEvent[], you: number): void {
    const { pos } = this;
    for (const e of events) {
      if (e.t === 'land' && e.who === you) this.land(12);
      else if (e.t === 'deliver' && e.xu && Math.hypot(e.at.x - pos.x, e.at.z - pos.z) < 30) this.nod = 1;
      else if (e.t === 'star' && e.landed) this.shake = Math.max(this.shake, clamp(1.1 - Math.hypot(e.at.x - pos.x, e.at.z - pos.z) / 90, 0, 0.9));
      else if (e.t === 'boom') this.shake = Math.max(this.shake, clamp(1.4 - dist(e.at, pos) / 22, 0, 1));
    }
  }
  /** Knees give a little when the feet hit the ground. */
  land(speed: number): void {
    this.dipV -= Math.min(2.6, speed * 0.16) * this.stir;
  }

  /** Behind the menu: swings to and fro before a bean, which stands in the free part of the screen, right of the menu that ends at `edge`, px. */
  circle(terrain: Terrain, me: Vec, time: number, edge: number): void {
    const a = 0.55 + Math.sin(time * 0.13) * 0.35;
    const x = me.x + Math.sin(a) * 4.6;
    const z = me.z + Math.cos(a) * 4.6;
    Object.assign(this.pos, { x, y: Math.max(me.y + 0.7, terrain.ground(x, me.y + 1, z) + 0.4), z });
    const { cam } = this;
    cam.position.set(x, this.pos.y, z);
    const free = clamp(edge / innerWidth, 0, 0.8);
    const left = 4.6 * Math.tan(0.45) * (innerWidth / innerHeight) * (2 * Math.max(0.53, free + 0.38 * (1 - free)) - 1);
    cam.setTarget(cam.position.clone().set(me.x - Math.cos(a) * left, me.y + 0.55, me.z + Math.sin(a) * left));
    cam.fov = 0.9;
  }

  /** Is nothing that stands there for good between two places? */
  sees: (a: Vec, b: Vec) => boolean = () => true;

  /** `carrier`: construct the bean rides in; `extra`: more distance to see all of it. */
  update(m: Mirror, terrain: Terrain, nodes: readonly ResourceNode[], at: Vec, dt: number, extra: number, carrier: number, fast: number, building: boolean): void {
    const { heed, lean } = this;
    this.sees = (a, b) => {
      const hit = pick(m, terrain, nodes, a, norm(sub(b, a)), { max: dist(a, b) - 0.3, things: true });
      return !hit || hit.t === 'person';
    };
    this.follow(this.soft ? 1 - Math.exp(-dt / (this.soft * DRIFTS)) : 1);
    this.rests += dt;
    this.close = this.zoom > 0 && this.zoom <= NEAREST ? this.close + dt : 0;
    this.turns += ((this.yaw - this.yaw0) / Math.max(dt, 0.004) - this.turns) * Math.min(1, dt * 20);
    this.yaw0 = this.yaw;
    const k1 = Math.min(1, dt * 2.5);
    const far = heed ? Math.min(0.5, 6 / Math.max(1, dist(heed, at))) : 0;
    for (const a of ['x', 'y', 'z'] as const) lean[a] += ((heed ? heed[a] - at[a] : 0) * far - lean[a]) * k1;
    const aside = this.hang.step(at, m, this.dist, scale(this.dir, -Math.max(this.far, NEAREST)), dt, (a, b) => !indoors(a) && free([...m.cons.values()], a, b) === 1);
    const hub = scale(this.hub, smoothstep(0, NEAREST, this.dist));
    const slow = this.after.step(at, dt, carrier > 0);
    const want = v3(at.x + lean.x + aside.x + hub.x + slow.x, at.y + 0.42 + lean.y + aside.y, at.z + lean.z + aside.z + hub.z + slow.z);
    if (!this.started || Math.hypot(want.x - this.focus.x, want.y - this.focus.y, want.z - this.focus.z) > 8) {
      Object.assign(this.focus, want);
      this.started = true;
    }
    for (const a of ['x', 'z'] as const) this.goes[a] += (clamp((want[a] - this.focus[a]) / Math.max(dt, 0.004), -12, 12) - this.goes[a]) * Math.min(1, dt * 12);
    this.goes.y += (clamp((at.y - this.high) / Math.max(dt, 0.004), -25, 25) - this.goes.y) * Math.min(1, dt * 30);
    this.high = at.y;
    // Sideways the lens goes with the bean at once; up and down it stays calm.
    this.focus.x = want.x;
    this.focus.z = want.z;
    const air = this.feet.now(m);
    this.focus.y = this.height.step(want.y, this.dist, air, carrier > 0, dt, at.y);
    this.dir = v3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    const right = v3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    const eyes = this.blind || this.zoom <= 0;
    this.far += ((eyes ? 0 : this.zoom) - this.far) * (1 - Math.exp(-dt / (1 / GLIDES + this.soft * FLOATS)));
    this.more.to(eyes ? 0 : extra + this.hang.more, eyes ? 2 / GLIDES : EASES, dt);
    const goal = this.far + this.more.at < 0.03 ? 0 : this.far + this.more.at;
    const grown = Math.max(0, goal - this.goal);
    this.goal = goal;
    const wide = Math.max(goal, NEAREST);
    // Over the head while building, so floors run straight ahead of the feet; over the shoulder otherwise.
    const side = !carrier && !this.self ? (building ? 0.12 : clamp(wide * 0.13, 0.25, 0.55)) : 0;
    this.side.to(side, SHIFTS, dt);
    const up = this.self ? -0.42 : clamp(wide * 0.1, 0.12, 0.5) + (carrier ? 0.6 + extra * 0.05 : building ? 0.35 : 0);
    this.lift.to(up, SHIFTS, dt);
    const step = Math.min(dt, 0.03);
    this.dipV += (-this.dip * 260 - this.dipV * 24) * step;
    this.dip += this.dipV * step;
    const head = v3(this.focus.x, this.focus.y + 0.15, this.focus.z);
    const falls = air === 'hop' || (this.goes.y < SINKS && !!m.players.get(m.you)?.swim);
    const last = AHEAD[AHEAD.length - 1];
    // As far as the lens asks: to where it wants to be, from wherever the bean gets in the meantime.
    const near = around(m, at, wide + ROOMY + dist(at, this.focus) + Math.hypot(this.goes.x, this.goes.z, falls ? this.goes.y : 0) * last + (falls ? (FALLS * last * last) / 2 : 0), carrier);
    const room = Math.abs(this.side.at) > 1e-3 ? beside(near, head, this.dir, scale(right, this.side.at), Math.max(this.dist, 1)) : 1;
    this.room += (room - this.room) * (1 - Math.exp(-dt * (room < this.room ? 16 : 3)));
    const out1 = this.side.at * this.room;
    // The way of the lens, from the head back over the shoulder. All of it hangs on how far back the lens is, so there is nothing to jump to.
    const { focus, dir, dip } = this;
    const pivot = (d: number): Vec => {
      const out = smoothstep(0, 1.7, d);
      const over = this.self || carrier ? 0 : OVER * smoothstep(0, 0.7, d) * (1 - smoothstep(1.1, 2.6, d));
      return v3(focus.x + right.x * out1 * out, focus.y + dip + this.lift.at * out + over, focus.z + right.z * out1 * out);
    };
    const at0 = (d: number): Vec => addScaled(pivot(d), dir, -d);
    this.sunk = at.y > SUNK ? 0 : this.sunk + dt;
    const swims = !this.diving && this.sunk < STAYS;
    const ground = groundOf(terrain);
    // While the bean floats, the lens stays out of the water instead of cutting through its surface.
    const floor = (p: Vec): number => (swims ? Math.max(ground(p), AFLOAT) : ground(p));
    let now = 0;
    let soon = 0;
    let haste = -Infinity;
    if (goal > 0) {
      // The ground lifts the lens a little; further back the bean would leave the picture. Water lifts it as far as need be: a bean that dives in goes down below it.
      const into = (p: Vec): number => ground(p) - (swims ? Math.max(p.y, AFLOAT) : p.y) - LIFTS;
      const back = along(at0, into, goal);
      const halts = halt(near, head, this.goes, last);
      const l = lane(near.filter((c) => c.anchored || !isMachine(c.parts)), head, at0, back, clamp(this.turns * LAGS, -0.4, 0.4), this.goes, this.turns, halts);
      // Whoever has gone over the edge of a wall is behind it soon. The lens has to have come in by then, and does so as slowly as the time allows.
      if (falls) for (const t of AHEAD) {
        const by = v3(this.goes.x * Math.min(t, halts), 0, this.goes.z * Math.min(t, halts));
        const lands = floorUnder(near, terrain, v3(at.x + by.x, at.y, at.z + by.z)) + STANDS;
        const s = Math.max(0, t - TRAILS);
        by.y = Math.min(0, Math.max(at.y + this.goes.y * s - (FALLS * s * s) / 2, lands) + 0.42 - this.focus.y);
        haste = Math.max(haste, (this.dist - l.ahead(by, along((d) => add(at0(d), by), into, goal))) / t);
      }
      // Legs that are held up by a wall push the bean round the corner of it, faster than it goes now.
      const { legs, goes } = this;
      const pace = Math.hypot(goes.x, goes.z);
      const hard = carrier ? 0 : Math.hypot(legs.x, legs.z);
      const held = hard > PASSING && Math.hypot(legs.x - goes.x, legs.z - goes.z) > HELD_UP;
      const spins = Math.abs(this.turns);
      if (spins > TURNING || pace > PASSING || held) {
        const arrives = spins > TURNING ? ARRIVES : GENTLY;
        const most = Math.min(SEES, ROUND / spins);
        const n = Math.max(4, Math.ceil((most * spins) / EVERY));
        const times = Array.from({ length: n }, (_, i) => most * ((i + 1) / n) ** (n > 5 ? 1 : 1.5));
        // Only walls count here, too: over ground that rises the lens goes up.
        slides(near, head, held ? scale(legs, (hard + pace) / 2 / hard) : goes, times).forEach((by, i) => {
          haste = Math.max(haste, (arrives * (this.dist - l.ahead(by, goal, this.turns * times[i]))) / times[i]);
        });
      }
      const crown = leaves(nodes, head, scale(dir, -1), back);
      // Only walls stop it at once: where the ground rises all of a sudden it goes up over that first.
      now = l.now < back ? l.now : goal;
      soon = Math.min(l.soon, back - this.shade.to(back - crown, RUSTLES, dt));
    }
    // Where there is room the lens goes out as fast as the wheel, and never lags behind it.
    this.dist += clamp(soon - this.dist, 0, grown);
    // For what comes nearer there is time to make room, but never does the lens stand in a wall.
    this.hasty = Math.min(haste, Math.max(0, this.hasty) + STARTS * dt);
    const was = this.dist;
    // What only the sides feel is no reason to set off with a jerk either: the wall itself is not there yet.
    const wants = (soon - was) * (1 - Math.exp(-dt * (soon < was ? 1 / LAGS : 4.5)));
    // On its way in it does not stop with a jerk, either, when nothing comes after all.
    const most = this.outs < 0 ? Math.min(LEAVES * dt, this.outs + STARTS * dt) : this.outs + LEAVES * dt;
    this.dist += Math.min(-this.hasty * dt, clamp(wants, (Math.min(0, this.outs) - STARTS * dt) * dt, most * dt));
    this.dist = Math.max(0, Math.min(this.dist, now));
    this.outs = (this.dist - was) / Math.max(dt, 0.004);
    const p = at0(this.dist);
    this.mid = lerpV(focus, pivot(this.dist), 0.5);
    const need = floor(p) - p.y;
    // A bank or a rock under the lens is a slope for it, not a kerb.
    if (this.dist < 0.3) this.raise.put(Math.max(0, need));
    else if (this.raise.to(Math.max(0, need), BUMPS, dt) < need - BRUSHES) this.raise.at = need - BRUSHES;
    p.y += this.raise.at;
    if (this.diving) p.y = Math.min(p.y, at.y < -0.7 ? -0.25 : p.y);
    else if (!swims && Math.abs(p.y) < 0.2) p.y = p.y > 0 ? 0.2 : -0.2;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const k = this.shake * this.shake * 0.35 * this.stir;
    this.pos.x = p.x + (Math.random() - 0.5) * k;
    this.pos.y = p.y + (Math.random() - 0.5) * k;
    this.pos.z = p.z + (Math.random() - 0.5) * k;
    this.near = Math.max(0, dot(sub(pivot(this.dist), p), dir)) * 0.92;
    this.cam.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.cam.setTarget(new Vector3(this.pos.x + this.dir.x, this.pos.y + this.dir.y, this.pos.z + this.dir.z));
    this.nod = Math.max(0, this.nod - dt * 1.1);
    const fov = FOV * this.wide + this.stir * (clamp(fast / 60, 0, 0.22) - 0.13 * Math.sin(Math.min(1, this.nod) * Math.PI));
    this.near1 += (this.tele - this.near1) * Math.min(1, dt * 14);
    this.base += (fov - this.base) * Math.min(1, dt * 4);
    this.cam.fov = 2 * Math.atan(Math.tan(this.base / 2) / this.near1);
  }
  /** Somewhere in the sky to look from for a while, how far the lens has gone there, 0..1, and the place itself. */
  private aloft = 0;
  private there: { from: Vec; to: Vec } | null = null;
  /** After everything else in a frame: takes the lens to a place that something else has the view from, and back when that is no longer wanted. */
  borrow(place: { from: Vec; to: Vec } | null, dt: number): void {
    this.there = place ?? this.there;
    this.aloft = clamp(this.aloft + (place ? dt : -dt) / RISES, 0, 1);
    if (!this.there || !this.aloft) return void (this.there = null);
    const { from, to } = this.there;
    const u = smoothstep(0, 1, this.aloft);
    const { pos } = this;
    Object.assign(pos, lerpV(pos, from, u));
    const d = norm(sub(to, pos));
    const at = lerpV(this.dir, d, u);
    this.cam.position.set(pos.x, pos.y, pos.z);
    this.cam.setTarget(new Vector3(pos.x + at.x, pos.y + at.y, pos.z + at.z));
  }
  /** How much a wall behind the bean takes of the room that the lens asks for: 0 when more than half of it is left, 1 below a third. */
  get squeezed(): number {
    return this.goal > 0 ? 1 - smoothstep(0.33, 0.55, this.dist / this.goal) : 0;
  }
  /** What the lens looks at, halfway between the bean and the middle of the picture beside it, and how much it looks through what is in between. */
  get through(): { at: Vec; k: number } {
    return { at: this.mid, k: this.aloft ? 0 : smoothstep(0.75, 1.5, this.dist) };
  }
  get inside(): boolean {
    return this.dist < 0.75 && !this.aloft;
  }
}
