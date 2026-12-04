import { describe, expect, it } from 'vitest';
import { newSave } from '@starlight/sim/data/model';
import { MemorySaveRepository } from './memoryRepository';

describe('MemorySaveRepository', () => {
  it('has nothing to load and bumps the revision on save', async () => {
    const r = new MemorySaveRepository();
    expect(await r.load()).toBeNull();
    const s = newSave('A', { x: 1, y: 2 });
    expect((await r.save(s)).revision).toBe(s.revision + 1);
  });
});
