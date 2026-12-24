import RAPIER from '@dimforge/rapier3d-compat';
import { describe, expect, test } from 'vitest';
import { heartsOf, likingOf, secretOf } from './bonds';
import { REACTIONS } from './chem';
import { FOODS } from './food';
import { Game } from './game';
import { MATS, type MatId } from './materials';
import { FOLKS, RESIDENTS, TASTES, Townsfolk } from './residents';
import type { Player } from './players';
import { loadGame, saveGame } from './save';
import { DAY_SECONDS, offFair, resourceNodes, START_HOUR, Terrain } from './terrain';
import { makeWorld } from './testkit';
import { BUILDINGS, PEOPLE } from './town';
import { Ways } from './ways';
import { climateAt } from './weather';

const terrain = new Terrain();
const nodes = resourceNodes(terrain);
const folk = new Townsfolk(terrain, () => nodes);
/** World time of an hour, 5 to 29, of a day. */
const when = (day: number, h: number): number => ((day * 24 + h - START_HOUR) / 24) * DAY_SECONDS;

describe('days of the residents', () => {
  test('nobody jumps: they walk from place to place, all through a year', () => {
    for (let i = 0; i < RESIDENTS.length; i++) {
      let last = folk.at(i, 0);
      for (let t = 0.5; t < DAY_SECONDS * 5; t += 0.5) {
        const s = folk.at(i, t);
        const moved = Math.hypot(s.x - last.x, s.z - last.z);
        expect(moved, `${RESIDENTS[i].name} at ${t}`).toBeLessThan(1.7);
        last = s;
      }
    }
  });

  test('on a dry day they reach every place before they leave it again; at three at night all are asleep', () => {
    const dry = { kind: 'clear' as const };
    for (let i = 0; i < RESIDENTS.length; i++)
      for (let day = 1; day < 13; day++) {
        const legs = folk.legs(i, day, dry);
        legs.forEach((l, k) => {
          const until = (legs[k + 1]?.from ?? 29) - 0.01;
          const s = folk.at(i, when(day, until), dry);
          expect(s.doing, `${RESIDENTS[i].name}, day ${day}, ${l.from.toFixed(1)} to ${until.toFixed(1)}`).toBe(l.place.doing);
        });
        expect(folk.at(i, when(day, 27)).out).toBe(false);
      }
  });

  test('no way leads through a wall, a stall or a tree', () => {
    const ways = new Ways(terrain, nodes);
    for (let i = 0; i < RESIDENTS.length; i++)
      for (let day = 1; day < 4; day++) {
        const legs = folk.legs(i, day);
        for (let h = 5.01; h < 29; h += 0.02) folk.at(i, when(day, h));
        for (const l of legs) for (const p of l.path!.slice(1, -1)) expect(ways.free(p.x, p.z), `${RESIDENTS[i].name} to ${l.place.x.toFixed(1)}, ${l.place.z.toFixed(1)}`).toBe(true);
        for (const l of legs.slice(1)) expect(l.path!.length, `${RESIDENTS[i].name} finds a way`).toBeGreaterThan(2);
      }
  });

  test('where they stop there is room to stand', () => {
    for (let i = 0; i < RESIDENTS.length; i++)
      for (const { place: p } of folk.legs(i, 2)) {
        if (p.seat || p.doing === 'in') continue;
        const inside = BUILDINGS.filter((b) => {
          // What they stand on is just as high as they are lifted.
          if (!b.half || (p.on && Math.abs(p.on - 2 * b.half[1]) < 1e-6)) return false;
          const x = Math.abs((p.x - b.x) * Math.cos(b.yaw) - (p.z - b.z) * Math.sin(b.yaw));
          const z = Math.abs((p.x - b.x) * Math.sin(b.yaw) + (p.z - b.z) * Math.cos(b.yaw));
          return b.round ? Math.hypot(p.x - b.x, p.z - b.z) < b.half[0] + 0.2 : x < b.half[0] + 0.2 && z < b.half[2] + 0.2;
        });
        expect(inside.map((b) => `${RESIDENTS[i].name}: ${b.kind} ${b.x.toFixed(1)}, ${b.z.toFixed(1)}`)).toEqual([]);
        expect(terrain.at(p.x, p.z)).toBeGreaterThan(0.8);
      }
  });

  test('a thunderstorm sends everybody home, rain only those without a roof', () => {
    // Second day: summer, with a thunderstorm from 13.4 to 16.4.
    const t = when(2, 15.6);
    expect(climateAt(t).kind).toBe('storm');
    expect(RESIDENTS.filter((_, i) => folk.at(i, t).out)).toEqual([]);
    const wet = { kind: 'rain' as const };
    // An hour at which nobody is on the way home.
    const out = RESIDENTS.map((_, i) => folk.at(i, when(1, 20.2), wet)).filter((s) => s.out);
    expect(out.length).toBeGreaterThan(2);
    expect(out.every((s) => s.doing === 'sell' || s.doing === 'sit')).toBe(true);
  });

  test('from the second day on some of them watch the festival, and not all at once leave the market', () => {
    const dry = { kind: 'clear' as const };
    for (let day = 1; day < 9; day++) {
      let most = 0;
      for (let h = 18; h < 20.5; h += 0.1) {
        const at = RESIDENTS.map((_, i) => folk.at(i, when(day, h), dry));
        const fans = at.filter((s) => s.doing === 'watch' && offFair(s.x, s.z) < 0);
        most = Math.max(most, fans.length);
        for (const [k, a] of fans.entries()) for (const b of fans.slice(k + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(1);
        expect(at.filter((s) => s.doing === 'sell').length, `day ${day}, ${h.toFixed(1)}`).toBeGreaterThan(1);
      }
      expect(most, `day ${day}`).toBeGreaterThan(2);
    }
    expect(RESIDENTS.some((_, i) => { const s = folk.at(i, when(0, 19)); return offFair(s.x, s.z) < 0; })).toBe(false);
  });

  test('the market is lively on the first evening', () => {
    expect(RESIDENTS.filter((_, i) => folk.at(i, 5).out).length).toBe(RESIDENTS.length);
  });
});

const newGame = async (): Promise<{ g: Game; p: Player; stand: (x: number, y: number, z: number) => void }> => {
  await makeWorld();
  const g = new Game(RAPIER);
  const p = g.world.addPlayer(1, 'Thử', 1);
  return { g, p, stand: (x, y, z) => p.body.setTranslation({ x, y, z }, true) };
};
describe('friends', () => {
  test('everybody has a taste that can be met', () => {
    for (const f of FOLKS) {
      expect(TASTES[f.name], f.name).toBeDefined();
      for (const m of [...TASTES[f.name].love, ...TASTES[f.name].like, ...TASTES[f.name].no]) expect(MATS[m]).toBeDefined();
    }
  });

  test('presents make friends, once a day, and friends give something back', async () => {
    const { g, p, stand } = await newGame();
    const no = FOLKS.findIndex((f) => f.name === 'Dì Út');
    const go = (): void => {
      const at = g.folk.find(no, g.world.time)!;
      stand(at.x + 1, at.y + 0.7, at.z);
    };
    g.world.time = when(1, 18);
    go();
    g.command(p.id, { c: 'greet', who: no });
    expect(g.bonds['Dì Út'].pts).toBe(1);
    g.bag.hottea = 9;
    const xu = g.xu;
    for (let d = 1; d <= 4; d++) {
      g.world.time = when(d, 18);
      go();
      g.command(p.id, { c: 'present', who: no, mat: 'hottea' });
      g.command(p.id, { c: 'present', who: no, mat: 'hottea' });
      expect(g.bag.hottea).toBe(9 - d);
    }
    expect(heartsOf(g.bonds['Dì Út'])).toBe(3);
    expect(g.bag.coconut).toBe(8);
    expect(g.xu).toBe(xu + 150);
    const s = saveGame(g);
    const other = await newGame();
    loadGame(other.g, JSON.parse(JSON.stringify(s)) as typeof s);
    expect(other.g.bonds['Dì Út'].pts).toBe(13);
  });

  test('from afar, asleep, or with things nobody can use it does not work', async () => {
    const { g, p, stand } = await newGame();
    const no = FOLKS.findIndex((f) => f.name === 'Bé Na');
    g.bag.candy = 1;
    stand(-60, 4, 40);
    g.command(p.id, { c: 'present', who: no, mat: 'candy' });
    g.world.time = when(1, 27);
    stand(12, 4, 60);
    g.command(p.id, { c: 'present', who: no, mat: 'candy' });
    g.command(p.id, { c: 'greet', who: 60 });
    g.command(p.id, { c: 'present', who: 0, mat: 'stone' });
    expect(g.bag.candy).toBe(1);
    expect(g.bonds).toEqual({});
  });

  test('friends tell of recipes the town does not know, each of another one', () => {
    const told = FOLKS.map((_, i) => secretOf(i, ['riceball'])!.id);
    expect(new Set(told).size).toBe(FOLKS.length);
    expect(told).not.toContain('riceball');
    expect(secretOf(3, REACTIONS.map((r) => r.id))).toBeUndefined();
    expect(likingOf('Bé Na', 'candy')).toBe('love');
    expect(Object.keys(FOODS).every((k) => likingOf(PEOPLE[0].name, k as MatId))).toBe(true);
  });
});
