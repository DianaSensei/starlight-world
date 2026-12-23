import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { FINDS } from './journal';
import { SNAPS } from './snaps';

test('the book and the rules know the same discoveries, each with a hint and a picture', () => {
  const here = new URL('.', import.meta.url);
  const rules = readdirSync(here).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts')).map((f) => readFileSync(new URL(f, here), 'utf8')).join('\n');
  const made = new Set([...rules.matchAll(/\.discover\('(\w+)'/g)].map((m) => m[1]).concat(Object.keys(SNAPS).map((k) => `snap_${k}`)));
  expect(FINDS.map((f) => f.id).sort()).toEqual([...made].sort());
  for (const f of FINDS) {
    expect(existsSync(new URL(`../../../apps/web/public/icons/${f.icon}.webp`, here)), f.icon).toBe(true);
    expect(f.hint.length, f.id).toBeGreaterThan(15);
    expect(f.xu, f.id).toBeGreaterThan(0);
  }
});
