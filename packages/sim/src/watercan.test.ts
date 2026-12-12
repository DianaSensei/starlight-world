import { describe, expect, it } from 'vitest';
import { CONTENT as C } from '@starlight/content/content';
import { act, newVillage, tileAt, type Action, type VillageState } from './village';
import { canCapacity, canLeft } from './watercan';

// Same plot the main sim tests farm on: tiles (6..9, 14..17).
const PLOT = { x0: 6, y0: 14, w: 4, h: 4 };
const fresh = (): VillageState => newVillage(C, [{ id: 'home', ...PLOT, starter: true }], 9, 1_000, []);

const must = (s: VillageState, a: Action): VillageState => {
  const r = act(s, a, C);
  if (!r.ok) throw new Error(r.reason);
  return r.state;
};

/** A planted tile that is not wet yet (the first day may be rainy, which waters everything). */
const planted = (x: number, y: number, from: VillageState): VillageState => {
  let s = must(from, { kind: 'till', x, y });
  s = must(s, { kind: 'plant', x, y, crop: 'wheat' });
  s.plots.forEach((p) => p.tiles.forEach((t) => (t.watered = false)));
  return s;
};

describe('the watering can', () => {
  it('starts full, spends one watering per tile and runs dry', () => {
    const cap = canCapacity(C);
    expect(cap).toBeGreaterThan(0);
    let s = fresh();
    expect(canLeft(s, C)).toBe(cap);
    s = planted(6, 14, s);
    s = must(s, { kind: 'water', x: 6, y: 14 });
    expect(canLeft(s, C)).toBe(cap - 1);
    expect(tileAt(s, 6, 14)!.watered).toBe(true);

    s = planted(7, 14, s);
    s.can = 0;
    const r = act(s, { kind: 'water', x: 7, y: 14 }, C);
    expect(r).toMatchObject({ ok: false });
    expect(tileAt(s, 7, 14)!.watered).toBe(false);
  });

  it('a refused watering costs no stamina and leaves the can as it was', () => {
    let s = planted(6, 14, fresh());
    s.can = 0;
    const stamina = s.stamina;
    expect(act(s, { kind: 'water', x: 6, y: 14 }, C).ok).toBe(false);
    expect(s.stamina).toBe(stamina);
    expect(s.can).toBe(0);
  });
});

describe('drawing water', () => {
  it('fills the can at the well that stood from the start, for a little stamina', () => {
    const s0 = fresh();
    s0.can = 1;
    const r = act(s0, { kind: 'drawWater', well: 'prop:well@14,9' }, C);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(canLeft(r.state, C)).toBe(canCapacity(C));
    expect(r.state.stamina).toBe(s0.stamina - C.rules.stamina.drawWater);
    expect(r.events).toContainEqual({ type: 'drewWater', can: canCapacity(C) });
    expect(s0.can).toBe(1); // the old state is untouched
  });

  it('works at a well the player built', () => {
    const s = fresh();
    s.structures.push({ id: 'w1', kind: 'well', x: 7, y: 14 });
    s.can = 0;
    expect(canLeft(must(s, { kind: 'drawWater', well: 'w1' }), C)).toBe(canCapacity(C));
  });

  it('is refused for a full can, a pulled-down well, a non-well and a tired player', () => {
    const s = fresh();
    expect(act(s, { kind: 'drawWater', well: 'prop:well@14,9' }, C)).toMatchObject({ ok: false, reason: 'Bình tưới đã đầy nước.' });

    const low = fresh();
    low.can = 0;
    expect(act({ ...low, removedProps: ['well@14,9'] }, { kind: 'drawWater', well: 'prop:well@14,9' }, C)).toMatchObject({ ok: false });
    expect(act(low, { kind: 'drawWater', well: 'prop:barrel@5,9' }, C)).toMatchObject({ ok: false });
    expect(act(low, { kind: 'drawWater', well: 'nope' }, C)).toMatchObject({ ok: false });
    low.structures.push({ id: 'f1', kind: 'fence', x: 1, y: 1 });
    expect(act(low, { kind: 'drawWater', well: 'f1' }, C)).toMatchObject({ ok: false });
    expect(act({ ...low, stamina: 0 }, { kind: 'drawWater', well: 'prop:well@14,9' }, C)).toMatchObject({ ok: false });
  });
});
