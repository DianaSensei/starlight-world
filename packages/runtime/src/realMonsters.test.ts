import { describe, expect, it, vi } from 'vitest';

// The rig builder pulls in inlined GLB imports that vitest cannot parse; these tests never build a figure.
vi.mock('./rigged', () => ({ buildRig: () => null }));
vi.mock('./stillRig', () => ({ buildStatic: () => null, buildBeast: () => null }));

import type { Anim } from './chars3d';
import { REAL_MONSTERS, monsterClip, monsterKey } from './realMonsters';

const all = () => true;
const anim = (o: Partial<Anim>): Anim => ({ time: 1, moving: false, phase: 0, speed: 1, ...o });

describe('boss models', () => {
  it('only the bosses with a model get one, and nothing is ready before its file loads', () => {
    expect(Object.keys(REAL_MONSTERS)).toEqual(['ember_eater', 'bog_matron', 'crag_titan', 'cinder_lord', 'frost_queen', 'slime_king', 'ember_drake', 'alpha_wolf']);
    expect(monsterKey('wolf')).toBe('code');
    expect(monsterKey('crag_titan')).toBe('code');
  });
  it('picks a clip for each thing a monster does', () => {
    expect(monsterClip(anim({ state: 'dead' }), all)).toMatchObject({ name: 'death', once: true });
    expect(monsterClip(anim({ state: 'stagger' }), all)).toMatchObject({ name: 'hit', once: true });
    expect(monsterClip(anim({ state: 'windup', atk: 'slam' }), all)).toMatchObject({ name: 'skillQuake', once: true, key: 'atk:slam' });
    expect(monsterClip(anim({ state: 'act', atk: 'slam' }), all).key).toBe('atk:slam');
    expect(monsterClip(anim({ state: 'chase', moving: true }), all)).toEqual({ name: 'run', once: false });
    expect(monsterClip(anim({ state: 'idle' }), all)).toEqual({ name: 'combatIdle', once: false });
  });
  it('falls back to the second clip when the first is missing', () => {
    expect(monsterClip(anim({ state: 'act', atk: 'bolt' }), (c) => c === 'staffCast').name).toBe('staffCast');
  });
});
