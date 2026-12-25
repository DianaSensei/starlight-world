import { expect, test } from 'vitest';
import { Mirror } from './mirror';

const DT = 1 / 60;
/** Something that goes 6 m/s, told `rate` times a second and up to `shaky` seconds late, shown 60 times a second. Tells the largest and the smallest step of a picture, as shares of the usual one. */
function steps(rate: number, shaky: number, pull: number, rest = 0): { most: number; least: number; behind: number } {
  const m = new Mirror();
  let n = 0;
  let came = 0;
  let seed = 11;
  const mail: { at: number; time: number }[] = [];
  for (let i = 1; i < rate * 12; i++) {
    seed = (seed * 16807) % 2147483647;
    mail.push({ at: Math.max(mail.at(-1)?.at ?? 0, i / rate + 0.01 + (seed / 2147483647) * shaky), time: i / rate });
  }
  const got: number[] = [];
  let was = 0;
  let behind = 0;
  for (let i = 1; i < 60 * 10; i++) {
    const now = i * DT + (i > 300 ? rest : 0);
    while (mail[n] && mail[n].at <= now) {
      const { at, time } = mail[n++];
      m.take({ t: 'snap', time, bodies: [], items: [], gauges: [], players: [[1, time * 6, 0, 0, 0, 0, 1, 0, 0, 0, 0]] });
      came = at;
    }
    m.frame(DT, 0.135 - Math.min(0.1, now - came), pull);
    const { x } = m.players.get(1)?.track.p ?? { x: 0 };
    if (i > 240 && i !== 301) got.push((x - was) / (6 * DT));
    was = x;
    behind = now - x / 6;
  }
  return { most: Math.max(...got), least: Math.min(...got), behind };
}

test('what goes evenly is shown going evenly, though the news of it comes in 20 uneven portions a second', () => {
  const { most, least, behind } = steps(20, 0.012, 1.6);
  expect(most).toBeLessThan(1.05);
  expect(least).toBeGreaterThan(0.95);
  // And not much later than it has to be.
  expect(behind).toBeLessThan(0.18);
});

test('after a pause of the page the shown time leaps to where it belongs and goes on evenly', () => {
  const { most, least, behind } = steps(20, 0.012, 1.6, 2);
  expect(most).toBeLessThan(1.05);
  expect(least).toBeGreaterThan(0.95);
  expect(behind).toBeLessThan(0.18);
});

test('a machine in a new copy of the town is never taken for the one of the old copy', () => {
  const con = { t: 'con', con: { id: 7, parts: [], wires: [], live: true, name: '', owner: 0 }, bodies: [] } as const;
  const revs = [new Mirror(), new Mirror()].map((m) => {
    m.take(structuredClone(con) as unknown as Parameters<Mirror['take']>[0]);
    return m.cons.get(7)!.rev;
  });
  expect(revs[0]).not.toBe(revs[1]);
});
