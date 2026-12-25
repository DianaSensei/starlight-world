import type { ConView, Mirror } from '@starlight/net';
import { DIRS, isJoint, partDef, rotate, v3, ZONES, type End, type PartKind, type Terrain, type Vec } from '@starlight/sim';
import { partPose } from '../view/machines';
import { endPoint, viaPoint } from '../view/ropes';
import { pick } from './pick';

/** Where a flying machine would come down, or what hangs on a winch: whoever drives sees that spot badly. */
export interface Below {
  from: Vec;
  foot: Vec;
  r: number;
  /** Goods to take are right under the clamp, or the ring they go to is right under the machine. */
  ok: boolean;
}
const DOWN = v3(0, -1, 0);

const inRing = (m: Mirror, foot: Vec): boolean => !!m.town?.orders.some((o) => {
  const z = ZONES[o.to];
  return z && Math.abs(foot.y - z.y) < 3 && Math.hypot(foot.x - z.x, foot.z - z.z) < z.r;
});
/** The end of a rope that is wound up on a winch. */
export interface Hook {
  at: Vec;
  /** Pull in its rope, as the weight of so many kg. */
  kg: number;
  /** Nothing is tied to it. */
  bare: boolean;
  /** The goods or the machine that hang there. */
  item?: number;
  con?: number;
}
export function hookOf(m: Mirror, terrain: Terrain, c: ConView): Hook | null {
  const winch = (e: End | undefined): boolean => e?.k === 'part' && e.c === c.id && c.byId.get(e.id)?.kind === 'winch';
  for (const r of m.ropes.values()) {
    if (!winch(r.a) && !winch(r.b)) continue;
    const load = winch(r.a) ? r.b : r.a;
    if (!load) {
      const last = r.via?.at(-1);
      const top = last && viaPoint(m, last);
      if (!top) continue;
      const by = m.players.get(r.hands[0]?.[0])?.track.p;
      return { at: by ? { ...by } : v3(top.x, Math.max(top.y - (r.len - last[2]), terrain.ground(top.x, top.y, top.z)), top.z), kg: r.load, bare: true };
    }
    // The rope may come back from a pulley on the load.
    const own = load.k === 'part' && load.c === c.id;
    const block = own ? r.via?.find(([con]) => con !== c.id) : undefined;
    const at = block ? viaPoint(m, block) : own ? undefined : endPoint(m, load);
    if (at) return { at, kg: r.load, bare: false, item: load.k === 'item' ? load.id : undefined, con: block?.[0] ?? (load.k === 'part' ? load.c : undefined) };
  }
  return null;
}
/** Under the load on a winch: over a ring or the bed of a vehicle it may come down. Under the bare hook: over goods. */
function underHook(m: Mirror, terrain: Terrain, h: Hook): Below | null {
  if (!h.bare && !h.kg) return null;
  const hit = pick(m, terrain, [], h.at, DOWN, { max: 90, items: true, things: true, water: true, skipItem: h.item, skipCon: h.con });
  if (!hit || hit.d < (h.bare ? 0.5 : 1)) return null;
  const foot = v3(h.at.x, hit.at.y + 0.04, h.at.z);
  return { from: h.at, foot, r: 0.42, ok: h.bare ? hit.t === 'item' : inRing(m, foot) || (hit.t === 'part' && !hit.con.anchored) };
}

export function below(m: Mirror, terrain: Terrain, c: ConView, hook: Hook | null): Below | null {
  if (hook) return underHook(m, terrain, hook);
  if (c.anchored || !c.parts.some((p) => p.kind === 'gyro') || !c.parts.some((p) => p.kind === 'fan')) return null;
  const facing = (g: number, d: Vec): Vec => rotate(c.bodies.get(g)!.q, d);
  const clamp = c.parts.find((p) => p.kind === 'clamp' && facing(p.g, DIRS[p.dir]).y < -0.7);
  const lead = clamp ?? c.parts.find((p) => p.kind === 'seat');
  if (!lead) return null;
  const from = partPose(c, lead).p;
  const goods = [...m.items.entries()].filter(([, i]) => !i.boxed && Math.hypot(i.track.p.x - from.x, i.track.p.z - from.z) < 0.42 && i.track.p.y < from.y);
  // What hangs in the clamp already is not what lies below.
  const held = clamp && goods.find(([, i]) => from.y - i.track.p.y < 0.75);
  const hit = pick(m, terrain, [], from, DOWN, { max: 90, items: true, things: true, water: true, skipCon: c.id, skipItem: held?.[0] });
  if (!hit || hit.d < (held ? 0.9 : clamp ? 0.7 : 1.3)) return null;
  const foot = v3(from.x, hit.at.y + 0.04, from.z);
  return { from, foot, r: clamp ? 0.42 : 0.9, ok: clamp && !held ? goods.length > 0 : inRing(m, foot) };
}

/** What a moving part does on the first of its two keys, and on the second. */
const MOVES: Partial<Record<PartKind, readonly [string, string]>> = { rotor: ['Quay', 'Quay ngược'], hinge: ['Gập', 'Gập ngược'], piston: ['Đẩy ra', 'Thu về'], winch: ['Cuốn dây', 'Nhả dây'] };
const LIFTS: readonly PartKind[] = ['fan', 'rocket', 'balloon'];
export interface Helm {
  keys: [string, string][];
  /** The two big buttons on a touch screen. */
  pads: [string, string];
  /** There is more to it than driving. */
  special: boolean;
  /** What else one can do from the seat. */
  more: [string, string][];
}
const known = new WeakMap<ConView, { rev: number; seat: number; helm: Helm }>();
/** What the keys do in a seat, from the wires that leave it: an arm that somebody built explains itself. */
export function helm(c: ConView, seat: number): Helm {
  const was = known.get(c);
  if (was?.rev === c.rev && was.seat === seat) return was.helm;
  const now = readHelm(c, seat);
  known.set(c, { rev: c.rev, seat, helm: now });
  return now;
}
function readHelm(c: ConView, seat: number): Helm {
  const led = c.wires.flatMap((w) => (w.a === seat ? (c.byId.get(w.b) ?? []) : []));
  const has = (...kinds: PartKind[]): boolean => c.parts.some((p) => kinds.includes(p.kind));
  const by = new Map<string, string[]>();
  const says = (key: string, word: string): void => {
    const l = by.get(key) ?? [];
    if (!l.includes(word)) by.set(key, [...l, word]);
  };
  if (has('sail') && !has('prop', 'motor')) says('W', 'Căng buồm'), says('A D', 'Bẻ lái');
  else if (!c.anchored) says('W A S D', 'Lái');
  if (!c.anchored && has(...LIFTS)) says('Space', 'Lên'), says('C', 'Xuống');
  let special = false;
  for (const p of led) {
    const word = MOVES[p.kind];
    if (word && (isJoint(p.kind) || p.kind === 'winch')) {
      special = true;
      if (p.cfg !== 2) says(p.cfg === 1 ? 'W S' : 'A D', p.kind === 'winch' ? 'Cuốn, nhả dây' : word[0]);
      else says('Space', word[0]), p.kind !== 'piston' && says('C', word[1]);
    } else if (p.kind === 'clamp') says('Space', 'Kẹp');
  }
  const pad = (key: string, other: string): string => by.get(key)?.[0] ?? other;
  return {
    keys: [...by].map(([k, l]) => [k, l.join(', ').replace(/, (.)/g, (_, x: string) => `, ${x.toLowerCase()}`)]),
    pads: [pad('C', 'Xuống'), pad('Space', 'Lên')],
    special,
    // In the air there is nothing to stand on.
    more: [['E', 'Rời ghế'], ...(c.anchored || has(...LIFTS) ? [] : [['F', 'Dừng hẳn'] as [string, string]])],
  };
}
/** How hard the engines of a machine work, 0..1: that is heard. */
export function strain(con: ConView): number {
  const big = con.parts.filter((p) => (partDef(p.kind).use ?? 0) > 200 && p.kind !== 'winch');
  return big.length ? (big.reduce((s, p) => s + Math.abs(con.effort.get(p.id) ?? 0), 0) / big.length) * con.served : 0;
}
