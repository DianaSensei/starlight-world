import { describe, expect, it } from 'vitest';
import type { VillageState } from '@starlight/sim/village';
import { applyPresenceDelta, applyStateDelta, parseCaps } from './delta';

const base = () => ({ gameMs: 10, gold: 5, npcs: { mira: { hearts: 1 }, tam: { hearts: 2 } }, plots: [{ id: 'a' }] }) as unknown as VillageState;

describe('applyStateDelta', () => {
  it('sets top-level fields and entries inside object fields, sharing what did not change', () => {
    const s = base();
    const next = applyStateDelta(s, [[['gameMs'], 20], [['npcs', 'mira'], { hearts: 3 }]]) as unknown as ReturnType<typeof base> & Record<string, any>;
    expect(next).not.toBeNull();
    expect(next.gameMs).toBe(20);
    expect(next.npcs).toEqual({ mira: { hearts: 3 }, tam: { hearts: 2 } });
    expect(next.npcs.tam).toBe((s as any).npcs.tam);
    expect(next.plots).toBe((s as any).plots);
    // The old state is left as it was.
    expect((s as any).npcs.mira).toEqual({ hearts: 1 });
    expect((s as any).gameMs).toBe(10);
  });

  it('deletes fields and entries', () => {
    const next = applyStateDelta(base(), [], [['gold'], ['npcs', 'tam']]) as any;
    expect('gold' in next).toBe(false);
    expect(next.npcs).toEqual({ mira: { hearts: 1 } });
  });

  it('starts an object field the client does not have yet', () => {
    const next = applyStateDelta(base(), [[['clues', 'well'], true]]) as any;
    expect(next.clues).toEqual({ well: true });
  });

  it('refuses a path into a field that is not an object, and prototype keys', () => {
    expect(applyStateDelta(base(), [[['plots', '0'], {}]])).toBeNull();
    expect(applyStateDelta(base(), [[['gold', 'x'], 1]])).toBeNull();
    expect(applyStateDelta(base(), [[['__proto__'], { polluted: true }]])).toBeNull();
    expect(applyStateDelta(base(), [[['npcs', '__proto__'], { polluted: true }]])).toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe('applyPresenceDelta', () => {
  it('adds, moves and drops players, and keeps a name it was told once', () => {
    const seen = new Map();
    expect(applyPresenceDelta(seen, [['b', 1, 2, 'Bình'], ['c', 3, 4, 'Chi']])).toEqual([
      { id: 'b', name: 'Bình', x: 1, y: 2 },
      { id: 'c', name: 'Chi', x: 3, y: 4 },
    ]);
    expect(applyPresenceDelta(seen, [['b', 1.5, 2]], ['c'])).toEqual([{ id: 'b', name: 'Bình', x: 1.5, y: 2 }]);
  });
});

describe('parseCaps', () => {
  it('keeps known capabilities, drops unknown ones and refuses odd shapes', () => {
    expect(parseCaps(['delta', 'future', 'delta'])).toEqual(['delta']);
    expect(parseCaps([])).toEqual([]);
    expect(parseCaps('delta')).toBeNull();
    expect(parseCaps([1])).toBeNull();
    expect(parseCaps(new Array(9).fill('delta'))).toBeNull();
    expect(parseCaps(['x'.repeat(25)])).toBeNull();
  });
});
