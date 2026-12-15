import { describe, expect, it } from 'vitest';
import { CONTENT } from '@starlight/content/content';
import { buildVillage } from '@starlight/sim/world/world';
import { stepNpcs } from './npcMotion';

const C = CONTENT;
/** Lira works 6–12, sells at the market 12–14 and goes home at 19. */
const at = (hour: number) => ((hour - C.rules.time.startHour) * C.rules.time.dayRealMinutes * 60_000) / 24;
const far = { x: -100, y: -100 };

describe('residents after a jump of the clock', () => {
  it('stand at their new place instead of walking across the map', () => {
    const world = buildVillage();
    const lira = world.npcs.find((n) => n.id === 'lira')!;
    stepNpcs(world, C, at(8), far, 0.1);
    expect([lira.x, lira.y]).toEqual(C.residentById.get('lira')!.places.work);
    // A skip of several hours: she is home already, not setting off from work.
    stepNpcs(world, C, at(20), far, 0.1);
    expect([lira.x, lira.y]).toEqual(C.residentById.get('lira')!.places.home);
    expect(lira.path?.length ?? 0).toBe(0);
  });

  it('still walk when their place changes within the hour', () => {
    const world = buildVillage();
    const lira = world.npcs.find((n) => n.id === 'lira')!;
    stepNpcs(world, C, at(11.8), far, 0.1);
    stepNpcs(world, C, at(12.1), far, 0.1);
    expect(lira.path?.length ?? 0).toBeGreaterThan(0);
    expect([lira.x, lira.y]).not.toEqual(C.residentById.get('lira')!.places.market);
  });
});
