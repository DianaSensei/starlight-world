import type { Mirror, PlayerView, RopeRow } from '@starlight/net';
import { windOn, cargoDef, chimes, clamp, dist, isKite, len, LINE_FREE, noteOf, RACK_SLOTS, rackAt, SINGS, sub, TOGETHER, v3, wind, type CargoKind, type KiteKind, type Vec } from '@starlight/sim';
import { kiteBy, kitesOf, lineRow } from '../view/flying';
import { endPoint } from '../view/ropes';
import type { Tip } from './hands';
import type { Hit } from './pick';
import { catcher, postAt, type RopeWork } from './rope';
import type { Say } from './things';

/** The rack, a line that is tied or runs away, and a friend with a kite are in reach from this near, m. */
const AT_RACK = 3.2;
const NEAR = 3.9;
/** A line is tied to what is this near, and a kite picked up that lies this near, m. */
const TIES = 3.2;
const LIES = 2.6;
/** So far off the reticle may be, rad: from a kite on the rack, from a reel that runs over the grass, from a knot, and from a friend with a kite. */
const [ASIDE, RUNS, KNOT, BESIDE] = [0.42, 0.9, 0.2, 0.5];

const small = (s: string): string => s[0].toLowerCase() + s.slice(1);
const nameOf = (kind: string): string => cargoDef(kind as CargoKind).name;
const called = (m: Mirror, id: number): string => m.players.get(id)?.name || 'bạn';
/** How far the reticle is from a place, rad. */
export function off(eye: { pos: Vec; dir: Vec }, p: Vec): number {
  const d = sub(p, eye.pos);
  return Math.acos(clamp((d.x * eye.dir.x + d.y * eye.dir.y + d.z * eye.dir.z) / (len(d) || 1), -1, 1));
}
/** The kite on the rack that is meant. */
function slotAt(me: Vec, eye: { pos: Vec; dir: Vec }): { kind: KiteKind; at: Vec } | undefined {
  return RACK_SLOTS.map(({ kind }) => ({ kind, at: rackAt(kind) }))
    .filter(({ at }) => Math.hypot(at.x - me.x, at.z - me.z) < AT_RACK && Math.abs(at.y - me.y) < 3 && off(eye, at) < ASIDE)
    .sort((a, b) => off(eye, a.at) - off(eye, b.at))[0];
}

/** For free hands: a kite on the rack, the line of one that flies by itself, or a friend who holds one up.
 *  `near`: what rough aim finds. Unless `open` that is something else, and only a reel that a kite runs away with comes first. */
export function kiting(m: Mirror, me: Vec, eye: { pos: Vec; dir: Vec }, seen: Hit | null, near: Hit | null = seen, open = true): (Say & { at: Vec }) | null {
  // Rough aim is enough for a friend with a kite, also past the table or the post in between.
  const who = seen?.t === 'bean' ? seen : near;
  const past = !who || who.t === 'ground' || who.t === 'building';
  const mate = who?.t === 'bean' ? m.players.get(who.id) : past ? [...m.players.values()].find((p) => p.id !== m.you && isKite(m.items.get(p.carry)?.kind ?? '') && off(eye, p.track.p) < BESIDE) : undefined;
  const lent = mate?.carry ?? 0;
  if (mate && isKite(m.items.get(lent)?.kind ?? '') && !lineRow(m, lent)?.hands.length && dist(mate.track.p, me) < NEAR)
    return { tip: { title: nameOf(m.items.get(lent)!.kind), lines: [`${called(m, mate.id)} giữ diều, bạn cầm dây đi ra xa.`], keys: [['E', 'Cầm dây']] }, cmd: { c: 'line', id: lent }, at: mate.track.p };
  if (seen?.t === 'bean' || seen?.t === 'person') return null;
  for (const r of m.ropes.values()) {
    if (r.line !== 'kite' || !r.b || r.a?.k !== 'item' || r.hands.length) continue;
    const at = endPoint(m, r.b);
    const reel = r.b.k === 'item' && m.items.get(r.b.id)?.kind === 'spool';
    if (!at || dist(at, me) > NEAR || off(eye, at) > (reel ? RUNS : KNOT)) continue;
    const k = m.items.get(r.a.id);
    if (!open && !(reel && k?.up)) continue;
    return { tip: { title: reel ? 'Cuộn dây diều' : 'Dây diều', lines: k?.up ? [`Diều đang ở trên cao ${Math.round(k.track.p.y - at.y)} m.`] : [], keys: [['E', reel ? 'Chụp lấy' : 'Cầm dây']] }, cmd: { c: 'line', id: r.a.id }, at };
  }
  const slot = !open || (seen && seen.t !== 'ground' && seen.t !== 'building') ? undefined : slotAt(me, eye);
  if (!slot) return null;
  return { tip: { title: nameOf(slot.kind), lines: [cargoDef(slot.kind).text ?? ''], keys: [['E', 'Lấy diều']] }, cmd: { c: 'kite', kind: slot.kind }, at: slot.at };
}
/** A kite in the arms: up into the wind with it, down on the grass, or back on the rack. */
export function bearing(m: Mirror, you: PlayerView, eye: { pos: Vec; dir: Vec }): Say & { at?: Vec } {
  const { kind } = m.items.get(you.carry)!;
  const slot = slotAt(you.track.p, eye);
  const toss: [string, string] = ['Chuột trái', 'Tung lên'];
  if (slot) return { tip: { title: nameOf(kind), lines: [], keys: [['E', slot.kind === kind ? 'Treo lại giá' : `Đổi lấy ${small(nameOf(slot.kind))}`], toss] }, cmd: { c: 'kite', kind: slot.kind }, at: slot.at };
  return { tip: { title: nameOf(kind), lines: [], keys: [toss, ['E', 'Đặt xuống, cầm dây đi']], quiet: true }, cmd: { c: 'drop' } };
}

/** The line of a kite in the hands. */
export function kiteWork(m: Mirror, you: PlayerView, r: RopeRow, hit: Hit | null, eye: { pos: Vec; dir: Vec }): RopeWork {
  const id = r.a?.k === 'item' ? r.a.id : 0;
  const k = m.items.get(id);
  const pays = r.pays === you.id;
  const tip: Tip = { title: k ? nameOf(k.kind) : 'Dây diều', lines: [], keys: [] };
  const out: RopeWork = { tip, use: pays ? { c: 'taut' } : { c: 'drop' } };
  const held = [...m.players.values()].some((p) => p.carry === id);
  const spot = postAt(m, hit);
  const post = spot && typeof spot !== 'string' && dist(spot.at, you.track.p) < TIES ? spot : null;
  if (k && !held && dist(k.track.p, you.track.p) < LIES) {
    tip.keys.push(['E', 'Ôm diều']);
    Object.assign(out, { use: { c: 'grab', item: id }, at: k.track.p });
  } else if (post && !pays) {
    tip.keys.push(['E', post.act ? 'Đóng cọc, buộc dây' : `Buộc dây vào ${post.name}`]);
    Object.assign(out, { use: { c: 'tie', to: post.to }, at: post.at });
  }
  const mate = catcher(m, you, eye);
  if (mate) {
    tip.keys.push(['G', `Đưa dây cho ${mate.name || 'bạn'}`]);
    out.g = { c: 'pass', who: mate.id };
  }
  tip.quiet = !tip.keys.length;
  if (!pays) tip.keys.push(['Giữ chuột trái', 'Thu dây'], ['Giữ chuột phải', 'Thả dây']);
  if (k?.up) tip.keys.push(['V', 'Nhìn từ diều']);
  if (tip.quiet) tip.keys.push(['E', pays ? 'Giữ dây' : 'Buông dây']);
  return out;
}

/** What the box at the foot of the screen tells of the kite in the arms or on the line in the hands. */
export interface Flight {
  id: number;
  arms: boolean;
  /** Metres above the hands and of line, and the pull as a share of what tears that. */
  high: number;
  line: number;
  pull: number;
  /** Wind where the kite is, m/s. */
  wind: { x: number; z: number; speed: number };
  say: string;
  tone: '' | 'good' | 'bad';
}
/** Pull from which on it gets dangerous, and from which on line runs out. A kite sinks and rises from these speeds on, m/s. */
const RED = 0.86;
const RUNS_OUT = 0.085;
const [SINKS, RISES] = [-0.45, 0.35];
/** High enough to stand by itself, and really high, m. */
const SAFE = 9;
const HIGH = 40;
/** The wind lifts a kite out of the arms from here on, and this is what one with a flute needs that somebody runs with, m/s. */
const BLOWS = 5;
const HEAVY = 3.2;
const NOTES = ['Đô', 'Rê', 'Mi', 'Sol', 'La'] as const;
const noteName = (n: number): string => `${NOTES[n % 5]}${n > 4 ? ' cao' : ''}`;

/** `yaw`: the way one looks; `winds`: the line is coming in. */
export function flightOf(m: Mirror, yaw: number, winds: boolean): Flight | null {
  const you = m.players.get(m.you);
  if (!you) return null;
  const own = you.carry && isKite(m.items.get(you.carry)?.kind ?? '') ? you.carry : kiteBy(m, you.id);
  const all = own ? kitesOf(m) : [];
  const k = all.find((x) => x.id === own);
  if (!k) return null;
  const arms = k.held === you.id;
  const at = arms ? v3(k.p.x, k.p.y + 3, k.p.z) : k.p;
  const blows = wind(at.x, at.y, at.z, m.shown, m.sky);
  const out: Flight = { id: k.id, arms, high: Math.max(0, k.p.y - k.from.y), line: k.line, pull: k.pull, wind: blows, say: '', tone: '' };
  const say = (text: string, tone: Flight['tone'] = ''): Flight => Object.assign(out, { say: text, tone });
  const r = lineRow(m, k.id);
  if (arms) {
    if (k.who) return say(`${called(m, k.who)} cầm dây. Dây căng rồi thì tung lên.`, k.line - dist(k.from, k.p) < 0.6 ? 'good' : '');
    // From straight ahead: less than a third of a circle off.
    const ahead = -(blows.x * Math.sin(yaw) + blows.z * Math.cos(yaw)) / Math.max(0.1, blows.speed);
    if (ahead < 0.6) return say('Quay ra đầu gió: xoay cho mũi tên chỉ thẳng về phía bạn.');
    if (blows.speed > BLOWS) return say('Gió mạnh: cứ tung lên là bay, khỏi cần chạy.', 'good');
    if (k.kind === 'kite_sao' && blows.speed < HEAVY) return say('Diều sáo nặng. Rủ bạn giữ diều đằng xa, hoặc lên Đồi Gió.');
    return say('Đúng hướng gió rồi. Tung lên và chạy!', 'good');
  }
  if (m.sky.thunder > 0.35 && k.up && out.high > 4) return say('Trời dông! Thu diều về kẻo sét đánh.', 'bad');
  if (k.held) return say(r?.pays ? `Đi ngược gió ra xa. ${called(m, k.held)} vẫn giữ diều.` : `Dây căng thì gọi ${called(m, k.held)} tung, rồi chạy.`);
  if (r?.pays) return say('Đi ngược gió cho dây dài ra, giữ dây lại rồi chạy.');
  const go = you.track.speed(m.shown);
  if (k.pull > RED) return say(Math.hypot(go.x, go.z) > 2 ? 'Dây căng quá! Đứng lại, hoặc thả bớt dây.' : 'Gió giật! Thả bớt dây.', 'bad');
  if (!k.up) return say('Chạy ngược gió cho diều cất lên.');
  if (winds) return say(k.line < NEAR ? 'Diều về tới nơi rồi, lại gần ôm lấy.' : 'Đang thu dây: diều xuống thấp dần.');
  // To wind the line in would only pull it down.
  if (k.v.y < SINKS) return say(out.high < SAFE ? 'Diều đang sụt: chạy ngược gió!' : 'Diều đang sụt: đi ngược gió!', 'bad');
  if (out.high < SAFE) return say(k.v.y < RISES ? 'Dưới thấp gió yếu. Chạy ngược gió cho diều lên cao nữa.' : k.line < LINE_FREE ? 'Diều lên rồi, dây tự ra. Chạy tiếp!' : 'Diều đang lên: thả thêm dây.');
  if (k.kind === 'kite_sao') {
    const sings = len(windOn({ time: m.shown, sky: m.sky }, k.p, k.v)) > SINGS;
    const mine = noteOf(k.line);
    const two = all.find((x) => x.id !== k.id && x.kind === 'kite_sao' && x.up && x.line > 0 && dist(x.p, k.p) < TOGETHER);
    if (two && chimes(mine, noteOf(two.line))) return say(`Hoà âm: ${noteName(mine)} với ${noteName(noteOf(two.line))}!`, 'good');
    if (two) return say(`Sáo của bạn ${noteName(mine)}, sáo kia ${noteName(noteOf(two.line))}. Đổi chừng 8 m dây thử xem.`);
    if (sings && out.high > HIGH) return say(`Sáo kêu nốt ${noteName(mine)}. Dây càng dài tiếng càng trầm.`, 'good');
  }
  if (out.high > HIGH) return say('Diều đứng gió.', 'good');
  return say(k.pull > RUNS_OUT ? 'Diều đứng vững. Thả thêm dây cho lên cao nữa!' : 'Gió đang lặng: giữ yên dây, chờ gió lên.');
}

/** From behind a kite over its back down to whoever holds the line: where from, and where to. */
export function aloft(m: Mirror): { from: Vec; to: Vec } | null {
  const id = kiteBy(m, m.you);
  const k = m.items.get(id);
  const you = m.players.get(m.you);
  if (!k?.up || !you) return null;
  const d = sub(k.track.p, you.track.p);
  const flat = Math.hypot(d.x, d.z) || 1;
  return { from: v3(k.track.p.x + (d.x / flat) * 3.4, k.track.p.y + 1.7, k.track.p.z + (d.z / flat) * 3.4), to: v3(you.track.p.x, you.track.p.y, you.track.p.z) };
}
