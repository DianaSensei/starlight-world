import { expect, test } from 'vitest';
import { Builder } from './builder';
import { Bot } from './bots';
import type { PartKind } from './parts';
import { LAMP_WATTS } from './lighthouse';
import { v3 } from './math';
import { DAY_SECONDS, hourAt, isletById, onGrid, PADS } from './terrain';
import { drop } from './testkit';
import { BUILDINGS, LIGHTHOUSE } from './town';

const ISLET = isletById('light');
/** A row of parts on foundations, five metres west of the tower. */
function plant(b: Bot, kinds: readonly PartKind[]): void {
  const k = new Builder(v3());
  kinds.forEach((kind, i) => {
    k.put('foundation', 0, 0, i);
    k.put(kind, 0, 1, i);
  });
  drop(b.g.world, k.con, ...([(LIGHTHOUSE.x - 5) * 2, 6, (LIGHTHOUSE.z - kinds.length / 4) * 2] as [number, number, number]).map(Math.round) as [number, number, number]);
}
/** Puts the clock to an hour, always forward. */
function clock(b: Bot, hour: number): void {
  const w = b.g.world;
  w.time += ((((hour - hourAt(w.time)) % 24) + 24) % 24) * (DAY_SECONDS / 24);
}

test('the stairs lead up to the gallery, and nobody knocks their head on it', async () => {
  const b = await Bot.at('great');
  const p = b.me;
  const treads = BUILDINGS.filter((x) => x.kind === 'tread');
  p.body.setTranslation(v3(LIGHTHOUSE.x + 0.1, LIGHTHOUSE.y + 0.8, LIGHTHOUSE.z + 4), true);
  let next = 0;
  let steps = 0;
  b.run(40, () => {
    const at = p.body.translation();
    const t = treads[Math.min(next, treads.length - 1)];
    if (next < treads.length && Math.hypot(t.x - at.x, t.z - at.z) < 0.45 && at.y > t.y) next++;
    const to = next < treads.length ? treads[next] : BUILDINGS.find((x) => x.kind === 'gallery')!;
    const d = Math.hypot(to.x - at.x, to.z - at.z) || 1;
    const go = d > 0.3 ? 1 : 0;
    p.input = { ...p.input, mx: ((to.x - at.x) / d) * go, mz: ((to.z - at.z) / d) * go, run: false };
    steps++;
  });
  expect(steps).toBeGreaterThan(0);
  expect(next, 'treads climbed').toBe(treads.length);
  expect(p.body.translation().y).toBeGreaterThan(LIGHTHOUSE.y + LIGHTHOUSE.floor);
});

test('turbines with batteries keep the lamp burning from dusk to dawn, and the town is paid for it once', async () => {
  const b = await Bot.at('great');
  b.g.world.wish = { season: 1, kind: 'clear' };
  plant(b, ['turbine', 'turbine', 'turbine', 'battery', 'battery']);
  clock(b, 17);
  b.run(4);
  expect(b.g.lamp.lit).toBe(false);
  expect(b.g.lamp.w).toBeGreaterThan(LAMP_WATTS);
  clock(b, 19);
  b.run(12);
  expect(b.g.lamp.lit).toBe(true);
  expect(b.g.found).toContain('lamp');
  const xu = b.g.xu;
  b.run(700, () => undefined);
  expect(hourAt(b.g.world.time)).toBeGreaterThan(6);
  expect(b.g.lamp.lit).toBe(false);
  expect(b.g.stats.lamp).toBe(1);
  expect(b.g.xu).toBe(xu + 30);
}, 60000);

test('a battery alone does not last, and a charging station has no cable out there', async () => {
  const b = await Bot.at('great');
  b.g.world.wish = { season: 1, kind: 'clear' };
  plant(b, ['battery']);
  clock(b, 20);
  b.run(5);
  expect(b.g.lamp.lit).toBe(true);
  b.run(170);
  expect(b.g.lamp).toEqual({ w: 0, wh: 0, lit: false });
  expect(b.g.notes.some((n) => n.text.startsWith('Hải đăng vừa tắt'))).toBe(true);
  plant(b, ['charger']);
  b.run(5);
  expect(b.g.lamp.w).toBe(0);
  expect(onGrid(ISLET.x, ISLET.z)).toBe(false);
  expect(PADS.every((p) => onGrid(p.x, p.z))).toBe(true);
}, 60000);
