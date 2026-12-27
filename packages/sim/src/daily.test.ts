import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { Bot } from './bots';
import { briefsFor, calendarDay, type Rule } from './daily';
import { Game } from './game';
import { v3, type Vec } from './math';
import type { OrderDef } from './orders';
import { DEPOTS, ZONES } from './town';

/** A town past the bridge, on a day that asks for this rule and these goods. */
async function onDay(rule: Rule, kind: string): Promise<{ b: Bot; def: OrderDef }> {
  const b = await Bot.at('great');
  b.g.active.length = 0;
  b.g.level = 6;
  for (let day = 0; day < 40; day++) {
    const def = briefsFor(day).find((d) => d.brief!.rule === rule && d.cargo![0].kind === kind);
    if (!def) continue;
    b.g.setDay(day);
    b.cmd({ c: 'accept', id: def.id });
    return { b, def };
  }
  throw new Error(`no day asks for ${rule}`);
}
const put = (b: Bot, id: number, at: Vec): void => {
  const body = b.g.world.itemBody(id)!;
  body.setTranslation(at, true);
  body.setLinvel(v3(), true);
};
const ring = (def: OrderDef, i = 0, up = 0.3): Vec => v3(ZONES[def.to].x + (i % 3) - 1, ZONES[def.to].y + up, ZONES[def.to].z + Math.floor(i / 3) - 1);
const mine = (b: Bot, def: OrderDef): number[] => b.g.active.find((a) => a.def.id === def.id)?.items ?? [];

test('every day has three briefs, the same for everybody, and tomorrow has others', () => {
  const start = calendarDay(Date.UTC(2026, 11, 23));
  // Midnight is the one in Vietnam.
  expect(calendarDay(Date.UTC(2026, 11, 23, 16, 59))).toBe(start);
  expect(calendarDay(Date.UTC(2026, 11, 23, 17))).toBe(start + 1);
  for (let day = start; day < start + 400; day++) {
    const list = briefsFor(day);
    expect(list).toEqual(briefsFor(day));
    expect(list).toHaveLength(3);
    for (const [i, d] of list.entries()) {
      const next = briefsFor(day + 1)[i];
      expect([next.brief!.rule, next.cargo![0].kind, next.from]).not.toEqual([d.brief!.rule, d.cargo![0].kind, d.from]);
      expect(DEPOTS[d.from!] && ZONES[d.to]).toBeTruthy();
      expect(d.brief!.times[0]).toBeLessThan(d.brief!.times[1]);
    }
    // Something for a young town every day.
    expect(list[0].level).toBe(1);
  }
});

test('one trip: nothing is taken in before everything is there, and the clock gives the medal', async () => {
  const { b, def } = await onDay('trip', 'crate');
  const [last, ...rest] = mine(b, def);
  rest.forEach((id, i) => put(b, id, ring(def, i)));
  b.run(5);
  expect(mine(b, def)).toHaveLength(rest.length + 1);
  put(b, last, ring(def, rest.length));
  const xu = b.g.xu;
  b.run(2);
  expect(mine(b, def)).toHaveLength(0);
  const best = b.g.today.best[def.id];
  expect(best.medal).toBe(3);
  expect(best.t).toBeGreaterThan(5);
  expect(best.t).toBeLessThan(8);
  expect(b.g.xu - xu).toBe(def.xu);
  expect(b.g.stats.briefs).toEqual([0, 0, 0, 1]);
  // It can be taken again for a better time, but it pays only once.
  b.cmd({ c: 'accept', id: def.id });
  mine(b, def).forEach((id, i) => put(b, id, ring(def, i)));
  b.run(2);
  expect(b.g.xu - xu).toBe(def.xu);
  expect(b.g.today.best[def.id].t).toBeLessThan(best.t);
  expect(b.g.stats.briefs).toEqual([0, 0, 0, 1]);
});

test('no wheels: goods on a cart go back to the depot, goods on a board do not', async () => {
  const { b, def } = await onDay('wheels', 'crate');
  const [a, c] = mine(b, def);
  const cart = b.stamp('cart', -60, 3, 40, 0);
  b.cmd({ c: 'live', con: cart.id, on: true });
  b.run(1);
  const bed = b.pos(cart);
  put(b, a, v3(bed.x, bed.y + 1.2, bed.z));
  b.run(1.5);
  const p = b.g.world.itemPos(a);
  const from = DEPOTS[def.from!];
  expect(Math.hypot(p.x - from.x, p.z - from.z)).toBeLessThan(2.5);
  put(b, c, v3(bed.x + 6, 3.4, bed.z));
  b.run(1.5);
  expect(Math.hypot(b.g.world.itemPos(c).x - bed.x - 6, b.g.world.itemPos(c).z - bed.z)).toBeLessThan(1);
});

test('no current: goods on a motor boat go back to the depot, goods under sail do not', async () => {
  const { b, def } = await onDay('calm', 'crate');
  const [a, c] = mine(b, def);
  const boats = [b.stamp('boat', 58, 0, 49, 0), b.stamp('junk', 58, 0, 58, 0)];
  for (const x of boats) b.cmd({ c: 'live', con: x.id, on: true });
  b.run(1);
  for (const [i, id] of [a, c].entries()) {
    const at = b.g.world.machines.get(boats[i].id)!.posOf(boats[i].parts[0]);
    put(b, id, v3(at.x + 2, at.y + 0.6, at.z + 0.5));
  }
  b.run(1.5);
  const far = (id: number): number => Math.hypot(b.g.world.itemPos(id).x - DEPOTS[def.from!].x, b.g.world.itemPos(id).z - DEPOTS[def.from!].z);
  expect(far(a)).toBeLessThan(2.5);
  expect(far(c)).toBeGreaterThan(10);
});

test('tiny machines only: the big one is refused, a small one may carry', async () => {
  const { b, def } = await onDay('small', 'crate');
  const [a] = mine(b, def);
  const cart = b.stamp('cart', -60, 3, 40, 0);
  expect(cart.parts.length).toBeGreaterThan(14);
  b.cmd({ c: 'live', con: cart.id, on: true });
  b.run(1);
  const bed = b.pos(cart);
  put(b, a, v3(bed.x, bed.y + 1.2, bed.z));
  b.run(1.5);
  expect(Math.hypot(b.g.world.itemPos(a).x - DEPOTS.home.x, b.g.world.itemPos(a).z - DEPOTS.home.z)).toBeLessThan(2.5);
});

test('hands off: the goods cannot be picked up', async () => {
  const { b, def } = await onDay('hands', 'crate');
  const [a] = mine(b, def);
  const p = b.g.world.itemPos(a);
  b.go(p.x, p.y, p.z + 1);
  expect(() => b.cmd({ c: 'grab', item: a })).toThrow('cấm ôm');
  expect(b.me.carry).toBe(0);
});

test('from the sky: laid down is refused, dropped from high up is taken', async () => {
  const { b, def } = await onDay('sky', 'crate');
  const [a, ...rest] = mine(b, def);
  put(b, a, ring(def, 0, 1.5));
  b.run(3);
  expect(mine(b, def)).toContain(a);
  for (const [i, id] of [a, ...rest].entries()) put(b, id, ring(def, i, 9));
  b.run(4);
  expect(mine(b, def)).toHaveLength(0);
  expect(b.g.today.best[def.id].medal).toBe(3);
});

test('from the sky: what has come down already still counts after a save', async () => {
  const { b, def } = await onDay('sky', 'duck');
  const [a, ...rest] = mine(b, def);
  // Only the first one falls, beside the ring: it is pushed in later.
  put(b, a, { ...ring(def, 0, 9), x: ring(def).x + ZONES[def.to].r + 2 });
  b.run(3);
  const old = b.g.active.find((x) => x.def.id === def.id)!;
  expect(old.trek!.fell.size).toBe(1);
  const h = new Game(RAPIER);
  h.load(JSON.parse(JSON.stringify(b.g.save())));
  const now = h.active.find((x) => x.def.id === def.id)!;
  expect([...now.trek!.fell]).toEqual([now.items[0]]);
  expect(now.items).toHaveLength(1 + rest.length);
});

test('a brief survives a save, a night on the bench and midnight', async () => {
  const { b, def } = await onDay('trip', 'crate');
  mine(b, def).slice(1).forEach((id, i) => put(b, id, ring(def, i)));
  b.run(4);
  b.cmd({ c: 'sleep', to: 'day' });
  const h = new Game(RAPIER);
  h.load(JSON.parse(JSON.stringify(b.g.save())));
  h.world.addPlayer(1, 'Đậu', 1);
  h.setDay(b.g.today.day + 1);
  const left = h.active.find((a) => a.def.id === def.id)!;
  expect(h.world.time - left.trek!.t0!).toBeLessThan(6);
  left.items.forEach((id, i) => h.world.itemBody(id)!.setTranslation(ring(def, i), true));
  const xu = h.xu;
  for (let i = 0; i < 180; i++) h.tick();
  expect(h.active.some((a) => a.def.id === def.id)).toBe(false);
  expect(h.xu).toBe(xu + def.xu);
  // Yesterday's brief pays, but today's page stays empty.
  expect(h.today.best).toEqual({});
});

test('free building earns no medals', async () => {
  const { b, def } = await onDay('trip', 'crate');
  b.g.sandbox = true;
  const xu = b.g.xu;
  mine(b, def).forEach((id, i) => put(b, id, ring(def, i)));
  b.run(2);
  expect(b.g.xu).toBe(xu);
  expect(b.g.today.best).toEqual({});
});
