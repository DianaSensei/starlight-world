import { luckAt, STALLS, type Luck } from '@starlight/sim';
import { describe, expect, it } from 'vitest';
import { BURNS, lights, rodAt, stringAt } from './luck';

const hung = (...t: number[]): Luck[] => t.map((at, i) => ({ s: i, up: 1.2 + i * 0.5, t: at }));

describe('luck in front of the stalls', () => {
  it('has a string of crackers that burns down once its lettuce is eaten', () => {
    const luck = hung(100, 0, 0);
    expect(stringAt(luck, 1, 500)).toEqual({ left: 1, burns: false });
    expect(stringAt(luck, 0, 99)).toEqual({ left: 1, burns: false });
    expect(stringAt(luck, 0, 100 + BURNS / 2).left).toBeCloseTo(0.5);
    expect(stringAt(luck, 0, 100 + BURNS / 2).burns).toBe(true);
    expect(stringAt(luck, 0, 100 + BURNS + 1)).toEqual({ left: 0, burns: false });
  });
  it('burns a second string everywhere when all of it is eaten, one stall after the other', () => {
    const luck = hung(100, 200, 300);
    const second = luck.map((_, n) => lights(luck, n)[1]);
    expect([...second].sort((a, b) => a - b)).toEqual(second);
    expect(second[0]).toBeGreaterThan(300);
    // The stall that was eaten last is still busy with its first string then: the next one waits for it, and every string burns to its end.
    luck.forEach((_, n) => {
      const seen = Array.from({ length: 1200 }, (_, i) => stringAt(luck, n, 299.99 + i / 100));
      const starts = seen.filter((s, i) => s.burns && !(seen[i - 1]?.burns)).length;
      expect(starts).toBe(n === 2 ? 2 : 1);
      expect(seen.at(-1)).toEqual({ left: 0, burns: false });
    });
  });
  it('hangs under the tip of a rod that stands beside the counter of its stall', () => {
    STALLS.forEach((b, s) => {
      const l = { s, up: 2.6 };
      const { foot, tip, hook } = rodAt(l);
      const at = luckAt(l);
      expect(Math.hypot(tip.x - at.x, tip.z - at.z)).toBeLessThan(0.01);
      expect(tip.y).toBeGreaterThan(at.y + 0.5);
      expect(foot.y).toBe(b.y);
      expect(Math.hypot(foot.x - b.x, foot.z - b.z)).toBeGreaterThan(1.5);
      expect(hook.y).toBeGreaterThan(foot.y);
      expect(hook.y).toBeLessThan(tip.y);
    });
  });
});
