import { describe, expect, it } from 'vitest';
import { CONTENT as C } from '@starlight/content/content';
import { buildVillage, walkable } from './world/world';

const at = (r: (typeof C.residents)[number], h: number) => r.schedule.find(([f, t]) => (f <= t ? h >= f && h < t : h >= f || h < t))?.[2] ?? r.schedule[0][2];

describe('where residents stand', () => {
  const W = buildVillage();
  it('every place is a walkable tile', () => {
    for (const r of C.residents) for (const [k, v] of Object.entries(r.places)) expect(walkable(W, Math.round(v[0]), Math.round(v[1])), `${r.id}.${k}`).toBe(true);
  });
  it('in the village no two residents stand within three tiles of each other at the same hour', () => {
    const village = C.residents.filter((r) => r.places.home[0] < 26);
    const close: string[] = [];
    for (let h = 0; h < 24; h++)
      for (let i = 0; i < village.length; i++)
        for (let j = i + 1; j < village.length; j++) {
          const a = village[i].places[at(village[i], h)];
          const b = village[j].places[at(village[j], h)];
          if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 3) close.push(`${h}h ${village[i].id}+${village[j].id}`);
        }
    expect(close).toEqual([]);
  });
});
