import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { Game } from './game';
import { v3, type Vec } from './math';
import type { Player } from './players';
import { SNAPS, type Snap } from './snaps';
import { REEFS } from './terrain';
import { loadGame, saveGame } from './save';
import { wear } from './hats';
import { makeWorld } from './testkit';

const EVERYTHING = Object.keys(SNAPS) as Snap[];
async function out(hour: number): Promise<{ g: Game; p: Player; shoot: (at: Vec, of?: Snap[]) => string[] }> {
  await makeWorld();
  const g = new Game(RAPIER);
  g.world.wish = { season: 1, kind: 'clear' };
  g.world.time = ((hour - 17.2 + 24) % 24) * 60 + 1440;
  const p = g.world.addPlayer(1, 'Mai', 1);
  g.tick();
  return {
    g, p,
    shoot: (at, of = EVERYTHING) => {
      g.found.splice(0);
      p.body.setTranslation(at, true);
      g.world.time += 0.6;
      g.command(1, { c: 'photo', of });
      return g.found.filter((f) => f.startsWith('snap')).map((f) => f.slice(5));
    },
  };
}

test('a picture is worth what can be seen from there at that hour', async () => {
  const { g, shoot } = await out(12);
  // Any picture is the first one, even of nothing.
  expect(shoot(v3(-75, 4, 46), [])).toEqual(['']);
  expect(shoot(v3(-75, 4, 46))).not.toContain('pals');
  for (const k of ['turtle', 'clown', 'jelly', 'koi', 'sunset', 'moon', 'lava', 'town']) expect(shoot(v3(-75, 4, 46))).not.toContain(k);
  const reef = v3(REEFS[0].x, -3, REEFS[0].z);
  expect(shoot(reef)).toEqual(expect.arrayContaining(['turtle', 'clown', 'jelly']));
  expect(shoot(reef)).not.toContain('koi');
  expect(shoot(v3(-30, 34, 80))).toContain('town');
  g.world.time += 10 * 60;
  g.tick();
  expect(shoot(reef)).toContain('koi');
  expect(shoot(v3(60, 6, -40))).toEqual(expect.arrayContaining(['moon', 'lava']));
  expect(shoot(v3(60, 6, -40))).not.toContain('sunset');
});

test('friends see the flash, and a picture of two needs the second', async () => {
  const { g, shoot } = await out(17.6);
  const seen: number[] = [];
  const emit = g.world.emit.bind(g.world);
  g.world.emit = (e) => {
    if (e.t === 'photo') seen.push(e.who);
    emit(e);
  };
  expect(shoot(v3(-75, 4, 46))).toContain('sunset');
  const q = g.world.addPlayer(2, 'Tú', 2);
  q.body.setTranslation(v3(-40, 4, 46), true);
  expect(shoot(v3(-75, 4, 46))).not.toContain('pals');
  q.body.setTranslation(v3(-73, 4, 46), true);
  expect(shoot(v3(-75, 4, 46))).toContain('pals');
  expect(seen).toEqual([1, 1, 1]);
});

test('however often the button is pressed, there is no flicker', async () => {
  const { g } = await out(12);
  let flashes = 0;
  const emit = g.world.emit.bind(g.world);
  g.world.emit = (e) => {
    if (e.t === 'photo') flashes++;
    emit(e);
  };
  for (let i = 0; i < 60; i++) g.command(1, { c: 'photo', of: [] });
  expect(flashes).toBe(1);
  // Three seconds of it, on every tick.
  for (let i = 0; i < 180; i++) {
    g.tick();
    g.command(1, { c: 'photo', of: [] });
  }
  expect(flashes).toBeGreaterThan(4);
  expect(flashes).toBeLessThanOrEqual(7);
});

test('the wall keeps who took the first picture, through a save and in towns that are older than it', async () => {
  const { g, shoot } = await out(17.6);
  shoot(v3(-75, 4, 46), ['sunset']);
  expect(g.taken).toEqual({ snap_sunset: 'Mai' });
  const q = g.world.addPlayer(2, 'Tú', 2);
  q.body.setTranslation(v3(-73, 4, 46), true);
  g.found.push('snap_sunset');
  g.command(2, { c: 'photo', of: ['sunset'] });
  expect(g.taken.snap_sunset).toBe('Mai');
  expect(g.state().taken).toEqual({ snap_sunset: 'Mai' });
  const s = JSON.parse(JSON.stringify(saveGame(g))) as ReturnType<typeof saveGame>;
  const b = await out(12);
  loadGame(b.g, s);
  expect(b.g.taken).toEqual({ snap_sunset: 'Mai' });
  delete s.taken;
  const c = await out(12);
  loadGame(c.g, s);
  expect(c.g.taken).toEqual({});
  expect(c.g.found).toContain('snap_sunset');
});

test('whoever fills the wall gets the beret', async () => {
  const { g, p } = await out(12);
  g.found.push(...EVERYTHING.slice(1).map((k) => `snap_${k}`));
  expect(wear(g, p, 'beret')).toContain('Mũ nồi');
  g.found.push(`snap_${EVERYTHING[0]}`);
  expect(wear(g, p, 'beret')).toBeUndefined();
  expect(p.hat).toBe('beret');
});
