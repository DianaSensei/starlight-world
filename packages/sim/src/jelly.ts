import type { Dive } from './dive';
import type { Game } from './game';
import { clamp, qAxis, qMul, v3, type Quat, type Vec } from './math';
import type { Player } from './players';
import { rawHeight, REEFS } from './terrain';
import type { World } from './world';

/*
 * Jellyfish are drums that swim: whoever touches one is thrown off it. Where they are follows from the clock.
 * Most of them drift about over the reefs. Eight big ones stand in a winding stair above a spring, from the bed up to the
 * surface: each throws a bean to the next one, and the last one out of the water, where three sky lanterns float.
 */

const DRIFTERS = 26;
/** Steps of the stair, where it stands, and how wide it winds, metres. */
export const RUNGS = 8;
export const STAIR = { x: 80, z: -30 };
const WINDS = 2.4;
const TURN = 0.82;
const LOW = -6.7;
const HIGH = -1.45;
export const JELLIES = DRIFTERS + RUNGS;
const X = v3(1, 0, 0);
const Z = v3(0, 0, 1);

export interface Jelly {
  p: Vec;
  q: Quat;
  size: number;
  /** Angle of its beat, and how far it is drawn in, -1..1. */
  beat: number;
  pump: number;
  /** Step of the stair, from 0 at the bed; not for those that drift. */
  rung?: number;
}
const floor = Math.max(rawHeight(STAIR.x + WINDS, STAIR.z) + 1.2, LOW);
/** Where a jellyfish is now. Undefined where the sea is too shallow for it. */
export function jellyAt(i: number, t: number, bed: (x: number, z: number) => number): Jelly | undefined {
  const beat = t * (1.7 + (i % 4) * 0.15) + i * 2;
  const pump = Math.sin(beat);
  const q = (k: number): Quat => qMul(qAxis(X, k * Math.sin(t * 0.3 + i)), qAxis(Z, k * Math.cos(t * 0.27 + i)));
  if (i >= DRIFTERS) {
    const rung = i - DRIFTERS;
    const a = rung * TURN + t * 0.025;
    return { p: v3(STAIR.x + Math.sin(a) * WINDS, floor + ((HIGH - floor) * rung) / (RUNGS - 1) + 0.05 * Math.sin(beat - 1.1), STAIR.z + Math.cos(a) * WINDS), q: q(0.06), size: 1.9, beat, pump, rung };
  }
  const reef = REEFS[i % 3];
  const a = i * 2.4 + t * 0.006 * (i % 2 ? 1 : -1);
  const d = reef.r * (0.5 + 0.9 * ((i * 0.618) % 1));
  const [x, z] = [reef.x + Math.cos(a) * d + Math.sin(t * 0.05 + i) * 2, reef.z + Math.sin(a) * d + Math.cos(t * 0.043 + i * 2) * 2];
  const deep = bed(x, z);
  // The stair keeps its place to itself.
  if (deep > -4 || Math.hypot(x - STAIR.x, z - STAIR.z) < WINDS + 2.2) return undefined;
  return { p: v3(x, clamp(-3.2 - ((i * 0.37) % 1) * 4 + Math.sin(t * 0.11 + i) * 1.1 + 0.12 * Math.sin(beat - 1.1), deep + 1.3, -1.2), z), q: q(0.16), size: 0.75 + ((i * 0.29) % 1) * 0.75, beat, pump };
}

/** Bell of the model at size 1: how wide and how high, metres; and how much further away a bean feels it. */
const WIDE = 0.37;
const TALL = 0.3;
const FEEL = [0.36, 0.5] as const;
/** The middle of a bean that sits right on top of a bell. */
const over = (j: Jelly): Vec => v3(j.p.x, j.p.y + TALL * j.size + 0.42, j.p.z);
/** How quickly water takes the speed out of a diver, 1/s (`stepDive`). */
const DRAG = 3.4;
/**
 * A key pressed this long before or after the touch is in time, s, unless it was pressed all the while. Late counts for
 * more: over a slow line the bell is seen late, and the key arrives later still.
 */
const EARLY = 0.12;
const LATE = 0.28;
/** Speed off a bell that drifts, off the last step, and what every step in a row and every key in time adds to that, m/s. */
const TOSS = 6.2;
const LEAP = 6.6;
const ROW = 0.3;
const KEEN = 0.5;
/** Two on the stair, no more than this many steps and seconds apart, throw each other higher with every bell. */
const PAIR = 0.45;
const CLOSE = { steps: 3, secs: 1.6 };
/** Metres from the spot on top of the next step at which a bean is thrown on, and seconds after which any touch will do. */
const HIT = 0.42;
const SOON = 0.6;
/** The hop to the next step may take so long, s, and the legs have only so much to say about it. */
const HOP = 1.2;
const LEGS = 0.25;
/** How firmly a bean that was pushed off its way to the next step finds back to it, 1/s. */
const FIND = 7;

/** Heights of the sky lanterns over the last step: for anybody, for a good ear, and only for two. Metres. */
const LAMPS = [3.4, 7.4, 11] as const;
export const SKY_LAMPS = LAMPS.length;
/** So close a flying bean sets one ringing, across and up, metres. */
const TOUCH = [1.1, 0.75] as const;
/** Where a sky lantern floats now: it goes round with the jellyfish below it. */
export function skyLamp(k: number, t: number): Vec {
  const { p } = jellyAt(JELLIES - 1, t, () => -99)!;
  return v3(p.x + 0.12 * Math.sin(t * 0.7 + k * 2), LAMPS[k] + 0.1 * Math.sin(t * 0.9 + k * 1.3), p.z + 0.12 * Math.cos(t * 0.6 + k));
}

/** A bean on its way from bell to bell. */
export interface Hop {
  /** The bell it came off, when, and how many steps of the stair in a row. */
  i: number;
  at: number;
  row: number;
  /** Keys in time so far, and whether the one for this bell has been counted. */
  keen: number;
  struck: boolean;
  /** Bells taken with a friend close by. */
  pals: number;
  /** When the key was last pressed, and how often since that bell. */
  key: number;
  tries: number;
}

/** How much a diver's own swimming counts right now. */
export const steer = (d: Dive, now: number): number => (d.hop && d.hop.row > 0 && now - d.hop.at < 0.7 ? LEGS : 1);

/** Throws a diver off a jellyfish that it touches. True when that took it out of the water. */
export function bounce(w: World, p: Player, d: Dive, dt: number): boolean {
  const at = p.body.translation();
  const now = w.time;
  const h = (d.hop ??= { i: -1, at: -9, row: 0, keen: 0, pals: 0, struck: true, key: -9, tries: 0 });
  const down = p.input.drive.down > 0;
  if (down) h.row = h.keen = 0;
  if (now - h.at > HOP) h.row = h.keen = 0;
  if (p.input.jump && !p.jumpWas) {
    h.key = now;
    // A little late still counts.
    if (!h.struck && h.row > 0 && now - h.at < LATE) {
      h.struck = true;
      h.keen++;
      w.emit({ t: 'bounce', at: jellyAt(h.i, now, () => -99)!.p, k: h.row + 0.5 });
    } else h.tries++;
  }
  if (!REEFS.some((r, i) => i < 3 && Math.hypot(r.x - at.x, r.z - at.z) < r.r * 1.6)) return false;
  for (let i = 0; i < JELLIES; i++) {
    if (i === h.i && now - h.at < 0.5) continue;
    const j = jellyAt(i, now, (x, z) => w.terrain.at(x, z));
    // Whoever wants to go down slips past the stair, all the way to its foot.
    if (!j || (down && j.rung)) continue;
    const [dx, dy, dz] = [at.x - j.p.x, at.y - j.p.y - 0.1 * j.size, at.z - j.p.z];
    if (Math.hypot(dx, dz) / (WIDE * j.size + FEEL[0]) > 1 || (dx * dx + dz * dz) / (WIDE * j.size + FEEL[0]) ** 2 + (dy / (TALL * j.size + FEEL[1])) ** 2 > 1) continue;
    const next = j.rung !== undefined && h.row > 0 && i === h.i + 1;
    if (next && now - h.at < SOON) {
      const o = over(j);
      if (Math.hypot(o.x - at.x, o.y - at.y, o.z - at.z) > HIT) continue;
    }
    const timely = now - h.key < EARLY && h.tries === 1;
    h.row = j.rung === undefined ? 0 : next ? h.row + 1 : 1;
    h.keen = (h.row > 1 ? h.keen : 0) + Number(timely);
    const pal = h.row > 0 && [...w.players.values()].some((o) => o !== p && !!o.dive?.hop?.row && now - o.dive.hop.at < CLOSE.secs && Math.abs(o.dive.hop.i - i) <= CLOSE.steps);
    h.pals = (h.row > 1 ? h.pals : 0) + Number(pal);
    Object.assign(h, { i, at: now, struck: timely, tries: 0 });
    w.emit({ t: 'bounce', at: { ...j.p }, k: j.rung === undefined ? 0 : h.row + (timely ? 0.5 : 0) });
    if (j.rung === RUNGS - 1) {
      leap(w, p, h, at);
      d.under = false;
      return true;
    }
    if (j.rung !== undefined) {
      p.body.setLinvel(onward(i, now, at), true);
      return false;
    }
    const l = Math.hypot(dx, dz) || 1;
    p.body.setLinvel(v3((dx / l) * 1.6, TOSS + (timely ? 1.8 : 0), (dz / l) * 1.6), true);
    return false;
  }
  // Friends jostle on the lower steps.
  if (h.row > 0 && h.i < JELLIES - 1) {
    const [v, to] = [p.body.linvel(), onward(h.i, h.at, at)];
    const k = 1 - Math.exp(-FIND * dt);
    p.body.setLinvel(v3(v.x + (to.x - v.x) * k, v.y + (to.y - v.y) * k, v.z + (to.z - v.z) * k), true);
  }
  return false;
}
/** Speed that takes a bean from here to the top of the step after `i`, where the water stops it; it was thrown at `since`. */
function onward(i: number, since: number, at: Vec): Vec {
  const to = over(jellyAt(i + 1, since + 0.45, () => -99)!);
  const k = DRAG * 1.03;
  return v3((to.x - at.x) * k, (to.y - at.y) * k, (to.z - at.z) * k);
}
function leap(w: World, p: Player, h: Hop, at: Vec): void {
  const { mx, mz } = p.input;
  const up = LEAP + ROW * h.row + KEEN * h.keen + PAIR * h.pals;
  // Through the last of the water, and a little to where it wants to go.
  p.body.setTranslation(v3(at.x, Math.max(at.y, 0.2), at.z), true);
  p.body.setLinvel(v3(mx * 2.4, up, mz * 2.4), true);
  p.flown = { x: at.x, z: at.z, at: w.time, by: 'sứa' };
  p.swim = false;
  p.spent = true;
  w.leaps.push({ p, row: h.row, keen: h.keen, pals: h.pals, at: w.time, struck: h.struck, top: 0, lamps: 0 });
  w.emit({ t: 'splash', at: v3(at.x, 0, at.z) });
}
export interface Leap {
  p: Player;
  row: number;
  keen: number;
  pals: number;
  at: number;
  /** The key for the last bell has been counted. */
  struck: boolean;
  /** How high it came so far, and how many lanterns it touched. */
  top: number;
  lamps: number;
}

/** A bean above the water: the last bell is a bell like the others, so a little late still counts, and the lanterns ring. */
export function fly(w: World, p: Player): void {
  const l = w.leaps.find((o) => o.p === p);
  if (!l) return;
  const [at, v] = [p.body.translation(), p.body.linvel()];
  l.top = Math.max(l.top, at.y);
  if (p.input.jump && !p.jumpWas && !l.struck && w.time - l.at < LATE) {
    l.struck = true;
    l.keen++;
    p.body.setLinvel(v3(v.x, v.y + KEEN, v.z), true);
    w.emit({ t: 'bounce', at: jellyAt(JELLIES - 1, w.time, () => -99)!.p, k: l.row + 0.5 });
  }
  if (l.lamps >= SKY_LAMPS) return;
  const o = skyLamp(l.lamps, w.time);
  if (Math.hypot(o.x - at.x, o.z - at.z) > TOUCH[0] || Math.abs(o.y - at.y) > TOUCH[1]) return;
  w.emit({ t: 'chime', at: o, k: l.lamps++ });
}

const say = (n: number): string => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
/** What the town learns from it, once a bean is at the top of its way. */
export function stepJellies(g: Game): void {
  if (!g.world.leaps.length) return;
  g.world.leaps = g.world.leaps.filter((l) => {
    if (g.world.time - l.at < LATE || (l.p.body.linvel().y > 0 && g.world.time - l.at < 4)) return true;
    if (l.row < RUNGS - 2 || !g.world.players.has(l.p.id)) return false;
    g.discover('jelly');
    if (l.lamps === SKY_LAMPS) g.discover('jelly2');
    const best = g.stats.leap ?? 0;
    const m = Math.round(l.top * 10) / 10;
    const how = `Đúng nhịp ${l.keen}/${RUNGS}${l.pals ? `, đi sát bạn ${l.pals}/${RUNGS}` : ''}, chạm ${l.lamps}/${SKY_LAMPS} đèn trời.`;
    if (m > best + 0.05) {
      g.stats.leap = m;
      g.changed = true;
      g.note(0, 'good', `Kỷ lục Thang Sứa: ${l.p.name} bật cao ${say(m)} m. ${how}`);
    } else g.note(l.p.id, 'info', `Sứa hất cao ${say(m)} m, kỷ lục phố ${say(best)} m. ${how}`);
    return false;
  });
}
