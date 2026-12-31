import { sizeOf } from './cargo';
import type { Construct, Part } from './construct';
import type { Game } from './game';
import { CELL } from './grid';
import { cook } from './lab';
import type { Machine } from './machine';
import { addScaled, dist, rotate, v3 } from './math';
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
      if (p.kind === 'packer') run(g, m, p, CRATE, (m.effort.get(p.id) ?? 0) * m.served * dt, () => crate(g, m, p));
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
  if (!why || time - (said.get(p.id) ?? -1e9) < SAYS) return;
  said.set(p.id, time);
  g.note(0, 'info', `${partDef(p.kind).name}${m.con.name ? ` của ${m.con.name}` : ''} đang đợi: ${why.charAt(0).toLowerCase()}${why.slice(1)}`);
}

/** One crate out of the front, the way a belt would run that is turned the same. Nothing said while the last one still stands there: that is how a line waits. */
function crate(g: Game, m: Machine, p: Part): string | undefined {
  const w = g.world;
  const at = m.posOf(p);
  if (!p.good) return 'Chưa chọn món để đóng. Lại gần bấm E.';
  const place = marketAt(at);
  if (!g.sandbox && !(place && MARKETS[place].store)) return 'Kho chỉ với tới Bến Xưởng và Chợ Đêm.';
  const out = addScaled(at, rotate(m.rotOf(p), v3(0, 0, 1)), CELL / 2 + sizeOf({ kind: 'pack' }) + 0.03);
  const items = [...w.items.values()];
  if (items.some((i) => dist(w.itemPos(i.id), out) < sizeOf(i) + sizeOf({ kind: 'pack' }))) return '';
  if (items.filter((i) => i.load).length >= MOST_PACKS) return 'Có quá nhiều thùng hàng bán ở ngoài.';
  if (!g.take({ [p.good]: PACK })) return `Kho còn ${g.bag[p.good] ?? 0} ${MATS[p.good].name.toLowerCase()}, một thùng cần ${PACK}.`;
  const it = w.spawnItem('pack', out);
  it.load = { mat: p.good, n: PACK };
  w.emit({ t: 'drop', at: out });
}
