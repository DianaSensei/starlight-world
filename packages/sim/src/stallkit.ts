import RAPIER from '@dimforge/rapier3d-compat';
import { Builder } from './builder';
import type { Construct, Part } from './construct';
import { Game } from './game';
import { v3 } from './math';
import type { MatId } from './materials';
import { drop, find, makeWorld } from './testkit';

/** For tests: a town with a stall in it, and what that takes. The tests that let it stand there for minutes are in files of their own, so that they run at the same time. */
export async function start(hour = 10): Promise<Game> {
  await makeWorld();
  const g = new Game(RAPIER);
  g.world.time = ((hour - 17.2 + 24) % 24) * 60;
  g.world.addPlayer(1, 'Đậu', 1);
  g.level = 6;
  return g;
}
/** A stall on a foundation, with the player next to it. */
export function stall(g: Game, x: number, z: number, cfg = 100, lamp = false): { con: Construct; part: Part; at: ReturnType<typeof v3> } {
  const b = new Builder();
  b.box('foundation', -1, 0, -1, 1, 0, 1);
  b.put('stall', 0, 1, 0, { cfg });
  if (lamp) {
    b.put('battery', 1, 1, 0);
    b.put('lamp', 1, 2, 0);
  }
  const y = Math.round(g.world.terrain.at(x, z) / 0.5) + 1;
  const con = drop(g.world, b.con, Math.round(x / 0.5), y, Math.round(z / 0.5), lamp);
  const part = find(con, 'stall');
  const at = g.world.machines.get(con.id)!.posOf(part);
  go(g, at);
  return { con, part, at };
}
export function go(g: Game, at: { x: number; y: number; z: number }): void {
  g.world.players.get(1)!.body.setTranslation(v3(at.x + 1, at.y + 0.8, at.z), true);
}
export const wait = (g: Game, secs: number): void => {
  for (let i = 0; i < secs * 60; i++) g.tick();
};
/** Takings and sales of a fresh stall holding `n` of one thing for a while. */
export async function takings(mat: MatId, x: number, z: number, o: { hour?: number; cfg?: number; secs?: number; lamp?: boolean } = {}): Promise<{ sold: number; xu: number }> {
  const g = await start(o.hour);
  const s = stall(g, x, z, o.cfg, o.lamp);
  s.part.stock = { [mat]: 50 };
  const xu = g.xu;
  wait(g, o.secs ?? 120);
  return { sold: 50 - (s.part.stock[mat] ?? 0), xu: g.xu - xu };
}
export const HOT = [112, -50] as const;
export const COLD = [-95, -76] as const;
