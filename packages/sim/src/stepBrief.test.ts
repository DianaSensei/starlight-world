import { describe, expect, it } from 'vitest';
import { CONTENT as C } from '@starlight/content/content';
import { stepBrief } from './quests';
import { newVillage } from './village';
import { buildVillage } from './world/world';

const W = buildVillage();
const fresh = () => newVillage(C, W.parcels, 7, 1_000, W.nodes);

describe('stepBrief', () => {
  it('describes every story step without throwing, with a kind and (for talk/give) the resident by name', () => {
    const v = fresh();
    for (const ch of C.chapters) {
      for (const step of ch.steps) {
        const b = stepBrief(v, step, ch.id, C);
        expect(b?.kind).toBeTruthy();
        if (b?.who) expect(['talk', 'give']).toContain(b.kind);
        if (b?.need) expect(b.need.qty).toBeGreaterThan(0);
      }
    }
  });
  it('null for no step', () => {
    expect(stepBrief(fresh(), null, 'x', C)).toBeNull();
  });
});
