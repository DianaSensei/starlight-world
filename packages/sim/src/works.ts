import { sizeOf } from './cargo';
import type { Construct, Part } from './construct';
import type { Game } from './game';
import { CELL } from './grid';
import { cook } from './lab';
import type { Machine } from './machine';
import { addScaled, dist, rotate, v3, type Vec } from './math';
import { MATS, type MatId } from './materials';
import { partDef } from './parts';
import type { Player } from './players';
import { MARKETS, marketAt, MOST_PACKS, PACK, sells } from './trade';

/** Seconds from one dish or one crate to the next. */
export const DISH = 6;
export const CRATE = 4;
/** It says what it is waiting for at most this often, s. */
const SAYS = 180;

/** What machines that work by themselves remember: how far they are, and when they last complained. */
export class Works {
  readonly done = new Map<number, number>();
  readonly said = new Map<number, number>();
}

/** Chooses what a packing machine puts into its crates. */
export function choose(g: Game, pl: Player, con: Construct | undefined, part: Part | undefined, mat: MatId): string | void {
  const m = con && g.world.machines.get(con.id);
  if (!con || !m || part?.kind !== 'packer') return;
  if (!g.near(pl, m.posOf(part), 6)) return 'Đứng gần hơn.';
  if (!Object.hasOwn(MATS, mat) || !sells(mat)) return 'Khách không mua món này nên khỏi đóng thùng.';
  part.good = mat;
  g.works.said.delete(part.id);
  g.world.dirty.add(con.id);
  g.world.emit({ t: 'click', at: m.posOf(part) });
  g.changed = true;
}

/** Stoves and reactors with a signal go on with what they made last, packing machines fill crates. */
export function stepWorks(g: Game, dt: number): void {
  for (const m of g.world.machines.values()) {
    if (!m.con.live) continue;
    for (const p of m.con.parts) {
      // While the last crate stands in the way it does not begin another: whoever takes that has time to get clear.
      if (p.kind === 'packer' && taken(g, outlet(m, p))) g.works.done.delete(p.id);
      else if (p.kind === 'packer') run(g, m, p, CRATE, (m.effort.get(p.id) ?? 0) * m.served * dt, () => crate(g, m, p));
      else if ((p.kind === 'stove' || p.kind === 'furnace') && p.job) run(g, m, p, DISH, m.helm(p).v > 0 ? dt : 0, () => {
        const { mix, n, heat } = p.job!;
        // As much as last time, or as many whole portions as there are.
        const most = g.sandbox ? n : Math.min(n, ...(Object.keys(mix) as MatId[]).map((k) => Math.floor((g.bag[k] ?? 0) / mix[k]!)));
        const r = cook(g, m, p, mix, heat, Math.max(1, most));
        return typeof r === 'string' ? r : undefined;
      });
    }
  }
}
/** Works on for a moment. What is finished waits until it can come out, and tells why it cannot. */
function run(g: Game, m: Machine, p: Part, takes: number, by: number, finish: () => string | undefined): void {
  if (by <= 0) return;
  const { done, said } = g.works;
  const n = (done.get(p.id) ?? 0) + by;
  done.set(p.id, Math.min(n, takes));
  if (n < takes) return;
  const why = finish();
  if (why === undefined) {
    done.set(p.id, 0);
    return;
  }
  const { time } = g.world;
  if (time - (said.get(p.id) ?? -1e9) < SAYS) return;
  said.set(p.id, time);
  g.note(0, 'info', `${partDef(p.kind).name}${m.con.name ? ` của ${m.con.name}` : ''} đang đợi: ${why.charAt(0).toLowerCase()}${why.slice(1)}`);
}

/** Where a crate comes out: to the front, the way a belt would run that is turned the same. */
const outlet = (m: Machine, p: Part): Vec => addScaled(m.posOf(p), rotate(m.rotOf(p), v3(0, 0, 1)), CELL / 2 + BOX + 0.03);
const BOX = sizeOf({ kind: 'pack' });
const taken = (g: Game, at: Vec): boolean => [...g.world.items.values()].some((i) => dist(g.world.itemPos(i.id), at) < sizeOf(i) + BOX);

/** One crate of ten. Tells why not. */
function crate(g: Game, m: Machine, p: Part): string | undefined {
  const w = g.world;
  if (!p.good) return 'Chưa chọn món để đóng. Lại gần bấm E.';
  const place = marketAt(m.posOf(p));
  if (!g.sandbox && !(place && MARKETS[place].store)) return 'Kho chỉ với tới Bến Xưởng và Chợ Đêm.';
  if ([...w.items.values()].filter((i) => i.load).length >= MOST_PACKS) return 'Có quá nhiều thùng hàng bán ở ngoài.';
  if (!g.take({ [p.good]: PACK })) return `Kho còn ${g.bag[p.good] ?? 0} ${MATS[p.good].name.toLowerCase()}, một thùng cần ${PACK}.`;
  const at = outlet(m, p);
  const it = w.spawnItem('pack', at);
  it.load = { mat: p.good, n: PACK, ...(m.con.owner && { made: m.con.owner }) };
  w.emit({ t: 'drop', at });
}
