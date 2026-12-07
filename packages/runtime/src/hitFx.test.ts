import { describe, expect, it } from 'vitest';
import { CombatFx } from './combatFx';
import { hitFx, monsterHitStyle, WEAPON_HIT } from './hitFx';

describe('hit effects', () => {
  const sig = (style: Parameters<typeof hitFx>[3]['style']) => {
    const fx = new CombatFx();
    hitFx(fx, { x: 5, y: 5 }, { x: 3, y: 5 }, { style, color: '#ff0000' });
    return JSON.stringify([(fx as any).rings.length, (fx as any).streaks.length, (fx as any).sparks.length]);
  };
  it('each style draws something different', () => {
    const all = (['slash', 'blunt', 'pierce', 'magic', 'claw'] as const).map(sig);
    expect(new Set(all).size).toBe(5);
  });
  it('every weapon kind has a style', () => {
    for (const w of ['fist', 'sword', 'dagger', 'hammer', 'spear', 'bow', 'staff']) expect(WEAPON_HIT[w]).toBeTruthy();
  });
  it('maps monster attacks to styles', () => {
    expect(monsterHitStyle('slam')).toBe('blunt');
    expect(monsterHitStyle('bolt')).toBe('magic');
    expect(monsterHitStyle('swing')).toBe('claw');
  });
});
