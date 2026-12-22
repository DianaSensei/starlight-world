import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { buildPreset } from './presets';
import { Builder } from './builder';
import type { Construct } from './construct';
import { Game } from './game';
import { v3 } from './math';
import { drop, makeWorld } from './testkit';
import type { Coat } from './coat';

async function start(): Promise<Game> {
  await makeWorld();
  const g = new Game(RAPIER);
  g.sandbox = true;
  g.world.addPlayer(1, 'Đậu', 1).body.setTranslation(v3(-72, 3.7, 44), true);
  for (let i = 0; i < 20; i++) g.tick();
  return g;
}
/** A foundation floor along +X on the yard, with one kind of coat on all of it. */
function floor(g: Game, long: number, coat?: Coat): Construct {
  const b = new Builder();
  b.box('foundation', 0, 0, -2, long, 0, 2);
  const c = drop(g.world, b.con, -145, 6, 88, false);
  if (coat) for (const p of c.parts) {
    const at = g.world.machines.get(c.id)!.posOf(p);
    g.world.players.get(1)!.body.setTranslation(v3(at.x, at.y + 1.2, at.z), true);
    g.command(1, { c: 'smear', con: c.id, part: p.id, mat: coat });
    expect(p.coat).toBe(coat);
  }
  return c;
}
/** Walks into a box from behind and tells how far it went. */
async function shove(kind: 'heavy' | 'crate', secs: number, coat?: Coat): Promise<number> {
  const g = await start();
  const c = floor(g, 24, coat);
  const y = c.pos.y + 0.25;
  const p = g.world.players.get(1)!;
  const it = g.world.spawnItem(kind, v3(c.pos.x + 2, y + 0.25, c.pos.z));
  p.body.setTranslation(v3(c.pos.x + 0.6, y + 0.6, c.pos.z), true);
  p.body.setLinvel(v3(), true);
  for (let i = 0; i < 40; i++) g.tick();
  const x0 = g.world.itemPos(it.id).x;
  Object.assign(p.input, { mx: 1, mz: 0 });
  for (let i = 0; i < secs * 60; i++) {
    g.tick();
    // Nobody walks up over 70 kg; a crate may turn aside and let the bean pass.
    if (kind === 'heavy') expect(p.body.translation().x).toBeLessThan(g.world.itemPos(it.id).x);
  }
  return g.world.itemPos(it.id).x - x0;
}

test('a bean pushes a crate anywhere, but 70 kg only on soap, and glue holds even the crate', async () => {
  expect(await shove('crate', 2)).toBeGreaterThan(3);
  expect(await shove('heavy', 4)).toBeLessThan(0.1);
  expect(await shove('heavy', 4, 'soap')).toBeGreaterThan(1.5);
  expect(await shove('crate', 3, 'glue')).toBeLessThan(0.1);
});

test('goods slide over a tiled floor as over one slab', async () => {
  const g = await start();
  const c = floor(g, 24, 'soap');
  const it = g.world.spawnItem('heavy', v3(c.pos.x + 2, c.pos.y + 0.49, c.pos.z + 0.1));
  for (let i = 0; i < 40; i++) g.tick();
  const body = g.world.itemBody(it.id)!;
  body.setLinvel(v3(2, 0, 0), true);
  for (let i = 0; i < 60; i++) g.tick();
  // 0.015 g and a little air: 2 m/s falls to about 1.76.
  expect(body.linvel().x).toBeGreaterThan(1.7);
  expect(body.linvel().x).toBeLessThan(1.82);
  // The weight still lands on single blocks.
  const loads = c.parts.map((p) => g.world.weightOn(c.id, p.id)).filter((kg) => kg > 5);
  expect(loads.reduce((a, b) => a + b, 0)).toBeGreaterThan(50);
});

test('a soapy ramp is a slide, a glued one slows the feet', async () => {
  const run = async (coat?: Coat): Promise<{ box: number; feet: number; hop: number }> => {
    const g = await start();
    const b = new Builder();
    for (let i = 0; i < 8; i++) b.box('wood', i, 0, -1, i, 7 - i, 1);
    for (let i = 0; i < 7; i++) for (const z of [-1, 0, 1]) b.put('wedge', i + 1, 7 - i, z, { yaw: 1 });
    const c = drop(g.world, b.con, -145, 7, 88, false);
    const m = g.world.machines.get(c.id)!;
    if (coat) for (const p of c.parts) if (p.kind === 'wedge') {
      p.coat = coat;
      m.resurface(p);
    }
    const top = c.parts.find((p) => p.kind === 'wedge' && p.x === 2 && p.z === 0)!;
    const at = m.posOf(top);
    const it = g.world.spawnItem('crate', v3(at.x, at.y + 0.55, at.z));
    for (let i = 0; i < 150; i++) g.tick();
    const box = g.world.itemPos(it.id).x - at.x;
    g.world.removeItem(it.id);
    const p = g.world.players.get(1)!;
    p.body.setTranslation(v3(at.x, at.y + 0.9, at.z), true);
    p.body.setLinvel(v3(), true);
    for (let i = 0; i < 120; i++) g.tick();
    const feet = p.body.translation().x - at.x;
    p.input.jump = true;
    const y = p.body.translation().y;
    let hop = 0;
    for (let i = 0; i < 40; i++) {
      g.tick();
      hop = Math.max(hop, p.body.translation().y - y);
    }
    return { box, feet, hop };
  };
  const [dry, soap, glue] = [await run(), await run('soap'), await run('glue')];
  expect(soap.box).toBeGreaterThan(3);
  expect(soap.feet).toBeGreaterThan(3);
  expect(Math.abs(dry.feet)).toBeLessThan(0.3);
  expect(glue.hop).toBeLessThan(dry.hop * 0.6);
});

test('a glued wall keeps a crate, not 70 kg', async () => {
  const drop1 = async (kind: 'heavy' | 'crate', coat?: Coat): Promise<number> => {
    const g = await start();
    const b = new Builder();
    b.box('foundation', 0, 0, -1, 0, 0, 1);
    b.box('iron', 0, 1, -1, 0, 6, 1);
    const c = drop(g.world, b.con, -145, 6, 88, false);
    const m = g.world.machines.get(c.id)!;
    for (const p of c.parts) if (coat && p.kind === 'iron') {
      p.coat = coat;
      m.resurface(p);
    }
    const it = g.world.spawnItem(kind, v3(c.pos.x + (kind === 'heavy' ? 0.478 : 0.458), c.pos.y + 2.5, c.pos.z));
    g.world.itemBody(it.id)!.setLinvel(v3(-1, 0, 0), true);
    const y = g.world.itemPos(it.id).y;
    for (let i = 0; i < 120; i++) g.tick();
    return y - g.world.itemPos(it.id).y;
  };
  expect(await drop1('crate')).toBeGreaterThan(1);
  expect(await drop1('crate', 'glue')).toBeLessThan(0.15);
  expect(await drop1('heavy', 'glue')).toBeGreaterThan(1);
});

test('the sea washes a coat off and a save keeps it', async () => {
  const g = await start();
  const c = floor(g, 3, 'glue');
  const h = new Game(RAPIER);
  h.load(JSON.parse(JSON.stringify(g.save())));
  expect([...h.world.constructs.values()].at(-1)!.parts.every((p) => p.coat === 'glue')).toBe(true);
  g.command(1, { c: 'smear', con: c.id, part: c.parts[0].id, mat: 'water' });
  expect(c.parts[0].coat).toBeUndefined();
  const b = drop(g.world, buildPreset('boat'), 44, 0, 236, false);
  const low = b.parts.reduce((a, p) => (p.y < a.y ? p : a));
  low.coat = 'soap';
  g.world.setLive(b, true);
  for (let i = 0; i < 240; i++) g.tick();
  expect(low.coat).toBeUndefined();
});

test('a soapy fan blows bubbles once it runs', async () => {
  const g = await start();
  const b = new Builder();
  b.box('foundation', 0, 0, 0, 2, 0, 0);
  b.put('battery', 0, 1, 0);
  const on = b.put('lever', 1, 1, 0);
  const fan = b.put('fan', 2, 1, 0);
  b.wire(on, fan);
  const c = drop(g.world, b.con, -145, 6, 88);
  const f = c.parts.find((p) => p.kind === 'fan')!;
  g.command(1, { c: 'smear', con: c.id, part: f.id, mat: 'soap' });
  for (let i = 0; i < 60; i++) g.tick();
  expect(g.found).not.toContain('bubbles');
  c.parts.find((p) => p.kind === 'lever')!.on = true;
  for (let i = 0; i < 90; i++) g.tick();
  expect(g.found).toContain('bubbles');
});
