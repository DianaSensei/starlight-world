import RAPIER from '@dimforge/rapier3d-compat';
import { isCritter, type Cargo } from './cargo';
import { gridCentre, type Construct, type Part } from './construct';
import type { Controls } from './machine';
import { v3 } from './math';
import type { PartKind } from './parts';
import type { Player } from './players';
import { World } from './world';

let ready: Promise<void> | undefined;
/** Test helper: a fresh world with physics loaded. */
export async function makeWorld(): Promise<World> {
  await (ready ??= RAPIER.init());
  return new World(RAPIER);
}
/** Puts a drawing into the world with its origin cell at a world grid cell. */
export function drop(w: World, con: Construct, x: number, y: number, z: number, live = true): Construct {
  con.id = w.id();
  con.pos = gridCentre(x, y, z);
  w.rebuild(con);
  if (live) w.setLive(con, true);
  return con;
}
export const run = (w: World, seconds: number, each?: (t: number) => void): void => {
  const n = Math.round(seconds * 60);
  for (let i = 0; i < n; i++) {
    each?.(i / 60);
    w.step();
  }
};
export const find = (c: Construct, k: PartKind, i = 0): Part => c.parts.filter((p) => p.kind === k)[i];
export function pilot(w: World, c: Construct, id = 900): Player {
  const p = w.addPlayer(id, 'Thử', 1);
  w.sit(p, c.id, find(c, 'seat').id);
  return p;
}
export const drive = (p: Player, d: Partial<Controls>): void => {
  p.input.drive = { fwd: 0, turn: 0, act: 0, down: 0, ...d };
};
export { v3 };

/** Goods in the world, without the animals that live there. */
export const goodsIn = (w: World): Cargo[] => [...w.items.values()].filter((i) => !isCritter(i.kind) && i.kind !== 'chest');
