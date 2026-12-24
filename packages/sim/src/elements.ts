import type { Game } from './game';
import { lineOf } from './kite';
import { struckKite } from './kiting';
import { GROUPS } from './machine';
import { v3, type Vec } from './math';
import type { PartKind } from './parts';
import { DAY_SECONDS } from './terrain';
import { fallAt } from './weather';
import type { World } from './world';

/** Metal that lightning likes; it takes the highest piece it finds. */
const METAL: ReadonlySet<PartKind> = new Set(['iron', 'turbine', 'fan', 'piston', 'hinge', 'rotor', 'clamp', 'radio', 'horn', 'drill', 'solar', 'pulley', 'winch', 'bell']);
/** How far off a strike is drawn to metal, and how high that has to stand above the ground, metres. */
const DRAW = 50;
const HIGH = 4;
/** Charge that a strike leaves in the cells of what it hits, Wh. */
export const BOLT_WH = 600;

/** Nothing solid above a point: rain, snow and wind chill get there. */
export function outside(w: World, at: Vec, skip?: Parameters<World['phys']['castRay']>[6]): boolean {
  return w.phys.castRay(new w.R.Ray(at, { x: 0, y: 1, z: 0 }), 40, true, undefined, GROUPS.look >>> 0, undefined, skip) === null;
}

/** Where lightning goes that comes down near `at`: into the highest metal around, into a kite on its wet line, or into the ground. */
export function drawn(w: World, at: Vec): { at: Vec; con: number; kite?: number } {
  let best: ReturnType<typeof drawn> = { at: v3(at.x, Math.max(0, w.terrain.at(at.x, at.z)), at.z), con: 0 };
  let top = HIGH;
  for (const k of w.kites.values()) {
    const o = w.itemPos(k.id);
    const high = o.y - Math.max(0, w.terrain.at(o.x, o.z));
    if (k.up && lineOf(w, k.id) && high > top && Math.hypot(o.x - at.x, o.z - at.z) < DRAW) [top, best] = [high, { at: { ...o }, con: 0, kite: k.id }];
  }
  for (const m of w.machines.values()) {
    if (Math.hypot(m.con.pos.x - at.x, m.con.pos.z - at.z) > DRAW + 30) continue;
    for (const p of m.con.parts) {
      if (!METAL.has(p.kind)) continue;
      const o = m.posOf(p);
      const high = o.y - Math.max(0, w.terrain.at(o.x, o.z));
      if (high > top && Math.hypot(o.x - at.x, o.z - at.z) < DRAW) [top, best] = [high, { at: v3(o.x, o.y + 0.3, o.z), con: m.con.id }];
    }
  }
  return best;
}

/** One stroke of lightning: metal takes it, cells keep some of it. */
export function strike(g: Game, near: Vec): void {
  const w = g.world;
  const hit = drawn(w, near);
  w.emit({ t: 'bolt', at: hit.at });
  if (hit.kite) return struckKite(g, hit.kite, BOLT_WH);
  const m = w.machines.get(hit.con);
  if (!m) return;
  const got = m.charge(BOLT_WH);
  if (got > 1) w.dirty.add(hit.con);
  g.discover('rod', undefined, `Sét tìm chỗ kim loại cao nhất quanh đó, đi theo sắt xuống đất nên không phá gì.${got > 1 ? ` Pin nối cùng cột được nạp ${Math.round(got)} Wh.` : ' Gắn thêm pin vào cột thì sét nạp cho pin.'}`);
}

/** What rain, snow and thunder do to things. Runs twice a second. */
export function stepElements(g: Game, dt: number): void {
  const w = g.world;
  const c = w.sky;
  // Tyres and crates hold less on wet or snowy ground. Built roads and bridges stay as they are.
  const hold = 0.9 * (1 - 0.2 * c.wet) * (1 - 0.35 * c.cover);
  if (Math.abs(hold - w.traction) > 0.01) {
    w.traction = hold;
    for (const s of w.soil) s.setFriction(hold);
  }
  if (c.rain > 0.3)
    for (const m of w.machines.values())
      for (const p of m.con.parts) {
        if (!p.coat || w.rng() > (dt * c.rain) / 14) continue;
        const at = m.posOf(p);
        if (fallAt(c, at.x, at.z).rain < 0.3 || !outside(w, v3(at.x, at.y + 0.3, at.z))) continue;
        delete p.coat;
        m.resurface(p);
        w.dirty.add(m.con.id);
        w.emit({ t: 'smear', at, mat: 'water' });
      }
  if (c.thunder > 0.4 && w.players.size && w.rng() < dt / 9) {
    const all = [...w.players.values()];
    const o = all[Math.floor(w.rng() * all.length)].body.translation();
    const a = w.rng() * Math.PI * 2;
    const r = 30 + w.rng() * 90;
    strike(g, v3(o.x + Math.cos(a) * r, 0, o.z + Math.sin(a) * r));
  }
  for (const p of w.players.values()) {
    const at = p.body.translation();
    p.roof = !outside(w, v3(at.x, at.y + 0.4, at.z), p.body);
  }
}

/** Jumps ahead in time; what waits on a clock is told how far. */
export function skip(g: Game, by: number): void {
  g.world.time += by;
  // Sitting it out does not cost a brief its medal.
  for (const a of g.active) if (a.trek?.t0 !== undefined) a.trek.t0 += by;
}
export const untilHour = (now: number, hour: number): number => ((((hour - now) % 24) + 24) % 24) * (DAY_SECONDS / 24);
