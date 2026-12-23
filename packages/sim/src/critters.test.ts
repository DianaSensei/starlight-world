import { expect, test } from 'vitest';
import { Bot } from './bots';
import { BOND, buried, dayOf, HERD } from './critters';
import { dist, v3, type Vec } from './math';
import { DEPOTS, ZONES } from './town';

const flat = (a: Vec, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);
/** The first animal of a kind and where it is. */
function one(b: Bot, kind: string): { id: number; at: () => Vec } {
  const id = b.g.herd[HERD.findIndex((h) => h.kind === kind)];
  return { id, at: () => b.g.world.itemPos(id) };
}
/** Stands next to an animal and feeds it. */
function meal(b: Bot, id: number, mat: 'rice' | 'stew' | 'chili' | 'soap'): void {
  const p = b.g.world.itemPos(id);
  b.go(p.x + 1.2, p.y + 1, p.z);
  b.g.bag[mat] = 5;
  b.cmd({ c: 'feed', item: id, mat });
}

test('wood and ducks float, iron sinks', async () => {
  const b = await Bot.at('first');
  const w = b.g.world;
  const put = (k: 'crate' | 'heavy' | 'melon'): number => w.spawnItem(k, v3(-30, 0.5, 30 + ['crate', 'heavy', 'melon'].indexOf(k) * 2)).id;
  const [crate, heavy, melon] = [put('crate'), put('heavy'), put('melon')];
  b.run(6);
  expect(w.itemPos(crate).y).toBeGreaterThan(-0.2);
  expect(w.itemPos(melon).y).toBeGreaterThan(-0.2);
  expect(w.itemPos(heavy).y).toBeLessThan(-1.5);
  expect(one(b, 'duck').at().y).toBeGreaterThan(-0.1);
});

test('the herd stays about its homes for a minute', async () => {
  const b = await Bot.at('first');
  b.run(60);
  HERD.forEach((h, n) => expect(flat(b.g.world.itemPos(b.g.herd[n]), h), `${n} ${h.kind}`).toBeLessThan(9));
});

test('a fed hen follows its friend and lays an egg', async () => {
  const b = await Bot.at('first');
  const hen = one(b, 'hen');
  meal(b, hen.id, 'rice');
  const from = hen.at();
  b.run(9, () => void (b.me.input = { ...b.me.input, mx: 0.35, mz: 0.35, yaw: 0.8 }));
  b.me.input = { ...b.me.input, mx: 0, mz: 0 };
  b.run(4);
  expect(dist(hen.at(), from)).toBeGreaterThan(5);
  expect(dist(hen.at(), b.me.body.translation())).toBeLessThan(4);
  const eggs = b.g.bag.egg!;
  b.run(14);
  expect(b.g.bag.egg).toBe(eggs + 1);
  expect(b.g.minds.get(hen.id)!.bond).toBeLessThan(BOND);
});

test('a bean holding a hen falls slowly', async () => {
  const b = await Bot.at('first');
  const hen = one(b, 'hen');
  meal(b, hen.id, 'rice');
  b.cmd({ c: 'grab', item: hen.id });
  b.run(0.5);
  const at = b.me.body.translation();
  b.me.body.setTranslation(v3(at.x, at.y + 25, at.z), true);
  b.g.world.itemBody(hen.id)!.setTranslation(v3(at.x + 0.7, at.y + 25, at.z), true);
  let worst = 0;
  b.run(4, () => void (worst = Math.min(worst, b.me.body.linvel().y)));
  expect(b.me.carry).toBe(hen.id);
  expect(worst).toBeGreaterThan(-3.5);
  expect(b.g.found).toContain('flap');
});

test('a pig on a walk digs up a jar', async () => {
  const b = await Bot.at('first');
  const w = b.g.world;
  const jar = buried(w.terrain, dayOf(w.time))[0];
  const pig = one(b, 'pig');
  w.itemBody(pig.id)!.setTranslation(v3(jar.x - 7, w.terrain.at(jar.x - 7, jar.z) + 0.5, jar.z), true);
  b.run(0.5);
  meal(b, pig.id, 'rice');
  const xu = b.g.xu;
  b.run(25, () => b.g.xu > xu);
  expect(b.g.xu).toBeGreaterThan(xu + 30);
  expect(b.g.dug.got).toEqual([0]);
});

test('bean stew lifts a pig, chili sends a hen running, soap sinks a duck', async () => {
  const b = await Bot.at('first');
  const pig = one(b, 'pig');
  const y = pig.at().y;
  meal(b, pig.id, 'stew');
  let top = 0;
  b.run(5, () => void (top = Math.max(top, pig.at().y - y)));
  expect(top).toBeGreaterThan(3);
  const hen = one(b, 'hen');
  meal(b, hen.id, 'chili');
  let far = 0;
  let last = hen.at();
  b.run(6, () => {
    far += dist(last, hen.at());
    last = hen.at();
  });
  expect(far).toBeGreaterThan(15);
  const duck = one(b, 'duck');
  meal(b, duck.id, 'soap');
  b.run(5);
  expect(duck.at().y).toBeLessThan(-0.25);
});

test('a loud bang scatters hens; the herd is saved where it stands', async () => {
  const b = await Bot.at('first');
  const hen = one(b, 'hen');
  const at = hen.at();
  b.g.world.emit({ t: 'burst', at: v3(at.x + 2, at.y, at.z) });
  b.run(2.5);
  expect(dist(hen.at(), at)).toBeGreaterThan(4);
  const s = b.g.save();
  const c = await Bot.at('first');
  c.g.load(JSON.parse(JSON.stringify(s)));
  expect(dist(one(c, 'hen').at(), hen.at())).toBeLessThan(0.1);
});

/** Takes a side order for two hens from home to the market. */
function henOrder(b: Bot): number[] {
  b.g.offers.push({ id: 'side900', title: '2 gà', who: 'Bé Na', text: '', tip: '', kind: 'deliver', cargo: [{ kind: 'hen', n: 2 }], from: 'home', to: 'market', xu: 100, level: 1 });
  b.cmd({ c: 'accept', id: 'side900' });
  return [...b.g.active.find((a) => a.def.id === 'side900')!.items];
}

test('hens of an order wait at the depot and may walk about in the ring', async () => {
  const b = await Bot.at('cart');
  const w = b.g.world;
  const ids = henOrder(b);
  expect(ids).toHaveLength(2);
  b.run(30);
  for (const id of ids) expect(flat(w.itemPos(id), DEPOTS.home)).toBeLessThan(5);
  const z = ZONES.market;
  for (const [i, id] of ids.entries()) w.itemBody(id)!.setTranslation(v3(z.x + i * 0.6, z.y + 0.6, z.z), true);
  const xu = b.g.xu;
  b.run(3);
  expect(b.g.xu).toBe(xu + 100);
});

test('hungry hens ride a cart all the way to the market', async () => {
  const b = await Bot.at('cart');
  b.bridge();
  const c = b.stamp('cart', -73, 3, 36, 0);
  b.sit(c);
  const m = b.g.world.machines.get(c.id)!;
  const seat = c.parts[0];
  for (const [k, id] of henOrder(b).entries()) {
    const bed = m.posOf(c.parts.find((p) => p.kind === 'wood' && p.x === seat.x + 1 + k && p.y === seat.y && p.z === seat.z + 1)!);
    b.load(id, v3(bed.x, bed.y + 0.55, bed.z));
  }
  b.run(5);
  const xu = b.g.xu;
  b.steer(c, [[-60, 40.7], [-36, 40.7], [-20, 40.7], [-0.5, 40]], { top: 5, near: 0.8 });
  b.run(3);
  expect(b.g.xu).toBe(xu + 100);
}, 30000);
