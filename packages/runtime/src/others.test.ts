import { describe, expect, it } from 'vitest';
import { isStepping, otherLook, stepOtherMotion } from './others';

describe('other players: look', () => {
  it('is stable per id and varies between ids', () => {
    expect(otherLook('abc')).toEqual(otherLook('abc'));
    const tunics = new Set(Array.from({ length: 40 }, (_, i) => otherLook(`player-${i}`).tunic));
    expect(tunics.size).toBeGreaterThan(4);
  });
});

describe('other players: walk state', () => {
  it('starts idle, walks when its drawn position moves, and settles when it stops', () => {
    let m = stepOtherMotion(undefined, 10, 10, 0.016);
    expect(isStepping(m)).toBe(false);
    for (let i = 0; i < 30; i++) m = stepOtherMotion(m, 10 + (i + 1) * 0.08, 10, 0.016); // 5 tiles/s
    expect(m.speed).toBeGreaterThan(4);
    expect(isStepping(m)).toBe(true);
    expect(m.phase).toBeGreaterThan(0);
    for (let i = 0; i < 60; i++) m = stepOtherMotion(m, m.x, m.y, 0.016);
    expect(m.speed).toBe(0);
    expect(isStepping(m)).toBe(false); // finished its step
  });

  it('faces the way it moves on screen and keeps facing when it stops', () => {
    let m = stepOtherMotion(undefined, 10, 10, 0.016);
    m = stepOtherMotion(m, 10.2, 10, 0.016);
    const east = m.facing;
    m = stepOtherMotion(m, 10.0, 10, 0.016);
    expect(m.facing).toBe(east === 1 ? -1 : 1);
    const before = m.facing;
    m = stepOtherMotion(m, m.x, m.y, 0.016);
    expect(m.facing).toBe(before);
  });
});
