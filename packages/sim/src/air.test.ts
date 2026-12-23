import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { airAt, CRATER } from './air';
import { Bot } from './bots';
import { Builder } from './builder';
import { Game } from './game';
import { ON_TOP, raiseLookout } from './lookout';
import { v3 } from './math';
import type { Player } from './players';
import { drop, makeWorld } from './testkit';

async function start(n = 1): Promise<{ g: Game; beans: Player[] }> {
  await makeWorld();
  const g = new Game(RAPIER);
  g.sandbox = true;
  const beans = Array.from({ length: n }, (_, i) => g.world.addPlayer(i + 1, `Đậu ${i + 1}`, 1));
  return { g, beans };
}
const wait = (g: Game, secs: number, each?: () => boolean | void): number => {
  const n = Math.round(secs * 60);
  for (let i = 0; i < n; i++) {
    if (each?.()) return i / 60;
    g.tick();
  }
  return secs;
};
const pos = (p: Player): { x: number; y: number; z: number } => p.body.translation();

test('a bean under its lantern glides from the windy hill to the market', async () => {
  const { g, beans: [p] } = await start();
  p.body.setTranslation(v3(24, 24.7, -51), true);
  wait(g, 0.4);
  Object.assign(p.input, { mx: 0, mz: 1, run: true, jump: true });
  let low = 0;
  const t = wait(g, 40, () => {
    low = Math.min(low, p.body.linvel().y);
    return p.air === 0 && pos(p).z > -44;
  });
  expect(pos(p).z).toBeGreaterThan(25);
  expect(low).toBeGreaterThan(-3.5);
  expect(t).toBeGreaterThan(6);
});

test('letting go of the key closes the lantern, and a load makes it sink faster', async () => {
  const { g, beans: [p] } = await start();
  const fall = (load: boolean): number => {
    p.body.setTranslation(v3(-120, 60, 100), true);
    p.body.setLinvel(v3(), true);
    p.input.jump = false;
    p.air = 1;
    if (load) {
      const it = g.world.spawnItem('crate', v3(-120, 60, 100.8));
      g.command(1, { c: 'grab', item: it.id });
    }
    p.input.jump = true;
    wait(g, 3);
    return p.body.linvel().y;
  };
  const light = fall(false);
  expect(p.glide).toBe(true);
  expect(light).toBeGreaterThan(-3);
  p.input.jump = false;
  wait(g, 0.6);
  expect(p.glide).toBe(false);
  expect(p.body.linvel().y).toBeLessThan(light - 5);
  expect(fall(true)).toBeLessThan(light - 0.4);
});

test('hot air over the crater carries a lantern high above it', async () => {
  const { g, beans: [p] } = await start();
  p.body.setTranslation(v3(CRATER.x, 50, CRATER.z), true);
  p.air = 1;
  p.input.jump = true;
  let top = 0;
  wait(g, 9, () => {
    const at = pos(p);
    // Keeps over the middle, against the wind.
    Object.assign(p.input, { mx: Math.max(-1, Math.min(1, CRATER.x - at.x)), mz: Math.max(-1, Math.min(1, CRATER.z - at.z)) });
    top = Math.max(top, at.y);
  });
  expect(top).toBeGreaterThan(75);
  expect(top).toBeLessThan(CRATER.top);
});

test('a fan that faces down blows a lantern up, and one without power does not', async () => {
  const { g } = await start();
  const w = g.world;
  const b = new Builder();
  b.put('foundation', 0, 0, 0);
  b.put('generator', 1, 0, 0);
  const lever = b.put('lever', -1, 0, 0);
  b.wire(lever, b.put('fan', 0, 1, 0, { dir: 3 }));
  const c = drop(w, b.con, -150, 6, 80);
  wait(g, 0.5);
  const at = w.machines.get(c.id)!.posOf(c.parts.find((x) => x.kind === 'fan')!);
  const still = airAt(w, v3(at.x, at.y + 3, at.z)).y;
  for (const p of c.parts) {
    if (p.kind === 'generator') p.wh = 500;
    if (p.kind === 'lever') p.on = true;
  }
  wait(g, 1);
  expect(airAt(w, v3(at.x, at.y + 3, at.z)).y).toBeGreaterThan(still + 4);
  expect(airAt(w, v3(at.x + 6, at.y + 3, at.z)).y).toBeLessThan(2);
});

test('a curled bean kicks off, and a slope makes it faster than any run', async () => {
  const { g, beans: [p] } = await start();
  p.body.setTranslation(v3(-72, 3.7, 40), true);
  wait(g, 0.4);
  Object.assign(p.input, { mx: 1, mz: 0, roll: true });
  wait(g, 0.2);
  expect(p.body.linvel().x).toBeGreaterThan(8);
  p.input.roll = false;
  p.body.setTranslation(v3(22, 24.7, -51), true);
  p.body.setLinvel(v3(), true);
  Object.assign(p.input, { mx: 0, mz: 1 });
  wait(g, 1);
  p.input.roll = true;
  let top = 0;
  wait(g, 5, () => void (top = Math.max(top, Math.hypot(p.body.linvel().x, p.body.linvel().z))));
  expect(top).toBeGreaterThan(13);
});

test('a rolling bean bowls a friend over', async () => {
  const { g, beans: [a, b] } = await start(2);
  a.body.setTranslation(v3(-76, 3.7, 40), true);
  b.body.setTranslation(v3(-72, 3.7, 40), true);
  wait(g, 0.4);
  Object.assign(a.input, { mx: 1, mz: 0, roll: true });
  let high = 0;
  wait(g, 1.5, () => void (high = Math.max(high, pos(b).y)));
  expect(high).toBeGreaterThan(4.6);
  expect(pos(b).x).toBeGreaterThan(-70);
});

/** Runs off the lookout and holds jump only once the floor is gone, the way most people do it. */
test('the lantern opens at once over a deep drop, but a hop on level ground stays a hop', async () => {
  const b = await Bot.at('first');
  raiseLookout(b.g);
  const { input } = b.me;
  b.go(ON_TOP.x + 0.5, 8.7, ON_TOP.z + 0.4);
  Object.assign(input, { mx: -1, run: true, yaw: -Math.PI / 2 });
  let open = 0;
  b.run(6, () => {
    if (!b.me.grounded) input.jump = true;
    if (b.me.glide && !open) open = b.me.body.translation().y;
    return !!open && b.me.grounded;
  });
  // The middle of a bean on the deck is at 8.6 m.
  expect(open).toBeGreaterThan(8.2);
  expect(b.me.body.translation().x).toBeLessThan(-56);
  Object.assign(input, { mx: 0, run: false, jump: false });
  b.run(0.5);
  input.jump = true;
  b.run(0.2);
  expect(b.me.grounded).toBe(false);
  expect(b.me.glide).toBe(false);
  b.g.world.dispose();
});
