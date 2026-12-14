import { describe, expect, it } from 'vitest';
import { CONTENT } from '@starlight/content/content';
import { anchorFor, isInReach } from './anchors';

describe('anchors', () => {
  it('needs no place for self actions', () => {
    expect(anchorFor({ kind: 'eat', key: 'x' }, CONTENT)).toBeNull();
    expect(isInReach(null, 999, 999)).toBe(true);
  });
  it('anchors talking to the resident', () => {
    const a = anchorFor({ kind: 'talk', npc: 'smith' }, CONTENT);
    expect(isInReach(a, 7, 8)).toBe(true);
    expect(isInReach(a, 60, 60)).toBe(false);
  });
  it('an unknown resident is never reachable', () => {
    expect(isInReach(anchorFor({ kind: 'talk', npc: 'nobody' }, CONTENT), 0, 0)).toBe(false);
  });
  it('anchors seed buying to Pell (and the market), selling to the merchant', () => {
    const pell = CONTENT.residents.find((r) => r.id === 'farmer')!.places.work;
    expect(isInReach(anchorFor({ kind: 'buy', crop: 'wheat', qty: 1 }, CONTENT), pell[0], pell[1])).toBe(true);
    expect(isInReach(anchorFor({ kind: 'buy', crop: 'wheat', qty: 1 }, CONTENT), 70, 148)).toBe(false);
  });
  it('spare gear sells from anywhere, as the character sheet offers it', () => {
    const gear = [...CONTENT.goods.entries()].find(([, g]) => g.gear)![0];
    expect(anchorFor({ kind: 'sell', key: gear, qty: 1 }, CONTENT)).toBeNull();
  });
  it('anchors the shop to the merchant', () => {
    expect(isInReach(anchorFor({ kind: 'buy', crop: 'wheat', qty: 1 }, CONTENT), 21, 13)).toBe(true);
    expect(isInReach(anchorFor({ kind: 'sell', key: 'wheat', qty: 1 }, CONTENT), 70, 148)).toBe(false);
  });
  it('a fight must be near the monster\'s zone, a chest near a chest area', () => {
    const z = CONTENT.combat.zones[0];
    const [x0, y0, x1, y1] = z.area;
    const a = anchorFor({ kind: 'defeat', monster: z.monster }, CONTENT);
    expect(isInReach(a, (x0 + x1) / 2, (y0 + y1) / 2)).toBe(true);
    expect(isInReach(a, x1 + 200, y1 + 200)).toBe(false);
    expect(isInReach(anchorFor({ kind: 'hurt', monster: z.monster }, CONTENT), x0 - 3, y0)).toBe(true);
    const c = CONTENT.combat.chests.areas[0].area;
    expect(isInReach(anchorFor({ kind: 'openChest', tier: 'wood' }, CONTENT), c[0], c[1])).toBe(true);
    expect(isInReach(anchorFor({ kind: 'openChest', tier: 'wood' }, CONTENT), c[2] + 200, c[3] + 200)).toBe(false);
  });
});
