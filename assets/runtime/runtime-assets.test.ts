import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const DIR = import.meta.dirname;
type Entry = { id?: string; name?: string; file: string; bytes: number; sha256: string };
const sets: [string, Entry[]][] = [
  ['characters', JSON.parse(readFileSync(join(DIR, 'characters/manifest.json'), 'utf8')).characters],
  ['monsters', JSON.parse(readFileSync(join(DIR, 'monsters/manifest.json'), 'utf8')).models],
];

describe.each(sets)('runtime assets: %s', (dir, entries) => {
  it('lists every GLB on disk and nothing else', () => {
    const onDisk = readdirSync(join(DIR, dir)).filter((f) => f.endsWith('.glb')).sort();
    expect(entries.map((e) => e.file).sort()).toEqual(onDisk);
  });
  it('matches recorded size and sha256 (also catches an un-pulled Git LFS pointer)', () => {
    for (const e of entries) {
      const p = join(DIR, dir, e.file);
      expect(existsSync(p), e.file).toBe(true);
      const buf = readFileSync(p);
      expect(buf.subarray(0, 4).toString('latin1'), `${e.file} magic`).toBe('glTF');
      expect(buf.length, `${e.file} bytes`).toBe(e.bytes);
      expect(createHash('sha256').update(buf).digest('hex'), `${e.file} sha256`).toBe(e.sha256);
    }
  });
});
