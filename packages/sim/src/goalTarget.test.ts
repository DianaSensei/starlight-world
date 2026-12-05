import { describe, expect, it } from 'vitest';
import { CONTENT as C } from '@starlight/content/content';
import { buildVillage } from './world/world';
import { compassWord, goalTarget, questNpc, screenWord } from './quests';
import { rotateDelta } from './world/iso';

const W = buildVillage();
const at = (tutorial: number, chapter = 0, step = 0) => ({ tutorial, story: { chapter, step } });

describe('goal compass', () => {
  it('names the heading in the story\'s own words (+x east, -y north)', () => {
    expect(compassWord(5, 0)).toBe('Đông');
    expect(compassWord(0, -5)).toBe('Bắc');
    expect(compassWord(5, -5)).toBe('Đông Bắc');
    expect(compassWord(-5, 5)).toBe('Tây Nam');
  });
  it('on the first day points at the resident, the home plot and the workstation the step asks for', () => {
    const meet = goalTarget(at(0), W, C)!;
    const ilva = W.npcs.find((n) => n.id === 'healer')!;
    expect(meet).toEqual({ x: ilva.x, y: ilva.y });
    const plant = goalTarget(at(1), W, C)!;
    const home = W.parcels.find((p) => p.id === 'home')!;
    expect(plant).toEqual({ x: home.x0 + home.w / 2, y: home.y0 + home.h / 2 });
    expect(goalTarget(at(2), W, C)).not.toBeNull(); // the carpenter's bench
    expect(goalTarget(at(3), W, C)).not.toBeNull(); // the stove
  });
  it('after the first day points at a place, or at the resident who gives the step', () => {
    const done = C.tutorial.length;
    const gate = C.chapters.findIndex((c) => c.steps.some((s) => s.id === 'gate'));
    const step = C.chapters[gate].steps.findIndex((s) => s.id === 'gate');
    const guard = W.npcs.find((n) => n.id === C.chapters[gate].steps[step].giver)!;
    expect(goalTarget(at(done, gate, step), W, C)).toEqual({ x: guard.x, y: guard.y });
    const place = C.chapters.flatMap((c, ci) => c.steps.map((s, si) => ({ s, ci, si }))).find(({ s }) => s.check.visit)!;
    expect(goalTarget(at(done, place.ci, place.si), W, C)).not.toBeNull();
  });
  it('has no target when the step has no place', () => {
    const build = C.chapters.flatMap((c, ci) => c.steps.map((s, si) => ({ s, ci, si }))).find(({ s }) => s.check.built && !s.giver)!;
    expect(goalTarget(at(C.tutorial.length, build.ci, build.si), W, C)).toBeNull();
  });
});

describe('screenWord', () => {
  it('names the heading as drawn: world south-west is screen left, north-east screen right (default view)', () => {
    expect(screenWord(-5, 5, rotateDelta)).toBe('bên trái');
    expect(screenWord(5, -5, rotateDelta)).toBe('bên phải');
    expect(screenWord(5, 5, rotateDelta)).toBe('phía dưới');
    expect(screenWord(-5, -5, rotateDelta)).toBe('phía trên');
    expect(screenWord(0, -5, rotateDelta)).toBe('phía trên bên phải');
  });
});

describe('quest resident mark', () => {
  it('marks the resident of the tutorial talk step, and no one for a plant step', () => {
    expect(questNpc(at(0), C)).toBe('healer');
    expect(questNpc(at(1), C)).toBeNull();
  });
  it('after the first day names a real resident for every talk or hand-over step', () => {
    const ids = new Set(W.npcs.map((n) => n.id));
    C.chapters.forEach((ch, ci) =>
      ch.steps.forEach((step, si) => {
        const who = questNpc(at(C.tutorial.length, ci, si), C);
        if (who) expect(ids.has(who), `${ch.id}/${step.id} -> ${who}`).toBe(true);
      }),
    );
  });
});
