import { HARBOURS, isletById, QUAY_H, rawHeight, roadX, SKY } from './terrain';

export type BuildingKind = 'house' | 'stall' | 'board' | 'gate' | 'shrine' | 'hut' | 'igloo' | 'smithy' | 'greatlamp' | 'dock' | 'post' | 'crates' | 'bench' | 'portal' | 'banyan' | 'trunk' | 'blossom' | 'fence' | 'planter' | 'barrel' | 'banner' | 'table' | 'cart' | 'toro' | 'dango' | 'workbench' | 'zoetrope' | 'drum' | 'kumquat' | 'sacks'
  | 'lighthouse' | 'lamphouse' | 'tread' | 'gallery' | 'rail' | 'nest' | 'stakes'
  | 'brazier' | 'obsidian' | 'anvil' | 'minecart' | 'icecrystal' | 'snowbean' | 'campfire' | 'sledge' | 'rack' | 'parasol' | 'net' | 'shells' | 'pool' | 'rill' | 'crane' | 'pagoda' | 'photowall' | 'step' | 'scale';
export interface Building {
  kind: BuildingKind;
  pad: string;
  x: number;
  z: number;
  /** Ground height under it. */
  y: number;
  yaw: number;
  paint: number;
  /** Collision half size. */
  half?: readonly [number, number, number];
  round?: boolean;
}

const HALF: Partial<Record<BuildingKind, readonly [number, number, number]>> = {
  lighthouse: [1.36, 3.75, 1.36], lamphouse: [0.92, 1.3, 0.92], tread: [0.66, 0.15, 0.36], gallery: [0.88, 0.12, 0.74], rail: [0.05, 0.36, 0.74], stakes: [0.94, 0.4, 0.09],
  house: [2.4, 2, 2], stall: [1.5, 0.55, 0.8], board: [1, 1.1, 0.15], photowall: [3.6, 1.5, 0.16], shrine: [2, 0.25, 2], hut: [1.9, 1.6, 1.7], igloo: [1.8, 1.2, 1.8], smithy: [2.2, 1.8, 1.8], greatlamp: [1.6, 0.6, 1.6], post: [0.14, 1.8, 0.14], crates: [0.8, 0.5, 0.6], portal: [0.3, 1.6, 0.3], bench: [0.9, 0.25, 0.3],
  banyan: [2.5, 0.25, 2.5], trunk: [0.7, 2, 0.7], blossom: [0.22, 1.1, 0.22], fence: [1.02, 0.46, 0.07], planter: [0.78, 0.26, 0.28], barrel: [0.3, 0.36, 0.3], banner: [0.12, 1.8, 0.12], table: [0.6, 0.42, 0.6], cart: [1, 0.6, 0.6], toro: [0.22, 0.7, 0.22], dango: [0.45, 1.2, 0.1], workbench: [1.05, 0.43, 0.4], zoetrope: [0.9, 1.5, 0.9], drum: [0.5, 0.85, 0.45], step: [0.36, 0.17, 0.25], kumquat: [0.3, 0.7, 0.3], sacks: [0.55, 0.36, 0.45],
  brazier: [0.42, 0.52, 0.42], obsidian: [0.42, 0.7, 0.42], anvil: [0.36, 0.42, 0.3], minecart: [0.62, 0.45, 0.5], icecrystal: [0.45, 0.9, 0.45], snowbean: [0.5, 0.85, 0.5], campfire: [0.6, 0.12, 0.6], sledge: [0.95, 0.45, 0.45], rack: [1.2, 0.8, 0.3], parasol: [0.08, 1.15, 0.08], net: [1.35, 0.8, 0.08], crane: [0.16, 0.7, 0.16], pagoda: [0.95, 1.5, 0.95], scale: [0.15, 1.5, 0.15],
};
const ROUND = new Set<BuildingKind>(['lighthouse', 'lamphouse', 'igloo', 'greatlamp', 'post', 'banyan', 'trunk', 'blossom', 'barrel', 'banner', 'table', 'toro', 'zoetrope', 'kumquat', 'brazier', 'obsidian', 'icecrystal', 'snowbean', 'campfire', 'parasol', 'crane', 'pagoda', 'scale']);
const list: Building[] = [];
export const building = (kind: BuildingKind, pad: string, y: number, x: number, z: number, yaw = 0, paint = 0): Building => ({ kind, pad, x, z, y, yaw, paint, half: HALF[kind], round: ROUND.has(kind) });
const put = (kind: BuildingKind, pad: string, y: number, x: number, z: number, yaw = 0, paint = 0): void => {
  list.push(building(kind, pad, y, x, z, yaw, paint));
};

// Workshop island.
put('house', 'home', 3, -84, 23, 0.5, 6);
put('house', 'home', 3, -90, 35, 1.2, 2);
put('board', 'home', 3, -72, 22.5, 0, 0);
put('crates', 'home', 3, -80, 27.5, 0.4, 0);
put('bench', 'home', 3, -66, 23, 0, 0);
put('gate', 'home', 3, -41, 40, Math.PI / 2, 1);
for (const [x, z] of [[-55, 24], [-55, 56], [-89, 48], [-75, 61]]) put('post', 'home', 3, x, z, 0, 3);

// Night market: a ring of stalls round the square, open to the canal (west) and to the hill road (north).
const ring = [30, 62, 118, 150, 208, 236, 300, 332];
ring.forEach((deg, i) => {
  const a = (deg * Math.PI) / 180;
  const x = 14 + Math.sin(a) * 22;
  const z = 38 + Math.cos(a) * 22;
  put('stall', 'market', 3, x, z, a + Math.PI, 1 + (i % 8));
});
put('gate', 'market', 3, -20, 40, Math.PI / 2, 2);
put('gate', 'market', 3, 22, 13, 0, 5);
put('board', 'market', 3, 8, 24, 0.2, 0);
put('portal', 'market', 3, 34, 38, -Math.PI / 2, 5);
// The wall of pictures closes the square towards the sea.
put('photowall', 'market', 3, 14, 64.7, Math.PI, 0);
for (const [x, z] of [[2, 28], [2, 48], [26, 28], [26, 48], [-12, 34], [-12, 46]]) put('post', 'market', 3, x, z, 0, (x + z) & 7);

put('shrine', 'hill', 24, 24, -69, 0, 3);
put('board', 'hill', 24, 32, -63, -1.2, 0);
for (const [x, z] of [[17, -54], [31, -54]]) put('post', 'hill', 24, x, z, 0, 3);

put('hut', 'village', 2, 134, 64, -0.7, 7);
put('hut', 'village', 2, 137, 74, -1.4, 2);
put('hut', 'village', 2, 131, 83, -2.4, 5);
put('board', 'village', 2, 124, 62, 0, 0);

put('igloo', 'frost', 4, -100, -91, 0.6, 9);
put('igloo', 'frost', 4, -88, -94, -0.2, 9);
put('board', 'frost', 4, -104, -80, 1.2, 0);
for (const [x, z] of [[-83, -76], [-84, -90]]) put('post', 'frost', 4, x, z, 0, 2);

put('smithy', 'forge', 5, 116, -62, -0.8, 1);
put('board', 'forge', 5, 108, -67, 0, 0);
for (const [x, z] of [[110.5, -47], [101, -64]]) put('post', 'forge', 5, x, z, 0, 6);

put('greatlamp', 'sky', SKY.h, SKY.x, SKY.z - 6, 0, 3);
for (let i = 0; i < 6; i++) {
  const a = (i / 6) * Math.PI * 2 + 0.5;
  put('post', 'sky', SKY.h, SKY.x + Math.cos(a) * 15.5, SKY.z + Math.sin(a) * 15.5, 0, 3);
}
// Lamps that mark the quays.
for (const [pad, x, z] of [['market', 45, 43.4], ['market', 45, 56.6], ['village', 111, 64.4], ['village', 111, 77.6], ['forge', 99, -59.6], ['forge', 99, -46.4]] as const) put('post', pad, rawHeight(x, z) - 0.05, x, z, 0, 3);
for (const [i, h] of HARBOURS.entries()) put('dock', h.id, QUAY_H, h.x, h.z, h.dir > 0 ? 0 : Math.PI, [2, 7, 6][i]);
// Lantern posts along the hill road.
for (const z of [6, -6, -18, -30, -42]) {
  const x = roadX(z) + 3.3;
  put('post', 'road', rawHeight(x, z) - 0.05, x, z, Math.PI, 3);
}

// Dressing: things that make the town look lived in. Kept clear of roads, quays, depots, delivery places
// and of the open floor east of the banyan, where vans for the hill are built.
const around = (pad: string, y: number, cx: number, cz: number, r: number, deg: number, kind: BuildingKind, paint = 0, turn = 0): void => {
  const a = (deg * Math.PI) / 180;
  put(kind, pad, y, cx + Math.sin(a) * r, cz + Math.cos(a) * r, a + turn, paint);
};
put('banyan', 'market', 3, 14, 38, 0, 0);
put('trunk', 'market', 3, 14.1, 38, 0, 0);
[[30, 9.4, 2], [166, 8.8, 8], [200, 8.8, 3], [236, 9.4, 7]].forEach(([d, r, c]) => around('market', 3, 14, 38, r, d, 'table', c));
[[46, 1], [134, 6], [254, 7], [316, 8]].forEach(([d, c]) => around('market', 3, 14, 38, 22.6, d, 'cart', c, Math.PI));
[14, 46, 134, 178, 194, 252, 288, 316, 346].forEach((d, i) => around('market', 3, 14, 38, 26.6, d, 'blossom', [8, 9, 8, 6, 8, 8, 8, 6, 8][i], i));
// One more where the way to the festival ground leaves the ring.
around('market', 3, 14, 38, 24.8, 232, 'blossom', 9, 5);
[21, 71, 109, 141, 202, 245, 291, 341].forEach((d) => around('market', 3, 14, 38, 23.4, d, 'planter', 0, Math.PI));
for (const [x, z, c] of [[-17.5, 36.2, 1], [-17.5, 43.8, 3], [18.2, 15.4, 2], [26.6, 15.6, 8]] as const) put('banner', 'market', 3, x, z, 0.3, c);
// Beside the stalls, on the side where nothing else stands.
for (const [d, r] of [[326.3, 22.5], [324.7, 22.1], [35.9, 22.9], [56.2, 22.4]]) around('market', 3, 14, 38, r, d, 'barrel');
put('dango', 'market', 3, -5.4, 48.6, 2.2, 0);
around('market', 3, 14, 38, 10.6, 318, 'zoetrope');
around('market', 3, 14, 38, 18.4, 8, 'drum', 0, Math.PI);
// Somebody small beats that drum.
around('market', 3, 14, 38, 17.35, 8, 'step', 0, Math.PI);
[23, 69, 111, 201, 243, 293, 339].forEach((d) => around('market', 3, 14, 38, 20.9, d, 'kumquat'));
[38, 126, 229.5, 309].forEach((d) => around('market', 3, 14, 38, 21.2, d, 'sacks', 0, Math.PI));
for (const [x, z] of [[-22.6, 36.6], [-22.6, 43.4], [18.1, 11.6], [25.9, 11.6]]) put('kumquat', 'market', 3, x, z, x, 0);
put('zoetrope', 'home', 3, -60.4, 47, 0.3, 0);
put('sacks', 'home', 3, -81.2, 21.4, 0.9, 0);
for (const [x, z] of [[-81.6, 26.4], [-86.6, 32.2]]) put('kumquat', 'home', 3, x, z, x, 0);
for (let d = 118; d <= 232; d += 5.2) if (Math.abs(d - 180) > 7) around('home', 3, -72, 40, 22.4, d, 'fence');
[126, 148, 205, 226].forEach((d, i) => around('home', 3, -72, 40, 20.9, d, 'blossom', [6, 8, 8, 6][i], i));
for (const [x, z] of [[-87.4, 20.3], [-88, 21], [-92.2, 30.4]]) put('barrel', 'home', 3, x, z, z, 0);
for (const [x, z, y] of [[-63.4, 20.6, -0.4], [-68.6, 19.6, -0.1]]) put('planter', 'home', 3, x, z, y, 0);
put('workbench', 'home', 3, -56.9, 34.1, -2.18, 0);
put('barrel', 'home', 3, -57.6, 35.9, 0.6, 0);
for (const [z, c] of [[36.6, 6], [43.4, 3]] as const) put('banner', 'home', 3, -43.4, z, 0.3, c);
// So far apart that a cart gets between them, also onto a bridge that somebody has widened to one side only.
for (const x of [-37, -31, -26]) for (const z of [36.4, 43.6]) put('toro', 'road', rawHeight(x, z) - 0.05, x, z, 0, 0);
for (const [x, z, c] of [[14.5, -68, 8], [33, -69.6, 9], [35.5, -59, 8]] as const) put('blossom', 'hill', 24, x, z, x, c);
for (const [x, z] of [[21, -65.2], [27, -65.2]]) put('toro', 'hill', 24, x, z, 0, 0);
for (const [x, z] of [[129.4, 61.6], [130.1, 61.2], [138.6, 79]]) put('barrel', 'village', 2, x, z, x, 0);
for (const [x, z, c] of [[118.5, 66, 2], [119, 78.4, 7]] as const) put('banner', 'village', 2, x, z, 0.3, c);
put('table', 'village', 2, 127.6, 78.6, 0, 2);
/** Where the market folk live: south of the ring, doors towards it. */
export const HOMES = [
  { x: 10.6, z: 71.4, yaw: Math.PI - 0.12, paint: 8 },
  { x: 18.6, z: 72.2, yaw: Math.PI + 0.1, paint: 3 },
  { x: 37.4, z: 63.2, yaw: -2.45, paint: 1 },
  { x: -12.6, z: 60.8, yaw: 2.5, paint: 7 },
] as const;
/** Outside the levelled yards things stand on whatever ground is there. */
const lay = (kind: BuildingKind, pad: string, spots: readonly (readonly [x: number, z: number, yaw?: number, paint?: number])[]): void => {
  for (const [x, z, yaw = x, paint = 0] of spots) put(kind, pad, rawHeight(x, z) - 0.04, x, z, yaw, paint);
};
for (const h of HOMES) {
  const at = (x: number, z: number): [number, number] => [h.x + Math.cos(h.yaw) * x + Math.sin(h.yaw) * z, h.z - Math.sin(h.yaw) * x + Math.cos(h.yaw) * z];
  lay('house', 'market', [[h.x, h.z, h.yaw, h.paint]]);
  lay('kumquat', 'market', [[...at(1.5, 2.7), h.x]]);
  lay('barrel', 'market', [[...at(-2.7, 1.1), h.z]]);
  lay('planter', 'market', [[...at(-1.7, 2.75), h.yaw]]);
}
lay('rack', 'village', [[121.5, 82.4, 0.4], [139.6, 68.8, 1.9]]);
lay('net', 'village', [[126.6, 86.6, 0.15]]);
lay('parasol', 'village', [[113.4, 65.6, 0.5, 1], [112.6, 77.4, 2.4, 7], [116.2, 83.4, 1.2, 3], [119.6, 57.4, 3.6, 8]]);
lay('shells', 'village', [[110.4, 62.6], [110.8, 80.6], [115.2, 86.8], [123.4, 55.6], [135.6, 88.6]]);
// Fire bowls light the way round the forge, black glass grows out of the rock behind them.
lay('brazier', 'forge', [[103.5, -45], [112, -44.8], [120.2, -53], [104.6, -69.2], [98.6, -57.4]]);
lay('obsidian', 'forge', [[105.8, -40.6], [118.4, -42.4], [124.2, -47.6], [123.6, -61.5], [113.6, -73], [100.6, -73.4], [97.4, -41.2]]);
lay('anvil', 'forge', [[112.6, -64.6, 0.7]]);
lay('minecart', 'forge', [[121.4, -57.6, 1.35]]);
lay('campfire', 'frost', [[-94.2, -90.6, 0.4, 1]]);
lay('snowbean', 'frost', [[-92.6, -74.6, 0.2, 1], [-105.4, -86.4, 1.3, 7], [-81.4, -84.2, -1.2, 6]]);
lay('sledge', 'frost', [[-98.2, -73, 0.7]]);
lay('icecrystal', 'frost', [[-102.4, -96.2], [-93.4, -96.6], [-109.2, -90.6], [-109.4, -76.4], [-100.4, -68.6], [-84.6, -72.2], [-77.4, -78.6], [-82.6, -93.4]]);
// The garden in the clouds: two springs whose water runs over the edge, cranes beside them.
const cloud = (kind: BuildingKind, dx: number, dz: number, yaw: number, paint = 0): void => put(kind, 'sky', SKY.h, SKY.x + dx, SKY.z + dz, yaw, paint);
for (const [x, turn] of [[-1, Math.PI], [1, 0]] as const) {
  cloud('pool', x * 9.7, 0, turn);
  cloud('rill', x * 12.2, 0, turn);
  cloud('pagoda', x * 6.6, -10.4, x, 0);
  for (const z of [1.7, -1.9]) cloud('toro', x * 2.5, z, 0);
}
for (const [x, z, yaw] of [[-7.7, 3.2, 1.9], [-12.1, -3.1, 0.6], [-6.9, -3, 2.6], [7.6, 3.1, -2.1], [12.3, 3, -0.8], [11.4, -3.3, 0.3]] as const) cloud('crane', x, z, yaw);
for (const [x, z, paint] of [[7.4, 12, 8], [-6.8, 12.4, 9], [14, 4.8, 6], [-14.2, 5.4, 8], [14.4, -4.6, 9], [-14.2, -4.8, 6]] as const) cloud('blossom', x, z, x, paint);
/** Where the water of the island in the clouds falls into the sea, and which way it leaves the edge. */
export const FALLS = [-1, 1].map((side) => ({ x: SKY.x + side * (SKY.r + 0.15), y: SKY.h + 0.05, z: SKY.z, side }));
/** What the rocks were laid out around. Whatever is put up later keeps clear of them instead: if they made room, all of them would move, in towns that are long built. */
export const SETTLED: readonly Building[] = [...list];
// Round the frozen pond: lamps on the bank, a fire to thaw at, and two snow beans that watch who falls.
lay('post', 'frost', [[-83.4, -106.6, 0, 6], [-101.6, -109.6, 0, 1], [-98.6, -123.6, 0, 3], [-82, -118.8, 0, 5]]);
lay('campfire', 'frost', [[-80.2, -117.4, 1.2, 1]]);
lay('snowbean', 'frost', [[-95.2, -125, 0.4, 4], [-80.6, -113.2, -1.7, 2]]);
lay('icecrystal', 'frost', [[-103.6, -114.6], [-101.4, -119.8], [-102.8, -106.4]]);
// Dial scales for fish: on both busy quays, and above the cove of the home island. Dials look at the land and at the sea.
put('scale', 'market', QUAY_H, 48.2, 55, Math.PI / 2, 2);
put('scale', 'village', QUAY_H, 108.3, 67.6, -Math.PI / 2, 7);
lay('scale', 'home', [[-80, 77.5, 5.11, 6]]);
/**
 * The lighthouse on its islet. Treads of stone wind once round the tower, from the side of the sand up to a gallery under the lamp.
 * The gallery stays open over the last of them, or whoever climbs would knock their head.
 */
const ISLET = isletById('light');
export const LIGHTHOUSE = { x: ISLET.x, y: ISLET.h, z: ISLET.z - 0.6, floor: 7.5, lamp: 8.75 } as const;
const TREADS = 25;
const TURN = 0.25;
const GALLERY = 12;
/** How far from the middle of the tower a tread and a piece of the gallery have their own middle, m. */
const [ON_STAIR, ON_FLOOR, ON_EDGE] = [2.02, 1.92, 2.72];
function raiseLighthouse(): void {
  const { x, y, z, floor } = LIGHTHOUSE;
  /** Round the tower: 0 is the side of the sand. Things look outwards along their own x. */
  const round = (kind: BuildingKind, a: number, r: number, high: number): void => put(kind, 'light', y + high, x + Math.sin(a) * r, z + Math.cos(a) * r, a - Math.PI / 2);
  // Its paint is what the lime takes on: white.
  put('lighthouse', 'light', y, x, z, 0, 9);
  put('lamphouse', 'light', y + floor, x, z);
  for (let i = 0; i < TREADS; i++) round('tread', i * TURN, ON_STAIR, (i + 1) * (floor / TREADS) - 0.3);
  const last = (TREADS - 1) * TURN;
  for (let i = 0; i < GALLERY; i++) {
    const a = last + (i + 0.85) * ((Math.PI * 2) / GALLERY);
    if (i > GALLERY - 4) continue;
    round('gallery', a, ON_FLOOR, floor - 0.24);
    round('rail', a, ON_EDGE, floor);
  }
}
raiseLighthouse();
const DUNE = isletById('dune');
export const NEST = { x: DUNE.x, y: DUNE.h, z: DUNE.z } as const;
/** Old stakes against the surf stand between the nest and the lights of the market. */
const TO_TOWN = Math.atan2(15 - NEST.x, 45 - NEST.z);
put('nest', 'dune', NEST.y, NEST.x, NEST.z, TO_TOWN);
for (let i = 0; i < 8; i++) {
  const a = TO_TOWN + (i - 3.5) * 0.272;
  const [x, z] = [NEST.x + Math.sin(a) * 6.6, NEST.z + Math.cos(a) * 6.6];
  put('stakes', 'dune', rawHeight(x, z, true) - 0.05, x, z, a, i);
}
export const BUILDINGS: readonly Building[] = list;
/** Where the hooks of the scales hang: so far out from their post, so high above its foot. */
const ARM = 0.8;
export const HOOK_H = 1.9;
export const SCALES: readonly { x: number; y: number; z: number; yaw: number }[] = list.filter((b) => b.kind === 'scale').map((b) => ({ x: b.x + Math.cos(b.yaw) * ARM, y: b.y, z: b.z - Math.sin(b.yaw) * ARM, yaw: b.yaw }));
/** Boats that lie at their moorings. They are only looked at: whoever wants to sail builds a boat. */
export interface Moored {
  kind: 'boat' | 'sampan' | 'thung';
  x: number;
  z: number;
  yaw: number;
  paint: number;
}
/** Half as wide and half as long as each of them is. */
export const HULLS: Record<Moored['kind'], readonly [number, number]> = { boat: [0.65, 2.2], sampan: [0.76, 3], thung: [0.95, 0.95] };
const moor = (kind: Moored['kind'], x: number, z: number, yaw: number, paint: number): Moored => ({ kind, x, z, yaw, paint });
export const MOORED: readonly Moored[] = [
  moor('sampan', 52.6, 62.2, -0.7, 1), moor('thung', 53.4, 57.9, 0.6, 0), moor('boat', 47.6, 67, 2.2, 2), moor('thung', 51.2, 68, 2.1, 0),
  moor('boat', 97.6, 60.4, -0.5, 7), moor('thung', 100, 56.4, 1.2, 0), moor('thung', 95.8, 65, 2.9, 0), moor('sampan', 96.2, 80.6, 0.3, 3),
  moor('boat', 85.4, -62.2, 0.25, 6), moor('thung', 87, -57.8, 0.4, 0),
];

/** Townsfolk who hand out the story orders. */
export interface Person {
  /** Place in the list of everybody. */
  no?: number;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  color: number;
  hat: string;
  /** Said when there is nothing new. */
  idle: string;
}
export const PEOPLE: readonly Person[] = [
  { name: 'Bác Mộc', x: -69.6, y: 3, z: 24.4, yaw: 0.1, color: 6, hat: 'h_cap', idle: 'Cứ xây thử đi. Gãy thì mình lại xây.' },
  { name: 'Cô Sen', x: 5, y: 3, z: 26, yaw: 0.2, color: 8, hat: 'h_chef', idle: 'Khách đông thì bếp phải nóng, cháu nhỉ.' },
  { name: 'Chú Tám', x: 11, y: 3, z: 25.4, yaw: -0.1, color: 3, hat: 'h_cone', idle: 'Chú chờ trời tối để coi đèn sáng.' },
  { name: 'Ông Năm', x: 121.6, y: 2, z: 63.4, yaw: 0.4, color: 2, hat: 'h_cone', idle: 'Biển êm là đi được thôi.' },
  { name: 'Chị Than', x: 105.4, y: 5, z: -65.4, yaw: 0.2, color: 1, hat: 'h_band', idle: 'Nóng quá, nóng quá!' },
  { name: 'Sư thầy Mây', x: 29.6, y: 24, z: -64, yaw: -0.9, color: 9, hat: 'h_cone', idle: 'Gió chưa bao giờ ngừng ở đây.' },
  { name: 'Bà Tuyết', x: -101.4, y: 4, z: -80.4, yaw: 1.1, color: 7, hat: 'h_wool', idle: 'Mặc ấm vào nhé.' },
];

/** Where goods appear and where they must arrive. */
export interface Spot {
  x: number;
  y: number;
  z: number;
  r: number;
}
export const DEPOTS: Record<string, Spot> = {
  home: { x: -77, y: 3, z: 30, r: 2.5 },
  market: { x: 24, y: 3, z: 44, r: 2.5 },
  hill: { x: 30, y: 24, z: -58, r: 2 },
  village: { x: 128, y: 2, z: 68, r: 2 },
  frost: { x: -98, y: 4, z: -84, r: 2 },
  forge: { x: 111, y: 5, z: -57, r: 2 },
};
export const ZONES: Record<string, Spot> = {
  bench: { x: -60, y: 3, z: 32, r: 2.5 },
  market: { x: -2, y: 3, z: 40, r: 4 },
  hill: { x: 20, y: 24, z: -57, r: 4 },
  village: { x: 104, y: 1, z: 71, r: 5 },
  frost: { x: -89, y: 4, z: -82, r: 3.5 },
  forge: { x: 92, y: 1, z: -53, r: 5 },
  sky: { x: SKY.x, y: SKY.h, z: SKY.z + 7, r: 4 },
  home: { x: -66, y: 3, z: 52, r: 3 },
  /** On top of Mộc's lookout. */
  lookout: { x: -46.5, y: 8, z: 30.25, r: 0.85 },
};
/** Orders without goods: whatever stands so far around there counts, m, from that height on. */
export const FIELDS: Record<'lamps' | 'wind', { x: number; z: number; r: number; low: number }> = {
  lamps: { x: ZONES.market.x + 14, z: ZONES.market.z, r: 34, low: -99 },
  wind: { x: ZONES.hill.x, z: ZONES.hill.z, r: 22, low: 15 },
};
export const inField = (id: keyof typeof FIELDS, p: { x: number; y: number; z: number }): boolean => Math.hypot(p.x - FIELDS[id].x, p.z - FIELDS[id].z) <= FIELDS[id].r && p.y >= FIELDS[id].low;
export const PLACE_NAMES: Record<string, string> = {
  bench: 'bàn của bác Mộc', market: 'Chợ Đêm', hill: 'Đồi Gió', village: 'Làng Chài', frost: 'Đảo Băng', forge: 'Đảo Lửa', sky: 'Đảo Mây', home: 'Bến Xưởng', lookout: 'chòi gác',
};
