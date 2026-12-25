import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';
import { EDITION, editionOf } from './version';

const read = (name: string) => JSON.parse(readFileSync(path.resolve(import.meta.dirname, '../../../..', name), 'utf8'));

test('a release and what leads up to it are told apart', () => {
  expect(editionOf('0.2.0')).toBe('Bản 0.2.0');
  expect(editionOf('0.2.1')).toBe('Bản 0.2.1');
  expect(editionOf('0.3.0-dev')).toBe('Bản thử 0.3.0');
});

test('the page shows the number of this checkout, and both files that carry it agree', () => {
  const { version } = read('package.json');
  expect(version).toMatch(/^\d+\.\d+\.\d+(-dev)?$/);
  expect(EDITION).toBe(editionOf(version));
  const lock = read('package-lock.json');
  expect([lock.version, lock.packages[''].version]).toEqual([version, version]);
});
