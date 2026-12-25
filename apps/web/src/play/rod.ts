import type { ItemView, Mirror, PlayerView, RopeRow } from '@starlight/net';
import { BAITS, beansToLift, cargoDef, clamp, dist, flung, gripAt, hauntAt, HELPED, isFish, kgText, LIFT_LIMIT, LIFT_STRONG, NEAR_FISH, PUFF, REEFS, shed, shoalAt, sizeOf, takers, v3, weightOf, type CargoKind, type CastState, type Command, type FishKind, type Haunt, type MatId, type Shoal, type Terrain, type Vec } from '@starlight/sim';
import { partPose } from '../view/machines';
import { endPoint } from '../view/ropes';
import { angles, type OwnRod } from '../view/rod';
import type { Tip } from './hands';
import type { Hit } from './pick';
import { off } from './kiting';
import { catcher, postAt, type Post, type RopeWork } from './rope';
import { strong, type Say } from './things';

/** The button is held for so long before the arm goes back, and so long until it is all the way back, s. */
const [STARTS, DRAWS] = [0.12, 1];
/** Two hands reach a fish on the line from this near, and a line is tied to what is this near, m. */
export const TAKES = 3.9;
const TIES = 3.2;
/** News of a cast is back after so long at the latest, s. */
const NEWS = 0.7;
/** Water has to be this deep for a fish to come, m. */
const DEEP = 0.6;
/** One step of the way of the hook through the air, s, and what air takes of its speed in a second. */
const STEP = 0.05;
const DRAG = 0.05;
/** A look around for water: that far, m, and in so many directions. */
const NEAR_WATER = 15;
/** Pull, as a share of what tears the line, that is dangerous, that is a slack line, and for how long that may be, s. */
const RED = 0.86;
const LOOSE = 0.02;
const SLACK = 0.9;
/** Friends are asked for help with a big one for so long, s, and hear of it from this far, m. */
const ASKS = 4;
const CALLS = 45;
/** Anything rarer than that share of what comes is not worth a picture; so many pictures at most. */
const RARE = 0.04;
const PICTURES = 4;

/** The line of a rod in the hands of this player. */
export function lineOf(m: Mirror, you = m.players.get(m.you)): { cast: CastState; row: RopeRow } | undefined {
  const cast = m.casts.get(you?.rope ?? 0);
  const row = cast && m.ropes.get(cast.id);
  return row && { cast, row };
}
/** What a fish weighs that may have blown itself up, kg. */
export const fishKg = (i: ItemView): number => weightOf({ kind: i.kind, r: i.fin?.puffed && i.r ? i.r / PUFF : i.r });
/** Fish that friends have on their lines and could use another one for, and whose they are. */
export function helpless(m: Mirror): { fish: ItemView; who: PlayerView }[] {
  const out: { fish: ItemView; who: PlayerView }[] = [];
  const lines = [...m.casts.values()].filter((c) => c.k === 'fight');
  for (const c of lines) {
    const fish = m.items.get(c.fish);
    const who = m.players.get(m.ropes.get(c.id)?.hands[0]?.[0] ?? c.by);
    if (fish && who && c.by !== m.you && !fish.fin?.spent && fishKg(fish) >= HELPED && lines.filter((x) => x.fish === c.fish).length < 2) out.push({ fish, who });
  }
  return out;
}
export const inWater = (i: ItemView): boolean => i.track.p.y < sizeOf(i) * 0.6;
/** A fish that hangs this far above the water, or lies on land, has been landed and does not just jump, m. */
const CLEAR = 0.7;

/** Light of lamps on the water at a place, as far as one can tell from here, 0..1. */
function lampOn(m: Mirror, at: Vec): number {
  let sum = 0;
  for (const c of m.cons.values()) {
    if (!c.live) continue;
    for (const p of c.parts) {
      if (p.kind !== 'lamp') continue;
      const b = c.bodies.get(p.g);
      if (b && Math.abs(b.p.x - at.x) + Math.abs(b.p.z - at.z) < 60) sum += Math.max(0, c.effort.get(p.id) ?? 0) * c.served * shed('lamp', dist(partPose(c, p).p, at));
    }
  }
  for (const p of m.players.values()) if (p.lamp > 1) sum += shed('candle', dist(p.track.p, at));
  for (const i of m.items.values()) if (i.kind === 'fish_den' && i.fin?.alive) sum += shed('fish', dist(i.track.p, at));
  return clamp(sum, 0, 1);
}

/** What a place in the water is good for, with that on the hook. */
export interface Spot {
  haunt: Haunt;
  shoal?: Shoal;
  /** Who would come there, the likeliest first, and whether the town knows it by now. */
  who: { kind: FishKind; known: boolean }[];
}
export function spotAt(m: Mirror, terrain: Terrain, at: Vec, bait: MatId | undefined): Spot {
  const haunt = hauntAt(terrain, at.x, at.z, m.shown, m.sky, lampOn(m, at));
  const shoal = shoalAt(terrain, at.x, at.z, m.shown, m.town?.wish);
  const all = haunt.deep < DEEP ? [] : takers(haunt, bait, 0, shoal?.kind).filter(([k]) => k !== 'fish_dep').sort((a, b) => b[1] - a[1]);
  const sum = all.reduce((s, [, n]) => s + n, 0);
  return { haunt, shoal, who: all.filter(([, n]) => n > sum * RARE).slice(0, PICTURES).map(([kind]) => ({ kind, known: !!m.town?.book?.[kind] })) };
}
const depth = (h: Haunt): string => `${h.deep < 10 ? h.deep.toFixed(1).replace('.', ',') : Math.round(h.deep)} m`;
/** Where that is, in a few words. */
export function whereAt(s: Spot): string {
  const reef = REEFS.find((r) => r.id === s.haunt.reef)?.name;
  return [reef, `sâu ${depth(s.haunt)}`, `${Math.round(s.haunt.warm)} °C`].filter(Boolean).join(', ');
}

/** What the box at the foot of the screen tells while the rod is out. */
export interface Angling {
  k: 'idle' | 'draw' | CastState['k'];
  say: string;
  tone: '' | 'good' | 'bad' | 'now';
  /** Bait on the hook, or what will be on the next one: how many there are, -1 for no end of them. */
  bait?: MatId;
  has: number;
  /** Of a full swing. */
  charge: number;
  /** Metres of line, and its pull as a share of what tears it. */
  line: number;
  pull: number;
  spot?: Spot;
  /** What pulls: how heavy that feels, and its kind once one can tell. */
  fish?: { kind?: FishKind; feels: string };
  keys: [string, string][];
}

/** The rod in the own hands: the arm goes back, the hook flies out, and hands feel what hangs on it. */
export class Rod {
  /** For whoever draws it; nothing while no rod is out. */
  own: OwnRod | undefined;
  info: Angling | null = null;
  /** The way the hook would take, and how far that is, m. */
  path: Vec[] = [];
  private down = -1;
  /** When the last cast was sent off. Until news of its line comes back it is in the air. */
  private sent = -9;
  private bait: MatId | '' | undefined;
  private slack = 0;
  /** For how long friends have been asked for help with this fish, s. */
  private asked = 0;
  private spotIn = 0;
  private spot: Spot | undefined;
  /** Whether water is near, and when that was looked up. */
  private wet = false;
  private wetAt = -9;

  constructor(private readonly m: Mirror, private readonly terrain: Terrain, private readonly eye: { yaw: number; pitch: number }, private readonly send: (c: Command) => void) {}

  private get you(): PlayerView | undefined {
    return this.m.players.get(this.m.you);
  }
  /** The keys on offer, for thumbs: only one button for the left hand while it waits, and at a bite the others stay where they were. */
  get pads(): [string, string][] {
    const { k, keys } = this.info ?? { k: 'idle', keys: [] };
    return k === 'wait' ? keys.filter(([, x]) => x !== JERK) : k === 'bite' ? [...keys, PAY, WIND] : keys;
  }
  /** Out, and in both hands. */
  get on(): boolean {
    const p = this.you;
    return !!p && angles(p);
  }
  private count(k: MatId): number {
    const t = this.m.town;
    return !t ? 0 : t.sandbox ? -1 : Math.floor(t.bag[k] ?? 0);
  }
  /** What goes on the hook next: what was chosen as long as there is some, or whatever there is until somebody chooses. */
  private get next(): MatId | undefined {
    const has = BAITS.filter((k) => this.count(k));
    if (this.bait === '') return undefined;
    return has.find((k) => k === this.bait) ?? has[0];
  }

  toggle(): void {
    const p = this.you;
    if (p) this.send({ c: 'rod', on: !p.rod });
  }
  /** Another bait, or none at all. */
  swap(): void {
    const list: (MatId | '')[] = [...BAITS.filter((k) => this.count(k)), ''];
    this.bait = list[(list.indexOf(this.next ?? '') + 1) % list.length];
    this.spotIn = 0;
  }
  /** The button goes down. False if it means something else than the rod. */
  press(time: number): boolean {
    const p = this.you;
    if (!p || !this.on) return false;
    const line = lineOf(this.m, p);
    if (line) {
      if (line.cast.k !== 'fight' && line.cast.k !== 'snag') this.send({ c: 'strike', t: this.m.shown });
      return true;
    }
    if (p.rope) return false;
    if (time - this.sent > NEWS) this.down = time;
    return true;
  }
  /** The arm comes back down without a cast. */
  cancel(): boolean {
    const was = this.down >= 0;
    this.down = -1;
    return was;
  }

  /** `left`: the button is still down. `own`: the own speed over the ground. */
  frame(playing: boolean, left: boolean, own: Vec, time: number, dt: number): void {
    const { m } = this;
    const p = this.you;
    this.path = [];
    if (!p?.rod) {
      this.down = -1;
      this.own = undefined;
      this.info = null;
      return;
    }
    const line = lineOf(m, p);
    if (!playing || !this.on || p.rope) this.down = -1;
    const held = this.down < 0 ? 0 : time - this.down;
    const charge = clamp((held - STARTS) / DRAWS, 0, 1);
    this.own = { charge, bait: this.next };
    if (this.down >= 0 && !left) {
      this.down = -1;
      this.sent = time;
      this.send({ c: 'cast', k: charge, bait: this.next });
    }
    if (!this.on && !line) {
      this.info = null;
      return;
    }
    if (this.down >= 0) this.path = this.flight(p, charge, own);
    this.look(p, line, own, dt);
    if (line) this.sent = -9;
    this.info = this.tell(p, line, left, charge, time - this.sent < NEWS, dt);
  }
  /** How the hook flies with that much swing, until it meets water or ground. */
  private flight(p: PlayerView, k: number, own: Vec): Vec[] {
    const { yaw, pitch } = this.eye;
    let at = gripAt({ grounded: p.grounded, swim: p.swim, face: yaw, angles: true }, p.track.p, true);
    let v = flung(yaw, pitch, k, own);
    const out = [at];
    for (let i = 0; i < 90; i++) {
      const keep = 1 - DRAG * STEP;
      v = v3(v.x * keep, (v.y - 9.81 * STEP) * keep, v.z * keep);
      at = v3(at.x + v.x * STEP, at.y + v.y * STEP, at.z + v.z * STEP);
      out.push(at);
      const low = Math.max(0, this.terrain.at(at.x, at.z));
      if (at.y < low) {
        at.y = low;
        break;
      }
    }
    return out;
  }
  /** The water where the hook is, or would come down; without either where the eyes go. Looked up now and then. */
  private look(p: PlayerView, line: { cast: CastState } | undefined, own: Vec, dt: number): void {
    this.spotIn -= dt;
    const bob = line && this.m.items.get(line.cast.bob);
    const aims = this.path.at(-1);
    if (this.spotIn > 0) return;
    this.spotIn = aims ? 0.08 : 0.4;
    const at = bob?.track.p ?? aims ?? this.flight(p, 0.6, own).at(-1);
    this.spot = at && !(line && !bob) ? spotAt(this.m, this.terrain, at, line ? line.cast.bait : this.next) : undefined;
  }

  private tell(p: PlayerView, line: { cast: CastState; row: RopeRow } | undefined, left: boolean, charge: number, sent: boolean, dt: number): Angling {
    const bait = line ? line.cast.bait : this.next;
    const out: Angling = { k: line?.cast.k ?? (this.down >= 0 ? 'draw' : sent ? 'air' : 'idle'), say: '', tone: '', bait, has: bait ? this.count(bait) : 0, charge, line: line?.row.len ?? 0, pull: (line?.row.load ?? 0) / 100, spot: this.spot, keys: [] };
    const say = (text: string, tone: Angling['tone'] = '', keys: [string, string][] = []): Angling => Object.assign(out, { say: text, tone, keys });
    if (out.k !== 'fight') this.slack = this.asked = 0;
    switch (out.k) {
      case 'idle': {
        const keys: [string, string][] = [['Giữ chuột trái', 'Quăng câu'], ['R', 'Đổi mồi'], ['I', 'Cất cần']];
        if (!this.water(p)) return say('Ra mép nước đã, rồi hãy quăng.', '', keys);
        const [big] = helpless(this.m).filter(({ fish }) => dist(fish.track.p, p.track.p) < CALLS);
        if (big) return say(`${folk(big.who.name)} dính con to quá! Quăng câu sát nó để kéo cùng.`, 'good', keys);
        return say(bait || !BAITS.some((k) => this.count(k)) ? 'Giữ để lấy đà, thả ra là quăng.' : 'Lưỡi câu trơn: chẳng mấy con thèm.', '', keys);
      }
      case 'draw':
        return this.aims(out, say);
      case 'air':
        return say('Phao đang bay.', '', [WIND]);
      case 'wait': {
        const keys: [string, string][] = [['Chuột trái', JERK], REEL, PAY, WIND];
        const s = this.spot;
        if (s && s.haunt.deep < DEEP) return say('Chỗ này nông quá, cá không tới. Thu câu rồi quăng xa hơn.', 'bad', keys);
        if (line!.cast.fish) return say('Có con đang rỉa mồi. Khoan giật!', '', keys);
        if (s?.shoal) return say(`Phao nằm giữa ${small(cargoDef(s.shoal.kind).name)}, sắp có con cắn.`, 'good', keys);
        return say('Phao nhấp nháy là cá rỉa thử. Phao chìm hẳn mới giật!', '', keys);
      }
      case 'bite':
        return say('GIẬT!', 'now', [['Chuột trái', JERK]]);
      case 'snag': {
        const a = line!.row.a;
        const what = a?.k === 'bean' ? folk(this.m.players.get(a.id)?.name) : a?.k === 'part' ? 'một cái máy' : a?.k === 'item' ? small(cargoDef((this.m.items.get(a.id)?.kind ?? 'crate') as CargoKind).name) : 'cái gì đó';
        return say(`Lưỡi câu móc trúng ${what}. Quấn vào là kéo theo.`, '', [REEL, PAY, ['X', 'Gỡ câu']]);
      }
      case 'fight':
        return this.fight(p, line!, left, dt, out, say, [REEL, PAY, ['X', 'Bỏ cá, thu câu']]);
    }
  }
  /** Before the hook has left: where it would come down. */
  private aims(out: Angling, say: (text: string, tone?: Angling['tone'], keys?: [string, string][]) => Angling): Angling {
    const s = this.spot;
    const keys: [string, string][] = [['Thả chuột', 'Quăng'], ['Chuột phải', 'Thôi']];
    const end = this.path.at(-1);
    if (!s || !end) return say('', '', keys);
    if (end.y > 0.02 || s.haunt.deep <= 0.05) return say(out.charge < 1 ? 'Rơi trên cạn. Giữ thêm cho xa.' : 'Rơi trên cạn. Quay ra phía nước.', 'bad', keys);
    const mate = helpless(this.m).find(({ fish }) => Math.hypot(fish.track.p.x - end.x, fish.track.p.z - end.z) < NEAR_FISH);
    if (mate) return say(`Trúng con cá của ${folk(mate.who.name)} rồi, thả ra!`, 'good', keys);
    if (s.haunt.deep < DEEP) return say('Chỗ đó nông quá, cá không tới.', 'bad', keys);
    if (s.shoal) return say(`Trúng ${small(cargoDef(s.shoal.kind).name)} rồi, thả ra!`, 'good', keys);
    return say(`Rơi cách ${Math.round(Math.hypot(end.x - this.path[0].x, end.z - this.path[0].z))} m.`, '', keys);
  }
  /** Something pulls at the other end. */
  private fight(p: PlayerView, { row }: { row: RopeRow }, left: boolean, dt: number, out: Angling, say: (text: string, tone?: Angling['tone'], keys?: [string, string][]) => Angling, keys: [string, string][]): Angling {
    const { m } = this;
    const it = row.a?.k === 'item' ? m.items.get(row.a.id) : undefined;
    if (!it) return say('', '', keys);
    const { pull } = out;
    this.slack = pull < LOOSE ? this.slack + dt : 0;
    const kg = fishKg(it);
    const near = dist(it.track.p, p.track.p);
    out.fish = { kind: m.town?.book?.[it.kind as FishKind] || (near < MADE_OUT && it.track.p.y > -1.5) ? (it.kind as FishKind) : undefined, feels: FEELS.find(([most]) => kg <= most)![1] };
    const crew = m.casts.size > 1 && [...m.ropes.values()].filter((r) => r.line === 'rod' && r.a?.k === 'item' && r.a.id === it.id).length > 1;
    if (pull > RED) return say(left ? 'Dây sắp đứt! Buông nút quấn ra.' : 'Dây căng quá! Nhả bớt dây.', 'bad', keys);
    if (it.kind === 'fish_dep') return say('Nhẹ hều, không giãy. Có mùi là lạ...', '', keys);
    if (it.fin?.spent) {
      if (kg > (strong(m) ? LIFT_STRONG : LIFT_LIMIT)) return say(near < TAKES ? `Hạ được rồi! Nặng ${kgText(kg)}: ${beansToLift(kg) > 1 ? 'gọi bạn cùng móc nó lên, hoặc dùng cẩu.' : 'móc nó lên.'}` : 'Nó kiệt sức rồi. Quấn dây kéo nó vào bờ.', 'good', keys);
      return say(near < TAKES ? 'Nó kiệt sức rồi, bắt lấy!' : 'Nó kiệt sức rồi. Quấn dây vào.', 'good', keys);
    }
    if (it.fin?.runs) return say(left ? 'Nó đang lao: buông tay cho dây chạy!' : crew ? 'Nó đang lao. Hai cần cùng ghìm, nó mau mệt.' : 'Nó đang lao, cứ để dây chạy ra.', left && pull > 0.6 ? 'bad' : '', keys);
    if (this.slack > SLACK) return say('Dây chùng! Quấn vào kẻo nó nhả câu.', 'bad', keys);
    if (it.track.p.y > CLEAR || this.terrain.at(it.track.p.x, it.track.p.z) > -0.1) return say('Lên khỏi nước rồi! Lại gần bắt lấy.', 'good', keys);
    if (kg >= HELPED && !crew && m.players.size > 1 && this.asked < ASKS) {
      this.asked += dt;
      return say('Con này to! Bạn khác quăng câu sát nó để kéo cùng.', '', keys);
    }
    return say('Nó nghỉ lấy hơi: quấn dây đi!', 'good', keys);
  }
  /** There is water that a cast could reach. */
  private water(p: PlayerView): boolean {
    const now = this.m.shown;
    if (now - this.wetAt < 0.5 && now >= this.wetAt) return this.wet;
    this.wetAt = now;
    this.wet = false;
    for (let i = 0; i < 24 && !this.wet; i++) {
      const a = (i / 8) * Math.PI * 2;
      const d = NEAR_WATER * [0.35, 0.7, 1][Math.floor(i / 8)];
      this.wet = this.terrain.at(p.track.p.x + Math.sin(a) * d, p.track.p.z + Math.cos(a) * d) < -DEEP;
    }
    return this.wet;
  }
}
/** Weights up to which a fish feels like that, kg. */
const FEELS: readonly [number, string][] = [[1.2, 'nhẹ tay'], [HELPED, 'vừa tay'], [18, 'nặng tay'], [Infinity, 'nặng trịch']];
/** One of a kind that the town does not know yet is made out from this near, m. */
const MADE_OUT = 7;
const JERK = 'Giật';
const REEL: [string, string] = ['Giữ chuột trái', 'Quấn dây'];
const PAY: [string, string] = ['Giữ chuột phải', 'Nhả dây'];
const WIND: [string, string] = ['X', 'Thu câu'];
const small = (s: string): string => s[0].toLowerCase() + s.slice(1);
const folk = (name?: string): string => name || 'một bạn';

/** So near a rod that was left somewhere is taken up again, m, and so far off the reticle may be, radians: more once something pulls at it. */
const LEFT = 3.9;
/** Its label hangs beside the cane, m above its foot. */
const LABEL = 1.1;
const [KNOT, RINGS] = [0.35, 1];
/** For free hands: the rod that somebody has left standing. Unless `open` something else is meant, and only one with a fish on it comes first. */
export function leftRod(m: Mirror, me: Vec, eye: { pos: Vec; dir: Vec }, open: boolean): (Say & { at: Vec }) | null {
  let best: { cast: CastState; at: Vec } | undefined;
  let low = Infinity;
  for (const cast of m.casts.values()) {
    const r = m.ropes.get(cast.id);
    const at = r?.b && !r.hands.length ? endPoint(m, r.b) : undefined;
    const calls = cast.k === 'bite' || cast.k === 'fight';
    if (!at || dist(at, me) > LEFT || !(open || calls)) continue;
    const aside = off(eye, at) - (calls ? 1 : 0);
    if (off(eye, at) > (calls ? RINGS : KNOT) || aside >= low) continue;
    [low, best] = [aside, { cast, at }];
  }
  if (!best) return null;
  const { cast, at } = best;
  const how = { bite: 'Phao chìm rồi, nhanh lên!', fight: 'Có cá mắc câu!', snag: 'Lưỡi câu đang móc vào thứ gì đó.', wait: cast.fish ? 'Có con đang rỉa mồi.' : 'Chưa có gì cắn.', air: '' }[cast.k];
  return { tip: { title: 'Cần câu', lines: how ? [how] : [], keys: [['E', 'Cầm cần']] }, cmd: { c: 'line', id: cast.id }, at: v3(at.x, at.y + LABEL, at.z) };
}

/** What hands can do about a line of the own rod that is out: E takes the fish, or leaves the rod somewhere: on what the reticle is on, or `below`, at the feet. */
export function rodWork(m: Mirror, you: PlayerView, row: RopeRow, hit: Hit | null, eye: { pos: Vec; dir: Vec }, below: () => Hit | null): RopeWork {
  const cast = m.casts.get(row.id);
  const tip: Tip = { title: 'Dây câu', lines: [], keys: [] };
  const out: RopeWork = { tip };
  const it = row.a?.k === 'item' && !cast?.bob ? m.items.get(row.a.id) : undefined;
  const fish = it && isFish(it.kind) ? it : undefined;
  // What hands can do at any time is said at the foot of the screen, not on a label in the middle of the sea.
  let aside = true;
  if (fish && dist(fish.track.p, you.track.p) < TAKES && (fish.fin?.spent || !fish.fin?.alive || !inWater(fish) || fishKg(fish) <= 1)) {
    const kg = fishKg(fish);
    const heavy = kg > (strong(m) ? LIFT_STRONG : LIFT_LIMIT);
    tip.title = cargoDef(fish.kind as FishKind).name;
    tip.keys.push(['E', heavy ? (inWater(fish) ? 'Móc cá lên' : 'Khiêng chung') : 'Bắt cá']);
    Object.assign(out, { use: { c: heavy ? 'haul' : 'grab', item: fish.id }, at: fish.track.p });
    aside = false;
  } else {
    const near = (h: Hit | null): Post | null => {
      const spot = postAt(m, h);
      return spot && typeof spot !== 'string' && spot.to.k !== 'bean' && dist(spot.at, you.track.p) < TIES ? spot : null;
    };
    const fights = cast?.k === 'fight';
    const aimed = cast?.k === 'air' ? null : near(hit);
    // Whoever looks down at the ground in a fight does not want to drive in a peg.
    const post = aimed && !(aimed.act && fights) ? aimed : cast?.k === 'wait' && you.grounded ? near(below()) : null;
    if (post) {
      tip.keys.push(['E', post.act ? 'Cắm cần xuống đất' : `Cài cần vào ${post.name}`]);
      Object.assign(out, { use: { c: 'tie', to: post.to }, at: post === aimed ? post.at : undefined });
      aside = post !== aimed;
    }
  }
  const mate = catcher(m, you, eye);
  if (mate) {
    tip.keys.push(['G', `Đưa cần cho ${mate.name || 'bạn'}`]);
    out.g = { c: 'pass', who: mate.id };
    aside = false;
  }
  tip.quiet = aside;
  return out;
}
