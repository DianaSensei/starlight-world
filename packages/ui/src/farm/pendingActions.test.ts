import { describe, expect, it } from 'vitest';
import { CONTENT as C } from '@starlight/content/content';
import { act, newVillage, type Action } from '@starlight/sim/village';
import { buildVillage } from '@starlight/sim/world/world';
import { PendingActions } from './pendingActions';

const W = buildVillage();
const fresh = () => newVillage(C, W.parcels, 7, 1_000, W.nodes);
const crop = C.crops[0].id;

describe('PendingActions', () => {
  it('keeps an unanswered action on screen when a snapshot from before it arrives', () => {
    const server = fresh();
    const buy: Action = { kind: 'buy', crop, qty: 1 };
    const local = act(server, buy, C);
    if (!local.ok) throw new Error(local.reason);
    const pending = new PendingActions(C);
    pending.add(buy);
    // The tick's snapshot left the server before it read the purchase: the gold spent must not come back.
    expect(pending.over(server).gold).toBe(local.state.gold);
    expect(pending.over(server).items).toEqual(local.state.items);
  });

  it('stops playing an action once the server has answered it', () => {
    const server = fresh();
    const pending = new PendingActions(C);
    const id = pending.add({ kind: 'buy', crop, qty: 1 });
    pending.settle(id);
    expect(pending.size).toBe(0);
    expect(pending.over(server)).toBe(server);
  });

  it('leaves out an action that no longer applies and plays the rest in order', () => {
    const server = { ...fresh(), gold: 0 };
    const pending = new PendingActions(C);
    pending.add({ kind: 'buy', crop, qty: 1 }); // no gold on the server any more: left out
    pending.add({ kind: 'setArea', area: 'nowhere' });
    expect(pending.over(server).gold).toBe(0);
    expect(pending.size).toBe(2);
  });
});
