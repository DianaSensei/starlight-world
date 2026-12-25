import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { encodeBlueprint, decodeBlueprint, turnBlueprint } from './blueprint';
import { Bot } from './bots';
import { react } from './chem';
import type { WorldEvent } from './events';
import { FLAME_XU } from './flames';
import { Game } from './game';
import { v3, type Vec } from './math';
import { presetPlan, PRESETS, type PresetId } from './presets';
import type { PartKind } from './parts';
import { CELL } from './grid';
import { goodsIn, makeWorld } from './testkit';
import { ZONES } from './town';

const cell = (v: number): number => Math.floor(v / CELL + 1e-6);
async function game(): Promise<Game> {
  await makeWorld();
  const g = new Game(RAPIER);
  g.world.addPlayer(1, 'Đậu', 1);
  return g;
}
const ticks = (g: Game, s: number, each?: () => void): void => {
  for (let i = 0; i < s * 60; i++) {
    each?.();
    g.tick();
  }
};
const go = (g: Game, at: Vec): void => g.world.players.get(1)!.body.setTranslation(at, true);
const place = (g: Game, kind: PartKind, x: number, y: number, z: number, more: Partial<{ dir: 0 | 1 | 2 | 3 | 4 | 5; yaw: number }> = {}): string[] => {
  g.notes = [];
  g.command(1, { c: 'place', kind, con: 0, x, y, z, dir: 2, yaw: 0, paint: 0, ...more });
  return g.notes.map((n) => n.text);
};

test('a bean walks, runs, jumps and stays on the ground', async () => {
  const g = await game();
  const p = g.world.players.get(1)!;
  ticks(g, 1);
  const a = p.body.translation();
  p.input.mx = 1;
  ticks(g, 1);
  const b = p.body.translation();
  p.input = { ...p.input, mx: 0, jump: true };
  let top = 0;
  ticks(g, 0.6, () => (top = Math.max(top, p.body.translation().y)));
  p.input.jump = false;
  ticks(g, 1);
  expect(b.x - a.x).toBeGreaterThan(3.5);
  expect(top - b.y).toBeGreaterThan(0.9);
  expect(p.grounded).toBe(true);
});

test('first order: carry two crates by hand', async () => {
  const g = await game();
  g.command(1, { c: 'accept', id: 'first' });
  ticks(g, 1);
  for (const id of [...g.active[0].items]) {
    const at = g.world.itemPos(id);
    go(g, v3(at.x, at.y + 1.2, at.z + 0.9));
    g.command(1, { c: 'grab', item: id });
    ticks(g, 0.5);
    expect(g.world.players.get(1)!.carry).toBe(id);
    const p = g.world.players.get(1)!;
    let n = 0;
    while (n++ < 900) {
      const q = p.body.translation();
      const dx = -60 - q.x;
      const dz = 32 - q.z;
      const l = Math.hypot(dx, dz);
      if (l < 0.6) break;
      p.input = { ...p.input, mx: dx / l, mz: dz / l, yaw: Math.atan2(dx, dz) };
      g.tick();
    }
    p.input = { ...p.input, mx: 0, mz: 0 };
    g.command(1, { c: 'drop' });
    ticks(g, 2);
  }
  expect(g.done).toContain('first');
  // One of the lost flames hangs over the way there.
  expect(g.xu).toBe(180 + g.flames.size * FLAME_XU);
});

test('a wooden bridge over the canal, one block wide, breaks under a bean with a crate; two blocks thick or wide it holds', async () => {
  for (const [layers, wide, holds] of [[1, 1, false], [2, 1, true], [1, 2, true]] as const) {
    const g = await game();
    g.sandbox = true;
    const z = 80;
    // Banks are at x = -33 and x = -27, ground at y = 3 (cell 6).
    for (let zz = z; zz < z + wide; zz++) {
      for (const x of [-68, -67, -53, -52]) expect(place(g, 'foundation', x, 5, zz)).toEqual([]);
      for (let l = 0; l < layers; l++) for (let x = l ? -68 : -66; x <= (l ? -52 : -54); x++) place(g, 'wood', x, 5 + l, zz);
    }
    const c = [...g.world.constructs.values()];
    expect(c.length).toBe(1);
    ticks(g, 1);
    const p = g.world.players.get(1)!;
    const middle = z / 2 + wide / 4;
    go(g, v3(-37, 3.8, middle));
    // The bean carries a 15 kg crate.
    const crate = g.world.spawnItem('crate', v3(-36.4, 4, middle));
    g.command(1, { c: 'grab', item: crate.id });
    p.input = { ...p.input, mx: 0.8, yaw: Math.PI / 2 };
    let broke = 0;
    ticks(g, 6, () => {
      for (const e of g.world.events) if (e.t === 'break') {
        broke++;
      }
      g.world.events = [];
      if (p.body.translation().x > -24) p.input.mx = 0;
    });
    expect(broke === 0).toBe(holds);
    if (holds) expect(p.body.translation().x).toBeGreaterThan(-25);
  }
});

test('drawings survive a round trip and quarter turns', async () => {
  const g = await game();
  g.sandbox = true;
  for (const id of Object.keys(PRESETS) as PresetId[]) {
    const plan = presetPlan(id);
    const back = decodeBlueprint(encodeBlueprint(plan))!;
    expect(back.parts.length).toBe(plan.parts.length);
    expect(back.wires.length).toBe(plan.wires.length);
    const t = turnBlueprint(turnBlueprint(turnBlueprint(turnBlueprint(plan, 1), 1), 1), 1);
    expect(t.parts.map((p) => `${p.dir}${p.yaw}`)).toEqual(plan.parts.map((p) => `${p.dir}${p.yaw}`));
    for (const yaw of [0, 1]) {
      g.notes = [];
      const before = g.world.constructs.size;
      g.command(1, { c: 'stamp', plan, x: cell(-72), y: 6, z: cell(42), yaw });
      expect(g.notes.map((n) => n.text), id).toEqual([]);
      expect(g.world.constructs.size).toBe(before + 1);
      const c = [...g.world.constructs.values()].at(-1)!;
      ticks(g, 0.5);
      g.command(1, { c: 'scrap', con: c.id });
    }
  }
  expect(decodeBlueprint('PHODAU1.AAAA')).toBeNull();
});

test('chemistry: right mix, right heat, right ratio', () => {
  expect(react({ ironore: 2, charcoal: 1 }, { t: 1100 }).hit?.id).toBe('iron');
  expect(react({ ironore: 2, charcoal: 1 }, { t: 600 }).hit).toBeUndefined();
  expect(react({ ironore: 1, charcoal: 1 }, { t: 1100 }).hit).toBeUndefined();
  expect(react({ sand: 3 }, { t: 1500 }).hit).toBeUndefined();
  expect(react({ sand: 3 }, { t: 2000 }).hit?.id).toBe('purequartz');
  expect(react({ seawater: 2 }, { t: 28, electric: true }).hit?.id).toBe('hydrogen');
});

test('saving and loading keeps buildings, goods and money', async () => {
  const g = await game();
  g.sandbox = true;
  g.command(1, { c: 'stamp', plan: presetPlan('cart'), x: cell(-72), y: 6, z: cell(42), yaw: 1 });
  g.command(1, { c: 'accept', id: 'first' });
  ticks(g, 1);
  const data = JSON.parse(JSON.stringify(g.save()));
  const h = new Game(RAPIER);
  h.load(data);
  h.world.addPlayer(1, 'Đậu', 1);
  ticks(h, 1);
  expect(h.world.constructs.size).toBe(1);
  expect(goodsIn(h.world)).toHaveLength(2);
  expect(h.active[0].def.id).toBe('first');
  expect(h.xu).toBe(g.xu);
  h.command(1, { c: 'stamp', plan: presetPlan('boat'), x: cell(-72), y: 6, z: cell(52), yaw: 1 });
  expect(h.world.constructs.size).toBe(2);
});

test('every piece taken in is announced, and the last one says what the order paid', async () => {
  const b = await Bot.at('first');
  const w = b.g.world;
  const z = ZONES.bench;
  for (const [i, id] of b.items().entries()) w.itemBody(id)!.setTranslation(v3(z.x + i * 0.8 - 0.4, z.y + 0.4, z.z), true);
  const seen: WorldEvent[] = [];
  for (let i = 0; i < 180; i++) {
    b.g.tick();
    seen.push(...w.events.filter((e) => e.t === 'deliver'));
    w.events = [];
  }
  expect(seen.map((e) => e.t === 'deliver' && [e.kind, e.n, e.of, e.xu])).toEqual([['crate', 1, 2, 0], ['crate', 2, 2, 60]]);
});
