import RAPIER from '@dimforge/rapier3d-compat';
import { Builder, gridCentre, idleInput, type Player } from '@starlight/sim';
import { beforeAll, expect, it, test } from 'vitest';
import { Host } from './host';

beforeAll(() => RAPIER.init());

/** Somebody on a table a metre and a half over the market square; the keys go down and up at moments between the steps of the world. */
function scene(): { p: Player; key: (jump: boolean, mx?: number) => void; run: (secs: number, each?: (t: number) => void) => void; y: () => number; hops: () => number } {
  const host = new Host(RAPIER, 3, true);
  const peer = host.join(() => {}, 'An', 1);
  if (typeof peer === 'string') throw new Error(peer);
  const w = host.game.world;
  const p = w.players.get(peer.id)!;
  const b = new Builder();
  b.box('foundation', 0, 0, 0, 8, 2, 8);
  b.con.id = w.id();
  b.con.pos = gridCentre(20, 6, 84);
  w.rebuild(b.con);
  p.body.setTranslation({ x: 12, y: 5.4, z: 44 }, true);
  const y = (): number => p.body.translation().y;
  let hops = 0;
  let was = 0;
  const run = (secs: number, each?: (t: number) => void): void => {
    for (let i = 0; i < Math.round(secs * 60); i++) {
      each?.(i / 60);
      host.advance(1 / 60);
      const v = p.body.linvel().y;
      if (v > 5 && was < 4) hops++;
      was = v;
    }
  };
  run(1);
  return { p, run, y, hops: () => hops, key: (jump, mx = 0) => host.receive(peer.id, { t: 'input', input: { ...idleInput(), jump, mx, run: true } }) };
}
const TOP = 4.5 + 0.62;

it('hops for a tap that is over before the world has moved', () => {
  const { key, run, y, hops } = scene();
  expect(y()).toBeCloseTo(TOP, 1);
  key(true);
  key(false);
  run(0.2);
  expect(y()).toBeGreaterThan(TOP + 0.6);
  run(1);
  expect(hops()).toBe(1);
});

test.each([[0.08, true], [0.25, false]])('a tap %s s before the feet are down counts: %s', (before, counts) => {
  const { p, key, run, hops } = scene();
  key(true);
  key(false);
  let down = 0;
  run(1, (t) => (down ||= t > 0.2 && p.grounded ? t : 0));
  expect(hops()).toBe(1);
  key(true);
  key(false);
  run(1, (t) => {
    // A finger holds the key for some 50 ms.
    if (Math.abs(t - (down - before)) < 0.008) key(true);
    if (Math.abs(t - (down - before + 0.05)) < 0.008) key(false);
  });
  expect(hops()).toBe(counts ? 3 : 2);
});

test.each([[0.07, true], [0.15, false]])('a tap %s s after the edge counts: %s', (after, counts) => {
  const { p, key, run, y, hops } = scene();
  key(false, 1);
  let edge = -1;
  let top = 0;
  run(1.2, (t) => {
    if (edge < 0 && t > 0.1 && !p.grounded) edge = t;
    if (edge > 0 && Math.abs(t - edge - after) < 0.008) {
      key(true, 1);
      key(false, 1);
    }
    if (edge > 0) top = Math.max(top, y());
  });
  expect(edge).toBeGreaterThan(0);
  expect(hops()).toBe(counts ? 1 : 0);
  if (counts) expect(top).toBeGreaterThan(TOP + 0.6);
});
