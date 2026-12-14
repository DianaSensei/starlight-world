import { describe, expect, it } from 'vitest';
import { CONTENT as C } from '@starlight/content/content';
import { act, newVillage, type VillageState } from './village';
import { buildVillage } from './world/world';
import { applyWorldState, canBuildAt } from './world/building';

describe('turning what is built by quarters', () => {
  const W = buildVillage();
  const fresh = (): VillageState => {
    const s = newVillage(C, W.parcels, 7, 1_000, W.nodes);
    s.gold = 9000;
    s.items['mat:plank'] = 60;
    s.items['mat:fence'] = 30;
    s.items['res:stone'] = 30;
    for (const [k, n] of Object.entries(C.building.buildables.sawmill.cost)) if (k !== 'gold') s.items[k] = n * 3;
    return s;
  };
  const spot = (() => {
    const v = fresh();
    for (let y = 3; y < 40; y++) for (let x = 3; x < 22; x++) if (canBuildAt(W, v, 'sawmill', x, y).ok && canBuildAt(W, v, 'sawmill', x, y, 1).ok) return { x, y };
    throw new Error('no room');
  })();

  it('swaps width and height, in the check, the saved structure and the map', () => {
    const b = C.building.buildables.sawmill;
    expect(b.w).not.toBe(b.h);
    let s = fresh();
    const r = act(s, { kind: 'build', what: 'sawmill', x: spot.x, y: spot.y, rot: 1 }, C);
    expect(r.ok).toBe(true);
    if (r.ok) s = r.state;
    expect(s.structures[0].r).toBe(1);
    applyWorldState(W, s);
    const p = W.structures[0];
    expect([p.w, p.h]).toEqual([b.h, b.w]);
    // The turned footprint blocks its tiles; the unturned corner beyond it stays free.
    expect(W.blocked[spot.y + b.w - 1][spot.x + b.h - 1]).toBe(true);
  });

  it('keeps the way a square thing faces, wrapping after a full circle', () => {
    for (const [rot, saved] of [[1, 1], [2, 2], [3, 3], [4, undefined], [7, 3]] as const) {
      const r = act(fresh(), { kind: 'build', what: 'fence', x: spot.x, y: spot.y, rot }, C);
      expect(r.ok && r.state.structures[0].r).toBe(saved);
    }
    const s = fresh();
    s.structures = [{ id: 'fence-old', kind: 'fence', x: spot.x, y: spot.y, r: true as unknown as number }];
    applyWorldState(W, s);
    expect(W.structures[0].turn).toBe(1); // a save from before kept `true`
  });

  it('turns a pen too', () => {
    const s = fresh();
    for (const [k, n] of Object.entries(C.penById.get('coop')!.build)) if (k !== 'gold') s.items[k] = n;
    const at = (() => {
      for (let y = 3; y < 40; y++) for (let x = 3; x < 22; x++) if (canBuildAt(W, s, 'coop', x, y).ok) return { x, y };
      throw new Error('no room');
    })();
    const r = act(s, { kind: 'build', what: 'coop', x: at.x, y: at.y, rot: 2 }, C);
    expect(r.ok && r.state.pens.coop.r).toBe(2);
    if (r.ok) applyWorldState(W, r.state);
    expect(W.props.find((p) => p.id === 'coop')!.turn).toBe(2);
  });
});
