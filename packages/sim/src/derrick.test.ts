import { expect, test } from 'vitest';
import { blueprintCost, checkBlueprint, decodeBlueprint, encodeBlueprint, toBlueprint, turnBlueprint, type Blueprint } from './blueprint';
import { Bot } from './bots';
import { Builder } from './builder';
import { presetPlan } from './presets';
import type { End, Rope } from './rope';
import { ROPES_MOST } from './roping';
import { drive, find, v3 } from './testkit';

const only = (b: Bot): Rope => [...b.g.world.ropes.values()][0];
const kinds = (p: Blueprint): string[] => [p.ropes![0].a.p, ...p.ropes![0].via!].map((i) => p.parts[i].kind);

test('a drawing keeps its ropes: in the code to share, turned, and when the machine is drawn again', async () => {
  const plan = presetPlan('derrick');
  expect(kinds(plan)).toEqual(['winch', 'pulley']);
  expect(plan.ropes![0].b).toBeUndefined();
  expect(decodeBlueprint(encodeBlueprint(plan))!.ropes).toEqual(plan.ropes);
  expect(decodeBlueprint(encodeBlueprint(presetPlan('cart')))!.ropes).toBeUndefined();
  expect((blueprintCost(plan).bamboo ?? 0) - (blueprintCost({ parts: plan.parts }).bamboo ?? 0)).toBe(3);

  const b = await Bot.at('heavy');
  b.g.sandbox = true;
  b.go(-72, 3.7, 40);
  const c = b.stamp('derrick', -70, 2.5, 44, 1);
  const again = toBlueprint(c, 'Lần hai', b.g.world.ropes.values());
  expect(kinds(again)).toEqual(['winch', 'pulley']);
  expect(again.ropes![0].len).toBe(plan.ropes![0].len);

  // A knot off the middle of its part turns with the drawing.
  const two = new Builder();
  const [p, q] = [two.put('wood', 0, 0, 0), two.put('wood', 1, 0, 0)];
  two.rope(3, p, [], q);
  (two.ropes[0].a as End & { k: 'part' }).at = v3(0, 0.1, 0.25);
  const { a } = turnBlueprint(toBlueprint(two.con, 'x', two.ropes), 1).ropes![0];
  expect([a.at.x, a.at.y, a.at.z].map((v) => Math.round(v * 100) / 100 + 0)).toEqual([0.25, 0.1, 0]);
});

test('a machine with many ropes is drawn with all of them', () => {
  const b = new Builder();
  b.box('wood', 0, 0, 0, 20, 0, 0);
  const posts = Array.from({ length: 21 }, (_, x) => b.at(x, 0, 0)!);
  for (let i = 0; i < 20; i++) b.rope(1, posts[i], [], posts[i + 1]);
  const back = decodeBlueprint(encodeBlueprint(toBlueprint(b.con, 'Cầu dây', b.ropes)))!;
  expect(back.ropes).toHaveLength(20);
  expect(back.ropes![19]).toMatchObject({ a: { p: 19 }, b: { p: 20 } });
});

test('of a rope that leads to something else only the end on the machine is drawn', () => {
  const b = new Builder();
  const [p, w] = [b.put('wood', 0, 0, 0), b.put('pulley', 0, 1, 0)];
  const on = (id: number): End => ({ k: 'part', c: 1, id, at: v3() });
  const drawn = (r: Pick<Rope, 'len' | 'a' | 'b' | 'via'>): Blueprint['ropes'] => toBlueprint(b.con, 'x', [r]).ropes;
  const via = [{ c: 9, id: 999, s: 1 }, { c: 1, id: w.id, s: 2 }];
  expect(drawn({ len: 5, a: { k: 'still', at: v3() }, b: on(p.id), via })).toEqual([{ len: 5, a: { p: 0, at: v3() }, via: [1] }]);
  expect(drawn({ len: 5, a: on(p.id), b: on(998), via })).toEqual([{ len: 5, a: { p: 0, at: v3() } }]);
  expect(drawn({ len: 5, a: { k: 'bean', id: 1 }, b: on(998) })).toBeUndefined();
});

test('ropes that make no sense are not read', () => {
  const plan = presetPlan('derrick');
  const [r] = plan.ropes!;
  const reads = (...ropes: unknown[]): boolean => checkBlueprint(JSON.parse(JSON.stringify({ ...plan, ropes }))) !== null;
  expect(reads(r)).toBe(true);
  expect(reads({ ...r, b: { p: 0, at: v3() } })).toBe(true);
  for (const bad of [{ ...r, len: 900 }, { ...r, len: 'x' }, { ...r, a: { p: 4000, at: v3() } }, { ...r, a: { p: 0, at: v3(0, 9, 0) } }, { ...r, a: undefined }, { ...r, b: r.a }, { ...r, via: [0] }, { ...r, via: [r.via![0], r.via![0]] }, { ...r, via: 'x' }, null]) expect(reads(bad), JSON.stringify(bad)).toBe(false);
  // As many as a town may have, so that whatever stands there can be drawn and read again.
  expect(reads(...Array.from({ length: ROPES_MOST }, () => r))).toBe(true);
  expect(reads(...Array.from({ length: ROPES_MOST + 1 }, () => r))).toBe(false);
});

test('a rope is paid for with the machine, and comes back with it', async () => {
  const b = await Bot.at('heavy');
  const plan = presetPlan('derrick');
  const { g } = b;
  g.sandbox = false;
  g.level = 6;
  b.go(-72, 3.7, 40);
  for (const back of ['undo', 'scrap'] as const) {
    g.bag = { ...blueprintCost(plan) };
    const c = b.stamp('derrick', -70, 2.5, 44);
    expect(g.world.ropes.size).toBe(1);
    expect(Object.values(g.bag).reduce((s, n) => s + n, 0)).toBe(0);
    b.cmd(back === 'undo' ? { c: 'undo' } : { c: 'scrap', con: c.id });
    expect(g.world.constructs.has(c.id)).toBe(false);
    expect(g.world.ropes.size, back).toBe(0);
    expect(g.bag, back).toEqual(blueprintCost(plan));
  }
});

test('the crane lifts 70 kg on its hook, swings it, sets it down, and lets it go', async () => {
  const b = await Bot.at('heavy');
  b.g.sandbox = true;
  b.go(-72, 3.7, 40);
  const c = b.stamp('derrick', -70, 2.5, 44);
  const n = c.parts.length;
  const w = b.g.world;
  const r = only(b);
  const wheel = w.machines.get(c.id)!.posOf(find(c, 'pulley'));
  const it = w.spawnItem('heavy', v3(wheel.x, 3.6, wheel.z)).id;
  b.go(wheel.x - 1.2, 3.7, wheel.z);
  b.cmd({ c: 'rope', id: r.id, s: r.len });
  b.cmd({ c: 'tie', to: { k: 'item', id: it, at: v3(0, 0.25, 0) } });
  b.sit(c);
  const step = (secs: number, d: Parameters<typeof drive>[1]): void => {
    drive(b.me, d);
    b.run(secs);
  };
  step(5.5, { act: 1 });
  expect(w.itemPos(it).y).toBeGreaterThan(6.5);
  // The brake holds it.
  const { y } = w.itemPos(it);
  step(1.5, {});
  expect(Math.abs(w.itemPos(it).y - y)).toBeLessThan(0.1);
  step(3, { turn: 1 });
  step(3, {});
  // The seat looks along +X, so right is +Z.
  expect(w.itemPos(it).z - wheel.z).toBeGreaterThan(2.5);
  // Down to the ground, and no more slack than somebody needs to take the hook off.
  step(8, { down: 1 });
  expect(w.itemPos(it).y).toBeLessThan(3.4);
  expect(r.pull).toBeLessThan(20);
  const { len } = r;
  step(1.5, { down: 1 });
  expect(r.len).toBeCloseTo(len, 5);
  step(0.2, {});
  b.cmd({ c: 'stand' });
  const at = w.itemPos(it);
  b.go(at.x - 1, 3.7, at.z);
  b.cmd({ c: 'untie', id: r.id, end: 'b' });
  expect(r.b).toBeUndefined();
  expect([...r.hands.keys()]).toEqual([b.me.id]);
  // A second click that was on its way already leaves the rope alone.
  b.cmd({ c: 'untie', id: r.id, end: 'b' });
  expect(w.ropes.has(r.id)).toBe(true);
  b.cmd({ c: 'drop' });
  // The bare hook comes down as far as the ground, and up to its pulley.
  b.sit(c);
  const loose = (): number => r.len - r.via![0].s;
  step(5, { down: 1 });
  const { y: top } = w.machines.get(c.id)!.posOf(find(c, 'pulley'));
  expect(loose()).toBeGreaterThan(top - 3);
  expect(loose()).toBeLessThan(top - 3 + 1);
  // Nothing of it hangs about between the winch and the pulley.
  expect(r.via![0].s).toBeLessThan(5);
  step(6, { act: 1 });
  expect(loose()).toBeGreaterThan(0.5);
  expect(loose()).toBeLessThan(0.7);
  expect(r.via).toHaveLength(1);
  expect(c.parts.length).toBe(n);
}, 30000);

test('the end round the own waist comes off, whoever tied it there', async () => {
  const b = await Bot.at('heavy');
  b.g.sandbox = true;
  b.go(-72, 3.7, 40);
  b.cmd({ c: 'tie', to: { k: 'still', at: v3(-72, 3.14, 41) } });
  b.cmd({ c: 'tie', to: { k: 'bean', id: b.me.id } });
  const r = only(b);
  expect(r.b?.k).toBe('bean');
  b.cmd({ c: 'untie', id: r.id, end: 'b' });
  expect(r.b).toBeUndefined();
  expect(r.a?.k).toBe('still');
  b.cmd({ c: 'drop' });
  b.cmd({ c: 'untie', id: r.id });
  expect(b.g.world.ropes.size).toBe(0);
});
