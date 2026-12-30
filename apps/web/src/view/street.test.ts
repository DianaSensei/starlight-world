import { BUILDINGS, DEPOTS, FOLKS, Terrain, ZONES } from '@starlight/sim';
import { expect, test } from 'vitest';
import type { LampSpot } from '../gfx/air';
import type { Batches } from './batches';
import { Street, STREET } from './street';

const land = new Terrain();
const EYE = { x: 0, y: 40, z: 0 };
const STONES = BUILDINGS.filter((b) => b.kind === 'toro').length;

function town(): { street: Street; built: { x: number; z: number }[]; run: (done: string[], night: number, secs: number) => { poles: number; lit: number; spots: LampSpot[] } } {
  const built: { x: number; z: number }[] = [];
  const street = new Street(land, (x, z) => built.some((b) => Math.hypot(b.x - x, b.z - z) < 0.3));
  let poles = 0;
  const b = { lay: (n: string) => void (n === 't_streetlamp' && poles++) } as unknown as Batches;
  let time = 0;
  return {
    street, built,
    run(done, night, secs) {
      let spots: LampSpot[] = [];
      for (let t = 0; t <= secs; t += 1 / 30) {
        poles = 0;
        spots = [];
        street.draw(b, done, 1 / 30, (time += 1 / 30), night, EYE, undefined, spots);
      }
      const lit = spots.filter((s) => s.r === 12).length;
      return { poles, lit, spots };
    },
  };
}

test('no lamp stands in the way: not on a path, not in a house, a store or a place for goods, and not where somebody has their stand', () => {
  expect(STREET.length).toBeGreaterThan(20);
  for (const { x, z } of STREET) {
    const at = `${x.toFixed(1)} ${z.toFixed(1)}`;
    for (const b of BUILDINGS) if (b.half) expect(Math.hypot(b.x - x, b.z - z), `${at} ${b.kind}`).toBeGreaterThan((b.round ? b.half[0] : Math.min(b.half[0], b.half[2])) + 0.35);
    for (const p of FOLKS) expect(Math.hypot(p.x - x, p.z - z), `${at} ${p.name}`).toBeGreaterThan(1.1);
    for (const d of [...Object.values(DEPOTS), ...Object.values(ZONES)]) if (d !== ZONES.market) expect(Math.hypot(d.x - x, d.z - z), `${at} ${JSON.stringify(d)}`).toBeGreaterThan(d.r);
    // The way across the canal, two metres to either side of its middle, and the paths of the yard.
    if (x > -62 && x < -10) expect(Math.abs(z - 40), at).toBeGreaterThan(2.5);
    if (Math.abs(x + 72) < 2.5) expect(Math.abs(z - 40), at).toBeLessThan(0);
    expect(land.at(x, z), at).toBeGreaterThan(2.5);
  }
});

test('the town puts them up once it has learned how, and they mind the time by themselves', () => {
  const t = town();
  expect(t.run(['first', 'cart'], 1, 0.2)).toMatchObject({ poles: 0, lit: 0, spots: [] });
  expect(t.run(['first', 'cart', 'lamps'], 0, 2)).toMatchObject({ poles: STREET.length, lit: 0, spots: [] });
  // At dusk those by the market come on first, at night all of them and the stone lanterns, by day none.
  const { lit } = t.run(['lamps'], 0.3, 2);
  expect(lit).toBeGreaterThan(3);
  expect(lit).toBeLessThan(STREET.length);
  const night = t.run(['lamps'], 1, 2);
  expect(night.lit).toBe(STREET.length);
  expect(night.spots.length).toBe(STREET.length + STONES);
  expect(t.run(['lamps'], 0, 2)).toMatchObject({ poles: STREET.length, lit: 0, spots: [] });
});

test('a lamp makes room for what is built there, and comes back afterwards', () => {
  const t = town();
  t.run(['lamps'], 1, 0.1);
  t.built.push(STREET[4]);
  expect(t.run(['lamps'], 1, 1)).toMatchObject({ poles: STREET.length - 1, lit: STREET.length - 1 });
  t.built.length = 0;
  expect(t.run(['lamps'], 1, 3)).toMatchObject({ poles: STREET.length, lit: STREET.length });
});

test('a town that is opened at night has them burning at once', () => {
  const t = town();
  expect(t.run(['lamps'], 1, 0).lit).toBe(STREET.length);
  t.street.forget();
  expect(t.run([], 1, 0).poles).toBe(0);
});
