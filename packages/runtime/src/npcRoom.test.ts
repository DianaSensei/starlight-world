import { describe, expect, it } from 'vitest';
import { buildVillage } from '@starlight/sim/world/world';
import { BODY_GAP, giveRoom } from './npcMotion';

describe('figures give each other room', () => {
  const world = buildVillage();
  const clear = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y) >= BODY_GAP - 1e-3;

  it('steps out of someone it walks into', () => {
    const other = { x: 12, y: 12 };
    const me = { x: 12.2, y: 12 };
    expect(giveRoom(world, me, [other])).toBe(true);
    expect(clear(me, other)).toBe(true);
  });

  it('parts two that stand on the same spot', () => {
    const me = { x: 12, y: 12 };
    giveRoom(world, me, [{ x: 12, y: 12 }]);
    expect(clear(me, { x: 12, y: 12 })).toBe(true);
  });

  it('leaves alone someone already apart', () => {
    const me = { x: 13, y: 12 };
    expect(giveRoom(world, me, [{ x: 12, y: 12 }])).toBe(false);
    expect(me).toEqual({ x: 13, y: 12 });
  });
});
