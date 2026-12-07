import { describe, expect, it } from 'vitest';
import { CONTENT } from '@starlight/content/content';
import { riggedClip } from './riggedClip';
import { BASIC_ATTACK, SKILL_LOOK } from './skillLook';
import type { Anim } from './chars3d';

describe('clips follow the skill and the weapon', () => {
  const hero = new Set(['attack', 'block', 'blockHit', 'heavyAttack', 'swordSlash', 'kick', 'jump', 'point', 'prayer', 'sprint', 'shrug', 'idle', 'walk', 'run']);
  const big = new Set([...hero, 'skillQuake', 'skillStorm', 'skillWave', 'skillBlast', 'skillPowerUp', 'skillProjectile', 'skillThunderClap', 'spearThrust', 'staffCast', 'bowShoot', 'castBuff', 'castChannel', 'castHeal', 'axeAttack', 'dodgeBack', 'stoneThrow']);
  const play = (skill: string | undefined, weapon: string, kind = 'swing', flip: 1 | -1 = 1) => ({ time: 0, moving: false, phase: 0, speed: 0, pose: { kind, k: 0, ang: 0, flip, weapon, skill } }) as unknown as Anim;

  it('every skill has a look, and every look finds a clip on both the small and the large clip set', () => {
    for (const id of Object.keys(CONTENT.combat.skills)) expect(SKILL_LOOK[id], id).toBeTruthy();
    for (const [id, l] of Object.entries(SKILL_LOOK)) {
      expect(l.clips.some((c) => hero.has(c)), `${id} on the hero's own clips`).toBe(true);
      expect(riggedClip(play(id, 'sword'), 'sword', false, (n) => hero.has(n)).dur).toBe(l.dur);
    }
  });

  it('with the larger clip set a skill uses its own clip; skills differ from one another', () => {
    expect(riggedClip(play('quake', 'hammer', 'smash'), 'hammer', false, (n) => big.has(n)).name).toBe('skillQuake');
    expect(riggedClip(play('quick_shot', 'bow', 'thrust'), 'bow', false, (n) => big.has(n)).name).toBe('bowShoot');
    expect(riggedClip(play('mend', 'staff', 'cast'), 'staff', false, (n) => big.has(n)).name).toBe('castHeal');
    const names = new Set(Object.keys(SKILL_LOOK).map((id) => riggedClip(play(id, 'sword'), 'sword', false, (n) => big.has(n)).name));
    expect(names.size).toBeGreaterThanOrEqual(14);
  });

  it('an ordinary attack follows the weapon, and a fist chain alternates punch and kick', () => {
    expect(riggedClip(play(undefined, 'spear', 'thrust'), 'spear', false, (n) => big.has(n)).name).toBe('spearThrust');
    expect(riggedClip(play(undefined, 'bow', 'swing'), 'bow', false, (n) => big.has(n)).name).toBe('bowShoot');
    expect(riggedClip(play(undefined, 'fist', 'swing', 1), 'fist', false, (n) => big.has(n)).name).toBe('attack');
    expect(riggedClip(play(undefined, 'fist', 'swing', -1), 'fist', false, (n) => big.has(n)).name).toBe('kick');
    for (const w of Object.keys(BASIC_ATTACK)) expect(riggedClip(play(undefined, w, 'swing'), w, false, (n) => hero.has(n)).name.length, w).toBeGreaterThan(0);
  });
});

describe('every skill draws its own effects', async () => {
  const { SKILL_FX, FxQueue, playSkillFx } = await import('./skillFx');
  const { CombatFx } = await import('./combatFx');
  /** The calls a skill makes on the effects (primitive, colour), including the ones queued for later. */
  const record = (id: string): string[] => {
    const log: string[] = [];
    const fx = new Proxy(new CombatFx(), {
      get: (t, k: string) => (['ring', 'arc', 'wave', 'streak', 'burst', 'pop', 'kick'].includes(k) ? (...a: unknown[]) => void log.push(`${k}:${a.filter((x) => typeof x === 'string').join('')}:${typeof a[1] === 'number' ? Math.round(a[1] as number) : ''}`) : (t as never)[k]),
      set: (t, k: string, v) => ((t as never)[k] = v, true),
    });
    const q = new FxQueue();
    const ok = playSkillFx(id, { fx: fx as never, q, p: { x: 10, y: 10 }, t: { x: 12, y: 10 }, u: { x: 1, y: 0 }, r: 3 });
    expect(ok, id).toBe(true);
    q.update(2);
    return log;
  };

  it('has a look for each skill, and each look makes something', () => {
    for (const id of Object.keys(CONTENT.combat.skills)) {
      expect(SKILL_FX[id], id).toBeTruthy();
      expect(record(id).length, id).toBeGreaterThan(0);
    }
  });

  it('no two skills draw the same thing', () => {
    const seen = new Map<string, string>();
    for (const id of Object.keys(CONTENT.combat.skills)) {
      const sig = record(id).join('|');
      expect(seen.get(sig), `${id} looks like ${seen.get(sig)}`).toBeUndefined();
      seen.set(sig, id);
    }
  });
});
