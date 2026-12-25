import type { ItemView, Mirror } from '@starlight/net';
import { beansToLift, cargoDef, dist, HOOK_H, isFish, kgText, LIFT_LIMIT, LIFT_STRONG, SCALES, v3, worth, type FishKind, type Vec } from '@starlight/sim';
import { freshness } from '../ui/rod';
import { partPose } from '../view/machines';
import { off } from './kiting';
import type { Hit } from './pick';
import { handy, opens } from './reach';
import { fishKg, inWater, TAKES } from './rod';
import { strong, type Say } from './things';

/** A scale is meant from this near, m, and that far from straight ahead, radians; right below it any side will do. */
const AT = 4.2;
const ASIDE = 1.2;
const BELOW = 1.9;
/** A heavy fish in the water is meant within this angle around the reticle, radians. */
const WIDE = 1.1;
/** On a deck the view goes up and down with the waves: what the reticle only brushes for less than this does not take the place of such a fish, s. */
const BRUSHES = 0.45;
/** So near a table one can lay a fish on it, m. */
const BOARD = 2.3;
/** What nobody wants to buy, and what has no weight worth telling. */
const POOR = new Set<string>(['fish_dep', 'fish_noc']);
const nameOf = (i: ItemView): string => cargoDef(i.kind as FishKind).name;
const tooMuch = (m: Mirror, kg: number): boolean => kg > (strong(m) ? LIFT_STRONG : LIFT_LIMIT);

/** A fish that lies there, or hangs on the line of a friend. */
export function aboutFish(m: Mirror, i: ItemView): Say {
  const kg = fishKg(i);
  const heavy = tooMuch(m, kg);
  const d = cargoDef(i.kind as FishKind);
  if (i.kind === 'fish_dep') return { tip: { title: d.name, lines: [d.text], keys: [['E', 'Nhặt']] }, cmd: { c: 'grab', item: i.id } };
  const alive = !!i.fin?.alive;
  const how = alive ? (i.fin?.spent ? 'đã kiệt sức' : 'còn giãy khoẻ') : freshness(i.fin?.fresh ?? 1);
  return {
    tip: { title: d.name, lines: [`${kgText(kg)}, ${how}. ${d.text}`], keys: [['E', heavy ? 'Khiêng chung' : alive ? 'Bắt cá' : 'Nhặt cá']], warn: heavy ? 'Nặng quá sức một đậu' : undefined },
    cmd: { c: heavy ? 'haul' : 'grab', item: i.id },
  };
}
/** What the reticle is on has a use of its own, which somebody may want instead of a fish. Bare boards have none. */
const wanted = (m: Mirror, h: Hit | null): boolean => (h?.t === 'part' ? handy(h.part) : h?.t === 'building' ? opens(h.b) : h?.t === 'item' && !isFish(m.items.get(h.id)?.kind ?? ''));
/**
 * A heavy fish in the water that is beaten, or that friends hold on to already: free hands nearby are meant for it,
 * and nobody has to find it with the reticle down there among the waves.
 */
export class BigFish {
  private sure = -9;

  /** `seen`: what the reticle is on. */
  find(m: Mirror, me: Vec, eye: { pos: Vec; dir: Vec }, seen: Hit | null): (Say & { at: Vec }) | null {
    const other = wanted(m, seen);
    if (other && m.shown - this.sure > BRUSHES) return null;
    const say = bigFish(m, me, eye);
    if (say && !other) this.sure = m.shown;
    return say;
  }
}
function bigFish(m: Mirror, me: Vec, eye: { pos: Vec; dir: Vec }): (Say & { at: Vec }) | null {
  let best: { i: ItemView; crew: number } | null = null;
  let low = WIDE;
  for (const i of m.items.values()) {
    if (!isFish(i.kind) || m.taken(i.id) || !tooMuch(m, fishKg(i)) || dist(i.track.p, me) > TAKES) continue;
    let crew = 0;
    for (const p of m.players.values()) if (p.haul === i.id) crew++;
    if (!crew && (!inWater(i) || (i.fin?.alive && !i.fin.spent))) continue;
    const aside = off(eye, i.track.p) - (crew ? 0.3 : 0);
    if (aside < low) [low, best] = [aside, { i, crew }];
  }
  if (!best) return null;
  const { i, crew } = best;
  const kg = fishKg(i);
  const lines = [`${kgText(kg)}${crew ? `, ${crew} đậu đang khiêng` : ''}.`];
  const short = beansToLift(kg) - crew;
  if (short > 1) lines.push(`Cần ${short} đậu mới nhấc nổi.`);
  return { tip: { title: nameOf(i), lines, keys: [['E', inWater(i) ? 'Móc cá lên' : 'Khiêng chung']] }, cmd: { c: 'haul', item: i.id }, at: i.track.p };
}
/** A table or a stove to cut a fish up on: the one under the reticle, or else whatever stands ahead within reach of the arms. */
function board(m: Mirror, me: Vec, yaw: number, hit: Hit | null): { con: number; part: number; at: Vec } | null {
  let best: { con: number; part: number; at: Vec } | null = null;
  let low = Infinity;
  for (const c of m.cons.values())
    for (const p of c.parts) {
      if (p.kind !== 'stove' && p.kind !== 'table') continue;
      const at = partPose(c, p).p;
      const [dx, dz] = [at.x - me.x, at.z - me.z];
      const far = Math.hypot(dx, dz);
      const turn = Math.atan2(dx, dz) - yaw;
      const aside = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
      const aimed = hit?.t === 'part' && hit.con.id === c.id && hit.part.id === p.id;
      if (!aimed && (far > BOARD || Math.abs(at.y - me.y) > 1.2 || (aside > ASIDE && far > 0.9))) continue;
      const cost = aimed ? -1 : far + aside;
      if (cost < low) [low, best] = [cost, { con: c.id, part: p.id, at: v3(at.x, at.y + 0.25, at.z) }];
    }
  return best;
}
/** The scale somebody means who brings a fish: ahead of them, or right above. */
function scaleFor(me: Vec, yaw: number): (typeof SCALES)[number] | undefined {
  return SCALES.find((q) => {
    const [dx, dz] = [q.x - me.x, q.z - me.z];
    const far = Math.hypot(dx, dz);
    const turn = Math.atan2(dx, dz) - yaw;
    return far < AT && Math.abs(q.y - me.y) < 3 && (far < BELOW || Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < ASIDE);
  });
}
/** What a scale would pay for it, in words. */
const price = (i: ItemView, kg: number): string => (POOR.has(i.kind) ? 'Thứ này không ai mua đâu.' : `Đáng chừng ${worth(i.kind as FishKind, kg, i.fin?.fresh)} Xu, ${freshness(i.fin?.fresh ?? 1)}.`);
/** A fish that several carry between them, before a scale: it goes straight up on the hook. */
export function bringingTogether(me: Vec, yaw: number, i: ItemView): string | null {
  return isFish(i.kind) && !POOR.has(i.kind) && scaleFor(me, yaw) && dist(i.track.p, me) < AT ? price(i, fishKg(i)) : null;
}
/** A fish in the arms: up on the hook of a scale, or onto a board to be cut up. */
export function bringing(m: Mirror, me: Vec, yaw: number, hit: Hit | null, i: ItemView): (Say & { at?: Vec }) | null {
  if (!isFish(i.kind)) return null;
  const kg = fishKg(i);
  const title = i.kind === 'fish_dep' ? nameOf(i) : `${nameOf(i)}, ${kgText(kg)}`;
  const b = i.kind === 'fish_dep' ? null : board(m, me, yaw, hit);
  if (b) return { tip: { title, lines: i.kind === 'fish_noc' ? ['Nấu kiểu gì nó cũng còn độc.'] : [], keys: [['E', 'Làm cá']] }, cmd: { c: 'use', con: b.con, part: b.part }, at: b.at };
  const s = scaleFor(me, yaw);
  if (!s) return null;
  return { tip: { title, lines: [price(i, kg)], keys: [['E', 'Cân cá']] }, cmd: { c: 'weigh' }, at: v3(s.x, s.y + HOOK_H, s.z) };
}
/** The scale under the reticle, with nothing in the arms: a fish that lies right below it can be weighed as well. */
export function aboutScale(m: Mirror, at: Vec): Say {
  const lies = [...m.items.values()].some((i) => isFish(i.kind) && !POOR.has(i.kind) && !inWater(i) && !m.taken(i.id) && dist(i.track.p, at) < AT);
  return { tip: { title: 'Cân cá', lines: ['Treo cá lên móc: nặng bao nhiêu, tươi cỡ nào, trả đúng bấy nhiêu.'], keys: lies ? [['E', 'Cân con cá dưới đất']] : [] }, cmd: lies ? { c: 'weigh' } : null };
}
