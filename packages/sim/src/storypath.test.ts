import { describe, expect, it } from 'vitest';
import { CONTENT as C } from '@starlight/content/content';
import type { DialogueDef } from '@starlight/content/content';
import { zoneWhen } from './world/monsters';

/**
 * Soft-lock guards for the story path: a step the story waits on must stay possible whatever the player chose
 * before (faction, answers they skipped).
 */

/** Does every way through the conversation (that is not walked away from) hand out this clue? */
function alwaysGrants(d: DialogueDef, clue: string): boolean {
  const memo = new Map<string, boolean>();
  const walk = (id: string, seen: Set<string>): boolean => {
    if (memo.has(id)) return memo.get(id)!;
    if (seen.has(id)) return true; // a loop back is not a way out
    seen.add(id);
    const ok = d.nodes[id].choices.filter((c) => !c.leave).every((c) => !!c.reward?.clues?.includes(clue) || (c.next !== undefined && walk(c.next, seen)));
    seen.delete(id);
    memo.set(id, ok);
    return ok;
  };
  return walk(d.start, new Set());
}

describe('story path: nothing the main chapters wait on can be missed', () => {
  it('a clue a story puzzle asks for comes from a puzzle or from a conversation that cannot be skipped past it', () => {
    const atSteps = new Set(C.chapters.flatMap((c) => c.steps.map((s) => `${c.id}/${s.id}`)));
    const missing: string[] = [];
    for (const p of C.puzzles) {
      if (!p.at || !atSteps.has(p.at)) continue;
      for (const clue of p.requires?.clues ?? []) {
        const fromPuzzle = C.puzzles.some((q) => q.reward?.clues?.includes(clue));
        const fromScene = C.dialogues.some((d) => d.at && alwaysGrants(d, clue));
        if (!fromPuzzle && !fromScene) missing.push(`${p.id} needs ${clue}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('every faction can find the enemies a defeat step asks for', () => {
    const order = C.chapters.flatMap((c) => c.steps.map((s) => ({ id: `${c.id}/${s.id}`, step: s })));
    const bad: string[] = [];
    order.forEach(({ id, step }, i) => {
      const mob = step.check.defeat;
      if (!mob) return;
      const flags: Record<string, string> = {};
      for (const prev of order.slice(0, i)) if (prev.step.check.flag) flags[prev.step.check.flag] = 'yes';
      for (const faction of [undefined, 'dl', 'gh', 'hk', 'ht']) {
        const f = faction ? { ...flags, faction } : flags;
        if (!C.combat.zones.some((z) => z.monster === mob && zoneWhen(z.when, f))) bad.push(`${id}: ${mob} never spawns for ${faction ?? 'no faction'}`);
      }
    });
    expect(bad).toEqual([]);
  });

  it('the patrol that breaks the pillars comes for a Church member only until the prophecy is read', () => {
    const z = C.combat.zones.find((x) => x.id === 'pillar-breakers')!;
    expect(zoneWhen(z.when, { faction: 'gh', stone_told: 'yes' })).toBe(true);
    expect(zoneWhen(z.when, { faction: 'gh' })).toBe(false);
    expect(zoneWhen(z.when, { faction: 'gh', stone_told: 'yes', prophecy_1: 'yes' })).toBe(false);
    expect(zoneWhen(z.when, { faction: 'dl', stone_told: 'yes' })).toBe(false);
  });
});

describe('story path: faction scenes only mention what the player has seen', () => {
  const gate: Record<string, string> = { dl_s1: 'body_found', dl_s2: 'second_body', gh_s2: 'lab_seen', hk_s2: 'neris_met', hk_s3: 'body_found', ht_s3: 'body_found' };
  it.each(Object.entries(gate))('%s waits for %s', (id, flag) => {
    expect(C.dialogueById.get(id)!.when?.flag).toBe(flag);
  });
});
