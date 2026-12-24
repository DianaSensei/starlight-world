import { DRUM_AT } from '@starlight/sim';
import { describe, expect, it } from 'vitest';
import { Band } from './band';

describe('lanterns that go with the drum', () => {
  it('flare with each slow stroke, and stay bright without flicker under a fast hand', () => {
    const at = (every: number): number[] => {
      const b = new Band();
      const seen: number[] = [];
      for (let i = 0; i < 240; i++) {
        const now = 10 + i / 60;
        if (i % Math.round(every * 60) === 0) b.strike(1, now);
        if (i > 60) seen.push(b.glow(DRUM_AT, now));
      }
      return seen;
    };
    expect(Math.min(...at(0.6)) / Math.max(...at(0.6))).toBeLessThan(0.1);
    expect(Math.min(...at(0.15)) / Math.max(...at(0.15))).toBeGreaterThan(0.95);
  });
  it('have two sticks in the hands, one struck after the other, until nobody drums any more', () => {
    const b = new Band();
    expect(b.sticks(1, 5)).toBeUndefined();
    b.strike(1, 5);
    b.strike(1, 5.5);
    const [l, r] = b.sticks(1, 5.52)!;
    expect(Math.min(l, r)).toBeLessThan(0.2);
    expect(Math.max(l, r)).toBeCloseTo(0.75);
    expect(b.sticks(1, 9)).toBeUndefined();
  });
});
