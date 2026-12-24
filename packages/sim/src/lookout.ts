import { Builder, type PutOptions } from './builder';
import { gridCentre, regroup } from './construct';
import type { Game } from './game';
import { v3, type Vec } from './math';
import type { PartKind } from './parts';

/** Corner of the lookout in cells of the town grid: level with the yard, between the workbench and the canal. */
export const HOME = { x: -95, y: 5, z: 58 } as const;
/** Cells from the yard to the floor on top, and the last cell of that floor each way. */
const HIGH = 10;
const EAST = 3;
const SOUTH = 4;
/** Its frame: the legs, the posts of the roof, and the beams that join them on both sides, below the floor and below the roof. */
export const inFrame = (x: number, y: number, z: number): boolean =>
  (x === 0 || x === EAST) && y > 0 && y <= HIGH + 5 && (z === 0 || z === SOUTH || ((y === HIGH || y === HIGH + 5) && z > 0 && z < SOUTH));
/** Cells under the roof where a bell can hang, the best one first. */
export const HOOKS: readonly (readonly [number, number, number])[] = [1, 2].flatMap((x) => [2, 1, 3].map((z) => [x, HIGH + 4, z] as const));
/** Where the second crate of the first order waits: on top, by the side that looks at the ring. */
export const ON_TOP: Vec = v3(-46.85, 8.3, 30.25);
/** Where the storm threw the bell: into the grass at the foot, below the open side. */
export const FALLEN: Vec = v3(-48.1, 3.3, 30.25);

/**
 * Mộc's lookout, built of the same blocks as everything else, so it can be climbed, copied and taken apart.
 * Stairs lead up from the yard. The open side faces the ring of the first order, thirteen metres away and five down: as far as an open lantern carries a bean with a crate.
 */
export function drawLookout(): Builder {
  const b = new Builder();
  let todo: [PartKind, number, number, number, PutOptions][] = [];
  const add = (kind: PartKind, x: number, y: number, z: number, o: PutOptions = {}): void => {
    if (!todo.some(([, i, j, k]) => i === x && j === y && k === z)) todo.push([kind, x, y, z, o]);
  };
  const post = (x: number, z: number, top: number): void => {
    add('foundation', x, 0, z);
    for (let y = 1; y <= top; y++) add('wood', x, y, z);
  };
  for (const x of [0, EAST]) for (const z of [0, SOUTH]) {
    post(x, z, HIGH - 1);
    for (let y = 1; y <= 4; y++) add('bamboo', x, HIGH + y, z);
  }
  // Rails tie the legs together halfway up, and keep beans on the floor except where they are meant to jump.
  for (const z of [0, SOUTH]) for (const x of [1, 2]) add('bamboo', x, 6, z);
  // None on the open side: that is where goods come up on a rope.
  for (const z of [1, 2, 3]) add('bamboo', EAST, 6, z);
  for (let x = 0; x <= EAST; x++) for (let z = 0; z <= SOUTH; z++) add('wood', x, HIGH, z);
  add('battery', 2, HIGH + 1, 0);
  add('bamboo', 1, HIGH + 1, 0);
  for (const z of [1, 2, 3]) add('bamboo', EAST, HIGH + 1, z);
  // A wedge has its low side to the south as it comes.
  for (const x of [1, 2])
    for (let k = 0; k < HIGH; k++) {
      const z = SOUTH + HIGH - k;
      add('wedge', x, 1 + k, z);
      if (!k) add('foundation', x, 0, z);
      else if (k === 4 || k === 7) post(x, z, k);
      else add('wood', x, k, z);
    }
  // The roof: two rings of tiles, each a step further in, and a ridge.
  const roof = { paint: 1 };
  for (const out of [1, 0]) {
    const y = HIGH + 5 + (1 - out);
    const [x0, x1, z0, z1] = [-out, EAST + out, -out, SOUTH + out];
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const yaw = z === z1 ? 0 : z === z0 ? 2 : x === x1 ? 1 : x === x0 ? 3 : undefined;
      if (yaw === undefined) add('wood', x, y, z, roof);
      else add('wedge', x, y, z, { ...roof, yaw });
    }
  }
  for (const z of [1, 2, 3]) for (const x of [1, 2]) add('wedge', x, HIGH + 7, z, { ...roof, yaw: x === 1 ? 3 : 1 });
  add('lamp', 0, HIGH + 4, 2);
  add('lamp', EAST, HIGH + 4, 2);
  // Every block needs one to hold on to.
  while (todo.length) {
    const wait = todo.filter(([kind, x, y, z, o]) => {
      if (b.con.parts.length && ![[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].some(([i, j, k]) => b.at(x + i, y + j, z + k))) return true;
      b.put(kind, x, y, z, o);
      return false;
    });
    if (wait.length === todo.length) throw new Error('a part of the lookout touches nothing');
    todo = wait;
  }
  return b;
}

/** Puts the lookout into a new town. It belongs to everybody. */
export function raiseLookout(g: Game): void {
  const w = g.world;
  const { con } = drawLookout();
  con.id = w.id();
  con.pos = gridCentre(HOME.x, HOME.y, HOME.z);
  con.name = 'Chòi gác';
  con.live = true;
  for (const p of con.parts) p.id = w.id();
  regroup(con.parts);
  w.rebuild(con);
}
