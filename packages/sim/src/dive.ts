import { cargoDef } from './cargo';
import { stepElder } from './elder';
import type { Game } from './game';
import { legs, PUFFS } from './food';
import { mount, stepDragon } from './dragon';
import { stepLava } from './lava';
import { stepMarch } from './march';
import { hop, stepSap } from './sap';
import { bounce, fly, steer, stepJellies, type Hop } from './jelly';
import { clamp, dist, v3, type Vec } from './math';
import type { Player } from './players';
import { rawHeight } from './terrain';
import type { World } from './world';

/*
 * Under water a bean swims where it looks and lives on the air it took down with it.
 */

/** Seconds of air in a bean that has found no pearls yet, and what every pearl of the town adds. */
export const BREATH = 25;
export const PEARL_BREATH = 3;
export const PEARL_XU = 25;
/** Below this the bean is under: its head is in the water. */
const UNDER = -0.5;
const SWIM = 3.3;
const SPRINT = 5;
/** Straight up and down by key, m/s, and how fast a bean without air shoots up. */
const RISE = 2.9;
const GASP = 4.6;
/** Looking this little up or down still means straight ahead, radians. */
const LEVEL = 0.2;
/** Air comes back this many times faster than it goes. */
const FILL = 16;
/** Friends this close share their air. */
export const SHARE = 1.4;

export interface Dive {
  /** Went down on purpose; a bean that only fell in bobs up again. */
  under: boolean;
  /** Seconds of air left, and how much there is room for. */
  air: number;
  lung: number;
  /** Ran out, and is on its way up. */
  gasp: boolean;
  /** Thrown from jellyfish to jellyfish. */
  hop?: Hop;
}
export const newDive = (): Dive => ({ under: false, air: BREATH, lung: BREATH, gasp: false });

/** Where bubbles rise from the bed: a bean in them breathes. */
export const SPRINGS: readonly Vec[] = ([[82, 27], [70, 21], [34, 105], [80, -30], [87, -26], [77, -36], [97, 34], [58, 100], [-41, -27]] as const).map(([x, z]) => v3(x, rawHeight(x, z), z));
export const SPRING_R = 1.15;
const inSpring = (at: Vec): boolean => at.y < 0 && SPRINGS.some((s) => Math.hypot(s.x - at.x, s.z - at.z) < SPRING_R && at.y > s.y - 0.5);

/** Giant clams, each with one pearl for the town. Saves keep them by number, so new ones go at the end. */
export const CLAMS: readonly (Vec & { yaw: number })[] = ([[76, 27, 0.4], [87, 20, 2.1], [77, 18, -1.2], [92, 33, 3], [31, 109, 1], [42, 101, -2], [32, 100, 0.2], [50, 108, 2.6], [84, -35, -0.6], [76, -26, 1.8], [90, -22, -2.4], [64, 4, 0.9]] as const).map(([x, z, yaw]) => ({ ...v3(x, rawHeight(x, z), z), yaw }));
const REACH = 1.25;
/** Clams open and shut in turns; how far this one is open, 0..1. It opens slowly and claps shut. */
export function clamOpen(i: number, t: number): number {
  const u = (t + i * 3.7) % 11;
  return u < 1.4 ? u / 1.4 : u < 6.6 ? 1 : u < 6.95 ? 1 - (u - 6.6) / 0.35 : 0;
}

/** Moves a bean that is under water. False while it is not, so that it walks or floats as ever. */
export function stepDive(w: World, p: Player, dt: number): boolean {
  const d = (p.dive ??= newDive());
  const { input: inp, body: b } = p;
  const at = b.translation();
  const down = inp.drive.down > 0;
  breathe(w, p, d, at, dt);
  if (!d.under) {
    if (mount(w, p, dt)) return true;
    fly(w, p);
    hop(w, p, dt);
    if (!down || !p.swim || d.gasp || d.air < d.lung * 0.2) return false;
    d.under = true;
    // Both hands are for swimming: only what one bean can hold comes along.
    const pet = w.items.get(p.carry)?.kind;
    // Hens and pigs want nothing to do with it. Ducks do not mind.
    if (p.haul || p.lift || pet === 'hen' || pet === 'pig') w.letGo(p);
    w.emit({ t: 'dive', at: { ...at }, who: p.id });
  } else if (at.y > UNDER + 0.12 && (!down || d.gasp)) {
    d.under = false;
    if (d.air < d.lung * 0.35) w.emit({ t: 'gasp', at: { ...at }, who: p.id });
    return false;
  }
  if (bounce(w, p, d, dt)) return false;
  const look = Math.abs(inp.pitch) < LEVEL ? 0 : inp.pitch - Math.sign(inp.pitch) * LEVEL * 0.6;
  const f = v3(Math.sin(inp.yaw) * Math.cos(look), Math.sin(look), Math.cos(inp.yaw) * Math.cos(look));
  // The way asked for lies flat: along the view it is turned up or down with it, sideways it stays level.
  const along = inp.mx * Math.sin(inp.yaw) + inp.mz * Math.cos(inp.yaw);
  const side = v3(inp.mx - Math.sin(inp.yaw) * along, 0, inp.mz - Math.cos(inp.yaw) * along);
  const load = clamp(1 - (w.carryWeight(p) - (cargoDef(w.items.get(p.carry)?.kind ?? 'crate').wet ?? 0)) / 110, 0.55, 1) * legs(p);
  const speed = (inp.run ? SPRINT : SWIM) * (p.fx.fins ? 1.65 : 1) * load * steer(d, w.time);
  const want = v3((f.x * along + side.x) * speed, f.y * along * speed + ((inp.jump ? RISE : 0) * steer(d, w.time) - (down ? RISE : 0)) * load, (f.z * along + side.z) * speed);
  if (d.gasp) want.y = GASP;
  // Water gives way slowly: a bean glides on for a moment, and one that fell from high up is caught softly. It carries its weight, too.
  const v = b.linvel();
  const k = 1 - Math.exp(-3.4 * dt);
  b.setLinvel(v3(v.x + (want.x - v.x) * k, v.y + (want.y - v.y) * k + 9.81 * dt, v.z + (want.z - v.z) * k), true);
  const flat = Math.hypot(want.x, want.z);
  if (flat > 0.4 || p.carry) {
    const to = flat > 0.4 ? Math.atan2(want.x, want.z) : inp.yaw;
    p.face += Math.atan2(Math.sin(to - p.face), Math.cos(to - p.face)) * clamp(9 * dt, 0, 1);
  }
  p.swim = true;
  p.grounded = p.glide = p.roll = false;
  p.floor = null;
  p.flown = undefined;
  p.puffs = PUFFS;
  p.air = 0;
  p.jumpWas = inp.jump;
  return true;
}

/** Out of the water into a seat: nothing else looks at how it got there while it sits. In a wreck deep down a diver stays one, or it would shoot up when it leaves. */
export function dryOff(w: World, p: Player): void {
  const m = p.seat ? w.machines.get(p.seat.c) : undefined;
  const chair = m?.byId.get(p.seat!.p);
  p.swim = false;
  if (p.dive && m && chair && m.posOf(chair).y > UNDER) p.dive.under = false;
}

export function breathe(w: World, p: Player, d: Dive, at: Vec, dt: number): void {
  if (at.y > UNDER || p.seat || inSpring(at)) {
    d.air = Math.min(d.lung, d.air + FILL * dt);
    if (d.air > d.lung * 0.5) d.gasp = false;
    return;
  }
  const hard = p.input.run && Math.hypot(p.input.mx, p.input.mz) > 0.3;
  // The gas in a fizzy drink is not air, but it keeps the chest full.
  d.air = Math.max(0, d.air - dt * (hard ? 1.6 : 1) * (p.fx.fizz ? 0.5 : 1) * (p.fx.fins ? 0.5 : 1));
  if (d.air > 0 || d.gasp || !d.under) return;
  d.gasp = true;
  w.letGo(p);
  w.emit({ t: 'gasp', at: { ...at }, who: p.id });
}

/** Pearls, and friends who share their air. Runs often enough that nobody swims through a clam unseen. */
export function stepReef(g: Game, dt: number): void {
  const w = g.world;
  stepElder(g);
  stepJellies(g);
  stepSap(g);
  stepDragon(g);
  stepMarch(g, dt);
  stepLava(g, dt);
  const lung = BREATH + PEARL_BREATH * g.pearls.size;
  const deep: { p: Player; d: Dive; at: Vec }[] = [];
  for (const p of w.players.values()) {
    const d = (p.dive ??= newDive());
    if (d.lung !== lung) {
      d.air += Math.max(0, lung - d.lung);
      d.lung = lung;
    }
    const at = p.body.translation();
    if (at.y < UNDER) deep.push({ p, d, at });
  }
  for (const [i, a] of deep.entries()) {
    for (const b of deep.slice(i + 1)) {
      if (dist(a.at, b.at) > SHARE || inSpring(a.at) || inSpring(b.at)) continue;
      const [full, low] = a.d.air > b.d.air ? [a.d, b.d] : [b.d, a.d];
      // Only once it is needed, or two divers side by side would trade air all the time.
      if (low.air > low.lung * 0.4 || full.air - low.air < 1) continue;
      const n = Math.min((full.air - low.air) / 2, 7 * dt);
      full.air -= n;
      low.air += n;
      g.discover('share');
    }
    if (a.d.under && a.at.y < -2) g.discover('dive');
    if (a.p.seat || g.pearls.size === CLAMS.length) continue;
    for (const [n, c] of CLAMS.entries()) {
      if (g.pearls.has(n) || Math.abs(c.x - a.at.x) > REACH || Math.abs(c.z - a.at.z) > REACH || dist(a.at, v3(c.x, c.y + 0.45, c.z)) > REACH || clamOpen(n, w.time) < 0.5) continue;
      take(g, a.p, n);
    }
  }
}

function take(g: Game, p: Player, n: number): void {
  const c = CLAMS[n];
  g.pearls.add(n);
  g.xu += PEARL_XU;
  g.stats.earned += PEARL_XU;
  g.changed = true;
  g.world.emit({ t: 'pearl', at: v3(c.x, c.y + 0.45, c.z), who: p.id });
  const all = g.pearls.size === CLAMS.length;
  g.note(0, 'good', `Ngọc trai ${g.pearls.size}/${CLAMS.length}: cả phố nín thở lâu thêm ${PEARL_BREATH} giây`, `+${PEARL_XU} Xu`);
  if (g.pearls.size === 1) g.note(0, 'found', 'Phát hiện mới: Ngọc trai', 'Hạt cát lọt vào vỏ làm con trai khó chịu, nên nó bọc hạt cát bằng từng lớp xà cừ mỏng. Bọc nhiều năm thì thành ngọc.');
  if (all) g.discover('pearls');
}
