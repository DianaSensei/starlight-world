import type { Game } from './game';
import { v3, type Vec } from './math';
import { rawHeight, roadX, SKY } from './terrain';

/** Little lights the storm blew off the great lantern. Saves keep them by number, so new ones go at the end. */
const list: Vec[] = [];
/** Over the ground, or over the water where there is none. */
const over = (x: number, z: number, dy = 0.9): void => void list.push(v3(x, Math.max(0, rawHeight(x, z)) + dy, z));
const at = (x: number, y: number, z: number): void => void list.push(v3(x, y, z));
/** A trail to fly or roll along. */
const trail = (a: Vec, b: Vec, n: number): void => {
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1);
    at(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k);
  }
};

// Workshop island: easy ones first, seen from where a new player walks.
over(-71, 31);
over(-77, 60);
at(-84, 8.4, 23);
at(-90, 8.4, 35);
over(-99, 58);
over(-64, 78);
// The canal and its gates.
at(-30, 1.4, 33);
at(-30, 1.4, 47);
at(-20, 8.6, 40);
// The night market: on the banyan, on the gate, over the stalls.
at(14, 14.6, 38);
at(22, 8.6, 13);
over(36, 56);
over(14, 62.5);
at(14, 21, 38);
at(17, 25, 40);
at(20, 29, 42);
// The hill road, laid out for a roll.
for (const z of [-41, -34, -27, -20, -13, -6]) over(roadX(z), z, 0.6);
// Off the hill on a lantern: towards the market, and towards the fire.
trail(v3(16, 22.5, -42), v3(8, 10, 8), 6);
trail(v3(44, 23, -62), v3(84, 13, -58), 5);
over(24, -73.5);
at(24, 30.5, -69);
// The volcano: its foot, its rim, and the hot air over it.
over(122, -45);
over(136, -80, 1);
at(146, 46, -86);
at(146, 57, -86);
at(146, 68, -86);
at(146, 79, -86);
over(160, -62);
// The frozen island: the igloos, the peak and the way down from it.
at(-100, 7.4, -91);
over(-122, -112, 1);
over(-128, -84, 1);
over(-113, -103, 0.6);
over(-106, -96, 0.6);
over(-72, -100);
// The fishing village and the sea.
over(128, 92);
over(146, 74);
at(134, 6.9, 64);
at(166, 1, 96);
at(80, 1, 66);
at(64, 1, 4);
// High up on the lighthouse, on the far side of its gallery.
at(-66, 11.4, -40.55);
at(-6, 1, -92);
// The island in the sky.
at(SKY.x + 14, SKY.h + 0.9, SKY.z + 9);
at(SKY.x - 14, SKY.h + 0.9, SKY.z + 8);
at(SKY.x, SKY.h + 0.9, SKY.z - 16.5);
at(SKY.x + 24, SKY.h - 5, SKY.z);
// Down in the sea: over the corals, in the weed and by the springs.
const under = (x: number, z: number, dy = 1.3): void => at(x, rawHeight(x, z) + dy, z);
under(72, 34);
under(80, 18);
under(90, 27);
under(98, 12);
under(28, 100);
under(38, 109);
under(48, 98);
under(76, -27);
under(88, -33);
under(66, -8);
export const FLAMES: readonly Vec[] = list;

/** Flames for one step of the lantern, and what a flame and a step pay. */
export const FLAME_STEP = 10;
export const FLAME_XU = 5;
export const STEP_XU = 80;
const REACH = 1.15;

/** Beans, on foot or in a machine, catch the flames they touch. */
export function stepFlames(g: Game): void {
  if (g.flames.size === FLAMES.length) return;
  for (const p of g.world.players.values()) {
    const b = p.body.translation();
    const r = p.seat ? REACH + 0.9 : REACH;
    for (let i = 0; i < FLAMES.length; i++) {
      const f = FLAMES[i];
      if (Math.abs(f.x - b.x) > r || Math.abs(f.z - b.z) > r || Math.hypot(f.x - b.x, f.y - b.y, f.z - b.z) > r || g.flames.has(i)) continue;
      g.flames.add(i);
      g.xu += FLAME_XU;
      g.changed = true;
      g.world.emit({ t: 'flame', at: f, who: p.id });
      const n = g.flames.size;
      if (n === 1) g.note(0, 'found', 'Đốm lửa của Đèn Lớn', `Bão thổi ${FLAMES.length} đốm lửa đi khắp quần đảo. Gom đủ ${FLAME_STEP} đốm thì đèn lồng bay xa hơn.`);
      if (n % FLAME_STEP === 0) {
        g.world.lantern = n / FLAME_STEP;
        g.xu += STEP_XU;
        g.note(0, 'level', `Đèn lồng cấp ${n / FLAME_STEP}`, n === FLAMES.length ? `Đủ ${n} đốm lửa! Không ai bay xa hơn phố này. Thưởng ${STEP_XU} Xu.` : `${n}/${FLAMES.length} đốm lửa. Đèn lồng rơi chậm hơn, bay nhanh hơn. Thưởng ${STEP_XU} Xu.`);
      }
    }
  }
}
