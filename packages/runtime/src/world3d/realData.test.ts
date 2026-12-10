import { describe, expect, it } from 'vitest';
import type { Anim } from '../anim';
import { MODELS, REAL_MONSTERS, monsterClip, portraitOf } from './realData';
import { getCharStyle, setCharStyle } from './style';

const all = () => true;
const anim = (o: Partial<Anim>): Anim => ({ time: 1, moving: false, phase: 0, speed: 1, ...o });

describe('boss models', () => {
  it('only the bosses with a model get one', () => {
    expect(Object.keys(REAL_MONSTERS)).toEqual(['ember_eater', 'bog_matron', 'crag_titan', 'cinder_lord', 'frost_queen', 'slime_king', 'ember_drake', 'alpha_wolf']);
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

describe('residents with a realistic model', () => {
  it('knows each resident by id, with a height that is a believable one', () => {
    expect(MODELS.healer).toMatchObject({ file: 'Ilva' });
    for (const [id, m] of Object.entries(MODELS)) {
      expect(m.scale, id).toBeGreaterThan(0.5);
      expect(m.scale, id).toBeLessThan(3.5);
    }
  });
  it('frames a portrait for them and for nobody else', () => {
    expect(portraitOf('healer')).toMatchObject({ file: 'Ilva', down: 0.17 });
    expect(portraitOf('zeph')).toMatchObject({ file: 'ZephSeed', half: 0.6 });
    expect(portraitOf('hen')).toBeNull();
  });
});

describe('character style', () => {
  it('defaults to realistic and can be switched to chibi', () => {
    expect(getCharStyle()).toBe('real');
    setCharStyle('chibi');
    expect(getCharStyle()).toBe('chibi');
    setCharStyle('real');
    expect(getCharStyle()).toBe('real');
  });
});
