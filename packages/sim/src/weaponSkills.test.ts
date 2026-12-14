import { describe, expect, it } from 'vitest';
import { CONTENT as C, WEAPON_KINDS, type WeaponKind } from '@starlight/content/content';
import { effectSum, emptyCombat, normalizeBars, passivesOf, skillFits, weaponKind } from './combat';
import { act, newVillage, parseVillage, type VillageState } from './village';
import { buildVillage } from './world/world';

const W = buildVillage();
const fresh = (): VillageState => newVillage(C, W.parcels, 7, 1_000, W.nodes);
const must = (s: VillageState, a: Parameters<typeof act>[1]): VillageState => {
  const r = act(s, a, C);
  if (!r.ok) throw new Error(r.reason);
  return r.state;
};
const give = (s: VillageState, key: string): VillageState => ({ ...s, items: { ...s.items, [key]: 1 } });
const SKILLS = Object.entries(C.combat.skills);

describe('weapon skills (content)', () => {
  it('every skill belongs to one weapon type or to any, and the bare-handed basics need nothing', () => {
    for (const [id, sk] of SKILLS) {
      expect(sk.weapon === 'any' || WEAPON_KINDS.includes(sk.weapon), id).toBe(true);
      if (sk.innate) expect(Object.keys(sk.needs), id).toHaveLength(0);
    }
    const innate = SKILLS.filter(([, sk]) => sk.innate).map(([id]) => id);
    expect(innate.length).toBeGreaterThanOrEqual(3);
  });

  it('each of the seven weapon types has at least four skills of its own, and every kind of gear weapon has a type', () => {
    for (const k of WEAPON_KINDS.filter((x) => x !== 'fist')) expect(SKILLS.filter(([, sk]) => sk.weapon === k).length, k).toBeGreaterThanOrEqual(4);
    const types = new Set<string>();
    for (const g of C.goods.values()) if (g.gear?.slot === 'weapon') types.add(g.gear.type!);
    for (const k of WEAPON_KINDS.filter((x) => x !== 'fist')) expect(types.has(k), `a ${k} to hold`).toBe(true);
  });

  it('bows and staves can be bought or made', () => {
    for (const key of ['gear:short_bow', 'gear:hunter_bow', 'gear:apprentice_staff', 'gear:ember_staff']) {
      const made = C.recipes.some((r) => r.output === key);
      const sold = [...C.shops.values()].some((sh) => sh.stock.some((it) => it.item === key));
      expect(made || sold, key).toBe(true);
    }
  });

  it('a skill that needs a target says how far it reaches, and bows and staves reach further than hands', () => {
    for (const id of ['quick_shot', 'snipe', 'fire_bolt']) expect(C.combat.skills[id].range ?? 0, id).toBeGreaterThan(5);
  });
});

describe('weapon skills (rules)', () => {
  it('everyone starts knowing the bare-handed skills, on a bar of their own', () => {
    const s = fresh();
    for (const [id, sk] of SKILLS) if (sk.innate) expect(s.combat.learned).toContain(id);
    expect(s.combat.hotbar.filter(Boolean).length).toBeGreaterThanOrEqual(3);
    expect(weaponKind(s, C)).toBe('fist');
    // The bare-handed skills work without any weapon.
    const r = act({ ...s, stamina: 100 }, { kind: 'useSkill', skill: 'punch_combo' }, C);
    expect(r.ok).toBe(true);
  });

  it('a weapon skill is refused with another weapon in hand, and works with its own', () => {
    let s = fresh();
    s.skills.combat = 400;
    s.gold = 5000;
    s = must(s, { kind: 'learnSkill', skill: 'pin_shot' });
    s.stamina = 100;
    const wrong = act(s, { kind: 'useSkill', skill: 'pin_shot' }, C);
    expect(wrong).toMatchObject({ ok: false, reason: expect.stringContaining('cung') });
    expect(act(s, { kind: 'setHotbar', slot: 5, skill: 'pin_shot' }, C).ok).toBe(false);
    s = must(give(s, 'gear:short_bow'), { kind: 'equip', item: 'gear:short_bow' });
    expect(weaponKind(s, C)).toBe('bow');
    expect(act({ ...s, stamina: 100 }, { kind: 'useSkill', skill: 'pin_shot' }, C).ok).toBe(true);
  });

  it('changing weapon changes the bar, and changing back brings your arrangement back', () => {
    let s = fresh();
    s.skills.combat = 400;
    s.gold = 9000;
    s = must(give(s, 'gear:iron_sword'), { kind: 'equip', item: 'gear:iron_sword' });
    s = must(s, { kind: 'setHotbar', slot: 6, skill: 'power_strike' });
    const swordBar = [...s.combat.hotbar];
    s = must(give(s, 'gear:short_bow'), { kind: 'equip', item: 'gear:short_bow' });
    expect(s.combat.hotbar).not.toContain('power_strike');
    for (const id of s.combat.hotbar) if (id) expect(skillFits(C.combat.skills[id], 'bow'), id).toBe(true);
    s = must(s, { kind: 'unequip', slot: 'weapon' });
    expect(weaponKind(s, C)).toBe('fist');
    s = must(s, { kind: 'equip', item: 'gear:iron_sword' });
    expect(s.combat.hotbar).toEqual(swordBar);
  });

  it('learning a skill for another weapon puts it on that weapon\'s bar', () => {
    let s = fresh();
    s.skills.combat = 400;
    s.gold = 5000;
    s.combat.kills.slime = 10;
    s = must(s, { kind: 'learnSkill', skill: 'whirl' });
    expect(s.combat.hotbar).not.toContain('whirl');
    s = must(give(s, 'gear:iron_sword'), { kind: 'equip', item: 'gear:iron_sword' });
    expect(s.combat.hotbar).toContain('whirl');
  });

  it('every weapon brings a skill of its own, on the first key, even to a bar saved without it', () => {
    for (const k of WEAPON_KINDS.filter((x) => x !== 'fist')) expect(SKILLS.filter(([, sk]) => sk.grip && sk.weapon === k), k).toHaveLength(1);
    const sword = fresh();
    const held = must(give(sword, 'gear:iron_sword'), { kind: 'equip', item: 'gear:iron_sword' });
    expect(held.combat.hotbar[0]).toBe('power_strike');
    const stale = { ...held, combat: { ...held.combat, hotbar: ['guard', null, null, null, null, null, null, null] } };
    expect(parseVillage(JSON.parse(JSON.stringify(stale)), C).combat.hotbar.slice(0, 2)).toEqual(['power_strike', 'guard']);
  });

  it('an old save with one mixed bar is split by weapon, loses nothing and loads the same twice', () => {
    const s = fresh();
    const old = JSON.parse(JSON.stringify(s)) as Record<string, any>;
    old.combat.learned = ['power_strike', 'quake', 'guard'];
    old.combat.hotbar = ['power_strike', 'quake', 'guard', null, null, null, null, null];
    delete old.combat.hotbars;
    const v = parseVillage(old, C);
    expect(v.combat.learned).toEqual(expect.arrayContaining(['power_strike', 'quake', 'guard', 'punch_combo']));
    expect(v.combat.hotbars.sword).toContain('power_strike');
    expect(v.combat.hotbars.hammer).toContain('quake');
    expect(v.combat.hotbar).toContain('guard');
    for (const id of v.combat.hotbar) if (id) expect(skillFits(C.combat.skills[id], 'fist'), id).toBe(true);
    const again = parseVillage(JSON.parse(JSON.stringify(v)), C);
    expect(again.combat).toEqual(v.combat);
  });

  it('normalizing drops skills that do not fit their bar or are not known', () => {
    const c = { ...emptyCombat(C), learned: ['power_strike'], hotbar: ['power_strike', 'quick_shot', 'nope', null, null, null, null, null] };
    const n = normalizeBars(c, 'sword', C);
    expect(n.hotbar).toContain('power_strike');
    expect(n.hotbar).not.toContain('quick_shot');
    expect(n.hotbar).not.toContain('nope');
    expect(n.learned).toContain('guard');
  });
});

describe('passives', () => {
  it('unlock with combat level and add to the stats', () => {
    const s = fresh();
    expect(passivesOf(s, C)).toHaveLength(C.combat.passives.filter((p) => p.level <= 1).length);
    const lv = (n: number): VillageState => ({ ...s, skills: { ...s.skills, combat: C.skills.base * (n - 1) ** 2 } });
    expect(passivesOf(lv(1), C).length).toBeGreaterThanOrEqual(1);
    expect(passivesOf(lv(12), C)).toHaveLength(C.combat.passives.length);
    expect(effectSum(lv(12), 'speed', C)).toBeGreaterThan(effectSum(lv(1), 'speed', C) - 1e-9);
    expect(effectSum(lv(12), 'crit', C)).toBeGreaterThan(effectSum(lv(2), 'crit', C));
  });
});

describe('weapon names', () => {
  it('every weapon type has a name for messages', () => {
    for (const k of WEAPON_KINDS) expect(typeof C.combat.weaponNames[k as WeaponKind]).toBe('string');
  });
});
