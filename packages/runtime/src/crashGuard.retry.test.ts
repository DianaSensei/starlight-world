import { describe, expect, it } from 'vitest';
import { DEATH_WINDOW_MS, markLive, resetGuard, retryDelayMs, startGuard, type GuardStore } from './crashGuard';

const mem = (): GuardStore => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};

describe('crash guard recovery', () => {
  it('two deaths put the start in 2D and say when it ends by itself', () => {
    const s = mem();
    startGuard(s, 0);
    markLive(s, 0);
    startGuard(s, 1000); // first death
    markLive(s, 1000);
    const g = startGuard(s, 2000); // second death
    expect(g.safe).toBe(true);
    // the guard lifts once the older death (t=1000... the second-newest) leaves the window
    expect(retryDelayMs(s, 2000)).toBe(1000 + DEATH_WINDOW_MS - 2000 + 1000);
    expect(retryDelayMs(s, 1000 + DEATH_WINDOW_MS + 1)).toBeNull(); // already lifted
  });
  it('no wait when not in 2D, and a reset forgets everything', () => {
    const s = mem();
    startGuard(s, 0);
    markLive(s, 0);
    startGuard(s, 10);
    expect(retryDelayMs(s, 10)).toBeNull();
    markLive(s, 20);
    startGuard(s, 30);
    resetGuard(s);
    expect(startGuard(s, 40).safe).toBe(false);
  });
});
