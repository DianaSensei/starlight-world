import { expect, test } from 'vitest';
import { Bot } from './bots';
import { drive, find, v3 } from './testkit';

test('the crane lowers its jaw, takes 70 kg, swings it right and sets it down', async () => {
  const b = await Bot.at('heavy');
  b.g.sandbox = true;
  b.go(-72, 3.7, 40);
  const c = b.stamp('crane', -70, 3, 44);
  const n = c.parts.length;
  b.sit(c);
  b.run(1);
  const w = b.g.world;
  const jaw = w.machines.get(c.id)!.posOf(find(c, 'clamp'));
  const load = w.itemBody(w.spawnItem('heavy', v3(jaw.x, 3.5, jaw.z)).id)!;
  const step = (secs: number, d: Parameters<typeof drive>[1]): void => {
    drive(b.me, d);
    b.run(secs);
  };
  step(2, { fwd: -1 });
  step(0.5, { fwd: -1, act: 1 });
  step(2, { act: 1 });
  expect(load.translation().y).toBeGreaterThan(4.5);
  step(3, { act: 1, turn: 1 });
  step(1, { act: 1 });
  // The brake holds the arm still once the key is up.
  expect(Math.hypot(load.linvel().x, load.linvel().z)).toBeLessThan(0.1);
  const at = load.translation();
  // The seat looks along +X, so right is +Z.
  expect(at.z - jaw.z).toBeGreaterThan(2);
  step(2, { act: 1, fwd: -1 });
  step(0.5, { fwd: -1 });
  step(2, {});
  expect(load.translation().y).toBeLessThan(3.4);
  expect(w.machines.get(c.id)!.posOf(find(c, 'clamp')).y).toBeGreaterThan(5);
  expect(c.parts.length).toBe(n);
}, 30000);
