import type { Game } from './game';
import { dist, v3, type Vec } from './math';
import type { Player } from './players';
import { rawHeight, roadX, SKY } from './terrain';

/** A row of rings to pass in order, by any means: rolling, gliding, wheels, a boat, or thrown by a friend. */
export interface Race {
  id: string;
  name: string;
  text: string;
  /** The first ring starts the clock, the last one stops it. */
  rings: readonly Vec[];
  /** Radius of a ring, m. */
  r: number;
  /** Gold, silver and bronze, s. */
  times: readonly [number, number, number];
}
const over = (x: number, z: number, dy: number): Vec => v3(x, Math.max(0, rawHeight(x, z)) + dy, z);
const road = (z: number): Vec => over(roadX(z), z, 1.3);

export const RACES: readonly Race[] = [
  { id: 'slope', name: 'Lăn Đồi Gió', text: 'Từ đỉnh đồi lăn theo đường đất xuống tận cổng chợ.', r: 2.4, times: [5, 7.5, 14], rings: [road(-48), road(-38), road(-28), road(-18), road(-8), over(22, 4, 1.3), over(22, 13, 1.5)] },
  { id: 'fire', name: 'Bay Đảo Lửa', text: 'Nhảy khỏi vách đông Đồi Gió, bay qua biển tới Đảo Lửa.', r: 3, times: [9.5, 12, 20], rings: [v3(37.5, 25, -61), v3(52, 22, -61), v3(66, 18.8, -60), v3(80, 15.6, -59), v3(94, 11.6, -57), v3(106, 7, -56)] },
  { id: 'sea', name: 'Vòng quanh Làng Chài', text: 'Từ bến Chợ Đêm chạy trọn một vòng quanh Làng Chài. Bơi thì chậm lắm, hãy đóng thuyền.', r: 5, times: [38, 50, 75], rings: [v3(62, 1, 50), v3(86, 1, 37), v3(114, 1, 30), v3(144, 1, 34), v3(168, 1, 46), v3(177, 1, 68), v3(171, 1, 91), v3(148, 1, 107), v3(120, 1, 109), v3(98, 1, 96), v3(92, 1, 74)] },
  { id: 'snow', name: 'Dốc tuyết', text: 'Lăn từ đỉnh núi tuyết xuống rồi trượt trên mặt băng vòng ra sau làng.', r: 2.8, times: [8, 11, 18], rings: [over(-121, -108, 1.3), over(-114, -105, 1.3), over(-107, -102, 1.3), over(-96, -101, 1.3), over(-82, -100, 1.3), over(-72, -92, 1.3), over(-70, -80, 1.3), over(-77, -70, 1.3), over(-90, -66, 1.3)] },
  { id: 'cloud', name: 'Đường lên Đảo Mây', text: 'Vào cột khí nóng trên miệng núi lửa, lên thật cao rồi thả mình về phía tây.', r: 6, times: [44, 50, 65], rings: [v3(146, 42, -86), v3(146, 68, -86), v3(146, 94, -86), v3(146, 116, -86), v3(104, 101, -96), v3(62, 85, -107), v3(20, 69, -118), v3(SKY.x + 6, SKY.h + 2, SKY.z + 1)] },
];
export const MEDALS = ['', 'đồng', 'bạc', 'vàng'] as const;
/** Paid once for each medal of a race. */
export const MEDAL_XU = [0, 40, 60, 100] as const;
/** A run ends by itself after this long, s. */
const LIMIT = 150;
/** So much further from the next ring than the one before it stands, m, and the runner has gone somewhere else. */
const ASTRAY = 45;
/** Whoever only came through the first ring on their way is let go sooner: so far, m, or after so long without the second one, s. */
const PASSING = 8;
const IDLE = 40;

/** One bean on its way: race number, next ring, and when it left the first one. */
export interface Run {
  race: number;
  next: number;
  t0: number;
}
/** Best run of the town. */
export interface Best {
  t: number;
  by: string;
  medal: number;
}
export const medalFor = (r: Race, t: number): number => (t <= r.times[0] ? 3 : t <= r.times[1] ? 2 : t <= r.times[2] ? 1 : 0);

const say = (t: number): string => `${t.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} giây`;

/** Follows every bean through the rings. Runs often, because a fast ball covers a third of a metre in one step. */
export function stepRaces(g: Game): void {
  const w = g.world;
  for (const id of g.runs.keys()) if (!w.players.has(id)) g.runs.delete(id);
  for (const p of w.players.values()) {
    const at = p.body.translation();
    const extra = p.seat ? 1.2 : 0;
    const inside = (ring: Vec, r: number): boolean => Math.hypot(at.x - ring.x, at.y - ring.y, at.z - ring.z) < r + extra;
    const run = g.runs.get(p.id);
    if (run) {
      const race = RACES[run.race];
      // The clock starts on the way out of the first ring.
      if (run.next === 1 && inside(race.rings[0], race.r)) run.t0 = w.time;
      if (inside(race.rings[run.next], race.r)) {
        run.next++;
        const last = run.next === race.rings.length;
        w.emit({ t: 'ring', at: race.rings[run.next - 1], who: p.id, k: last ? 0 : run.next });
        if (last) {
          g.runs.delete(p.id);
          finish(g, p.id, p.name, race, w.time - run.t0);
        }
        continue;
      }
      if (w.time - run.t0 > LIMIT) {
        g.runs.delete(p.id);
        g.note(p.id, 'info', `${race.name}: hết giờ. Quay lại vòng đầu để thử lần nữa.`);
        continue;
      }
      // Many only swim or stroll through a first ring: their clock shall not follow them across the islands.
      const away = run.next > 1 ? ASTRAY : PASSING;
      if ((run.next === 1 && w.time - run.t0 > IDLE) || dist(at, race.rings[run.next]) > dist(race.rings[run.next - 1], race.rings[run.next]) + race.r + away) {
        g.runs.delete(p.id);
        if (run.next > 1) g.note(p.id, 'info', `${race.name}: bạn đã rời đường đua. Quay lại vòng đầu để thử lần nữa.`);
        continue;
      }
    }
    RACES.forEach((race, i) => {
      if (!inside(race.rings[0], race.r)) {
        if (passes.get(p) === i) passes.delete(p);
        return;
      }
      if (laden(g, p, at)) passes.set(p, i);
      // Whoever has just put the goods down in the ring did not come to race either: only after they have been out of it.
      if ((run?.race === i && run.next === 1) || passes.get(p) === i) return;
      g.runs.set(p.id, { race: i, next: 1, t0: w.time });
      w.emit({ t: 'ring', at: race.rings[0], who: p.id, k: 1 });
    });
  }
}
/** The first ring that a bean came into with goods, as long as it stays in there. */
const passes = new WeakMap<Player, number>();
/** On the way with goods somebody waits for, or a crate for sale: that is work, so the rings let it pass. */
function laden(g: Game, p: Player, at: Vec): boolean {
  const { items } = g.world;
  const ids = [...g.active.flatMap((a) => a.items).filter((id) => items.has(id)), ...[...items.values()].filter((i) => i.load).map((i) => i.id)];
  if (p.carry && ids.includes(p.carry)) return true;
  return !!p.seat && ids.some((id) => dist(g.world.itemPos(id), at) < 5);
}
function finish(g: Game, id: number, name: string, race: Race, t: number): void {
  const best = g.best[race.id];
  const medal = medalFor(race, t);
  const had = best?.medal ?? 0;
  let xu = 0;
  for (let m = had + 1; m <= medal; m++) xu += MEDAL_XU[m];
  const record = !best || t < best.t;
  if (record || medal > had) {
    g.best[race.id] = { t: record ? Math.round(t * 100) / 100 : best.t, by: record ? name : best.by, medal: Math.max(had, medal) };
    g.xu += xu;
    g.changed = true;
  }
  const more = [medal ? `Huy chương ${MEDALS[medal]}.` : `Mốc đồng: ${say(race.times[2])}.`, xu ? `Thưởng ${xu} Xu.` : '', medal < 3 && medal ? `Mốc ${MEDALS[medal + 1]}: ${say(race.times[2 - medal])}.` : ''].filter(Boolean).join(' ');
  g.note(id, 'level', `${race.name}: ${say(t)}`, more);
  if (record && best && g.world.players.size > 1) g.note(0, 'good', `Kỷ lục mới ở ${race.name}: ${name}, ${say(t)}.`);
}
