import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import type { Command } from './command';
import { Game } from './game';
import { CELL } from './grid';
import { dist, v3 } from './math';
import type { SaveData } from './save';
import { makeWorld } from './testkit';

async function game(): Promise<Game> {
  await makeWorld();
  const g = new Game(RAPIER);
  g.world.addPlayer(1, 'Đậu', 1).body.setTranslation(v3(-72, 4, 40), true);
  for (let i = 0; i < 30; i++) g.tick();
  return g;
}
const saved = (g: Game): SaveData => JSON.parse(JSON.stringify(g.save())) as SaveData;
const open = (s: SaveData): Game => {
  const h = new Game(RAPIER);
  h.load(s);
  return h;
};

test('half a lamp order that is done stays done, and a save from before still opens', async () => {
  const g = await game();
  g.level = 2;
  g.done = ['first', 'bridge', 'cart', 'pho', 'bell'];
  g.command(1, { c: 'accept', id: 'lamps' });
  expect(g.active.map((a) => a.def.id)).toEqual(['lamps']);
  g.active[0].night = true;
  const s = saved(g);
  expect(open(s).active[0]).toMatchObject({ night: true, day: undefined });
  for (const a of s.active) delete a.night;
  delete s.star;
  const old = open(s);
  expect(old.active[0].def.id).toBe('lamps');
  expect(old.active[0].night).toBeUndefined();
  expect(old.star).toBeUndefined();
  old.tick();
});

test('goods stay cold in their box, and in their clamp, when two buildings become one', async () => {
  const g = await game();
  g.sandbox = true;
  const w = g.world;
  const x = Math.floor(-71 / CELL);
  const z = Math.floor(40 / CELL);
  const y = Math.floor(w.terrain.at(-70, 40) / CELL) + 1;
  const lay = (kind: 'foundation' | 'icebox' | 'wood' | 'clamp', dx: number, dy: number): Command => ({ c: 'place', kind, con: 0, x: x + dx, y: y + dy, z, dir: 2, yaw: 0, paint: 0 });
  const put = (kind: Parameters<typeof lay>[0], dx: number, dy: number): void => {
    g.notes = [];
    g.command(1, lay(kind, dx, dy));
    expect(g.notes.filter((n) => n.kind === 'bad').map((n) => n.text)).toEqual([]);
  };
  // Whichever of the two is joined to the other, one of these boxes has to move.
  for (const dx of [0, 4]) {
    put('foundation', dx, 0);
    put('icebox', dx, 1);
    put('clamp', dx, 2);
  }
  expect(w.constructs.size).toBe(2);
  const goods = [...w.constructs.values()].flatMap((c) => c.parts.flatMap((p) => {
    if (p.kind !== 'icebox' && p.kind !== 'clamp') return [];
    const at = w.machines.get(c.id)!.posOf(p);
    const box = p.kind === 'icebox';
    const it = w.spawnItem('cream', box ? at : v3(at.x, at.y + 0.6, at.z));
    it.temp = -15;
    expect(w.fix(it.id, c.id, p.id, box)).toBe(true);
    if (box) w.boxes.set(`${c.id}:${p.id}`, { temp: -20 });
    return [{ it, part: p.id, box, at: { ...w.itemPos(it.id) } }];
  }));
  expect(goods).toHaveLength(4);
  put('wood', 1, 0);
  put('wood', 2, 0);
  put('wood', 3, 0);
  expect(w.constructs.size).toBe(1);
  const [c] = w.constructs.values();
  for (const { it, part, box, at } of goods) {
    expect(it.fixed).toEqual({ c: c.id, p: part, box });
    expect(dist(w.itemPos(it.id), at)).toBeLessThan(0.02);
  }
  for (let i = 0; i < 60; i++) g.tick();
  // The clamps have no battery here and let go. The boxes need none.
  for (const { it, part, box } of goods.filter((x) => x.box)) {
    expect(it.fixed).toEqual({ c: c.id, p: part, box });
    expect(w.boxes.get(`${c.id}:${part}`)!.temp).toBeLessThan(-14);
    expect(it.temp).toBeLessThan(-14);
  }
});
