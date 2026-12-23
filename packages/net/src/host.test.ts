import RAPIER from '@dimforge/rapier3d-compat';
import { FREE_HATS } from '@starlight/sim';
import { expect, test } from 'vitest';
import { Host, MAX_PLAYERS } from './host';

test('beans who arrive get different free hats as long as there are any', async () => {
  await RAPIER.init();
  const h = new Host(RAPIER, 3, true);
  // Colours whose usual hat is the same.
  for (let i = 0; i < MAX_PLAYERS; i++) h.join(() => {}, `Đậu ${i}`, i % 2 ? 3 : 8);
  const hats = [...h.game.world.players.values()].map((p) => p.hat);
  expect(new Set(hats.slice(0, FREE_HATS.length)).size).toBe(FREE_HATS.length);
  for (const hat of hats) expect(FREE_HATS).toContain(hat);
  h.game.world.dispose();
});

test('a new town has the lookout for the first order, a saved one keeps what it had', async () => {
  await RAPIER.init();
  const h = new Host(RAPIER, 3, true);
  expect(h.game.world.constructs.size).toBe(1);
  const con = [...h.game.world.constructs.keys()][0];
  h.game.world.removeConstruct(con);
  const again = new Host(RAPIER, 3, true, h.game.save());
  expect(again.game.world.constructs.size).toBe(0);
  h.game.world.dispose();
  again.game.world.dispose();
});
