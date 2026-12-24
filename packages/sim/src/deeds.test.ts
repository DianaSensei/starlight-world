import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, test } from 'vitest';
import { enrol } from './deeds';
import type { Command } from './command';
import { Game } from './game';
import type { Player } from './players';

beforeAll(() => RAPIER.init());

/** Three beans in one yard, the first of them the keeper. */
function town(): { g: Game; an: Player; ba: Player; chi: Player; say: (p: Player, c: Command) => string | undefined } {
  const g = new Game(RAPIER);
  g.sandbox = true;
  const [an, ba, chi] = ['An', 'Ba', 'Chi'].map((n, i) => {
    const p = g.world.addPlayer(i + 1, n, 1);
    p.body.setTranslation({ x: -72 + i, y: 4, z: 30 }, true);
    enrol(g, p, `mark${n}`);
    return p;
  });
  const say = (p: Player, c: Command): string | undefined => {
    g.notes = [];
    g.command(p.id, c);
    return g.notes.find((n) => n.kind === 'bad')?.text;
  };
  return { g, an, ba, chi, say };
}
const block = (x: number, z: number, con = 0): Command => ({ c: 'place', kind: 'foundation', con, x, y: 5, z, dir: 2, yaw: 0, paint: 0 });

test('in a locked town only the maker, their pals and the keeper change a thing', () => {
  const { g, an, ba, chi, say } = town();
  expect(say(ba, block(-150, 50))).toBeUndefined();
  const c = [...g.world.constructs.values()][0];
  const part = c.parts[0].id;
  const paint = (n: number): Command => ({ c: 'paint', con: c.id, part, paint: n });
  expect(c.owner).toBe(2);
  expect(say(chi, paint(1))).toBeUndefined();

  expect(say(ba, { c: 'law', own: true })).toContain('Chỉ chủ phố');
  expect(say(an, { c: 'law', own: true })).toBeUndefined();
  for (const cmd of [paint(2), { c: 'remove', con: c.id, part }, { c: 'scrap', con: c.id }, { c: 'live', con: c.id, on: false }] as Command[]) expect(say(chi, cmd)).toContain('Đồ của Ba');
  expect(c.parts[0].paint).toBe(1);
  expect(say(ba, paint(3)) ?? say(an, paint(4))).toBeUndefined();
  expect(c.parts[0].paint).toBe(4);

  say(ba, { c: 'pal', who: 3, on: true });
  expect(say(chi, paint(5))).toBeUndefined();
  say(ba, { c: 'pal', who: 3, on: false });
  expect(say(chi, paint(6))).toContain('Đồ của Ba');
});

test('building next to a locked thing starts one of your own, and the two never grow together', () => {
  const { g, an, ba, chi, say } = town();
  say(ba, block(-150, 50));
  say(an, { c: 'law', own: true });
  expect(say(chi, block(-149, 50))).toBeUndefined();
  expect([...g.world.constructs.values()].map((c) => [c.owner, c.parts.length])).toEqual([[2, 1], [3, 1]]);
  expect(say(chi, { c: 'sandbox', on: false })).toContain('Chỉ chủ phố');
  // Open again: the next stone joins both.
  say(an, { c: 'law', own: false });
  say(chi, block(-149, 51));
  say(chi, block(-150, 51));
  expect([...g.world.constructs.values()].map((c) => c.parts.length)).toEqual([4]);
});

test('makers and the law are still known after saving', () => {
  const { g, an, ba, say } = town();
  say(ba, block(-150, 50));
  say(an, { c: 'law', own: true });
  const h = new Game(RAPIER);
  h.load(JSON.parse(JSON.stringify(g.save())));
  expect(h.deeds).toEqual(g.deeds);
  expect([...h.world.constructs.values()][0].owner).toBe(2);
  const back = h.world.addPlayer(1, 'Ba Ba', 1);
  enrol(h, back, 'markBa');
  expect(back.folk).toBe(2);
  expect(h.deeds.folk[1].name).toBe('Ba Ba');
});
