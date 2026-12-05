import { describe, expect, it } from 'vitest';
import { riggedClip } from './riggedClip';
import type { Anim } from './chars3d';

const work = (kind: string): Anim => ({ time: 0, moving: false, phase: 0, speed: 0, pose: { kind, k: 0.3, ang: 0, flip: 1, weapon: 'axe' } }) as unknown as Anim;
const HERO = new Set(['attack', 'heavyAttack', 'shrug', 'idle']);
const WITH_WORK = new Set([...HERO, 'chop', 'mine', 'dig', 'pickUp']);

describe('riggedClip work clips', () => {
  it('uses a clip made for the work when the model has one', () => {
    expect(riggedClip(work('chop'), 'sword', false, (n) => WITH_WORK.has(n)).name).toBe('chop');
    expect(riggedClip(work('mine'), 'sword', false, (n) => WITH_WORK.has(n)).name).toBe('mine');
    expect(riggedClip(work('dig'), 'sword', false, (n) => WITH_WORK.has(n)).name).toBe('dig');
    expect(riggedClip(work('pick'), 'sword', false, (n) => WITH_WORK.has(n)).name).toBe('pickUp');
  });
  it('falls back to the older clips on a model without them', () => {
    const has = (n: string) => HERO.has(n);
    expect(riggedClip(work('chop'), 'sword', false, has).name).toBe('attack');
    expect(riggedClip(work('mine'), 'sword', false, has).name).toBe('heavyAttack');
    expect(riggedClip(work('dig'), 'sword', false, has).name).toBe('heavyAttack');
    expect(riggedClip(work('pick'), 'sword', false, has).name).toBe('shrug');
  });
  it('keeps the combat mapping for fights', () => {
    expect(riggedClip(work('thrust'), 'spear', false).name).toBe('attack');
    expect(riggedClip(work('smash'), 'hammer', false).name).toBe('heavyAttack');
    expect(riggedClip(work('swing'), 'sword', false).name).toBe('swordSlash');
  });
});
