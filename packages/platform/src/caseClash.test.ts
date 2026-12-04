import { execSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

// macOS and Windows ignore case: two files that differ only by case break imports there.
describe('repository', () => {
  it('has no two tracked files whose names differ only by case', () => {
    const files = execSync('git ls-files', { encoding: 'utf8' }).split('\n').filter(Boolean);
    const seen = new Map<string, string>();
    const clashes: string[] = [];
    for (const f of files) {
      const k = f.toLowerCase();
      const o = seen.get(k);
      if (o && o !== f) clashes.push(`${o} / ${f}`);
      else seen.set(k, f);
    }
    expect(clashes).toEqual([]);
  });
});
