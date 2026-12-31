import { freeHold } from './bed';
import { gut } from './catch';
import type { Construct, Part } from './construct';
import type { Game } from './game';
import { hand } from './handling';
import { add, v3, type Vec } from './math';
import type { Player } from './players';
import { tollBy } from './tolls';
import { shelve } from './trade';

/** What E does to a part of a machine or a building. */
export function press(g: Game, pl: Player, con: Construct, part: Part, at: Vec): string | void {
  const w = g.world;
  if (!g.near(pl, at, 5)) return 'Xa quá, lại gần hơn.';
  switch (part.kind) {
    case 'seat':
      if (pl.lift) {
        const b = w.players.get(pl.lift)!;
        if (!w.sit(b, con.id, part.id)) return 'Ghế này có người rồi.';
        return g.note(b.id, 'info', `${pl.name} đặt bạn vào ghế. Bấm E để đứng dậy.`);
      }
      if (pl.by) return 'Đang bị nhấc. Bấm Space để nhảy xuống.';
      if (!w.sit(pl, con.id, part.id)) return 'Ghế này có người rồi.';
      if (!con.live) w.setLive(con, true);
      return;
    case 'lever':
    case 'memory':
      part.on = !part.on;
      w.dirty.add(con.id);
      w.emit({ t: 'click', at });
      return;
    case 'bell':
      return tollBy(g, pl, con.id, part);
    case 'clamp':
      if (pl.carry && !con.wires.some((x) => x.b === part.id)) return hand(w, pl, con, part);
      part.on = part.on === false;
      w.dirty.add(con.id);
      w.emit({ t: 'click', at });
      return;
    case 'generator':
      if (!g.take({ charcoal: 1 })) return 'Kho hết than củi. Nung 3 gỗ trong lò để có 2 than.';
      part.wh = (part.wh ?? 0) + 400;
      w.dirty.add(con.id);
      w.emit({ t: 'click', at });
      return;
    case 'rocket':
      if (!part.used) return 'Tên lửa đã nạp sẵn, chờ tín hiệu.';
      if (!g.take({ co2: 1 })) return 'Cần 1 bình CO₂. Trộn soda với giấm trong lò.';
      part.used = false;
      w.dirty.add(con.id);
      w.emit({ t: 'click', at });
      return;
    case 'firework':
      if (!part.used) return 'Pháo đã nạp sẵn, chờ tín hiệu.';
      if (!g.take({ spark: 1 })) return 'Cần 1 bột pháo màu.';
      part.used = false;
      w.dirty.add(con.id);
      w.emit({ t: 'click', at });
      return;
    case 'stove':
    case 'table':
      return gut(g, pl, at);
    case 'stall': {
      const it = pl.carry ? w.items.get(pl.carry) : undefined;
      if (it?.load && !shelve(g, con, part, it)) return 'Quầy không đủ chỗ cho cả thùng.';
      return;
    }
    case 'icebox': {
      const inside = w.boxed(con.id, part.id);
      if (pl.carry) {
        const box = freeHold(con, part, (p) => !!w.boxed(con.id, p.id));
        if (!box) return 'Thùng nào cũng có hàng rồi.';
        const id = pl.carry;
        w.letGo(pl);
        w.fix(id, con.id, box.id, true);
        w.emit({ t: 'click', at });
        return;
      }
      if (!inside) return 'Thùng đang trống. Ôm hàng tới rồi bấm E để cất.';
      w.unfix(inside.id);
      w.itemBody(inside.id)?.setTranslation(add(at, v3(0, 0.75, 0)), true);
      w.hold(pl, inside.id);
      w.emit({ t: 'grab', at });
      return;
    }
  }
}
