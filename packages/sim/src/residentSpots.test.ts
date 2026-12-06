import { describe, expect, it } from 'vitest';
import { CONTENT as C } from '@starlight/content/content';
import { buildVillage, walkable } from './world/world';

const at = (r: (typeof C.residents)[number], h: number) => r.schedule.find(([f, t]) => (f <= t ? h >= f && h < t : h >= f || h < t))?.[2] ?? r.schedule[0][2];

describe('where residents stand', () => {
  const W = buildVillage();
  it('every place is a walkable tile', () => {
    for (const r of C.residents) for (const [k, v] of Object.entries(r.places)) expect(walkable(W, Math.round(v[0]), Math.round(v[1])), `${r.id}.${k}`).toBe(true);
  });
  it('in the village no two residents stand within four tiles of each other at the same hour', () => {
    const village = C.residents.filter((r) => r.places.home[0] < 26);
    const close: string[] = [];
    for (let h = 0; h < 24; h++)
      for (let i = 0; i < village.length; i++)
        for (let j = i + 1; j < village.length; j++) {
          const a = village[i].places[at(village[i], h)];
          const b = village[j].places[at(village[j], h)];
          if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 4) close.push(`${h}h ${village[i].id}+${village[j].id}`);
        }
    expect(close).toEqual([]);
  });
  it('the village residents are spread over the whole village strip, not clustered in the core', () => {
    const village = C.residents.filter((r) => r.places.home[0] < 26);
    const ys = village.flatMap((r) => Object.values(r.places).map((p) => p[1]));
    expect(Math.max(...ys)).toBeGreaterThan(40);
    // Their daily route (home, work, market) stays short enough to walk.
    for (const r of village) {
      const p = r.places;
      for (const [a, b] of [[p.home, p.work], [p.work, p.market], [p.home, p.market]]) expect(Math.hypot(a[0] - b[0], a[1] - b[1]), r.id).toBeLessThan(40);
    }
  });
});
