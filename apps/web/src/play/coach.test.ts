import type { Mirror } from '@starlight/net';
import { Ashore, Terrain, v3 } from '@starlight/sim';
import { expect, test } from 'vitest';
import { Coach } from './coach';

const way = new Ashore(new Terrain());
/** A town with one bean in it, as much of it as the coach looks at. */
function town(): { m: Mirror; me: { swim: boolean; dive: boolean; track: { p: ReturnType<typeof v3> } } } {
  const me = { swim: false, dive: false, track: { p: v3(-40, 3.7, 40) } };
  const t = { sandbox: false, orders: [], offers: [], done: ['first', 'bridge', 'cart'], level: 4, found: [], bag: {}, stats: { briefs: 1 } };
  return { m: { town: t, players: new Map([[1, me]]), you: 1, cons: new Map(), items: new Map() } as unknown as Mirror, me };
}

test('whoever falls into the canal is shown the ramp, and only until it knows the way', () => {
  const { m, me } = town();
  const c = new Coach({ touch: false }, way);
  let now = 100;
  /** Lets some seconds go by and tells which signs there are. */
  const pass = (s: number): string[] => {
    for (const end = now + s; now < end; now += 0.1) c.say(m, [], now);
    return c.signs.map((x) => x.text);
  };
  const seen: number[] = [];
  expect(pass(3)).toEqual([]);
  for (let round = 0; round < 6; round++) {
    [me.swim, me.track.p] = [true, v3(-28, 0, 40)];
    expect(pass(1)).toEqual([]);
    seen.push(pass(2).length);
    if (round === 0) {
      expect(c.signs[0].text).toMatch(/^Lên bờ \d+ m$/);
      expect(c.signs[0].p.z).toBeLessThan(38);
      expect(c.say(m, [], now)?.[0]).toMatch(/Lên bờ/);
      // Out of the way while it dives.
      [me.swim, me.dive] = [false, true];
      expect(pass(3)).toEqual([]);
      [me.swim, me.dive] = [true, false];
      expect(pass(0.5)).toHaveLength(1);
    }
    [me.swim, me.track.p] = [false, v3(-36, 3.7, 30)];
    expect(pass(2)).toEqual([]);
  }
  expect(seen).toEqual([1, 1, 1, 1, 0, 0]);
});

test('far out at sea it says nothing: there one swims back to the boat', () => {
  const { m, me } = town();
  const c = new Coach({ touch: false }, way);
  [me.swim, me.track.p] = [true, v3(185, 0, 120)];
  for (let now = 10; now < 14; now += 0.1) c.say(m, [], now);
  expect(c.signs).toEqual([]);
});
