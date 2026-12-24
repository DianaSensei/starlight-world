import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { Builder } from './builder';
import { CellMap, type Construct, type Part } from './construct';
import type { Command } from './command';
import { Game } from './game';
import type { Dir } from './grid';
import type { PartKind } from './parts';
import { buildPreset } from './presets';
import { drop, find, makeWorld } from './testkit';
import { hooked, keel, twin } from './workshop';

/** A bean next to a held floor of 5 × 3 blocks, long side along X. */
async function yard(): Promise<{ g: Game; c: Construct; send: (c: Command) => string[]; at: (x: number, y: number, z: number) => Part | undefined }> {
  await makeWorld();
  const g = new Game(RAPIER);
  g.sandbox = true;
  g.world.addPlayer(1, 'Đậu', 1).body.setTranslation({ x: -72, y: 4, z: 40 }, true);
  const b = new Builder();
  b.box('wood', 0, 0, 0, 4, 0, 2);
  const c = drop(g.world, b.con, -140, 7, 84, false);
  const send = (cmd: Command): string[] => {
    g.notes = [];
    g.command(1, cmd);
    return g.notes.filter((n) => n.kind === 'bad').map((n) => n.text);
  };
  return { g, c, send, at: (x, y, z) => c.parts.find((p) => p.x === x && p.y === y && p.z === z) };
}
const put = (c: Construct, kind: PartKind, x: number, y: number, z: number, on: Part, dir: Dir = 2, more: Partial<Extract<Command, { c: 'place' }>> = {}): Command => ({ c: 'place', kind, con: c.id, x, y, z, dir, yaw: 0, paint: 0, on: on.id, ...more });

test('one click puts wheels on both ends of the axle, and one undo takes them back', async () => {
  const { c, send, at } = await yard();
  expect(send(put(c, 'motor', 0, 0, 3, at(0, 0, 2)!, 4, { both: true }))).toEqual([]);
  expect(at(0, 0, 3)).toMatchObject({ kind: 'motor', dir: 4 });
  expect(at(0, 0, -1)).toMatchObject({ kind: 'motor', dir: 5 });
  // A row of wheels gets its row on the other side.
  expect(send({ ...put(c, 'wheel', 4, 0, 3, at(4, 0, 2)!, 4, { both: true }), c: 'row', to: { x: 2, y: 0, z: 3 } } as Command)).toEqual([]);
  expect(c.parts.filter((p) => p.kind === 'wheel').map((p) => `${p.x},${p.z}`).sort()).toEqual(['2,-1', '2,3', '3,-1', '3,3', '4,-1', '4,3']);
  expect(send({ c: 'undo' })).toEqual([]);
  expect(c.parts.filter((p) => p.kind === 'wheel')).toHaveLength(0);
  expect(send({ c: 'undo' })).toEqual([]);
  expect(c.parts.every((p) => p.kind === 'wood')).toBe(true);
});

test('without asking, only one side is built', async () => {
  const { c, send, at } = await yard();
  send(put(c, 'motor', 0, 0, 3, at(0, 0, 2)!, 4));
  expect(c.parts.filter((p) => p.kind === 'motor')).toHaveLength(1);
});

test('the driver is wired to what it drives, whichever comes first', async () => {
  const { c, send, at } = await yard();
  send(put(c, 'motor', 0, 0, 3, at(0, 0, 2)!, 4, { both: true }));
  expect(c.wires).toHaveLength(0);
  expect(hooked(c, 'seat')).toHaveLength(2);
  send(put(c, 'seat', 4, 1, 1, at(4, 0, 1)!));
  expect(c.wires).toHaveLength(2);
  expect(hooked(c, 'motor').map((p) => p.kind)).toEqual(['seat']);
  send(put(c, 'motor', 4, 0, 3, at(4, 0, 2)!, 4, { both: true }));
  const seat = find(c, 'seat');
  expect(c.wires.map((w) => w.b).sort()).toEqual(c.parts.filter((p) => p.kind === 'motor').map((p) => p.id).sort());
  expect(c.wires.every((w) => w.a === seat.id && w.s === 1)).toBe(true);
  // Lamps shine by themselves, sensors and gates are for the player to think about.
  for (const k of ['lamp', 'horn', 'and', 'battery', 'clamp'] as const) expect(hooked(c, k)).toEqual([]);
  // A wire taken away on purpose stays away.
  const m = find(c, 'motor');
  send({ c: 'wire', con: c.id, a: seat.id, b: m.id });
  send({ c: 'wire', con: c.id, a: seat.id, b: m.id });
  send(put(c, 'lamp', 0, 1, 1, at(0, 0, 1)!));
  expect(c.wires.some((w) => w.b === m.id)).toBe(false);
  // With a second driver on board nobody can guess who steers.
  send(put(c, 'autopilot', 2, 1, 1, at(2, 0, 1)!));
  expect(hooked(c, 'motor')).toEqual([]);
});

test('mirroring finds the wheels of every ready-made vehicle', () => {
  for (const id of ['cart', 'hawker', 'hillvan', 'tug', 'boat', 'coldboat'] as const) {
    const { parts } = buildPreset(id);
    for (const p of parts.filter((q) => q.kind === 'motor' || q.kind === 'prop' || q.kind === 'float')) {
      const rest = parts.filter((q) => q !== p && q.kind !== p.kind);
      const mount = rest.find((q) => q.g === (p.kind === 'motor' ? rest[0].g : p.g) && Math.abs(q.x - p.x) + Math.abs(q.y - p.y) + Math.abs(q.z - p.z) === 1);
      if (!mount) continue;
      const t = twin(rest, new CellMap(rest), { ...p, on: mount.id });
      expect(t && parts.some((q) => q.kind === p.kind && q.dir === t.dir && q.x === t.x && q.y === t.y && q.z === t.z), `${id} ${p.kind} ${p.x},${p.y},${p.z}`).toBe(true);
    }
  }
});

test('things turned to one side are turned to the other side by the mirror', () => {
  const b = new Builder();
  b.box('wood', 0, 0, 0, 4, 0, 2);
  b.put('seat', 4, 1, 1, { yaw: 1 });
  const { parts } = b.con;
  const cells = new CellMap(parts);
  const on = b.at(0, 0, 2)!.id;
  expect(twin(parts, cells, { kind: 'belt', x: 0, y: 1, z: 2, dir: 2, yaw: 0, on })).toMatchObject({ x: 0, y: 1, z: 0, yaw: 2 });
  expect(twin(parts, cells, { kind: 'belt', x: 0, y: 1, z: 2, dir: 2, yaw: 1, on })).toMatchObject({ yaw: 1 });
  expect(twin(parts, cells, { kind: 'fan', x: 0, y: 0, z: 3, dir: 4, yaw: 0, on })).toMatchObject({ z: -1, dir: 5 });
  // The middle has no other side.
  expect(twin(parts, cells, { kind: 'belt', x: 0, y: 1, z: 1, dir: 2, yaw: 0, on: b.at(0, 0, 1)!.id })).toBeNull();
});

test('a propeller put on a raft goes under the column pointed at', () => {
  const b = new Builder();
  b.box('float', 0, 0, 0, 2, 0, 4);
  b.box('wood', 0, 1, 0, 2, 1, 4);
  const { parts } = b.con;
  expect(keel(parts, parts[0].g, [{ x: 1, z: 2 }])).toMatchObject({ x: 1, y: -1, z: 2, on: b.at(1, 0, 2)!.id });
  // Beside the hull it hangs under the block next to that place.
  expect(keel(parts, parts[0].g, [{ x: 1, z: -1 }, { x: 1, z: 0 }])).toMatchObject({ x: 1, y: -1, z: 0 });
  b.put('prop', 1, -1, 2, { dir: 4, on: b.at(1, 0, 2) });
  expect(keel(b.con.parts, parts[0].g, [{ x: 1, z: 2 }])).toBeNull();
});

test('a parked machine is held still when somebody builds on it, a driven one is not', async () => {
  const { g, c, send, at } = await yard();
  send(put(c, 'seat', 0, 1, 1, at(0, 0, 1)!));
  send({ c: 'live', con: c.id, on: true });
  for (let i = 0; i < 90; i++) g.world.step();
  expect(c.live).toBe(true);
  expect(send(put(c, 'wood', 5, 0, 1, at(4, 0, 1)!))).toEqual([]);
  expect(c.live).toBe(false);
  expect(at(5, 0, 1)?.kind).toBe('wood');
  g.world.players.get(1)!.body.setTranslation(g.world.machines.get(c.id)!.posOf(at(0, 1, 1)!), true);
  send({ c: 'use', con: c.id, part: at(0, 1, 1)!.id });
  expect(c.live).toBe(true);
  expect(send(put(c, 'wood', 6, 0, 1, at(5, 0, 1)!))[0]).toMatch(/đang chạy/);
});
