import { expect, test } from 'vitest';
import { Bot } from './bots';
import { CRAGS, cragR } from './crags';
import { RACES } from './races';
import { PADS } from './terrain';
import { DEPOTS, ZONES } from './town';

test('crags stand clear of floors, orders and race rings', () => {
  expect(CRAGS.length).toBeGreaterThan(120);
  for (const c of CRAGS) {
    const r = cragR(c);
    for (const p of PADS) expect(Math.hypot(c.x - p.x, c.z - p.z), `${p.id}`).toBeGreaterThan(p.r + r);
    for (const z of [...Object.values(ZONES), ...Object.values(DEPOTS)]) if (Math.abs(z.y - c.y) < 8) expect(Math.hypot(c.x - z.x, c.z - z.z)).toBeGreaterThan(r + 1);
    for (const race of RACES) for (const g of race.rings) expect(Math.hypot(c.x - g.x, c.y - g.y, c.z - g.z), race.id).toBeGreaterThan(race.r + r);
  }
});

test('crags stay where they are, whatever is built after them: towns have houses between them', () => {
  // Only a change that means to move them may change this number.
  let sum = 0;
  for (const c of CRAGS) for (const v of [c.x, c.y, c.z, c.s]) sum = (Math.imul(sum, 31) + Math.round(v * 1000)) | 0;
  expect([CRAGS.length, sum]).toEqual([297, -2069402030]);
});

test('a bean lands on top of a crag, not inside it', async () => {
  const b = await Bot.at('first');
  const c = CRAGS.filter((x) => x.kind === 'moss').sort((x, y) => y.s - x.s)[0];
  b.go(c.x, c.y + 4, c.z);
  let low = Infinity;
  b.run(1.2, () => {
    const p = b.me.body.translation();
    low = Math.min(low, Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z));
  });
  expect(low).toBeGreaterThan(cragR(c));
  expect(low).toBeLessThan(cragR(c) + 1.2);
});
