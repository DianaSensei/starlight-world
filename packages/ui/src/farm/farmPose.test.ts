import { describe, expect, it } from 'vitest';
import { farmPose } from './farmPose';

describe('farmPose', () => {
  it('swings the hoe only to till', () => {
    expect(farmPose('till')).toBe('dig');
    for (const k of ['plant', 'water', 'harvest', 'fertilize'] as const) expect(farmPose(k)).toBe('pick');
  });
});
