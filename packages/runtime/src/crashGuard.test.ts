import { describe, expect, it } from 'vitest';
import { DEATH_WINDOW_MS, markClean, markLive, startGuard, type GuardStore } from './crashGuard';

const mem = (): GuardStore => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};

describe('3D crash-loop guard', () => {
  it('a clean start and a clean exit never switch 3D off', () => {
    const s = mem();
    for (let i = 0; i < 5; i++) {
      expect(startGuard(s, 1000 * i).safe).toBe(false);
      markLive(s, 1000 * i);
      markClean(s);
    }
  });
  it('one death is tolerated, two in a row switch 3D off for the next start', () => {
    const s = mem();
    expect(startGuard(s, 0).safe).toBe(false);
    markLive(s, 0); // the page dies here: no markClean
    expect(startGuard(s, 60_000).safe).toBe(false); // one death
    markLive(s, 60_000); // dies again
    const third = startGuard(s, 120_000);
    expect(third.safe).toBe(true);
    expect(third.deaths).toBe(2);
  });
  it('old deaths are forgotten', () => {
    const s = mem();
    startGuard(s, 0);
    markLive(s, 0);
    startGuard(s, 1000);
    markLive(s, 1000);
    expect(startGuard(s, 1000 + DEATH_WINDOW_MS + 1).safe).toBe(false);
  });
  it('survives a broken store', () => {
    const bad: GuardStore = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => { throw new Error('x'); } };
    expect(startGuard(bad, 0).safe).toBe(false);
    expect(() => markLive(bad, 0)).not.toThrow();
    expect(() => markClean(bad)).not.toThrow();
  });
});
