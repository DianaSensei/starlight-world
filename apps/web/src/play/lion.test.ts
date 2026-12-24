import type { Mirror } from '@starlight/net';
import { lionStand, v3, type LionState, type Vec } from '@starlight/sim';
import { describe, expect, it } from 'vitest';
import { lioning } from './lion';

/** What a player sees who stands there and looks at a place, with these lions out. */
const seen = (me: Vec, at: Vec, out: Partial<LionState>[] = []): ReturnType<typeof lioning> => {
  const players = new Map([1, 2].map((id) => [id, { id, name: `Đậu ${id}`, track: { p: id === 1 ? me : v3(lionStand(0).x + 2, 3.6, lionStand(0).z + 2) } }]));
  return lioning({ you: 1, players, lions: { out, luck: [] } } as unknown as Mirror, me, { pos: v3(me.x, me.y + 1, me.z), dir: v3(at.x - me.x, 0, at.z - me.z) });
};
const [red, gold] = [lionStand(0), lionStand(1)];
const beside = (p: Vec, q: Vec, d: number): Vec => ((l) => v3(p.x + ((q.x - p.x) / l) * d, 3.6, p.z + ((q.z - p.z) / l) * d))(Math.hypot(q.x - p.x, q.z - p.z));

describe('getting into a lion', () => {
  it('means the one that is looked at when both are in reach, and the nearer one from behind', () => {
    const me = beside(red, gold, 1.25);
    expect(seen(me, red)?.cmd).toEqual({ c: 'lion', i: 0 });
    expect(seen(me, gold)?.cmd).toEqual({ c: 'lion', i: 1 });
    const near = beside(gold, red, 0.9);
    expect(seen(near, v3(near.x + (near.z - gold.z), 3.6, near.z - (near.x - gold.x)))?.cmd).toEqual({ c: 'lion', i: 1 });
  });
  it('knows a lion that waits from one that is out and has no tail yet', () => {
    const me = v3(red.x + 1, 3.6, red.z + 1);
    expect(seen(me, red)).toMatchObject({ waits: true, sure: true });
    const friend = v3(red.x + 2, 3.6, red.z + 2);
    expect(seen(me, friend, [{ i: 0, head: 2, tail: 0 }])).toMatchObject({ waits: false, cmd: { c: 'lion', i: 0 } });
    expect(seen(me, friend, [{ i: 0, head: 2, tail: 3 }])).toBeNull();
  });
});
