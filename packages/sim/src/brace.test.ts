import { expect, test } from 'vitest';
import { Builder } from './builder';
import type { CargoKind } from './cargo';
import { v3, type Vec } from './math';
import { drop, find, makeWorld, run } from './testkit';

/** What is between a bean and the cabin of the raft they stand on, or in its arms. */
interface Scene {
  carried?: CargoKind;
  goods?: CargoKind;
  friend?: boolean;
  cart?: boolean;
  jump?: boolean;
}
/** Out at sea a bean walks against the cabin of its raft for some seconds. How far has the raft gone at most, metres? */
async function leans(secs: number, o: Scene = {}): Promise<number> {
  const w = await makeWorld();
  const b = new Builder(v3());
  b.box('float', 0, 0, 0, 7, 0, 4);
  // Too high to climb over from a cart.
  b.box('wood', 5, 1, 0, 5, o.cart ? 7 : 3, 4);
  b.put('seat', 7, 1, 2, { yaw: 1 });
  const c = drop(w, b.con, -60, 1, -330);
  run(w, 3);
  const at = (): Vec => w.machines.get(c.id)!.posOf(find(c, 'seat'));
  const s = at();
  const spot = (back: number, up: number): Vec => v3(s.x - back, s.y + up, s.z);
  const p = w.addPlayer(1, 'Đậu', 1);
  p.body.setTranslation(spot(2.6, 0.8), true);
  if (o.carried) w.hold(p, w.spawnItem(o.carried, spot(2, 1)).id);
  if (o.goods) w.spawnItem(o.goods, spot(1.75, 0.6));
  if (o.friend) w.addPlayer(2, 'Bạn', 1).body.setTranslation(spot(1.5, 0.8), true);
  if (o.cart) {
    const cart = new Builder(v3());
    cart.box('wood', 0, 1, 0, 0, 1, 2);
    for (const z of [0, 2]) cart.put('wheel', 0, 0, z);
    drop(w, cart.con, Math.round((s.x - 1.75) * 2), Math.round(s.y * 2) + 1, Math.round(s.z * 2) - 1);
  }
  run(w, 1);
  const a = at();
  let most = 0;
  p.input.mx = 1;
  p.input.jump = !!o.jump;
  run(w, secs, () => (most = Math.max(most, Math.hypot(at().x - a.x, at().z - a.z))));
  expect(p.swim, 'still aboard').toBe(false);
  return most;
}

test('nobody drives the raft they stand on by walking against its cabin', async () => {
  expect(await leans(5)).toBeLessThan(0.1);
  expect(await leans(5, { carried: 'crate' })).toBeLessThan(0.4);
  expect(await leans(5, { jump: true })).toBeLessThan(0.1);
});

test('nor by pushing goods, a friend or a cart against it', async () => {
  for (const o of [{ goods: 'crate' }, { goods: 'pig' }, { goods: 'heavy' }, { friend: true }, { cart: true }] satisfies Scene[]) expect(await leans(5, o), JSON.stringify(o)).toBeLessThan(0.4);
});
