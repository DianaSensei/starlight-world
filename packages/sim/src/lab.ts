import { heatById, react, STOVE_HEATS, type Reaction } from './chem';
import { hasFoundation, type Construct, type Part } from './construct';
import type { Game } from './game';
import type { Machine } from './machine';
import { add, v3 } from './math';
import { has, MATS, put, type Bag, type MatId } from './materials';
import type { Player } from './players';
import { PER_FUEL } from './shop';

/** Runs the reactor or the stove once: checks fuel, then lets `react` decide. */
export function mix(g: Game, pl: Player, con: Construct | undefined, part: Part | undefined, raw: Bag, heatId: string): string | void {
  const w = g.world;
  const heat = heatById(heatId);
  const m = con && w.machines.get(con.id);
  if (!con || !m || (part?.kind !== 'furnace' && part?.kind !== 'stove') || !heat) return;
  const stove = part.kind === 'stove';
  if (stove && !STOVE_HEATS.includes(heat.id)) return 'Bếp nấu chỉ nóng tới 155 °C. Muốn hơn thì dùng lò phản ứng.';
  if (!g.near(pl, m.posOf(part), 6)) return 'Đứng gần hơn.';
  const clean: Bag = {};
  for (const k of Object.keys(raw) as MatId[]) {
    const n = raw[k];
    if (Object.hasOwn(MATS, k) && Number.isInteger(n) && n! > 0 && n! <= 50) clean[k] = n;
  }
  const ids = Object.keys(clean) as MatId[];
  if (!ids.length) return 'Cho ít nhất một nguyên liệu vào.';
  // The same mix can go in several times over: 6 wood is two batches of 3.
  let batch = 1;
  for (let n = 10; n > 1; n--) {
    if (!ids.every((k) => clean[k]! % n === 0)) continue;
    const one: Bag = {};
    for (const k of ids) one[k] = clean[k]! / n;
    if (react(one, heat).hit) {
      batch = n;
      for (const k of ids) clean[k] = one[k]!;
      break;
    }
  }
  const r = cook(g, m, part, clean, heatId, batch);
  if (typeof r === 'string') return r;
  part.job = { mix: clean, n: batch, heat: heatId };
  w.dirty.add(con.id);
  g.note(pl.id, 'good', `${stove ? 'Nấu xong' : 'Lò cho ra'} ${r.made}.`);
}

/** Puts a mix through the fire so many times over. A string tells why nothing came of it. */
export function cook(g: Game, m: Machine, part: Part, one: Bag, heatId: string, batch = 1): { hit: Reaction; made: string } | string {
  const w = g.world;
  const { con } = m;
  const heat = heatById(heatId)!;
  const all: Bag = {};
  put(all, one, batch);
  if (!has(g.bag, all) && !g.sandbox) return `Thiếu ${g.missing(all)}.`;
  if (heat.fan && !m.neighbours(part).some((n) => n.kind === 'fan' && (m.effort.get(n.id) ?? 0) * m.served > 0.4)) return 'Cần một quạt đẩy đang chạy, đặt sát lò.';
  const fuel: Bag = {};
  if (heat.fuel) put(fuel, heat.fuel, Math.ceil(batch / PER_FUEL));
  const total: Bag = {};
  put(total, all);
  put(total, fuel);
  if (!has(g.bag, total) && !g.sandbox) return `Thiếu ${g.missing(total)} (tính cả nhiên liệu).`;
  if (heat.wh) {
    const need = heat.wh * Math.ceil(batch / PER_FUEL);
    const grid = con.parts.some((p) => p.kind === 'charger') && hasFoundation(con);
    if (!grid && !g.sandbox) {
      if (m.stored < need) return `Cần ${need} Wh trong pin gắn cùng lò, hoặc một trạm sạc.`;
      let left = need;
      for (const p of con.parts) if ((p.kind === 'battery' || p.kind === 'saltcell') && left > 0) {
        const x = Math.min(left, p.wh ?? 0);
        p.wh = (p.wh ?? 0) - x;
        left -= x;
      }
    }
  }
  const r = react(one, heat);
  w.emit({ t: 'steam', at: add(m.posOf(part), v3(0, 0.6, 0)) });
  g.take(fuel);
  if (!r.hit) return r.hint;
  g.take(all);
  put(g.bag, r.hit.out, batch);
  g.changed = true;
  const made = (Object.keys(r.hit.out) as MatId[]).map((k) => `${r.hit!.out[k]! * batch} ${MATS[k].name.toLowerCase()}`).join(', ');
  if (!g.found.includes(r.hit.id)) {
    g.found.push(r.hit.id);
    g.xu += 25;
    g.note(0, 'found', `Phát hiện mới: ${r.hit.name}`, `${r.hit.eq}. ${r.hit.why} Thưởng 25 Xu.`);
  }
  return { hit: r.hit, made };
}
