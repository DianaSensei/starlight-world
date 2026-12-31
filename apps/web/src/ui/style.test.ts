import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';

const read = (name: string): string => readFileSync(path.join(import.meta.dirname, name), 'utf8');

/** The box of numbers for a rod, a kite or a tank looks the same everywhere, and so does the row of keys. */
const SHARED = new Set(['gauge', 'menu-keys']);

/** The words of a talk once ran out of their box, because the calls in another game had the same class and hung in the middle of the screen. */
test('a class that takes a box out of the flow belongs to one part of the screen alone', () => {
  const css = (read('style.css') + read('touch.css') + read('chart.css') + read('chat.css')).replace(/\/\*[\s\S]*?\*\//g, '');
  const loose = new Set<string>();
  for (const [, heads, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
    if (/position:\s*(absolute|fixed)/.test(body)) for (const h of heads.split(',')) { const m = /^\.([\w-]+)$/.exec(h.trim()); if (m) loose.add(m[1]); }
  expect(loose.size).toBeGreaterThan(20);
  const used = new Map<string, Set<string>>();
  for (const f of readdirSync(import.meta.dirname).filter((n) => n.endsWith('.ts') && !n.endsWith('.test.ts')))
    for (const [, spec] of read(f).matchAll(/\bel(?:<[^>]*>)?\(\s*['`]([\w.-]+)/g)) for (const c of spec.split('.').slice(1)) if (loose.has(c)) used.set(c, (used.get(c) ?? new Set()).add(f));
  expect([...used].filter(([c, files]) => files.size > 1 && !SHARED.has(c)).map(([c, files]) => `${c}: ${[...files].join(', ')}`)).toEqual([]);
});
