import { describe, expect, it } from 'vitest';
import { lagLevel } from './lagLevel';

describe('lagLevel', () => {
  it('stays quiet while the link is fine and rounds a slow one to 50 ms', () => {
    expect(lagLevel(null)).toBeNull();
    expect(lagLevel(40)).toBeNull();
    expect(lagLevel(349)).toBeNull();
    expect(lagLevel(350)).toBe(350);
    expect(lagLevel(612)).toBe(600);
  });
});
