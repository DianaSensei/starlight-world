import { clamp, dist, dot, rotate, sub, type Vec } from './math';
import { SIDE, type Toll } from './bell';
import type { Part } from './construct';
import type { Game } from './game';
import type { Machine } from './machine';
import { ping } from './mates';
import { rung } from './pavlov';
import type { Player } from './players';
import type { World } from './world';

/** Bells of the same note hum along this far around, m, when it was this loud. */
const HUMS = 12;
const HEARD = 0.3;
/** Pause between two warnings of the bell on the lookout, s: a storm lasts a few minutes. */
const WARNS = 420;

/** Something hits a bell with this push, N s. */
export function struck(w: World, m: Machine, p: Part, j: number, other: number | undefined): void {
  const it = other === undefined ? undefined : w.items.get(w.itemAt(other) ?? -1);
  const from = it ? w.itemPos(it.id) : other === undefined ? undefined : w.phys.getCollider(other)?.translation();
  const at = m.posOf(p);
  const way = from ? Math.sign(dot(sub(at, from), rotate(m.rotOf(p), SIDE))) || 1 : 1;
  const fresh = it?.flung && w.time - it.flung.t < 6 ? it.flung : undefined;
  m.bells.knock(m, p, j, way, w.time, fresh?.by, fresh && dist(fresh.at, at));
}

/** Somebody rings it by hand. Everybody hears who calls, and from where. */
export function tollBy(g: Game, pl: Player, c: number, p: Part): void {
  const m = g.world.machines.get(c)!;
  const at = m.posOf(p);
  m.bells.toll(p, 'hand', 1, Math.sign(dot(sub(at, pl.body.translation()), rotate(m.rotOf(p), SIDE))) || 1, pl.id);
  if (g.world.players.size > 1) ping(g, pl, at, 'partbell');
}

/** Pitch classes of a chord: the bells of Đô, Mi and Sol. */
const CHORD = [[0, 5], [2, 7], [3]] as const;
/** What bells that rang in this step set going: others of the same note, and finds. Runs every tick, because events live no longer. */
export function stepBells(g: Game): void {
  const w = g.world;
  for (const e of [...w.events]) {
    // A bang shakes them, and lightning goes through them.
    const r = e.t === 'boom' ? e.r * 5 : e.t === 'bolt' ? 6 : 0;
    if (r && 'at' in e) for (const [m, p] of bellsNear(w, e.at, r)) m.bells.toll(p, 'hit', clamp(1.2 - dist(m.posOf(p), e.at) / r, 0.2, 1));
    if (e.t !== 'toll' && e.t !== 'horn') continue;
    const loud = e.t === 'horn' ? 0.6 : e.k;
    if (loud >= HEARD && !(e.t === 'toll' && e.how === 'hum')) {
      let n = 0;
      for (const [m, p] of bellsNear(w, e.at, HUMS)) if (p.id !== e.p && p.cfg === e.note && m.bells.hum(m, p, loud * 0.25, w.time)) n++;
      if (n) g.discover('hum');
    }
    if (e.t !== 'toll') continue;
    rung(g, e);
    if (e.how === 'wind') warn(g, e);
    if (e.how === 'rope' && (e.far ?? 0) >= 4) g.discover('belfry');
    if (e.how === 'hit' && (e.far ?? 0) >= 12) g.discover('bullseye', undefined, `Trúng chuông từ ${e.far!.toFixed(0)} mét. Đồng dẻo và nặng nên rung rất lâu: chuông càng to, tiếng càng trầm và càng ngân.`);
    if (e.how === 'hum' || e.k < 0.15) continue;
    g.tolls = [...g.tolls.filter((x) => w.time - x.time < 0.6), { note: e.note, at: e.at, time: w.time }];
    if (CHORD.every((l) => g.tolls.some((x) => (l as readonly number[]).includes(x.note) && dist(x.at, e.at) < 14))) g.discover('chord');
  }
}
function* bellsNear(w: World, at: Vec, r: number): Generator<[Machine, Part]> {
  for (const m of w.machines.values()) for (const p of m.bells.parts) if (dist(m.posOf(p), at) < r) yield [m, p];
}
/** The bell on the lookout tells the town about a storm, once each time. */
function warn(g: Game, e: Toll): void {
  g.discover('alarm');
  const w = g.world;
  if (w.sky.gale < 0.25 || w.constructs.get(e.c)?.name !== 'Chòi gác' || w.time - g.warned < WARNS) return;
  g.warned = w.time;
  g.note(0, 'info', 'Chuông trên chòi gác tự kêu: gió đang mạnh lên.');
}
