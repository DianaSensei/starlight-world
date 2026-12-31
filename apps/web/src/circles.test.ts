import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';

const ROOT = import.meta.dirname;
const FILES = readdirSync(ROOT, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts') && !/\.(test|d)\.ts$/.test(f));

/** The files a file needs before it can run. Types are gone by then. */
function needs(file: string): string[] {
  const code = readFileSync(path.join(ROOT, file), 'utf8');
  return [...code.matchAll(/^(?:import|export)\s+(?!type\b)([^;]*?)from\s+'(\.[^']+)'/gms)].flatMap(([, names, from]) => {
    const list = /\{([\s\S]*)\}/.exec(names)?.[1].split(',').map((n) => n.trim()).filter(Boolean);
    const other = `${path.join(path.dirname(file), from)}.ts`;
    return (list?.length && list.every((n) => n.startsWith('type '))) || !FILES.includes(other) ? [] : [other];
  });
}

/** Two files that need each other run in the order the page happens to ask for them: the page once stood at its cover for good, and every other test passed. */
test('no two files need each other', () => {
  const circles: string[] = [];
  const done = new Set<string>();
  const walk = (file: string, way: string[]): void => {
    if (way.includes(file)) return void circles.push([...way.slice(way.indexOf(file)), file].join(' > '));
    if (done.has(file)) return;
    for (const f of needs(file)) walk(f, [...way, file]);
    done.add(file);
  };
  for (const f of FILES) walk(f, []);
  expect(FILES.length).toBeGreaterThan(200);
  expect(FILES.flatMap(needs).length).toBeGreaterThan(400);
  expect(circles).toEqual([]);
});
