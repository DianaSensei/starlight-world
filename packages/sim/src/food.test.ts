import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { STOVE_HEATS } from './chem';
import { FOODS } from './food';
import { Game } from './game';
import { v3, type Vec } from './math';
import { MATS, type Bag, type MatId } from './materials';
import type { Player } from './players';
import { Terrain, resourceNodes } from './terrain';
import { makeWorld } from './testkit';

async function yard(at: Vec = v3(-72, 3.7, 44)): Promise<{ g: Game; p: Player; run: (s: number, each?: () => void) => void }> {
  await makeWorld();
  const g = new Game(RAPIER);
  const p = g.world.addPlayer(1, 'Đậu', 1);
  p.body.setTranslation(at, true);
  const run = (s: number, each?: () => void): void => {
    for (let i = 0; i < s * 60; i++) {
      each?.();
      g.tick();
    }
  };
  run(0.5);
  return { g, p, run };
}

test('every crop grows somewhere a bean can walk', () => {
  const nodes = resourceNodes(new Terrain());
  for (const m of ['rice', 'beans', 'tea', 'chili'] as const) expect(nodes.filter((n) => n.mat === m).length, m).toBeGreaterThanOrEqual(4);
});

test('a meal from the sea and the field: boil water, then cook on the stove', async () => {
  const { g, run } = await yard();
  Object.assign(g.bag, { stone: 9, iron: 9, seawater: 6, wood: 9, rice: 4, beans: 3 });
  g.command(1, { c: 'place', kind: 'stove', con: 0, x: -144, y: 6, z: 84, dir: 2, yaw: 0, paint: 0 });
  run(0.2);
  const c = [...g.world.constructs.values()][0];
  const cook = (mix: Bag, heat: string): string[] => {
    g.notes = [];
    g.command(1, { c: 'mix', con: c.id, part: c.parts[0].id, mix, heat });
    return g.notes.map((n) => n.text);
  };
  expect(STOVE_HEATS).not.toContain('coal');
  expect(cook({ seawater: 3 }, 'coal')[0]).toContain('155');
  cook({ seawater: 3 }, 'boil');
  expect(g.bag.water).toBe(2);
  cook({ rice: 2, water: 1 }, 'boil');
  cook({ beans: 3, salt: 1, water: 1 }, 'boil');
  expect(g.bag.riceball).toBe(2);
  expect(g.bag.stew).toBe(2);
  g.command(1, { c: 'eat', mat: 'riceball' });
  expect(g.bag.riceball).toBe(1);
  g.notes = [];
  g.command(1, { c: 'eat', mat: 'wood' });
  expect(g.notes[0].kind).toBe('bad');
});

test('rice makes a 45 kg lantern core light enough to carry', async () => {
  const { g, p, run } = await yard();
  g.bag.riceball = 1;
  const it = g.world.spawnItem('core', v3(-72, 3.4, 43));
  run(0.3);
  g.command(1, { c: 'grab', item: it.id });
  expect(p.carry).toBe(0);
  g.command(1, { c: 'eat', mat: 'riceball' });
  g.command(1, { c: 'grab', item: it.id });
  run(1);
  expect(p.carry).toBe(it.id);
  expect(g.world.itemPos(it.id).y).toBeGreaterThan(3.3);
});

test('beans give jumps in the air, and spice sets them on fire', async () => {
  const hop = async (foods: MatId[]): Promise<number> => {
    const { g, p, run } = await yard();
    for (const f of foods) {
      g.bag[f] = 1;
      g.command(1, { c: 'eat', mat: f });
    }
    let top = 0;
    let i = 0;
    run(3, () => {
      p.input.jump = i++ % 24 < 4;
      top = Math.max(top, p.body.translation().y - 3.6);
    });
    return top;
  };
  const plain = await hop([]);
  const gas = await hop(['stew']);
  const fire = await hop(['stew', 'noodles']);
  expect(gas).toBeGreaterThan(plain + 1.5);
  expect(fire).toBeGreaterThan(gas + 2);
});

test('soda on honeycomb candy is a rocket, once', async () => {
  const { g, p, run } = await yard();
  Object.assign(g.bag, { pop: 1, candy: 1 });
  g.command(1, { c: 'eat', mat: 'candy' });
  g.command(1, { c: 'eat', mat: 'pop' });
  let top = 0;
  run(3, () => (top = Math.max(top, p.body.translation().y - 3.6)));
  expect(top).toBeGreaterThan(8);
  expect(g.found).toContain('burst');
  expect(p.fx).toEqual({});
});

test('frost slows a bean unless tea keeps it warm; the forge asks for ice', async () => {
  const cold = v3(-94, 5, -84);
  const a = await yard(cold);
  a.run(60);
  expect(a.p.feel).toBe(-1);
  const b = await yard(cold);
  b.g.bag.hottea = 1;
  b.g.command(1, { c: 'eat', mat: 'hottea' });
  b.run(60);
  expect(b.p.feel).toBe(0);
  const c = await yard(v3(108, 6, -56));
  c.run(80);
  expect(c.p.feel).toBeGreaterThan(0.7);
  c.g.bag.icetea = 1;
  c.g.command(1, { c: 'eat', mat: 'icetea' });
  c.run(15);
  expect(c.p.feel).toBe(0);
});

test('every food names a real material', () => {
  for (const k of Object.keys(FOODS)) expect(Object.hasOwn(MATS, k)).toBe(true);
});
