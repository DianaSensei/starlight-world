import { DIRS } from './grid';
import { clamp, len, scale, smoothstep, v3, type Vec } from './math';
import { PLAYER_KG, type Player, type PlayerInput } from './players';
import { wind } from './terrain';
import type { World } from './world';

/** Middle of the crater, and how high its hot air reaches, m. */
export const CRATER = { x: 146, z: -86, r: 11, top: 132 } as const;
/** How fast a bean of plain weight sinks under its lantern, m/s. */
const SINK = 1.9;
/** The paper is small, so it takes on only a part of the wind. */
const SAIL = 0.6;
/** Machines further away than this do not stir the air, m. */
const FAR = 45;

/**
 * Speed of the air at a point: wind, wind pushed up by a slope, hot air over fires, and the jets behind fans.
 * Only light things notice it, which here means a bean under an open lantern.
 */
export function airAt(w: World, at: Vec): Vec {
  const g = wind(at.x, at.y, at.z, w.time);
  const out = v3(g.x * SAIL, 0, g.z * SAIL);
  const t = w.terrain;
  const over = at.y - Math.max(0, t.at(at.x, at.z));
  if (over < 40) {
    // Air that meets a hillside has nowhere to go but up it.
    const climb = g.x * (t.at(at.x + 3, at.z) - t.at(at.x - 3, at.z)) + g.z * (t.at(at.x, at.z + 3) - t.at(at.x, at.z - 3));
    out.y += clamp(climb / 6, -0.6, 3.4) * Math.exp(-Math.max(0, over) / 14);
  }
  const d = Math.hypot(at.x - CRATER.x, at.z - CRATER.z);
  const wide = CRATER.r + Math.max(0, at.y - 30) * 0.1;
  if (d < wide && at.y > 10) out.y += 10 * smoothstep(wide, wide * 0.45, d) * smoothstep(CRATER.top, CRATER.top - 30, at.y);
  for (const m of w.machines.values()) {
    if (!m.vents.length || Math.abs(m.con.pos.x - at.x) > FAR || Math.abs(m.con.pos.z - at.z) > FAR) continue;
    for (const p of m.vents) {
      const k = m.vent(p);
      if (k < 0.05) continue;
      const o = m.posOf(p);
      const r = v3(at.x - o.x, at.y - o.y, at.z - o.z);
      if (p.kind === 'heater' || p.kind === 'generator') {
        // A plume: it widens and slows with height, by the usual one-third power.
        if (r.y < 0 || r.y > 34) continue;
        const wide = 1 + r.y * 0.13;
        out.y += (5.4 * Math.cbrt(k) * smoothstep(wide * 1.25, wide * 0.4, Math.hypot(r.x, r.z)) * smoothstep(34, 26, r.y)) / Math.cbrt(1 + r.y);
      } else {
        // A jet leaves against the push it gives.
        const dir = scale(m.dirOf(p, DIRS[p.dir]), -1);
        const s = r.x * dir.x + r.y * dir.y + r.z * dir.z;
        if (s < 0 || s > 30) continue;
        const side = Math.sqrt(Math.max(0, r.x * r.x + r.y * r.y + r.z * r.z - s * s));
        const wide = 0.7 + s * 0.16;
        const v = ((p.kind === 'rocket' ? 26 : 13 * k) / (1 + s / 7)) * smoothstep(wide * 1.3, wide * 0.4, side) * smoothstep(30, 24, s);
        out.x += dir.x * v;
        out.y += dir.y * v;
        out.z += dir.z * v;
      }
    }
  }
  return out;
}

/** Holding jump in the air opens the lantern: the bean hangs under it and drifts with the air. */
export function wantsGlide(p: Player, vy: number): boolean {
  if (!p.input.jump || p.input.roll || p.swim) return false;
  return p.glide || (p.air > 0.3 && vy < 1);
}
/** New speed of a bean under its lantern, which carries its weight. Heavier loads sink faster, with the square root of the weight. */
export function glide(w: World, p: Player, dir: Vec, drive: number, v: Vec, dt: number): Vec {
  const at = p.body.translation();
  const air = airAt(w, at);
  const heavy = Math.sqrt((PLAYER_KG + w.carryWeight(p)) / PLAYER_KG);
  const speed = (p.input.run ? 9 : 6.8) * (1 + w.lantern * 0.045) * drive;
  const dx = air.x + dir.x * speed - v.x;
  const dz = air.z + dir.z * speed - v.z;
  const l = Math.hypot(dx, dz);
  const step = Math.min(l, 11 * dt);
  const up = air.y - SINK * heavy * 0.93 ** w.lantern;
  const k = l > 1e-6 ? step / l : 0;
  return v3(v.x + dx * k, v.y + (up - v.y) * Math.min(1, 4.5 * dt) + 9.81 * dt, v.z + dz * k);
}

/** Centre height of a bean curled up into a ball. */
export const BALL_STAND = 0.4;
const ROLL_TOP = 23;
/** Seconds between two kick-offs. */
const KICK = 0.9;

export const wantsRoll = (p: Player, inp: PlayerInput, glued: boolean): boolean => inp.roll && !p.swim && !p.carry && !p.lift && !glued;

/** A curled bean keeps its speed: slopes drive it, the ground barely slows it, and legs only steer. */
export function roll(w: World, p: Player, dir: Vec, drive: number, v: Vec, floor: { vel: Vec; n: Vec; slick: boolean }, dt: number): Vec {
  let x = v.x - floor.vel.x;
  let z = v.z - floor.vel.z;
  if (p.rollAt < p.curlAt && w.time - p.rollAt > KICK) {
    p.rollAt = w.time;
    const a = drive > 0.1 ? Math.atan2(dir.x, dir.z) : p.face;
    const kick = Math.max(9, Math.hypot(x, z) + 1.5);
    x = Math.sin(a) * kick;
    z = Math.cos(a) * kick;
    w.emit({ t: 'roll', at: p.body.translation() });
  }
  let s = Math.hypot(x, z);
  if (drive > 0.1 && s > 0.2) {
    const now = Math.atan2(x, z);
    let d = Math.atan2(dir.x, dir.z) - now;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    // Against the way it rolls, the feet brake instead.
    if (Math.abs(d) > 2.2) s = Math.max(0, s - 9 * dt);
    else {
      const a = now + clamp(d, -2.6 * dt, 2.6 * dt);
      x = Math.sin(a) * s;
      z = Math.cos(a) * s;
      if (s < 4.5) s += 6 * dt;
    }
  }
  s = Math.min(ROLL_TOP, Math.max(0, s - (floor.slick ? 0.2 : 0.9) * dt));
  const l = Math.hypot(x, z) || 1;
  x = (x / l) * s + floor.n.x * floor.n.y * 9.81 * dt;
  z = (z / l) * s + floor.n.z * floor.n.y * 9.81 * dt;
  bowl(w, p, x, z);
  return v3(x + floor.vel.x, v.y, z + floor.vel.z);
}
/** Ninepins: a fast ball sends the beans in its way flying. */
function bowl(w: World, p: Player, x: number, z: number): void {
  const s = Math.hypot(x, z);
  if (s < 6) return;
  const at = p.body.translation();
  for (const o of w.players.values()) {
    if (o === p || o.seat || o.by || o.flown || w.time < o.freeAt) continue;
    const q = o.body.translation();
    if (len(v3(q.x - at.x, q.y - at.y - 0.2, q.z - at.z)) > 0.95 || (q.x - at.x) * x + (q.z - at.z) * z < 0) continue;
    o.flown = { x: q.x, z: q.z, at: w.time, by: p.name };
    o.freeAt = w.time + 1;
    o.jumpLock = 0.35;
    o.body.setLinvel(v3(x * 0.8, 4 + s * 0.22, z * 0.8), true);
    w.emit({ t: 'toss', at: q });
    w.emit({ t: 'hit', at: q, k: 1 });
  }
}
