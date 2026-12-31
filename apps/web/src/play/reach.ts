import type { ConView, Mirror } from '@starlight/net';
import { add, BED_REACH, bedCells, cargoDef, type CargoKind, CELL, clamp, DIRS, dot, isCritter, len, lifted, LIFT_LIMIT, norm, partDef, qConj, rotate, scale, sizeOf, sub, v3, weightOf, type Building, type Dir, type Part, type PartKind, type ResourceNode, type Terrain, type Vec } from '@starlight/sim';
import { partPose } from '../view/machines';
import { FOLK } from '../view/residents';
import type { Board, Knob } from './bridge';
import { buildingsOf, groupBounds, pick, type Hit } from './pick';

/** How far hands reach from the middle of the bean to the skin of a thing, metres. */
const ARMS = 1.95;
/** People are spoken to from further away. */
const CALL = 2.9;
/** Parts that E does something with. */
const HANDY = new Set<PartKind>(['seat', 'lever', 'bell', 'memory', 'clamp', 'generator', 'icebox', 'furnace', 'stove', 'stall', 'packer']);
/** Works of the town that open something. */
const OPENS = new Set<Building['kind']>(['board', 'bench', 'stall', 'portal', 'photowall', 'drum', 'scale']);
/** What the thing in use is favoured by, so the choice does not flicker between two. */
const KEEP = 0.22;
/** Next to the way one looks: so near, rad, a box is meant by goods that spoil outside of it. */
const BESIDE = 0.5;
/** So near the way one looks, rad, what is asked for is meant and not the friend before it. */
const BEHIND = 0.45;
/** The sign of the guide hangs over what it means: no further aside than that, and no higher, m. */
const ASIDE = 0.3;
const OVERHEAD = 1.6;
/** Such a thing is in reach from so far away, m: from behind a friend who stands in front of it. */
const PAST = 3;
/** And so far away, m: from the quay to the far side of a boat. */
const OVER = 3.6;
/** The part that is to be turned to another channel is in reach from this far away, m: from the far side of its machine. */
const TURNS = 4.4;
/** With the look this near to it, rad, it is meant and not what stands in front of it. */
const RIGHT = 0.12;
/** Once it is offered it stays so for that much further, and higher, m: a boat sways and drifts off, and a bean drops into the gap, just as the key goes down. */
const STAYS = 0.8;
/** With a box for them this near, m, goods that spoil are not let go of into the water. */
const NEARBY = 6;

export const handy = (p: Part): boolean => HANDY.has(p.kind) || ((p.kind === 'rocket' || p.kind === 'firework') && !!p.used);
/** Goods that are only taken hot or cold: they belong in a box, and not on the floor beside it. */
export const spoils = (kind: string): boolean => {
  const d = cargoDef(kind as CargoKind);
  return d.min !== undefined || (d.max !== undefined && d.fragile === undefined);
};
/** The clamps of a machine that hold nothing and take goods from a hand, which one on a wire does not. */
const emptyClamps = (m: Mirror, c: ConView): Part[] => c.parts.filter((p) => {
  if (p.kind !== 'clamp' || c.wires.some((x) => x.b === p.id)) return false;
  const mouth = add(partPose(c, p).p, scale(rotate(c.bodies.get(p.g)!.q, DIRS[p.dir]), CELL));
  return ![...m.items.values()].some((i) => !i.boxed && !m.taken(i.id) && len(sub(i.track.p, mouth)) < CELL / 2);
});
/** The iceboxes of a machine with nothing in them. */
export const emptyBoxes = (m: Mirror, c: ConView): Part[] => {
  const boxes = c.parts.filter((p) => p.kind === 'icebox');
  const full = boxes.length ? [...m.items.values()].filter((i) => i.boxed).map((i) => i.track.p) : [];
  return boxes.filter((p) => !full.some((q) => len(sub(q, partPose(c, p).p)) < CELL / 2));
};
/** Whether a box that is free for goods stands near. */
export const boxBy = (m: Mirror, me: Vec): boolean => [...m.cons.values()].some((c) => emptyBoxes(m, c).some((p) => len(sub(partPose(c, p).p, me)) < NEARBY));
/** The nearest construct of that sort whose middle is no further away than `max`, m. */
export function machineBy(m: Mirror, me: Vec, max: number, want: (c: ConView) => boolean): ConView | null {
  let best: ConView | null = null;
  let near = max;
  for (const c of m.cons.values()) {
    if (!want(c)) continue;
    for (const b of c.bodies.values()) {
      const d = len(sub(b.p, me));
      if (d < near) [near, best] = [d, c];
    }
  }
  return best;
}
export const opens = (b: Building): boolean => OPENS.has(b.kind);
export const seatOf = (c: ConView): Part | undefined => (c.anchored ? undefined : c.parts.find((p) => p.kind === 'seat'));

/** The middle of a thing, where its label hangs. */
export function markOf(m: Mirror, h: Hit): Vec {
  if (h.t === 'item') return m.items.get(h.id)?.track.p ?? h.at;
  if (h.t === 'bean') return m.players.get(h.id)?.track.p ?? h.at;
  if (h.t === 'person') return v3(h.person.x, h.person.y + 0.7, h.person.z);
  if (h.t === 'building') return v3(h.at.x, h.b.y + (h.b.half?.[1] ?? 0.5) * 1.35, h.at.z);
  return h.t === 'part' ? partPose(h.con, h.part).p : h.at;
}

/** What the hands are looking for. */
export type Want = 'use' | 'stow' | 'stock' | 'seat';

interface Near {
  hit: Hit;
  key: string;
  /** Lower is better. */
  score: number;
  /** Away from the middle of the picture, rad. */
  ray: number;
}
const turn = (a: number): number => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
const keyOf = (h: Hit): string => (h.t === 'part' ? `p${h.con.id}:${h.part.id}` : h.t === 'item' || h.t === 'bean' ? `${h.t}${h.id}` : h.t === 'node' ? `n${h.node.id}` : h.t === 'person' ? h.person.name : h.t === 'building' ? `b${h.b.x}:${h.b.z}` : '');

/**
 * Finds what somebody standing here means to use. The reticle only has to be on a thing when several are close:
 * otherwise whatever is in reach and roughly ahead of the eyes or of the body will do.
 */
export class Reach {
  private last = '';
  /** Chosen by hand among several, until the eyes turn elsewhere. */
  private held: { key: string; yaw: number } | null = null;
  /** Everything that could be meant right now, best first. */
  private list: Near[] = [];
  /** The cart whose driver is waited for, or the machine that the goods in the arms are meant for. */
  board: Board | null = null;
  /** The part that is to be turned to another channel. */
  knob: Knob | null = null;
  /** Where the sign of the guide hangs, if there is one. */
  sign: Vec | null = null;
  /** The nearest part in reach of the cart asked for that leads to the seat: from the far end the seat itself is too far away. */
  private side: Hit | null = null;

  constructor(private readonly m: Mirror, private readonly terrain: Terrain, private readonly nodes: () => readonly ResourceNode[]) {}

  /** `direct` is what lies right under the reticle. */
  find(direct: Hit | null, want: Want, eye: { pos: Vec; dir: Vec; yaw: number }, skip = 0): Hit | null {
    const you = this.m.players.get(this.m.you);
    if (!you) return direct;
    const sure = this.worth(direct, want);
    const me = you.track.p;
    const list: Near[] = (this.list = []);
    this.side = null;
    const own = want === 'stow' ? this.m.items.get(skip) : undefined;
    // The machine asked for waits for just these goods.
    const asked = !!own && !!this.board?.load.has(skip);
    const quick = asked || (!!own && spoils(own.kind));
    const offer = (hit: Hit, at: Vec, r: number, less = 0, arms = ARMS): void => {
      const d = sub(at, me);
      const key = keyOf(hit);
      const more = quick && key === this.last ? STAYS : 0;
      const gap = Math.max(0, len(d) - r - more);
      if (gap > arms || d.y > 2.1 + more || d.y < (you.dive ? -2.4 : -1.7)) return;
      const way = Math.atan2(d.x, d.z);
      const ahead = Math.min(turn(way - eye.yaw), turn(way - you.faceNow) + 0.25);
      // A diver hangs right above things, where no side is ahead and nobody can look straight down.
      const off = you.dive && Math.hypot(d.x, d.z) < 0.7 ? Math.min(ahead, 0.4) : ahead;
      // Right at the feet nearly every side will do, at arm's length it has to be ahead.
      if (off > 1.75 - 0.42 * gap) return;
      const ray = Math.acos(clamp(dot(norm(sub(at, eye.pos)), eye.dir), -1, 1));
      list.push({ hit, key, ray, score: 0.4 * off + 0.45 * gap + ray + less - (key === this.last ? KEEP : 0) });
    };
    if (want === 'use') this.things(me, skip, offer);
    this.parts(me, want, quick ? OVER - 0.4 : ARMS, offer, quick ? STAYS : 0, asked);
    list.sort((a, b) => a.score - b.score);
    if (this.held) {
      const n = turn(this.held.yaw - eye.yaw) < 0.5 && list.find((x) => x.key === this.held!.key);
      if (n) return this.keep(n.hit);
      this.held = null;
    }
    // Whoever looks at the machine whose pilot is asked for looks at a fan, a leg or a battery of it.
    const front = direct?.t === 'part' && direct.con.id === this.knob?.con ? RIGHT : 0;
    const knob = want === 'use' && list.find((n) => n.ray < (sure < 2 ? BESIDE : front) && this.turns(n.hit));
    if (knob) return this.keep(knob.hit);
    const waits = asked && list.find((n) => n.ray < BESIDE && n.hit.t === 'part' && n.hit.con.id === this.board!.con);
    if (waits) return this.keep(waits.hit);
    // Its goods are where they belong: whoever looks over them, or over the box they are in, at the seat means the seat.
    const { board } = this;
    const lies = (h?: Hit | null): boolean => !!board && ((h?.t === 'item' && board.load.has(h.id)) || (h?.t === 'part' && h.part.kind === 'icebox' && h.con.id === board.con));
    // Its clamp or its switches only bar the way to it for whoever has the reticle right on them.
    const bars = (h?: Hit): boolean => sure < 2 && h?.t === 'part' && h.con.id === board?.con;
    if (want === 'use' && (lies(direct) || lies(list[0]?.hit) || bars(list[0]?.hit))) {
      const seat = list.find((n) => n.hit.t === 'part' && n.hit.con.id === board!.con && n.hit.part.kind === 'seat')?.hit ?? this.side;
      if (seat) return this.keep(seat);
    }
    // A friend in front of it, one who helps, is not lifted off the ground by whoever has been sent to the seat, or to what the sign hangs over.
    if (want === 'use' && (direct?.t === 'bean' || list[0]?.hit.t === 'bean')) {
      const seat = (h: Hit): boolean => h.t === 'part' && h.con.id === board?.con && (h.part.kind === 'seat' || !handy(h.part));
      const goal = list.find((n) => n.ray < BEHIND && n.hit.t !== 'bean' && (seat(n.hit) || this.signed(n.hit.at)));
      if (goal) return this.keep(goal.hit);
    }
    // A friend beside a load for several is there to help, not to be picked up.
    const load = direct?.t === 'bean' && list.find((n) => n.score < 1.3 && n.hit.t === 'item' && this.heavy(n.hit.id));
    if (load) return this.keep(load.hit);
    if (direct && sure === 2) return this.keep(direct);
    // A hand's breadth beside the box, on the floor of the machine, they would only spoil.
    const box = quick && sure === 1 && direct?.t === 'part' && list.find((n) => n.ray < BESIDE && n.hit.t === 'part' && n.hit.con.id === direct.con.id);
    if (box) return this.keep(box.hit);
    // What the reticle rests on without a use of its own still beats things that are not much better placed.
    if (direct && sure === 1 && (!list[0] || list[0].score > 0.75)) return this.keep(direct);
    for (const n of list.slice(0, 5)) if (this.sees(me, n.hit, eye)) return this.keep(n.hit);
    this.last = '';
    // Goods in the arms go onto the vehicle in front, unless a spot further on or on the ground is pointed at.
    const far = direct?.t === 'ground' && len(sub(direct.at, me)) > ARMS + 0.6;
    return (want === 'stow' || want === 'stock') && (!direct || far) ? this.bed(me, eye.yaw, you.faceNow) ?? direct : direct;
  }
  /** The open top of a vehicle straight ahead. */
  private bed(me: Vec, yaw: number, face: number): Hit | null {
    let best: Hit | null = null;
    let low = 2.1;
    for (const c of this.m.cons.values()) {
      if (c.anchored) continue;
      for (const [g, b] of groupBounds(c)) {
        const body = c.bodies.get(g);
        if (!body || len(sub(add(body.p, rotate(body.q, b.c)), me)) > b.r + BED_REACH) continue;
        for (const { p, post } of bedCells(c.parts, g)) {
          if (post) continue;
          const at = add(body.p, rotate(body.q, v3(p.x * CELL, (p.y + 0.5) * CELL, p.z * CELL)));
          const d = sub(at, me);
          const flat = Math.hypot(d.x, d.z);
          if (flat > 2.4 || d.y > 0.9 || d.y < -1.4) continue;
          const way = Math.atan2(d.x, d.z);
          const off = flat < 0.4 ? 0 : Math.min(turn(way - yaw), turn(way - face) + 0.2);
          const s = off * 1.1 + flat * 0.5;
          if (off > 1.1 || s >= low) continue;
          low = s;
          best = { t: 'part', d: flat, at, con: c, part: p, face: 2 };
        }
      }
    }
    return best;
  }
  /** Different things are close enough to be meant. */
  get several(): boolean {
    return new Set(this.list.filter((n) => n.score < this.list[0].score + 1.1).map((n) => this.sort(n.hit))).size > 1;
  }
  /** Things that are as good as each other: five crates are one choice. */
  private sort(h: Hit): string {
    return h.t === 'item' ? this.m.items.get(h.id)?.kind ?? '' : h.t === 'node' ? h.node.mat : h.t === 'part' ? `${h.con.id}${handy(h.part) ? h.part.kind : 'seat'}` : keyOf(h);
  }
  /** Takes the next thing in reach instead of the one chosen. */
  next(yaw: number): void {
    const seen = new Set<string>();
    const near = this.list.filter((n) => n.score < this.list[0].score + 1.1 && !seen.has(this.sort(n.hit)) && seen.add(this.sort(n.hit))).sort((a, b) => (a.key < b.key ? -1 : 1));
    if (near.length) this.held = { key: near[(near.findIndex((n) => n.key === this.last) + 1) % near.length].key, yaw };
  }
  private keep(h: Hit): Hit {
    this.last = keyOf(h);
    return h;
  }

  /** 2: E does something with exactly this. 1: only by a detour, like the seat of the vehicle. */
  private worth(h: Hit | null, want: Want): number {
    if (!h) return 0;
    if (h.t === 'part') {
      if (want === 'use') return handy(h.part) ? 2 : seatOf(h.con) || partDef(h.part.kind).cfg ? 1 : 0;
      return this.fits(h.part, want) ? 2 : want === 'seat' ? 0 : 1;
    }
    if (want !== 'use') return h.t === 'ground' || h.t === 'item' ? 2 : 0;
    if (h.t === 'item' || h.t === 'person' || h.t === 'bean') return 2;
    if (h.t === 'building') return opens(h.b) ? 2 : 0;
    return h.t === 'node' && !this.empty(h.node) ? 2 : 0;
  }
  private turns(h: Hit): boolean {
    return h.t === 'part' && h.con.id === this.knob?.con && h.part.id === this.knob.part;
  }
  private signed(at: Vec): boolean {
    const { sign } = this;
    return !!sign && Math.hypot(at.x - sign.x, at.z - sign.z) < ASIDE && sign.y > at.y && sign.y - at.y < OVERHEAD;
  }
  private heavy(id: number): boolean {
    const it = this.m.items.get(id);
    return !!it && weightOf(it) - lifted(it, it.track.p.y) > LIFT_LIMIT;
  }
  private empty(n: ResourceNode): boolean {
    return (this.m.nodeLow.get(n.id) ?? 24) < 2;
  }
  private fits(p: Part, want: Want): boolean {
    return want === 'seat' ? p.kind === 'seat' : p.kind === 'icebox' || (want === 'stock' && p.kind === 'stall');
  }

  private things(me: Vec, skip: number, offer: (hit: Hit, at: Vec, r: number, less?: number, arms?: number) => void): void {
    const { m } = this;
    const close = (x: number, z: number, r: number): boolean => Math.abs(x - me.x) < r && Math.abs(z - me.z) < r;
    for (const i of m.items.values()) {
      const { p } = i.track;
      if (i.boxed || i.id === skip || i.kind === 'bob' || !close(p.x, p.z, 3) || m.taken(i.id)) continue;
      offer({ t: 'item', d: len(sub(p, me)), at: { ...p }, id: i.id }, p, isCritter(i.kind) ? 0.3 : sizeOf(i));
    }
    for (const n of this.nodes()) {
      if (!close(n.x, n.z, 3.2) || this.empty(n)) continue;
      const at = v3(n.x, clamp(me.y, n.y + 0.4, n.y + 1.6), n.z);
      offer({ t: 'node', d: len(sub(at, me)), at, node: n }, at, 0.45, 0.12);
    }
    for (const p of FOLK) {
      if (!close(p.x, p.z, 3.4)) continue;
      const at = v3(p.x, p.y + 0.65, p.z);
      offer({ t: 'person', d: len(sub(at, me)), at, person: p }, at, 0.45, 0.1, CALL);
    }
    for (const b of buildingsOf(m)) {
      if (!opens(b) || !b.half || !close(b.x, b.z, 5)) continue;
      const half = b.kind === 'portal' ? [1.9, 1.8, 0.5] : b.half;
      const cs = Math.cos(b.yaw);
      const sn = Math.sin(b.yaw);
      const rx = me.x - b.x;
      const rz = me.z - b.z;
      const lx = clamp(rx * cs - rz * sn, -half[0], half[0]);
      const lz = clamp(rx * sn + rz * cs, -half[2], half[2]);
      const at = v3(b.x + lx * cs + lz * sn, clamp(me.y, b.y, b.y + half[1] * 2), b.z - lx * sn + lz * cs);
      offer({ t: 'building', d: len(sub(at, me)), at, b }, at, 0, 0.2);
    }
    // Friends come last: nobody wants to be picked up by accident.
    for (const p of m.players.values()) if (p.id !== m.you && !p.seated && !p.held) offer({ t: 'bean', d: len(sub(p.track.p, me)), at: { ...p.track.p }, id: p.id }, p.track.p, 0.35, 0.55);
  }

  private parts(me: Vec, want: Want, arms: number, offer: (hit: Hit, at: Vec, r: number, less?: number, arms?: number) => void, more = 0, asked = false): void {
    for (const c of this.m.cons.values()) {
      const seat = want === 'use' ? seatOf(c) : undefined;
      const knob = want === 'use' && c.id === this.knob?.con ? this.knob.part : 0;
      // What the sign hangs over is in reach from further away, whether anybody stands in front of it or not.
      const past = want === 'use' && this.sign ? Math.max(arms, PAST) : arms;
      const wide = knob ? TURNS : past;
      const free = want === 'stow' ? new Set([...emptyBoxes(this.m, c), ...(asked && c.id === this.board!.con ? emptyClamps(this.m, c) : [])]) : null;
      let near: { d: number; p: Part; at: Vec } | null = null;
      for (const [g, b] of groupBounds(c)) {
        const body = c.bodies.get(g);
        if (!body || len(sub(add(body.p, rotate(body.q, b.c)), me)) > b.r + wide + more + 0.5) continue;
        const l = rotate(qConj(body.q), sub(me, body.p));
        for (const p of c.parts) {
          if (p.g !== g) continue;
          const good = want === 'use' ? handy(p) || p.id === knob : free?.has(p) || this.fits(p, want);
          if (!good && !seat) continue;
          const d = Math.hypot(p.x * CELL - l.x, p.y * CELL - l.y, p.z * CELL - l.z);
          if (d > wide + more + 0.4) continue;
          const at = add(body.p, rotate(body.q, v3(p.x * CELL, p.y * CELL, p.z * CELL)));
          const far = p.id === knob ? TURNS : past > arms && this.signed(at) ? past : arms;
          if (d > far + more + 0.4) continue;
          if (good && (!free || free.has(p))) offer({ t: 'part', d, at, con: c, part: p, face: 2 as Dir }, at, 0.3, 0, far);
          if (seat && d < (near?.d ?? 9)) near = { d, p, at };
          if (seat && c.id === this.board?.con && (p === seat || !handy(p)) && d < (this.side?.d ?? 9)) this.side = { t: 'part', d, at, con: c, part: p, face: 2 as Dir };
        }
      }
      // Any side of a vehicle leads to its seat.
      if (seat && near && !handy(near.p)) offer({ t: 'part', d: near.d, at: near.at, con: c, part: near.p, face: 2 as Dir }, near.at, 0.3, 0.3);
    }
  }

  /** Nothing solid between the thing and the bean, or between it and the eye. */
  private sees(me: Vec, h: Hit, eye: { pos: Vec }): boolean {
    const free = (from: Vec): boolean => {
      const way = sub(h.at, from);
      const l = len(way);
      if (l < 0.7) return true;
      const x = pick(this.m, this.terrain, [], from, norm(way), { max: l - 0.35, things: true });
      return !x || x.t === 'person' || keyOf(x) === keyOf(h) || (x.t === 'part' && h.t === 'part' && x.con.id === h.con.id);
    };
    return free(v3(me.x, me.y + 0.4, me.z)) || free(eye.pos);
  }
}
