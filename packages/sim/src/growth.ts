import type { Game } from './game';
import { v3 } from './math';
import type { Regulars } from './regulars';
import { rawHeight, SKY } from './terrain';
import { building, type Building, type BuildingKind } from './town';

/** Something that is put up on an island once a customer there has become a regular, and the step it comes with, 1..3. */
export interface Growing extends Building {
  step: number;
}
const list: Growing[] = [];
const add = (pad: string, step: number, things: readonly (readonly [kind: BuildingKind, x: number, z: number, yaw: number, paint?: number])[]): void => {
  for (const [kind, x, z, yaw, paint = 0] of things) list.push({ ...building(kind, pad, pad === 'sky' ? SKY.h : rawHeight(x, z) - 0.04, x, z, yaw, paint), step });
};
/** A quarter turn: things look along +z, `W` makes them look west and `E` east. */
const [W, E, N] = [-Math.PI / 2, Math.PI / 2, Math.PI];

// The way from the quay to the store stays free everywhere, and so do the rings: carts turn there.
add('village', 1, [['stall', 117, 62.4, 0, 2], ['cart', 115.4, 79.8, N, 1], ['barrel', 119.3, 62, 0.4], ['kumquat', 113.6, 80.2, 1]]);
add('village', 2, [['stall', 122.6, 79.2, N, 7], ['cart', 133, 70.4, W, 3], ['post', 115.2, 65.2, 0, 2], ['post', 115.2, 76.8, 0, 2], ['sacks', 125.7, 80.3, 0.5]]);
add('village', 3, [['stall', 126.8, 60.8, 0, 3], ['hut', 120.4, 89.6, N, 3], ['post', 123.4, 65.4, 0, 1], ['post', 123.4, 76.4, 0, 1], ['banner', 109.6, 66.4, 0.3, 1], ['banner', 109.6, 75.8, 0.3, 3], ['table', 117.4, 76.8, 0, 7]]);

add('hill', 1, [['stall', 29.4, -51, -2.47, 1], ['cart', 13.4, -63, E, 3], ['kumquat', 13.2, -60.9, 0]]);
add('hill', 2, [['stall', 30, -72.4, -0.61, 8], ['cart', 18.6, -71, 0.5, 6], ['post', 19.4, -50.4, 0, 3], ['post', 26, -50.4, 0, 3], ['toro', 18.4, -64.6, 0]]);
add('hill', 3, [['stall', 35.4, -65.6, W, 3], ['table', 25.9, -62.4, 0, 8], ['table', 33.6, -56, 0, 1], ['banner', 17.6, -51.6, 0.3, 1], ['banner', 28, -48.6, 0.3, 3], ['post', 15, -66.4, 0, 1], ['post', 31, -66.2, 0, 1]]);

add('frost', 1, [['stall', -88.6, -74, N, 1], ['cart', -82.4, -86.8, W, 3], ['barrel', -86.2, -73.6, 0.7]]);
add('frost', 2, [['stall', -96.4, -78, 2.41, 7], ['campfire', -91.4, -88.6, 0.4, 1], ['post', -94, -87.4, 0, 1], ['post', -84.2, -77.8, 0, 1], ['sacks', -98.6, -76.4, 0.2]]);
add('frost', 3, [['igloo', -77.6, -89.6, -1, 9], ['stall', -79.4, -80.8, W, 8], ['snowbean', -87, -70.8, 0.2, 3], ['post', -94.4, -76, 0, 3], ['post', -84, -87.6, 0, 3], ['banner', -103, -83.4, 1.2, 1]]);

add('forge', 1, [['stall', 110.8, -50, N, 6], ['cart', 117, -54.6, W, 3], ['barrel', 113, -49.4, 0.6]]);
add('forge', 2, [['stall', 117.2, -49.6, N, 1], ['cart', 103.2, -66.6, 0.64, 8], ['post', 107.6, -49, 0, 6], ['post', 107.6, -60, 0, 6], ['brazier', 114.2, -47, 0]]);
add('forge', 3, [['stall', 112.8, -69.2, 0, 3], ['hut', 97.2, -67.2, 0.9, 6], ['post', 115, -51.4, 0, 1], ['post', 115, -59, 0, 1], ['banner', 105.8, -61.4, 0.3, 1], ['banner', 105.8, -48, 0.3, 3], ['minecart', 121, -55, 1.2]]);

add('sky', 1, [['cart', -27.6, -118.6, 1.88, 1], ['stall', -12.2, -119, -1.8, 3]]);
add('sky', 2, [['stall', -24.4, -114.4, 2.56, 8], ['cart', -15.2, -114.4, -2.52, 7], ['post', -25.6, -123, 0, 3], ['post', -14.4, -123, 0, 3]]);
add('sky', 3, [['table', -30.6, -121.8, 0, 3], ['table', -9.6, -122.4, 0, 8], ['banner', -29.4, -115.6, 0.3, 8], ['banner', -10.6, -115.6, 0.3, 1], ['post', -25.6, -117, 0, 8], ['post', -14.4, -117, 0, 8], ['kumquat', -20, -114.6, 0]]);

/** A town remembers what has come up by its number here: more goes to the end, and nothing is taken out. */
export const GROWTH: readonly Growing[] = list;
/** Strings of lanterns between the posts that come together: numbers in `GROWTH`. Nothing hangs over the way before both of them stand. */
export const STRINGS: readonly { a: number; b: number }[] = [...new Set(list.map((g) => `${g.pad}${g.step}`))].flatMap((key) => {
  const posts = list.flatMap((g, i) => (g.kind === 'post' && `${g.pad}${g.step}` === key ? [i] : []));
  return posts.length === 2 ? [{ a: posts[0], b: posts[1] }] : [];
});

/** How near anything else may be, m: whoever stands there, or has built there, comes first. */
const CLEAR = 0.6;
const HIGH = 3;
function free(g: Game, b: Building): boolean {
  const w = g.world;
  const [hx, , hz] = b.half ?? [0.4, 0, 0.4];
  const inside = (p: { x: number; y: number; z: number }): boolean => {
    const [x, z] = [p.x - b.x, p.z - b.z];
    const [s, c] = [Math.sin(b.yaw), Math.cos(b.yaw)];
    return Math.abs(x * c - z * s) < hx + CLEAR && Math.abs(x * s + z * c) < hz + CLEAR && p.y > b.y - 1 && p.y < b.y + HIGH;
  };
  for (const p of w.players.values()) if (inside(p.body.translation())) return false;
  for (const id of w.items.keys()) if (inside(w.itemPos(id))) return false;
  for (const m of w.machines.values()) for (const p of m.con.parts) if (inside(m.posOf(p))) return false;
  return true;
}
const due = (all: Regulars, b: Growing): boolean => (all[b.pad]?.grade ?? 0) >= b.step;

/** Puts up whatever is due and has room; the rest waits until it has. */
export function grow(g: Game): void {
  GROWTH.forEach((b, i) => {
    if (g.grown.includes(i) || !due(g.regulars, b) || !free(g, b)) return;
    g.grown.push(i);
    g.changed = true;
    if (b.half) g.world.addStatic(v3(b.x, b.y + b.half[1], b.z), v3(b.half[0], b.half[1], b.half[2]), b.yaw, b.round);
  });
}
