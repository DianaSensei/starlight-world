import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Module boundary from docs/online: sim depends on content only (and runs in Node, so no React/DOM). */
describe('sim module boundary', () => {
  it('does not import save, runtime, ui, platform, react, pixi or babylon', () => {
    const files: string[] = [];
    const walk = (d: string) => {
      for (const f of readdirSync(d)) {
        const p = join(d, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f)) files.push(p);
      }
    };
    walk(__dirname);
    const bad = files.flatMap((f) =>
      readFileSync(f, 'utf8')
        .split('\n')
        .filter((l) => /^\s*(import|export)\b.*from\s+['"](@starlight\/(save|runtime|ui|platform)|react|react-dom|pixi|@babylonjs)/.test(l))
        .map((l) => `${f}: ${l.trim()}`),
    );
    expect(bad).toEqual([]);
  });
});
