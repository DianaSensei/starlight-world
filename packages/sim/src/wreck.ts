import type { CargoKind } from './cargo';
import { cargoDef } from './cargo';
import type { Game } from './game';
import { add, qAxis, qConj, qMul, qYaw, rotate, v3, type Quat, type Vec } from './math';
import type { Bag } from './materials';
import { DAY_SECONDS, hourAt, rawHeight, START_HOUR } from './terrain';
import type { World } from './world';

/*
 * A lantern boat on the bed of the sea, its mast still out of the water, and one sunken chest a day.
 * Under water a chest is light enough for one bean. The last metre, out of the water, is the hard one.
 */

const AT = { x: -36, z: -32 };
/** Where the boat lies: the keel in the sand, the bow up and to the north, leaning on its side. */
export const WRECK: { at: Vec; q: Quat; long: number; wide: number; deck: number; mast: number } = {
  at: v3(AT.x, rawHeight(AT.x, AT.z) - 0.45, AT.z),
  q: qMul(qYaw(0.5), qMul(qAxis(v3(1, 0, 0), -0.07), qAxis(v3(0, 0, 1), 0.16))),
  long: 6.6,
  wide: 2.1,
  deck: 2.2,
  mast: 15.8,
};
/** From the boat to the world. */
export const onWreck = (x: number, y: number, z: number): Vec => add(WRECK.at, rotate(WRECK.q, v3(x, y, z)));
/** Half the width of the hull at a spot along it, -1 the stern and 1 the bow, `t` from the keel up to the rail. */
export const ribs = (u: number, t: number): number => WRECK.wide * (u > 0 ? 1 - u ** 2.4 : 1 - 0.42 * u ** 4) * Math.max(0, t) ** 0.42;
/** Height of the rail along the boat. */
export const railAt = (u: number): number => WRECK.deck + (u > 0 ? 1.15 * u ** 2.2 : 0.55 * u * u);
/** Planks are gone here on the right side, wide enough for a bean. */
export const HOLE = { u0: -0.16, u1: 0.12 } as const;
export const BELL: Vec = onWreck(0, WRECK.deck + 1.25, -2.55);

/** Solid parts of the boat: middle, half size and turn about its own upright, all in the frame of the boat. */
export function timbers(): { at: Vec; half: Vec; yaw: number }[] {
  const out: { at: Vec; half: Vec; yaw: number }[] = [];
  const { long, deck, mast } = WRECK;
  const n = 10;
  for (const side of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * 2 - 1, ((i + 1) / n) * 2 - 1];
      const mid = (a + b) / 2;
      if (side > 0 && mid > HOLE.u0 && mid < HOLE.u1) continue;
      const [xa, xb] = [ribs(a, 0.6) * side, ribs(b, 0.6) * side];
      const len = Math.hypot(xb - xa, (b - a) * long);
      const h = railAt(mid) / 2;
      out.push({ at: v3((xa + xb) / 2, h, mid * long), half: v3(0.1, h, len / 2), yaw: Math.atan2(xb - xa, (b - a) * long) });
    }
  }
  // Floor, the two decks, the hut at the stern and the mast.
  out.push({ at: v3(0, 0.28, 0), half: v3(1.15, 0.1, long * 0.8), yaw: 0 });
  out.push({ at: v3(0, deck, long * 0.6), half: v3(1.25, 0.07, long * 0.24), yaw: 0 });
  out.push({ at: v3(0, deck, -long * 0.67), half: v3(1.75, 0.07, long * 0.3), yaw: 0 });
  out.push({ at: v3(0, deck + 0.95, -4.6), half: v3(1.05, 0.95, 1.1), yaw: 0 });
  out.push({ at: v3(0, mast / 2, 1.1), half: v3(0.13, mast / 2, 0.13), yaw: 0 });
  return out;
}
export function layWreck(w: World): void {
  for (const b of timbers()) {
    const at = onWreck(b.at.x, b.at.y, b.at.z);
    w.phys.createCollider(w.R.ColliderDesc.cuboid(b.half.x, b.half.y, b.half.z).setTranslation(at.x, at.y, at.z).setRotation(qMul(WRECK.q, qYaw(b.yaw))).setFriction(0.7));
  }
}

/** Where the chests lie, one after the other; before them one in the hold. Harbours, where a crane is near, take turns with the deep. */
export const CHESTS: readonly { x: number; z: number }[] = ([[56, 48], [74, 32], [-26, -2], [36, 106], [100, 71], [86, -34], [24, 102], [90, -57], [-34, 100], [90, 18]] as const).map(([x, z]) => ({ x, z }));
export function chestSpot(n: number): Vec {
  if (n === 0) return onWreck(-0.3, 0.7, 0.4);
  const { x, z } = CHESTS[(n - 1) % CHESTS.length];
  return v3(x, rawHeight(x, z) + 0.35, z);
}
/** What is in them, in turn. */
export const LOOT: readonly { xu: number; bag: Bag; text: string }[] = [
  { xu: 120, bag: { copper: 4, glass: 3 }, text: 'đồ đồng và kính lồng đèn' },
  { xu: 90, bag: { iron: 6, rubber: 3 }, text: 'đồ nghề thợ máy' },
  { xu: 160, bag: { tea: 4 }, text: 'ấm chén và trà hãm kín' },
  { xu: 60, bag: { chip: 3, silicon: 2, copper: 2 }, text: 'máy vô tuyến còn khô' },
  { xu: 100, bag: { helium: 2, hydrogen: 1 }, text: 'bình khí của gánh bóng bay' },
  { xu: 200, bag: {}, text: 'một hũ Xu nén chặt' },
  { xu: 80, bag: { spark: 4, candy: 2 }, text: 'pháo màu gói giấy dầu' },
];
/** Out of the water: this far up, and lying still this long, s. */
const DRY = 0.32;
const REST = 0.6;

export interface Chest {
  item: number;
  /** How many were opened before this one: tells the place and what is in it. */
  n: number;
  dry: number;
  held: boolean;
}
export interface ChestSave {
  n: number;
  /** Day the last one was opened on, and where the next one was dragged to. */
  day: number;
  at?: Vec;
}
export const dayNo = (t: number): number => Math.floor(t / DAY_SECONDS + START_HOUR / 24);

/** What the sea takes off the weight of goods that lie in it, kg. */
export const lifted = (it: { kind: string }, y: number): number => (y < -0.1 ? cargoDef(it.kind as CargoKind).wet ?? 0 : 0);

/** The bell of the boat, whoever swims into the hold, and the chest of the day. Runs ten times a second. */
export function stepWreck(g: Game, dt: number): void {
  const w = g.world;
  for (const p of w.players.values()) {
    const at = p.body.translation();
    if (Math.abs(at.x - WRECK.at.x) > 9 || Math.abs(at.z - WRECK.at.z) > 9) continue;
    const near = Math.hypot(at.x - BELL.x, at.y - BELL.y, at.z - BELL.z) < 1.05;
    if (near && !p.rang) w.emit({ t: 'bell', at: { ...BELL } });
    if (near && !p.rang && at.y < -1) g.discover('bell', 'Chuông dưới nước', 'Tiếng chạy trong nước nhanh gấp hơn bốn lần trong không khí, gần 1.500 mét mỗi giây. Hai tai nghe gần như cùng lúc, nên lặn xuống thì khó đoán tiếng từ phía nào tới.', 25);
    p.rang = near;
    const d = rotate(qConj(WRECK.q), v3(at.x - WRECK.at.x, at.y - WRECK.at.y, at.z - WRECK.at.z));
    if (Math.abs(d.x) < 1.5 && Math.abs(d.z) < 3.2 && d.y > 0 && d.y < 2.3) g.discover('wreck', 'Ghe chở đèn', 'Đêm bão thổi bay đốm lửa của Đèn Lớn, chiếc ghe này đang chở đèn về Chợ Đêm. Người đã lên bờ hết, chỉ còn ghe nằm lại. Hòm hàng của ghe trôi khắp vùng biển này.', 40);
  }
  const day = dayNo(w.time);
  let c = g.chest;
  if (c && !w.items.has(c.item)) c = g.chest = undefined;
  if (!c) {
    if (!w.players.size || g.sunk.day >= day || (g.sunk.n > 0 && !g.sunk.at && hourAt(w.time) < 6)) return;
    const it = w.spawnItem('chest', g.sunk.at ?? chestSpot(g.sunk.n));
    g.chest = { item: it.id, n: g.sunk.n, dry: 0, held: false };
    if (g.sunk.n > 0 && !g.sunk.at) g.note(0, 'info', hourAt(w.time) < 18 ? 'Hải âu đang lượn vòng ngoài khơi. Dưới đó có hòm chìm.' : 'Ngoài khơi có chỗ mặt nước lấp lánh. Dưới đó có hòm chìm.');
    return;
  }
  const it = w.items.get(c.item)!;
  const at = w.itemPos(c.item);
  if (c.held && !it.held && at.y > -0.7 && at.y < 0.4) g.note(0, 'info', `Lên khỏi nước, hòm nặng lại đủ ${cargoDef('chest').kg} kg nên tuột tay. Tới bãi cát rồi bấm E lần nữa mà kéo lê lên, hoặc rủ bạn khiêng.`);
  c.held = !!it.held;
  g.sunk.at = { ...at };
  const v = w.itemBody(c.item)!.linvel();
  c.dry = !it.held && at.y > DRY && Math.hypot(v.x, v.y, v.z) < 0.7 ? c.dry + dt : 0;
  if (c.dry > REST) open(g, c, at);
}

function open(g: Game, c: Chest, at: Vec): void {
  const w = g.world;
  const got = LOOT[c.n % LOOT.length];
  w.emit({ t: 'chest', at });
  w.removeItem(c.item);
  g.chest = undefined;
  g.sunk = { n: c.n + 1, day: dayNo(w.time) };
  g.xu += got.xu;
  g.stats.earned += got.xu;
  g.give(got.bag);
  g.changed = true;
  g.note(0, 'story', 'Mở được hòm chìm', `Trong hòm là ${got.text}. Nhận ${got.xu} Xu. Mai lại có hòm khác, nhìn hải âu mà tìm.`);
  g.discover('chest', 'Dưới nước nhẹ hơn', 'Nước đẩy lên một lực đúng bằng trọng lượng khối nước bị chiếm chỗ. Hòm 45 kg chiếm chỗ của 25 kg nước, nên dưới biển chỉ còn nặng 20 kg. Ác-si-mét tìm ra điều này hơn 2.200 năm trước.', 40);
}
