import { expect, test } from 'vitest';
import { Builder } from './builder';
import { Bot } from './bots';
import { v3 } from './math';
import { drop } from './testkit';

/** A row of tubes on a foundation: every one stands by itself, without a wire. */
function tubes(n: number): Builder {
  const b = new Builder(v3());
  for (let i = 0; i < n; i++) {
    b.put('foundation', i, 0, 0);
    b.put('firework', i, 1, 0, { dir: 2 });
  }
  return b;
}

test('the night the great lantern is lit every loaded tube in the town goes off by itself, once, and no two at the same time', async () => {
  const b = await Bot.at('great');
  const w = b.g.world;
  const c = drop(w, tubes(6).con, -140, 6, 70);
  const parts = c.parts.filter((p) => p.kind === 'firework');
  parts[0].used = true;
  b.run(2);
  expect(parts.filter((p) => p.used).length).toBe(1);
  const shots: number[] = [];
  b.g.finish(b.g.active[0]);
  const t0 = w.time;
  let spent = 1;
  b.run(30, () => {
    const n = parts.filter((p) => p.used).length;
    expect(n - spent, 'at once').toBeLessThan(2);
    if (n > spent) shots.push(w.time);
    spent = n;
  });
  expect(b.g.done).toContain('great');
  expect(shots.length).toBe(5);
  expect(Math.min(...shots) - t0).toBeGreaterThan(5);
  expect(shots.slice(1).every((t, i) => t - shots[i] > 0.3)).toBe(true);
  expect(parts.every((p) => p.used)).toBe(true);
});

test('hundreds of them are through in half a minute, and one that was taken down meanwhile is no trouble', async () => {
  const b = await Bot.at('great');
  const w = b.g.world;
  const a = drop(w, tubes(40).con, -170, 6, 70);
  const c = drop(w, tubes(40).con, -170, 6, 74);
  b.run(1);
  b.g.finish(b.g.active[0]);
  b.run(6);
  w.removeConstruct(c.id);
  b.run(22);
  expect(a.parts.filter((p) => p.kind === 'firework').every((p) => p.used)).toBe(true);
});
