import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';

const until = async (ok: () => boolean): Promise<void> => {
  for (let i = 0; !ok() && i < 200; i++) await new Promise((r) => setTimeout(r, 50));
  expect(ok()).toBe(true);
};

test('what goes away starts again, and ends with the one that keeps it', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'keep-'));
  const log = path.join(dir, 'log');
  const read = (): string[] => readFileSync(log, 'utf8').trim().split('\n').filter(Boolean);
  writeFileSync(log, '');
  // Goes away by itself the first time; stays the second time and tells when it is asked to end.
  const child = path.join(dir, 'child.mjs');
  writeFileSync(child, `import { appendFileSync, readFileSync } from 'node:fs';
const say = (s) => appendFileSync(${JSON.stringify(log)}, s + ' ' + process.pid + '\\n');
const again = readFileSync(${JSON.stringify(log)}, 'utf8') !== '';
say('up');
if (!again) process.exit(1);
process.on('SIGTERM', () => { say('asked'); process.exit(0); });
setInterval(() => {}, 1000);`);
  let out = '';
  // Called through a link, as from /tmp on a Mac.
  const link = path.join(dir, 'link.mjs');
  symlinkSync(path.join(import.meta.dirname, 'keep.mjs'), link);
  const k = spawn(process.execPath, [link, process.execPath, child]);
  k.stdout.on('data', (d) => (out += d));
  const ended = new Promise((done) => k.on('exit', (code) => done(code)));
  await until(() => read().length === 2);
  expect(out).toMatch(/ended by itself \(code 1\), starts again in 0\.5 s/);
  // Somebody kills it.
  await new Promise((r) => setTimeout(r, 200));
  process.kill(Number(read()[1].split(' ')[1]), 'SIGKILL');
  await until(() => read().length === 3);
  expect(out).toMatch(/ended by itself \(SIGKILL\), starts again in 1 s/);
  await new Promise((r) => setTimeout(r, 200));
  k.kill('SIGTERM');
  expect(await ended).toBe(0);
  expect(read().map((l) => l.split(' ')[0])).toEqual(['up', 'up', 'up', 'asked']);
  expect(out).toMatch(/stopped \(SIGTERM\)/);
});
