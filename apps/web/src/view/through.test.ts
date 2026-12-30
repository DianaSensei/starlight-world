import { addScaled, BUILDINGS, dot, sub, v3 } from '@starlight/sim';
import { expect, test } from 'vitest';
import { seenOf } from '../gfx/material';
import type { Batches } from './batches';
import { ball, Hiders, WIDE_KINDS } from './hiders';
import { between, WIDE } from './machines';

const eye = v3(0, 3, 0);
const bean = v3(0, 1.8, 4.4);

test('the lens looks through what hides the bean or is right before it, and through nothing else', () => {
  const way = (d: number, side = 0): number => seenOf(addScaled(v3(side, eye.y, 0), v3(0, bean.y - eye.y, bean.z), d), eye, bean);
  for (const d of [0.15, 0.4, 0.6, 0.8]) expect(way(d), `${d} of the way`).toBe(0);
  // The bean itself, what it stands before, and what is well beside the way.
  for (const d of [0.93, 1, 1.4]) expect(way(d), `${d} of the way`).toBe(1);
  for (const side of [1.3, -1.3, 3]) expect(way(0.7, side), `${side} m beside it`).toBe(1);
  // Whatever the lens is about to be in, on any side of it.
  for (const p of [v3(0.3, 3, 0), v3(0, 3.3, 0), v3(0, 3, -0.3)]) expect(seenOf(p, eye, bean)).toBe(0);
  // It comes and goes little by little.
  for (let x = 0; x < 2; x += 0.02) expect(Math.abs(way(0.7, x + 0.02) - way(0.7, x))).toBeLessThan(0.08);
});

test('every part with a corner that is gone is drawn by what can leave it out', () => {
  let n = 0;
  for (let i = 0; i < 40000; i++) {
    const r = (k: number): number => {
      const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
      return v - Math.floor(v);
    };
    const p = v3(r(1) * 8 - 4, r(2) * 8 - 2, r(3) * 12 - 4);
    const wide = [WIDE.grows, WIDE.others, WIDE.bags][i % 3];
    const [a, b] = [r(4) * Math.PI * 2, Math.acos(2 * r(5) - 1)];
    const q = addScaled(p, v3(Math.sin(b) * Math.sin(a), Math.cos(b), Math.sin(b) * Math.cos(a)), wide * r(6));
    // What lies behind the lens is in no picture.
    if (dot(sub(q, eye), sub(bean, eye)) < 0 || seenOf(q, eye, bean) >= 1) continue;
    n++;
    expect(between(p, wide, eye, bean), JSON.stringify([p, q, wide])).toBe(true);
  }
  expect(n).toBeGreaterThan(400);
});

test('a building has the shader that costs more only while one of its kind may be in the way', () => {
  const now = new Map<string, unknown>();
  const town = { paint: (n: string, mat?: unknown) => (mat ? now.set(n, mat) : now.delete(n)) } as unknown as Batches;
  const hiders = new Hiders('through' as never);
  const step = (t: number, at: { x: number; y: number; z: number } | null, k = 1): string[] => {
    hiders.frame(at ? { at: v3(at.x, at.y, at.z), k } : undefined, at ? v3(at.x, at.y + 1, at.z - 4.4) : eye, t, town, town);
    return [...now.keys()];
  };
  for (const kind of WIDE_KINDS) {
    const b = BUILDINGS.find((x) => x.kind === kind)!;
    const { at, wide } = ball(b);
    // Right behind it, and just after that; long after that, and far from everything, it is like any other.
    const t = 100 * (1 + WIDE_KINDS.indexOf(kind));
    expect(step(t, v3(at.x, b.y + 0.6, at.z + wide - 1.2)), kind).toContain(`t_${kind}`);
    expect(step(t + 1, null), kind).toContain(`t_${kind}`);
    expect(step(t + 5, null), kind).toEqual([]);
    expect(step(t + 6, v3(at.x, b.y + 0.6, at.z + wide - 1.2), 0), kind).toEqual([]);
    expect(step(t + 7, v3(at.x, 300, at.z)), kind).toEqual([]);
  }
});
