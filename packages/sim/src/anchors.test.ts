import { describe, expect, it } from 'vitest';
import { CONTENT } from '@starlight/content/content';
import { anchorFor, isInReach } from './anchors';

describe('anchors', () => {
  it('needs no place for self actions', () => {
    expect(anchorFor({ kind: 'eat', key: 'x' }, CONTENT)).toBeNull();
    expect(isInReach(null, 999, 999)).toBe(true);
  });
  it('anchors talking to the resident', () => {
    const a = anchorFor({ kind: 'talk', npc: 'smith' }, CONTENT);
    expect(isInReach(a, 7, 8)).toBe(true);
    expect(isInReach(a, 60, 60)).toBe(false);
  });
  it('an unknown resident is never reachable', () => {
    expect(isInReach(anchorFor({ kind: 'talk', npc: 'nobody' }, CONTENT), 0, 0)).toBe(false);
  });
  it('anchors the shop to the merchant', () => {
    expect(isInReach(anchorFor({ kind: 'buy', crop: 'wheat', qty: 1 }, CONTENT), 14, 13)).toBe(true);
    expect(isInReach(anchorFor({ kind: 'sell', key: 'wheat', qty: 1 }, CONTENT), 70, 148)).toBe(false);
  });
});
