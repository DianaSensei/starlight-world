import type { ConView, Mirror, PlayerView } from '@starlight/net';
import { beansToLift, cargoDef, kgOf, weightOf, type CargoKind, type Command } from '@starlight/sim';
import { bringingTogether } from './catch';
import type { Tip } from './hands';

const weigh = (c: ConView): number => c.parts.reduce((n, p) => n + kgOf(p), 0);

/** What the bean holds on to together with others: how many they are, how many it takes, and what E does with it. */
export function hauling(m: Mirror, you: PlayerView, yaw: number): { tip: Tip; cmd: Command } | null {
  if (!you.haul) return null;
  const it = m.items.get(you.haul);
  const c = m.cons.get(you.haul);
  if (!it && !c) return null;
  const kg = Math.round(it ? weightOf(it) : weigh(c!));
  let n = 0;
  for (const p of m.players.values()) if (p.haul === you.haul) n++;
  const short = beansToLift(kg) - n;
  const tip: Tip = { title: it ? cargoDef(it.kind as CargoKind).name : c!.name || 'Khiêng máy', lines: [`${kg} kg, ${n} đậu đang khiêng.`], keys: [['E', 'Buông ra']] };
  if (short > 0) tip.warn = `Còn thiếu ${short} đậu nữa mới nhấc hẳn lên được`;
  else {
    const pays = it && bringingTogether(you.track.p, yaw, it);
    if (pays) return { tip: { ...tip, lines: [...tip.lines, pays], keys: [['E', 'Cân cá']] }, cmd: { c: 'weigh' } };
    tip.lines.push('Đi cùng một hướng. Nhìn lên thì nâng cao hơn.');
  }
  return { tip, cmd: { c: 'drop' } };
}
