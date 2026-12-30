import type { Mirror, PlayerView, RopeRow } from '@starlight/net';
import { add, bagText, cargoDef, dist, dot, gripAt, has, isCritter, isFish, len, LIFT_LIMIT, LIFT_STRONG, meets, mouthOf, partDef, qConj, ROPE_BREAK, ROPE_COST, ROPE_MAX, ROPE_THROW, rotate, sameEnd, scale, sizeOf, sub, v3, type CargoKind, type Command, type End, type Terrain, type Vec } from '@starlight/sim';
import { partPose } from '../view/machines';
import { endPoint, viaPoint, type RopeSpot, type RopeView } from '../view/ropes';
import type { Tip } from './hands';
import { pick, type Hit } from './pick';
import { handy, markOf, seatOf } from './reach';

/** What a rope can be tied to: where, and what to call it. */
export interface Post {
  to: End;
  at: Vec;
  name: string;
  /** What the key does, where "Buộc vào ..." is not the word for it. */
  act?: string;
}
/** What hands can do with a rope right now. */
export interface RopeWork {
  tip: Tip;
  /** For E, and for the left button. */
  use?: Command;
  tie?: Command;
  /** For G and for Y: shorter, longer, or over to a friend. */
  g?: Command;
  y?: Command;
  /** For R: ties it round the own waist, or takes it off again. */
  belt?: Command;
  /** For the right button. */
  loose?: Command;
  /** Where the label hangs, and the way the rope would go. */
  at?: Vec;
  path?: Vec[];
}
/** How high a peg stands out of the ground, metres. */
const PEG = 0.14;
/** Knots are untied from this near, metres. */
const KNOTS = 4;
const TREES = new Set(['bamboo', 'wood', 'latex']);
const m1 = (v: number): string => v.toLocaleString('vi-VN', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const small = (s: string): string => s[0].toLowerCase() + s.slice(1);

/** What the reticle is on, as something to tie a rope to; a word when that will not do. */
export function postAt(m: Mirror, hit: Hit | null): Post | string | null {
  if (!hit) return null;
  switch (hit.t) {
    case 'part': {
      const body = hit.con.bodies.get(hit.part.g);
      if (!body) return null;
      const no = m.locked(hit.con);
      if (no) return no;
      const d = sub(hit.at, partPose(hit.con, hit.part).p);
      const l = len(d);
      return { to: { k: 'part', c: hit.con.id, id: hit.part.id, at: rotate(qConj(body.q), scale(d, l > 0.45 ? 0.45 / l : 1)) }, at: hit.at, name: small(partDef(hit.part.kind).name) };
    }
    case 'item': {
      const i = m.items.get(hit.id);
      if (!i) return null;
      const r = sizeOf(i);
      if (isFish(i.kind)) return { to: { k: 'item', id: i.id, at: mouthOf(r) }, at: add(i.track.p, rotate(i.track.q, mouthOf(r))), name: `miệng ${small(cargoDef(i.kind as CargoKind).name)}` };
      const d = sub(hit.at, i.track.p);
      const own = rotate(qConj(i.track.q), len(d) < 0.05 ? v3(0, 1, 0) : d);
      const box = !isCritter(i.kind) && !i.r && cargoDef(i.kind as CargoKind).shape === 'box';
      const on = scale(own, r / (box ? Math.max(Math.abs(own.x), Math.abs(own.y), Math.abs(own.z)) : len(own)));
      return { to: { k: 'item', id: i.id, at: on }, at: add(i.track.p, rotate(i.track.q, on)), name: small(cargoDef(i.kind as CargoKind).name) };
    }
    case 'bean':
      return { to: { k: 'bean', id: hit.id }, at: m.players.get(hit.id)?.track.p ?? hit.at, name: m.players.get(hit.id)?.name || 'bạn' };
    case 'node': {
      const { node: n } = hit;
      const way = Math.hypot(hit.at.x - n.x, hit.at.z - n.z) || 1;
      const tree = TREES.has(n.mat);
      const at = tree ? v3(n.x + ((hit.at.x - n.x) / way) * 0.16, hit.at.y, n.z + ((hit.at.z - n.z) / way) * 0.16) : hit.at;
      return { to: { k: 'still', at }, at, name: tree ? 'thân cây' : 'tảng đá' };
    }
    case 'person':
      return 'Đừng buộc người ta vào dây';
    case 'building':
      return { to: { k: 'still', at: hit.at }, at: hit.at, name: hit.b.kind === 'post' ? 'cột đèn' : hit.b.kind === 'dock' ? 'cầu tàu' : 'chỗ này' };
    case 'ground': {
      if (hit.water) return 'Mặt nước không giữ được dây';
      const at = v3(hit.at.x, hit.at.y + PEG, hit.at.z);
      return { to: { k: 'still', at }, at, name: 'cọc', act: 'Đóng cọc xuống đất' };
    }
  }
}
/** What is a step ahead of the feet, under them or behind them: good enough for a peg while the eyes are out at sea. */
export function underfoot(m: Mirror, terrain: Terrain, me: Vec, yaw: number): Hit | null {
  for (const s of [0.6, 0.25, 0, -0.35]) {
    const hit = pick(m, terrain, [], v3(me.x + Math.sin(yaw) * s, me.y + 0.3, me.z + Math.cos(yaw) * s), v3(0, -1, 0), { max: 1.3, things: true });
    if (hit && hit.at.y > 0.05) return hit;
  }
  return null;
}
/** What an end is tied to, in the middle of a sentence. */
function endName(m: Mirror, e: End): string {
  if (e.k === 'bean') return e.id === m.you ? 'bạn' : m.players.get(e.id)?.name || 'một đậu';
  if (e.k === 'item') return small(cargoDef((m.items.get(e.id)?.kind ?? 'crate') as CargoKind).name);
  if (e.k === 'still') return 'một chỗ chắc';
  const c = m.cons.get(e.c) ?? [...m.cons.values()].find((x) => x.byId.has(e.id));
  const p = c?.byId.get(e.id);
  return p ? small(partDef(p.kind).name) : 'một linh kiện';
}
/** Does not give way, whoever pulls. */
function firm(m: Mirror, e: End): boolean {
  const c = e.k === 'part' ? m.cons.get(e.c) : undefined;
  return e.k === 'still' || (!!c && (!c.live || c.parts.some((p) => p.kind === 'foundation')));
}
/** More than this is too much for the arms of one bean, kg. */
const armful = (m: Mirror): number => (m.me.fx.some(([k]) => k === 'strong') ? LIFT_STRONG : LIFT_LIMIT) * 1.3;
const strain = (r: RopeRow): string | undefined => (r.load ? `Dây đang chịu ${r.load} kg, đứt ở ${Math.round(ROPE_BREAK / 9.81 / 10) * 10} kg.` : undefined);

/** From here a rope goes on to its loose end: its last pulley, or its first end. How far along it that is, too. */
function lastHold(m: Mirror, r: RopeRow): { p: Vec; s: number } | undefined {
  const v = r.via?.[r.via.length - 1];
  const p = v ? viaPoint(m, v) : r.a && endPoint(m, r.a);
  return p && { p, s: v ? v[2] : 0 };
}
/** Where its free end hangs down to. */
export function looseEnd(m: Mirror, r: RopeRow, terrain: Terrain): Vec | null {
  const from = r.b ? undefined : lastHold(m, r);
  return from ? v3(from.p.x, Math.max(from.p.y - (r.len - from.s), terrain.ground(from.p.x, from.p.y, from.p.z) + 0.2), from.p.z) : null;
}
/** What hangs on it has come all the way up to a pulley. */
function atTop(m: Mirror, r: RopeRow): boolean {
  const from = r.a && endPoint(m, r.a);
  const wheels = (r.via ?? []).flatMap((v) => {
    const p = viaPoint(m, v);
    return p ? [{ p, con: v[0] }] : [];
  });
  return wheels.length > 0 && meets([...(from ? [{ p: from, con: r.a!.k === 'part' ? r.a!.c : undefined }] : []), ...wheels], 0.12);
}
const gear = (m: Mirror, e: End | undefined): string | undefined => (e?.k === 'part' ? m.cons.get(e.c)?.byId.get(e.id)?.kind : undefined);
/** Led through pulleys, or wound up on a winch: a rope to lift things with, which nobody wants to thread again. */
export const hoists = (m: Mirror, r: RopeRow): boolean => !!r.via?.length || [r.a, r.b].some((e) => gear(m, e) === 'winch');

const round = (you: PlayerView): Command => ({ c: 'tie', to: { k: 'bean', id: you.id } });

/** Nothing under its feet: all its weight is on the rope. */
export const hanging = (p: PlayerView): boolean => p.rope > 0 && !p.grounded && !p.swim && !p.held && !p.seated;

/** Friend with free hands that the end of a rope would fly to: near the reticle is enough, and an edge in between does not matter. */
export function catcher(m: Mirror, you: PlayerView, eye: { pos: Vec; dir: Vec }): PlayerView | undefined {
  let best: PlayerView | undefined;
  let low = 0.24;
  for (const p of m.players.values()) {
    if (p.id === you.id || p.seated || p.held || p.rope || p.carry || dist(p.track.p, you.track.p) > ROPE_THROW) continue;
    const d = sub(p.track.p, eye.pos);
    const off = Math.acos(Math.min(1, dot(d, eye.dir) / (len(d) || 1)));
    if (off < low) [low, best] = [off, p];
  }
  return best;
}
/** A rope tool in hand, or a rope whose other end is still free. */
export function ropeWork(m: Mirror, you: PlayerView, rope: RopeRow | undefined, hit: Hit | null, eye: { pos: Vec; dir: Vec }): RopeWork {
  const spot = hanging(you) ? null : postAt(m, hit);
  const post = typeof spot === 'string' ? null : spot;
  const bad = typeof spot === 'string' ? spot : undefined;
  if (!rope) {
    const bag = m.town?.bag ?? {};
    const tip: Tip = { title: 'Dây thừng', lines: [], keys: [], bad };
    if (!m.town?.sandbox && !has(bag, ROPE_COST)) {
      tip.bad = `Bện một sợi cần ${bagText(ROPE_COST)}`;
      return { tip, at: post?.at };
    }
    if (post) tip.keys.push(['Chuột trái', post.act ?? `Buộc vào ${post.name}`]);
    else if (!bad) tip.lines.push('Ngắm chỗ muốn buộc đầu đầu tiên: linh kiện, món hàng, con vật, cây, tường, đất hay một người bạn.');
    tip.keys.push(['R', 'Buộc vào mình'], ['Chuột phải', 'Thôi']);
    return { tip, tie: post ? { c: 'tie', to: post.to } : undefined, belt: round(you), at: post?.at };
  }
  const pays = rope.pays === you.id;
  const s = rope.hands.find(([who]) => who === you.id)?.[1] ?? rope.len;
  const from = lastHold(m, rope);
  const me = gripAt({ grounded: you.grounded, swim: you.swim, face: you.faceNow }, you.track.p, true);
  const tip: Tip = { title: `Dây thừng ${m1(pays && from ? from.s + dist(from.p, me) : rope.len)} m`, lines: [], keys: [], bad };
  const out: RopeWork = { tip, use: pays ? { c: 'taut' } : { c: 'drop' }, at: post?.at };
  const heavy = strain(rope);
  if (hanging(you)) {
    if (rope.a && rope.b) tip.keys.push(['Giữ C', 'Phanh'], ['Giữ Space', 'Leo ngược lên'], ['E', 'Buông tay']);
    else tip.keys.push(['WASD', 'Đu'], ['Giữ Space', 'Leo lên'], ['Giữ C', 'Tụt xuống'], ['E', 'Nhảy ra']);
    return out;
  }
  if (rope.b) {
    if (heavy) tip.lines.push(heavy);
    if (rope.a && firm(m, rope.a) && firm(m, rope.b)) {
      tip.lines.push('Bước khỏi mép hay nhảy lên là trượt theo dây.');
      tip.keys.push(['E', 'Buông ra']);
    } else tip.keys.push(['E', 'Buông ra'], ['Giữ C', 'Kéo'], ['Giữ T', 'Nới tay']);
    return out;
  }
  if (rope.a) tip.lines.push(`Đầu kia buộc vào ${endName(m, rope.a)}${rope.via ? `, chạy qua ${rope.via.length} ròng rọc` : ''}.`);
  if (heavy && !pays) {
    if (atTop(m, rope)) tip.lines.push('Đã kéo lên sát ròng rọc. Buộc đầu dây này vào đâu đó là nó treo yên.');
    else tip.lines.push(rope.load > armful(m) * rope.hands.length ? `Dây đang chịu ${rope.load} kg, quá sức rồi. Rủ thêm bạn nắm chung, luồn dây qua ròng rọc gắn trên vật nặng, hoặc buộc đầu này vào tời.` : heavy);
  }
  const wheel = post && rope.a && gear(m, post.to) === 'pulley' && post.to.k === 'part' ? post.to.id : 0;
  if (post && !(rope.a && sameEnd(rope.a, post.to))) {
    const l = from ? (pays ? from.s + dist(from.p, post.at) : s + dist(me, post.at)) : rope.len;
    if (l > ROPE_MAX) tip.bad = `Dây dài nhất ${ROPE_MAX} m, chỗ này cần ${Math.round(l)} m`;
    else if (wheel && rope.via?.some(([, id]) => id === wheel)) tip.lines.push('Dây đã luồn qua ròng rọc này.');
    else {
      tip.keys.push(['Chuột trái', wheel ? 'Luồn qua ròng rọc' : (post.act ?? `${hoists(m, rope) ? 'Móc' : 'Buộc'} vào ${post.name}`)]);
      out.tie = { c: 'tie', to: post.to };
      out.path = sagging(from && pays ? from.p : me, post.at);
    }
  }
  const mate = catcher(m, you, eye);
  if (mate) {
    tip.keys.push(['G', `Ném đầu dây cho ${mate.name || 'bạn'}`]);
    out.g = { c: 'pass', who: mate.id };
  }
  if (pays) tip.keys.push(['E', 'Giữ độ dài, kéo đi']);
  else tip.keys.push(['E', 'Buông ra'], ['Giữ C', 'Kéo vào'], ['Giữ T', 'Thả dài ra']);
  if (!(rope.a?.k === 'bean' && rope.a.id === you.id)) {
    tip.keys.push(['R', 'Buộc vào mình']);
    out.belt = round(you);
  }
  // With a hoist the right button only opens the hands, which E does already unless the rope still runs out through them.
  if (!hoists(m, rope)) {
    tip.keys.push(['Chuột phải', 'Gỡ dây']);
    out.loose = { c: 'untie', id: rope.id };
  } else if (pays) {
    tip.keys.push(['Chuột phải', 'Buông ra']);
    out.loose = { c: 'drop' };
  }
  return out;
}
function sagging(a: Vec, b: Vec): Vec[] {
  const low = Math.min(0.6, dist(a, b) * 0.05);
  return Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    return v3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - low * 4 * t * (1 - t), a.z + (b.z - a.z) * t);
  });
}

/** The rope round the own waist, for a bean that aims at nothing: whoever tied it there, it comes off at a touch. */
export function ropeOnMe(m: Mirror, you: PlayerView): RopeWork | null {
  const r = [...m.ropes.values()].find((x) => [x.a, x.b].some((e) => e?.k === 'bean' && e.id === you.id));
  return r ? { tip: { title: r.line ? 'Lưỡi câu móc vào áo' : 'Dây buộc quanh mình', lines: [], keys: [['R', 'Gỡ ra']] }, belt: { c: 'untie', id: r.id } } : null;
}

/** A rope near the reticle, unless something else is meant more clearly. */
export function meantRope(ropes: RopeView, m: Mirror, you: PlayerView, eye: { pos: Vec; dir: Vec }, hit: Hit | null): RopeSpot | null {
  const air = !you.grounded && !you.swim;
  const c = ropes.find(m, eye, you.track.p, air);
  if (!c || !hit || air || hit.t === 'ground' || (hit.t === 'part' && !handy(hit.part) && !seatOf(hit.con))) return c;
  const d = sub(markOf(m, hit), eye.pos);
  const off = Math.acos(Math.min(1, dot(d, eye.dir) / (len(d) || 1)));
  return c.off < 0.05 || c.off < off * 0.7 ? c : null;
}
/** The end of a rope that hands near this spot of it would untie: right next to a knot, with a hoist from anywhere. */
function knotNear(m: Mirror, you: PlayerView, r: RopeRow, s: number): 'a' | 'b' | undefined {
  if (!r.a || !r.b) return undefined;
  const lifts = hoists(m, r);
  const far = { a: s, b: r.len - s };
  return (['a', 'b'] as const)
    .filter((k) => {
      const e = r[k]!;
      const at = endPoint(m, e);
      return !!at && dist(at, you.track.p) < KNOTS && (lifts ? gear(m, e) !== 'winch' : far[k] < Math.min(0.9, r.len * 0.3)) && !(e.k === 'bean' && e.id === you.id);
    })
    .sort((x, y) => far[x] - far[y])[0];
}
/** A rope near empty hands. */
export function ropeNear(m: Mirror, you: PlayerView, spot: RopeSpot): RopeWork | null {
  const r = m.ropes.get(spot.id);
  if (!r) return null;
  // The loose end of a hoist is what one wants to have in the hands, not the rope a little above it.
  const hook = !r.b && hoists(m, r) && r.len - spot.s < 1.3;
  const tip: Tip = { title: hook ? 'Móc cẩu' : `Dây thừng ${m1(r.len)} m`, lines: [], keys: [['E', hook ? 'Cầm móc' : 'Nắm dây']] };
  const out: RopeWork = { tip, use: { c: 'rope', id: r.id, s: hook ? r.len : spot.s }, g: { c: 'reel', id: r.id, by: -1 }, y: { c: 'reel', id: r.id, by: 1 }, at: spot.at };
  // In the air there is only time for one word.
  if (you.grounded || you.swim) {
    const ends = [r.a, r.b].filter((e): e is End => !!e).map((e) => endName(m, e));
    const over = r.via ? ` qua ${r.via.length} ròng rọc` : '';
    tip.lines.push(ends.length > 1 ? `Từ ${ends[0]}${over} tới ${ends[1]}.` : `Buộc vào ${ends[0] ?? 'không gì cả'}${over}, đầu kia thả lỏng.`);
    const heavy = strain(r);
    if (heavy) tip.lines.push(heavy);
    tip.keys.push(['G', 'Ngắn lại'], ['Y', 'Dài ra']);
    // The button that has just taken the hook off some goods must not take the whole rope off the crane next.
    if (!hook) {
      const end = knotNear(m, you, r, spot.s);
      out.loose = { c: 'untie', id: r.id, end };
      tip.keys.push(['Chuột phải', end ? `Tháo khỏi ${endName(m, r[end]!)}` : 'Gỡ dây']);
    }
  }
  return out;
}
/** The knot on the thing under the reticle: what the right button does with it, in a word. */
export function knotOn(m: Mirror, hit: Hit): { word: string; cmd: Command } | undefined {
  const on = (e: End | undefined): boolean => !!e && ((hit.t === 'part' && e.k === 'part' && e.id === hit.part.id) || ((hit.t === 'item' || hit.t === 'bean') && e.k === hit.t && e.id === hit.id));
  for (const r of m.ropes.values())
    for (const end of ['a', 'b'] as const)
      // The line of a kite is wound up at the rack, never untied.
      if (!r.line && on(r[end])) return r.a && r.b ? { word: hoists(m, r) && gear(m, r[end]) !== 'winch' ? 'Tháo móc' : 'Tháo dây', cmd: { c: 'untie', id: r.id, end } } : { word: 'Gỡ dây', cmd: { c: 'untie', id: r.id } };
  return undefined;
}
