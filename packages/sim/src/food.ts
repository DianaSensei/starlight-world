import { free } from './friends';
import type { Game } from './game';
import { clamp, dist } from './math';
import { cuddle } from './mates';
import { MATS, type MatId } from './materials';
import type { Player } from './players';
import { CHILL } from './weather';
import type { World } from './world';

/** What food does to a bean, each with seconds left. */
export type FxId = 'strong' | 'gas' | 'warm' | 'cool' | 'fizz' | 'spicy' | 'sugar' | 'fins';
export const FX_NAMES: Record<FxId, string> = { strong: 'Khoẻ', gas: 'Đầy hơi', warm: 'Ấm bụng', cool: 'Mát người', fizz: 'Sủi bọt', spicy: 'Cay xè', sugar: 'Phấn khích', fins: 'Bơi như cá' };

export interface FoodDef {
  drink: boolean;
  fx: FxId;
  secs: number;
  text: string;
}
export const FOODS: Partial<Record<MatId, FoodDef>> = {
  riceball: { drink: false, fx: 'strong', secs: 240, text: 'Ôm được hàng tới 48 kg.' },
  friedrice: { drink: false, fx: 'strong', secs: 600, text: 'Khoẻ lâu: ôm được hàng tới 48 kg trong mười phút.' },
  grilled: { drink: false, fx: 'strong', secs: 480, text: 'Đạm cá vào cơ bắp: ôm được hàng tới 48 kg trong tám phút.' },
  sour: { drink: false, fx: 'fins', secs: 240, text: 'Bơi nhanh gần gấp đôi, lặn được lâu gấp đôi.' },
  stew: { drink: false, fx: 'gas', secs: 120, text: 'Bấm Space giữa không trung để nhảy tiếp, tối đa ba lần.' },
  hottea: { drink: true, fx: 'warm', secs: 300, text: 'Không sợ lạnh, chân nhanh hơn một chút.' },
  icetea: { drink: true, fx: 'cool', secs: 300, text: 'Không sợ nóng ở Đảo Lửa.' },
  pop: { drink: true, fx: 'fizz', secs: 75, text: 'Nhảy cao hơn. Đừng ăn kẹo tổ ong cùng lúc.' },
  noodles: { drink: false, fx: 'spicy', secs: 45, text: 'Chạy như bị đốt, người nóng ran.' },
  candy: { drink: false, fx: 'sugar', secs: 60, text: 'Đường vào máu, chân nhanh hơn. Đừng uống nước có ga cùng lúc.' },
};

/** Heaviest thing one bean can lift alone, kg. */
export const LIFT_LIMIT = 30;
export const LIFT_STRONG = 48;
export const liftLimit = (p: Player): number => (p.fx.strong ? LIFT_STRONG : LIFT_LIMIT);
/** Extra jumps in the air after a plate of beans. */
export const PUFFS = 3;

/** Leg speed from food and from being too cold or too hot. */
export function legs(p: Player): number {
  const food = (p.fx.spicy ? 1.45 : 1) * (p.fx.sugar ? 1.2 : 1) * (p.fx.warm ? 1.1 : 1);
  return Math.min(1.7, food) * (p.feel <= -1 ? 0.45 : p.feel >= 1 ? 0.6 : 1);
}

/** Food wears off; frost and heat creep in unless something keeps them out. */
export function stepBody(w: World, p: Player, dt: number): void {
  if (p.coat && ((p.coat.s -= dt) <= 0 || p.swim)) p.coat = undefined;
  for (const k of Object.keys(p.fx) as FxId[]) {
    const left = p.fx[k]! - dt;
    if (left > 0) p.fx[k] = left;
    else delete p.fx[k];
  }
  const at = p.body.translation();
  const { sky } = w;
  // A roof keeps the icy wind off.
  let t = w.tempAt(at) + (p.roof ? CHILL * sky.snow * sky.gale : 0);
  if (t < 4) t += cuddle(w, p);
  let pull = 0;
  // Mild frost only makes a bean shiver; it takes a blizzard or the frozen island to freeze one stiff.
  let rest = 0;
  if (t < 4 && !p.fx.warm && !p.fx.spicy && !nearHeat(w, p)) {
    rest = p.swim ? -1 : -clamp((4 - t) / 10, 0, 1);
    if (p.feel > rest) pull = -clamp((4 - t) / 19, 0.2, 1) * (p.swim ? 2.5 : 1) / 45;
  }
  else if (t > 40 && !p.fx.cool) pull = clamp((t - 40) / 6, 0.2, 1) / 60;
  // Something red hot in the arms: tea helps, dropping it helps more.
  const held = p.carry ? w.items.get(p.carry) : undefined;
  if (held && held.temp > 120 && !p.fx.cool) {
    pull = clamp(held.temp / 900, 0.25, 1) / 11;
    if (p.feel >= 1) {
      w.emit({ t: 'steam', at });
      w.letGo(p);
    }
  }
  const off = p.feel - rest;
  p.feel = pull ? clamp(p.feel + pull * dt, -1, 1) : Math.abs(off) < dt / 10 ? rest : p.feel - (Math.sign(off) * dt) / 10;
}

/** A running heater or generator close by keeps frost away. */
function nearHeat(w: World, p: Player): boolean {
  const at = p.body.translation();
  for (const m of w.machines.values()) {
    if (dist(m.con.pos, at) > 40) continue;
    for (const part of m.con.parts) {
      const hot = part.kind === 'heater' ? (m.effort.get(part.id) ?? 0) * m.served > 0.3 : part.kind === 'generator' && m.con.live && (part.wh ?? 0) > 0;
      if (hot && dist(m.posOf(part), at) < 3) return true;
    }
  }
  return false;
}

export function eat(g: Game, p: Player, mat: MatId): string | void {
  const f = FOODS[mat];
  if (!f) return 'Món này không ăn được.';
  if (!g.sandbox && !g.bag[mat]) return `Hết ${MATS[mat].name.toLowerCase()} rồi. Nấu thêm ở bếp.`;
  g.take({ [mat]: 1 });
  p.fx[f.fx] = f.secs;
  const at = p.body.translation();
  // Honeycomb is full of holes: dissolved gas finds a place to come out all at once.
  if (p.fx.fizz && p.fx.sugar) {
    delete p.fx.fizz;
    delete p.fx.sugar;
    g.world.standUp(p);
    free(g.world, p);
    const v = p.body.linvel();
    p.body.setLinvel({ x: v.x, y: 25, z: v.z }, true);
    p.jumpLock = 0.4;
    p.grounded = false;
    g.world.emit({ t: 'burst', at });
    g.discover('burst');
    return;
  }
  g.world.emit({ t: 'eat', at, drink: f.drink });
  g.note(p.id, 'good', `${f.drink ? 'Uống' : 'Ăn'} ${MATS[mat].name.toLowerCase()}: ${FX_NAMES[f.fx].toLowerCase()}`, f.text);
}
