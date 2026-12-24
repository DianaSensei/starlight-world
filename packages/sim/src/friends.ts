import type { Coat } from './coat';
import { eat, FOODS } from './food';
import { DRAGON } from './air';
import type { Game } from './game';
import { CELL, DIRS } from './grid';
import { haulShare } from './haul';
import { weightOf } from './cargo';
import { add, addScaled, scale, v3, type Vec } from './math';
import { throwDir } from './carry';
import { MATS, type MatId } from './materials';
import { PLAYER_KG, type Player } from './players';
import type { World } from './world';

/** What holds a bean up: a friend, or the clamp of a machine. */
export type Grip = { who: number } | { c: number; p: number };
/** How long soap or glue stays on a bean, s. */
export const BEAN_COAT = 25;

/** Everything a bean carries, a tower of friends included, kg. */
export function burden(w: World, p: Player, depth = 0): number {
  const it = p.carry ? w.items.get(p.carry) : undefined;
  const up = p.lift && depth < 8 ? w.players.get(p.lift) : undefined;
  return (it ? weightOf(it) : 0) + haulShare(w, p) + (up ? PLAYER_KG + burden(w, up, depth + 1) : 0);
}
function hold(w: World, b: Player, by: Grip): void {
  w.standUp(b);
  b.by = by;
  b.flown = undefined;
  b.grounded = b.swim = false;
  b.floor = null;
  b.collider.setSensor(true);
  b.body.setGravityScale(0, true);
}

/** Picks a friend up over the head. */
export function lift(w: World, a: Player, who: number): string | void {
  const b = w.players.get(who);
  if (!b || a === b || a.seat || a.by || a.lift === who) return;
  const p = a.body.translation();
  const q = b.body.translation();
  if (Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) > 2.6) return 'Xa quá, lại gần hơn.';
  if (b.seat) return `${b.name} đang ngồi ghế.`;
  if (b.by) return `${b.name} đang được nhấc rồi.`;
  if (b.coat?.k === 'soap') return `${b.name} trơn như xà phòng, ôm không nổi.`;
  for (let up: Player | undefined = b; up; up = w.players.get(up.lift)) if (up === a) return;
  w.letGo(a);
  a.lift = b.id;
  hold(w, b, { who: a.id });
  w.emit({ t: 'grab', at: q });
}
/** A clamp closes on whoever stands in it. */
export function clasp(w: World, c: number, part: number, at: Vec): boolean {
  for (const b of w.players.values()) {
    if (b.seat || b.by || b.coat?.k === 'soap' || w.time < b.freeAt) continue;
    const q = b.body.translation();
    if (Math.hypot(at.x - q.x, at.y - q.y, at.z - q.z) > 0.6) continue;
    hold(w, b, { c, p: part });
    w.emit({ t: 'grab', at: q });
    return true;
  }
  return false;
}
export const clasped = (w: World, c: number, part: number): Player | undefined => [...w.players.values()].find((b) => b.by && 'c' in b.by && b.by.c === c && b.by.p === part);

/** Lets a bean go, with the speed it leaves at. A real throw is measured where it lands. */
export function free(w: World, b: Player, vel?: Vec, thrown?: string): void {
  if (!b.by) return;
  const a = 'who' in b.by ? w.players.get(b.by.who) : undefined;
  if (a) a.lift = 0;
  b.by = undefined;
  b.freeAt = w.time + 1.2;
  b.jumpLock = 0.2;
  b.collider.setSensor(false);
  b.body.setGravityScale(1, true);
  const { R, phys } = w;
  let at = b.body.translation();
  // Held up into a ceiling: come out next to the friend instead.
  const jammed = phys.intersectionWithShape(at, { x: 0, y: 0, z: 0, w: 1 }, new R.Ball(0.22), undefined, undefined, undefined, undefined, (c) => !c.isSensor() && c.parent()?.handle !== b.body.handle && ![...w.players.values()].some((o) => o.collider.handle === c.handle));
  if (jammed && a) {
    const c = a.body.translation();
    at = v3(c.x - Math.sin(a.face) * 0.6, c.y + 0.1, c.z - Math.cos(a.face) * 0.6);
    b.body.setTranslation(at, true);
  }
  if (vel) b.body.setLinvel(vel, true);
  if (thrown) {
    b.flown = { x: at.x, z: at.z, at: w.time, by: thrown };
    w.emit({ t: 'toss', at });
  }
}
export const LOB_FRIEND = 0.45;
/** Lets go of the friend overhead: down in front, or thrown where the bean looks. */
export function putDown(w: World, a: Player, hard: boolean): void {
  const b = w.players.get(a.lift);
  if (!b) return;
  const v = a.body.linvel();
  if (!hard) {
    const c = a.body.translation();
    b.body.setTranslation(v3(c.x + Math.sin(a.face) * 0.62, c.y + 0.35, c.z + Math.cos(a.face) * 0.62), true);
    return free(w, b, v3(v.x, 0, v.z));
  }
  const f = scale(throwDir(a.input.yaw, a.input.pitch, LOB_FRIEND), a.fx.strong ? 13 : 9);
  free(w, b, v3(v.x + f.x, Math.max(0, v.y * 0.5) + f.y, v.z + f.z), a.name);
}

/** Moves a bean that something holds. False once it is on its own feet again. */
export function stepHeld(w: World, p: Player, dt: number): boolean {
  const by = p.by;
  if (!by) return false;
  let at: Vec;
  let vel: Vec;
  if ('who' in by) {
    const a = w.players.get(by.who);
    if (!a || a.lift !== p.id || a.seat) {
      free(w, p);
      return false;
    }
    at = add(a.body.translation(), v3(0, 0.98, 0));
    vel = a.body.linvel();
    p.face = a.face;
  } else {
    const m = w.machines.get(by.c);
    const part = m?.byId.get(by.p);
    if (!m || !part) {
      free(w, p);
      return false;
    }
    const body = m.bodyOf(part);
    at = addScaled(m.posOf(part), m.dirOf(part, DIRS[part.dir]), CELL + 0.12);
    vel = body.velocityAtPoint(at);
    if (body.isDynamic()) body.applyImpulseAtPoint(v3(0, -PLAYER_KG * 9.81 * dt, 0), at, true);
  }
  const jump = p.input.jump && !p.jumpWas;
  p.jumpWas = p.input.jump;
  p.body.setTranslation(at, true);
  p.body.setLinvel(vel, true);
  // Nobody is held against their will.
  if (jump) free(w, p, add(vel, v3(0, 6.2, 0)));
  return !jump;
}
/** Feet cannot hold on to a floor that swings up fast and leans: a catapult throws the bean on it. */
export function fling(w: World, p: Player, floor: { vel: Vec; n: Vec }): boolean {
  if (p.floor === null || p.coat?.k === 'glue' || floor.vel.y < 3.5 || floor.n.y > 0.94) return false;
  const at = p.body.translation();
  p.flown = { x: at.x, z: at.z, at: w.time, by: 'máy' };
  // Long enough for the arm to finish its swing against the soles.
  p.jumpLock = 0.5;
  w.emit({ t: 'toss', at });
  return true;
}
/** Tells how far a thrown bean flew, once it is down. */
export function landing(w: World, p: Player): void {
  const f = p.flown;
  if (!f || w.time - f.at < 0.3 || !(p.grounded || p.swim || p.seat)) return;
  const at = p.body.translation();
  p.flown = undefined;
  w.onToss(p, f.by, Math.hypot(at.x - f.x, at.z - f.z));
}

const say = (n: number): string => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
/** Keeps the town's record for thrown beans, by hand or by machine. */
export function record(g: Game, p: Player, by: string, m: number): void {
  // Nobody threw it: it came with the speed of the dragon.
  if (m < 3 || by === DRAGON) return;
  if (!by) return swung(g, p, m);
  const best = g.stats.toss ?? 0;
  if (m <= best + 0.05) return g.note(p.id, 'info', `Bay ${say(m)} m. Kỷ lục phố: ${say(best)} m.`);
  g.stats.toss = Math.round(m * 10) / 10;
  g.changed = true;
  g.note(0, 'good', `Kỷ lục ném đậu mới: ${p.name} bay ${say(m)} m, ${by} ném.`);
}

/** The same for a jump off a rope. */
function swung(g: Game, p: Player, m: number): void {
  if (m > 5) g.discover('swing');
  const best = g.stats.swing ?? 0;
  if (m <= best + 0.05) return g.note(p.id, 'info', `Đu dây bay ${say(m)} m. Kỷ lục phố: ${say(best)} m.`);
  g.stats.swing = Math.round(m * 10) / 10;
  g.changed = true;
  g.note(0, 'good', `Kỷ lục đu dây mới: ${p.name} bay ${say(m)} m.`);
}

/** Food, soap, glue or water for a friend, or for oneself. */
export function treat(g: Game, pl: Player, who: number, mat: MatId): string | void {
  const b = g.world.players.get(who);
  if (!b) return;
  const at = b.body.translation();
  if (!g.near(pl, at, 4)) return 'Xa quá, lại gần hơn.';
  if (FOODS[mat]) {
    const no = eat(g, b, mat);
    if (!no && b !== pl) g.note(b.id, 'info', `${pl.name} mời bạn ${MATS[mat].name.toLowerCase()}.`);
    return no;
  }
  if (mat !== 'soap' && mat !== 'glue' && mat !== 'water') return;
  if (mat === 'water' ? !b.coat && !b.dust : b.coat?.k === mat && b.coat.s > BEAN_COAT - 4) return;
  if (!g.take({ [mat]: 1 })) return `Hết ${MATS[mat].name.toLowerCase()} rồi.`;
  b.coat = mat === 'water' ? undefined : { k: mat as Coat, s: BEAN_COAT };
  if (mat === 'water') b.dust = undefined;
  if (mat === 'soap' && b.by) free(g.world, b, scale(b.body.linvel(), 1));
  g.world.emit({ t: 'smear', at, mat });
  if (b !== pl) g.note(b.id, 'info', mat === 'soap' ? `${pl.name} bôi xà phòng lên bạn. Trơn quá!` : mat === 'glue' ? `${pl.name} bôi hồ lên bạn. Dính chân rồi!` : `${pl.name} rửa sạch cho bạn.`);
}
