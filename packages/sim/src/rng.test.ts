import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mulberry32 } from './rng';
import { uidFactory } from './world/items';

describe('rng', () => {
  it('same seed gives the same sequence, different seed differs', () => {
    const a = mulberry32(7), b = mulberry32(7), c = mulberry32(8);
    const sa = Array.from({ length: 5 }, a), sb = Array.from({ length: 5 }, b), sc = Array.from({ length: 5 }, c);
    expect(sa).toEqual(sb);
    expect(sa).not.toEqual(sc);
    expect(sa.every((x) => x >= 0 && x < 1)).toBe(true);
  });

  it('uidFactory is reproducible given clock and rng', () => {
    const mk = () => uidFactory(() => 1000, mulberry32(1));
    const a = mk(), b = mk();
    expect([a(), a()]).toEqual([b(), b()]);
  });
});

describe('sim purity guard', () => {
  it('no ambient Math.random / Date.now in packages/sim (except rng.ts ambientRng)', () => {
    const root = join(__dirname);
    const files: string[] = [];
    const walk = (d: string) => {
      for (const f of readdirSync(d)) {
        const p = join(d, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.tsx?$/.test(f) && !/\.test\.ts$/.test(f)) files.push(p);
      }
    };
    walk(root);
    const bad = files
      .filter((f) => !f.endsWith('rng.ts'))
      .flatMap((f) => readFileSync(f, 'utf8').split('\n').map((l, i) => [f, i + 1, l] as const))
      .filter(([, , l]) => /Math\.random|Date\.now\(/.test(l) && !l.trim().startsWith('*') && !l.trim().startsWith('//'))
      .map(([f, n]) => `${f}:${n}`);
    expect(bad).toEqual([]);
  });
});
