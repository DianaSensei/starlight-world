import { CRATER } from './air';
import { cargoDef, isCritter, type Cargo } from './cargo';
import type { Game } from './game';
import { smoothstep, type Vec } from './math';
import { PLAYER_STAND, type Player } from './players';
import type { Terrain } from './terrain';

/** So many streams run down from the crater, evenly around it. The shader in gfx/lava.ts draws the same ones. */
export const STREAMS = 5;
const TURN = STREAMS / (2 * Math.PI);
/** The crater is full of it, m from the middle. */
export const POOL = 7.4;
const bends = (r: number): number => 0.17 * Math.sin(r * 0.4 + 0.6) + 0.1 * Math.sin(r * 0.93 + 2.1) + 0.03 * Math.sin(r * 2.1 + 0.7);
const own = (i: number, r: number): number => 0.06 * Math.sin(r * 0.55 + i * 2.4);
/** Half the width of a stream, m, and how far from the middle of the volcano it has cooled down. */
export const half = (i: number): number => 0.125 / TURN / (0.115 + 0.03 * Math.sin(i * 2.6 + 1));
export const reach = (i: number): number => 36 + 6 * Math.sin(i * 1.9 + 0.4);

/** The middle of stream `i`, `r` metres from the middle of the volcano. */
export function streamAt(i: number, r: number): { x: number; z: number } {
  const a = (i - bends(r) - own(i, r)) / TURN;
  return { x: CRATER.x + Math.cos(a) * r, z: CRATER.z + Math.sin(a) * r };
}
/** Where stream `i` runs into the sea, m from the middle of the volcano; nothing if it cools down on land. */
export function shoreOf(i: number, t: Terrain): number | undefined {
  for (let r = POOL; r < reach(i) - 3; r += 0.1) {
    const p = streamAt(i, r);
    if (t.at(p.x, p.z) < 0) return r;
  }
  return undefined;
}
export interface Flow {
  /** 0 in the middle of the nearest stream, 1 at its bank. */
  off: number;
  /** Which side of it this is, -1 or 1, and which way the bank is. */
  side: number;
  out: { x: number; z: number };
}
/** How a place lies to the lava, or nothing far from it. */
export function flowAt(x: number, z: number): Flow | undefined {
  const [dx, dz] = [x - CRATER.x, z - CRATER.z];
  const r = Math.hypot(dx, dz);
  if (r > 48) return undefined;
  const [ux, uz] = r > 0.01 ? [dx / r, dz / r] : [1, 0];
  if (r < POOL) return { off: 0, side: 1, out: { x: ux, z: uz } };
  const la = Math.atan2(dz, dx) * TURN + bends(r);
  const k = Math.round(la);
  const i = ((k % STREAMS) + STREAMS) % STREAMS;
  const across = ((la - k + own(i, r)) * r) / TURN;
  const end = reach(i);
  const off = Math.abs(across) / half(i) + 1.25 * smoothstep(end - 8, end, r) + 3 * smoothstep(end - 2, end + 2, r);
  const side = across < 0 ? -1 : 1;
  return { off, side, out: { x: -uz * side, z: ux * side } };
}

/** So hot is the air right above it, °C. */
const GLOWS = 700;
/** The heat of the lava on top of that of the air: only close to a stream and close to the ground. */
export function lavaHeat(air: number, p: Vec, t: Terrain): number {
  const f = flowAt(p.x, p.z);
  if (!f || f.off > 2) return air;
  const up = p.y - t.at(p.x, p.z);
  return air + (GLOWS - air) * smoothstep(2, 0.9, f.off) * smoothstep(2.2, 0.4, up);
}

/** Whoever has come out of the sea so recently still has wet feet, s; a skin of steam then carries a bean for so long, s, and a bean with a friend on its head for less. */
const DRIES = 14;
const STEAM = 3.2;
const HEAVY = 1.9;
/** On it, with the soles right on the ground. */
const ON = 0.88;
/** A bean that burns its feet flies up and back to the bank it came from, m/s. */
const HOP = { up: 10.5, out: 3.6 } as const;
/** So long it cannot steer, or it would be across after a few hops, s. */
const REELS = 0.7;
/** A pot that was too cold to serve and is hot again, °C. */
const COLD = 60;
const SERVED = 85;
const cold = new WeakSet<Cargo>();

interface Feet {
  /** Steam that is left, s, and the swim it comes from. */
  film: number;
  swam: number;
  /** The bank it came from, whether it is on the lava now, and whether somebody rode on its head all the way. */
  side: number;
  on: boolean;
  pals: boolean;
  told: boolean;
}
/** What `wet` says of a bean that has not been in the sea yet. */
const NEVER = -9;
const feet = new WeakMap<Player, Feet>();

/** Lava under feet, claws and pots. Runs ten times a second. */
export function stepLava(g: Game, dt: number): void {
  const w = g.world;
  for (const p of w.players.values()) {
    let f = feet.get(p);
    if (!f) feet.set(p, (f = { film: 0, swam: NEVER, side: 0, on: false, pals: false, told: false }));
    if (p.wet !== f.swam) Object.assign(f, { swam: p.wet, film: STEAM });
    const at = p.body.translation();
    const flow = flowAt(at.x, at.z);
    if (!flow || !p.grounded || p.floor !== null || p.seat || p.by || p.swim || Math.abs(at.y - PLAYER_STAND - w.terrain.at(at.x, at.z)) > 0.5) continue;
    if (flow.off > ON) {
      // Across on wet feet, and not back to where it came from.
      if (f.on && f.side && flow.side !== f.side) {
        g.discover('leiden');
        if (f.pals) g.discover('leiden2');
      }
      Object.assign(f, { on: false, side: flow.side, pals: false });
      continue;
    }
    if (!f.on) Object.assign(f, { on: true, pals: !!p.lift, side: f.side || flow.side });
    f.pals &&= !!p.lift;
    if (w.time - p.wet < DRIES && f.film > 0) {
      f.film -= dt * (p.lift ? HEAVY : 1);
      if (w.tick % 12 < 6) w.emit({ t: 'steam', at: { x: at.x, y: at.y - 0.5, z: at.z } });
      continue;
    }
    hop(p, flow, f, w.time);
    p.feel = Math.min(1, p.feel + 0.3);
    w.emit({ t: 'puff', at: { x: at.x, y: at.y - 0.4, z: at.z }, hot: true });
    if (!f.told) g.note(p.id, 'info', 'Nóng bỏng chân! Chân khô thế này thì không qua được.');
    f.told = true;
  }
  for (const it of [...w.items.values()]) {
    const { c } = cargoDef(it.kind);
    if (it.fixed || it.held || (!c && !isCritter(it.kind))) continue;
    const at = w.itemPos(it.id);
    const flow = flowAt(at.x, at.z);
    if (!flow || flow.off > (it.kind === 'pho' ? 2 : 1) || at.y - w.terrain.at(at.x, at.z) > 0.55) continue;
    if (it.kind === 'snow') {
      w.emit({ t: 'steam', at });
      w.removeItem(it.id);
    } else if (!c) {
      w.itemBody(it.id)?.setLinvel({ x: flow.out.x * HOP.out, y: HOP.up, z: flow.out.z * HOP.out }, true);
      w.emit({ t: 'puff', at, hot: true });
    } else {
      if (it.kind !== 'pho') continue;
      if (it.temp < COLD) cold.add(it);
      if (it.temp < SERVED) continue;
      if (it.temp > 98 && w.tick % 30 < 6) w.emit({ t: 'steam', at });
      if (cold.delete(it)) g.discover('stove');
    }
  }
}
function hop(p: Player, flow: Flow, f: Feet, now: number): void {
  // Back to its own bank, or it would be carried across by the kick.
  const s = f.side && f.side !== flow.side ? -1 : 1;
  p.body.setLinvel({ x: flow.out.x * s * HOP.out, y: HOP.up, z: flow.out.z * s * HOP.out }, true);
  p.grounded = false;
  p.jumpLock = 0.3;
  p.reels = now + REELS;
  f.on = false;
}
