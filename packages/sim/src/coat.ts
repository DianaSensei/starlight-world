import type { Construct, Part } from './construct';
import type { Game } from './game';
import type { MatId } from './materials';
import { partDef } from './parts';
import type { Player } from './players';

/** What can be smeared on a part: soap makes it slip, rice glue makes it stick. */
export type Coat = 'soap' | 'glue';
export const COATS: Record<Coat, { name: string; friction: number; text: string }> = {
  soap: { name: 'Bôi xà phòng', friction: 0.015, text: 'Trơn tuột: hàng nặng đẩy tay cũng đi, đậu bước lên là trượt.' },
  glue: { name: 'Bôi hồ', friction: 2.4, text: 'Bám chặt: thùng nhẹ dính cả lên tường, bánh xe leo dốc tốt hơn, chân đi chậm.' },
};
/** Everything the brush can carry. Fresh water takes a coat off. */
export const isBrush = (m: MatId): m is Coat | 'water' => m === 'soap' || m === 'glue' || m === 'water';

export function smear(g: Game, pl: Player, con: Construct | undefined, part: Part | undefined, mat: Coat | 'water'): string | void {
  const m = con && g.world.machines.get(con.id);
  if (!con || !m || !part) return;
  const at = m.posOf(part);
  if (!g.near(pl, at, 12)) return 'Xa quá, lại gần hơn.';
  if (mat === 'water' ? !part.coat : part.coat === mat) return;
  if (mat !== 'water' && at.y < 0.05) return 'Chỗ này ngập nước, bôi là trôi ngay.';
  if (!g.take({ [mat]: 1 })) return `Hết ${mat === 'soap' ? 'xà phòng' : mat === 'glue' ? 'hồ dán' : 'nước ngọt'} rồi.`;
  if (mat === 'water') delete part.coat;
  else part.coat = mat;
  m.resurface(part);
  g.world.dirty.add(con.id);
  g.world.emit({ t: 'smear', at, mat });
}

/** The sea dissolves both coats (so does rain, see `elements.ts`), and a soapy fan blows bubbles. Runs twice a second. */
export function stepCoats(g: Game): void {
  for (const m of g.world.machines.values())
    for (const p of m.con.parts) {
      if (!p.coat) continue;
      const at = m.posOf(p);
      if (at.y < 0.05) {
        delete p.coat;
        m.resurface(p);
        g.world.dirty.add(m.con.id);
        g.world.emit({ t: 'smear', at, mat: 'water' });
      } else if (p.kind === 'fan' && p.coat === 'soap' && (m.effort.get(p.id) ?? 0) * m.served > 0.15 && !g.found.includes('bubbles')) {
        g.found.push('bubbles');
        g.xu += 25;
        g.note(0, 'found', 'Phát hiện mới: Máy thổi bong bóng', `Xà phòng làm sức căng mặt nước giảm, nên màng nước căng ra thành bong bóng mà không vỡ. ${partDef('fan').name} thổi là bay. Thưởng 25 Xu.`);
      }
    }
}
