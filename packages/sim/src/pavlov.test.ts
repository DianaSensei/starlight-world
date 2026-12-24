import { expect, test } from 'vitest';
import type { Cause, Toll } from './bell';
import { Bot } from './bots';
import { Builder } from './builder';
import { HERD } from './critters';
import { v3 } from './math';
import { earBits, earNames, knows } from './pavlov';

/** A town with a bell on the grass, and an animal of its herd so far away from it. */
async function yard(kind: 'hen' | 'pig' | 'duck', far: number, note = 2) {
  const b = await Bot.at('first');
  const { g } = b;
  const w = g.world;
  w.wish = { season: 1, kind: 'clear' };
  const draw = new Builder(v3(-68.25, w.terrain.at(-68, 48) + 0.25, 48.25));
  draw.put('foundation', 0, 0, 0);
  draw.box('bamboo', 0, 1, 0, 0, 3, 0);
  draw.put('bamboo', 1, 3, 0);
  const tone = draw.put('bell', 1, 2, 0, { cfg: note });
  const con = Object.assign(draw.con, { id: w.id(), live: true });
  w.rebuild(con);
  const m = w.machines.get(con.id)!;
  const at = m.posOf(tone);
  const id = g.herd[HERD.findIndex((h) => h.kind === kind)];
  const put = (d: number): void => {
    const [x, z] = [at.x + d * 0.8, at.z - d * 0.6];
    w.itemBody(id)!.setTranslation(v3(x, w.terrain.at(x, z) + 0.4, z), true);
    Object.assign(g.minds.get(id)!, { hx: x, hz: z, bond: 0, goal: undefined });
    b.run(0.5);
  };
  put(far);
  const ring = (how: Cause = 'wire'): void => {
    m.bells.toll(tone, how);
    b.run(0.3);
  };
  const feed = (): void => {
    const p = w.itemPos(id);
    b.go(p.x + 1, p.y + 1, p.z);
    g.bag.rice = 9;
    b.cmd({ c: 'feed', item: id, mat: 'rice' });
    b.go(-90, 6, 56);
    g.minds.get(id)!.bond = 0;
  };
  const gap = (): number => {
    const p = w.itemPos(id);
    return Math.hypot(p.x - at.x, p.z - at.z);
  };
  return { b, g, w, m, id, put, ring, feed, gap, ear: () => g.minds.get(id)!.ear, cfg: (n: number) => void (tone.cfg = n) };
}

test('an animal that is fed three times after a bell comes when it rings, and to no other note', async () => {
  const y = await yard('hen', 14);
  y.ring();
  y.b.run(5);
  expect(y.gap()).toBeGreaterThan(9);
  for (let i = 0; i < 3; i++) {
    expect(knows(y.ear())).toEqual([]);
    y.ring();
    y.feed();
    // A second helping belongs to the same bell.
    y.feed();
    y.b.run(1);
  }
  expect(knows(y.ear())).toEqual([2]);
  y.put(14);
  y.cfg(4);
  y.ring();
  y.b.run(5);
  expect(y.gap()).toBeGreaterThan(9);
  y.cfg(2);
  y.ring();
  y.b.run(6);
  expect(y.gap()).toBeLessThan(2.5);
  expect(y.g.found).toContain('pavlov');
});

test('one that comes for nothing gives up, and learns again at once', async () => {
  const y = await yard('pig', 12);
  const teach = (): void => {
    y.ring();
    y.feed();
    y.b.run(1);
  };
  for (let i = 0; i < 3; i++) teach();
  const came: boolean[] = [];
  const call = (how?: Cause): void => {
    y.put(12);
    y.ring(how);
    y.b.run(5);
    came.push(y.gap() < 2.5);
    y.b.run(36);
  };
  // The wind means nothing by it, so that does not count.
  for (let i = 0; i < 2; i++) call('wind');
  for (let i = 0; i < 6; i++) call();
  expect(came).toEqual([true, true, true, true, true, true, true, false]);
  y.put(12);
  teach();
  call();
  expect(came.at(-1)).toBe(true);
}, 20000);

test('food long after a bell has nothing to do with it', async () => {
  const y = await yard('duck', 8);
  for (let i = 0; i < 4; i++) {
    y.ring();
    y.b.run(16);
    y.feed();
  }
  expect(y.ear().notes.size).toBe(0);
});

test('a small bell is not heard as far as a large one', async () => {
  const y = await yard('hen', 55, 7);
  const heard = (): Toll['note'] | undefined => y.ear().last?.note;
  y.ring();
  expect(heard()).toBeUndefined();
  y.cfg(0);
  y.ring();
  expect(heard()).toBe(0);
});

test('what an animal knows is saved with the town, and one that comes home from the sea has not forgotten', async () => {
  const y = await yard('pig', 8);
  const n = y.g.herd.indexOf(y.id);
  y.ear().notes.set(2, { meals: 4, faith: 3, deaf: 0 }).set(5, { meals: 3, faith: 0, deaf: 0 });
  const c = await Bot.at('first');
  c.g.load(JSON.parse(JSON.stringify(y.g.save())));
  const pig = (): number => c.g.herd[n];
  const first = pig();
  expect(earNames(earBits(c.g.minds.get(first)))).toBe('Mi');
  c.g.world.removeItem(first);
  c.run(3);
  expect(pig()).not.toBe(first);
  expect(earBits(c.g.minds.get(pig()))).toBe(4);
  expect([...c.g.minds.keys()]).not.toContain(first);
});
