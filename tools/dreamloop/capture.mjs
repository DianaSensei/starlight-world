#!/usr/bin/env node
/**
 * Captures one fixed-camera screenshot per scene, for the dream loop (docs/game/DREAM_LOOP.md).
 *
 *   node tools/dreamloop/capture.mjs --out=/tmp/dl/before [--scenes=day,night,rain,wide] [--tier=high]
 *     [--camera=iso|3d] [--extra=bump=0] [--chrome=/path/to/chrome]
 *
 * It reuses tools/bench/run-bench.mjs (own Vite server + headless Chrome), one run per scene so each
 * PNG is the same scene, tier and camera. Run it once before a change and once after, with the same
 * arguments, then compare with tools/dreamloop/blind.mjs.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, renameSync, existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const bench = path.resolve(here, '../bench/run-bench.mjs');
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, '').split('=');
    return [k, v.length ? v.join('=') : '1'];
  }),
);
if (!args.out) {
  console.error('usage: capture.mjs --out=<dir> [--scenes=day,night,rain,wide] [--tier=high] [--camera=] [--extra=] [--chrome=]');
  process.exit(2);
}
const out = path.resolve(args.out);
const tier = args.tier ?? 'high';
const scenes = (args.scenes ?? 'day,night,rain,wide').split(',').map((s) => s.trim()).filter(Boolean);
mkdirSync(out, { recursive: true });

let failed = 0;
for (const scene of scenes) {
  const tmp = path.join(out, `.tmp-${scene}`);
  const benchArgs = [bench, `--tiers=${tier}`, `--scenes=${scene}`, '--secs=2', `--shots=${tmp}`, `--out=${path.join(out, `${scene}.bench.json`)}`];
  for (const k of ['camera', 'extra', 'chrome', 'headed']) if (args[k]) benchArgs.push(`--${k}=${args[k]}`);
  const r = spawnSync(process.execPath, benchArgs, { stdio: 'inherit' });
  const shot = path.join(tmp, `${tier}-${scene}.png`);
  if (r.status !== 0 || !existsSync(shot)) {
    console.error(`[dreamloop] ${scene}: capture failed`);
    failed++;
    continue;
  }
  renameSync(shot, path.join(out, `${scene}.png`));
  rmSync(tmp, { recursive: true, force: true });
  console.log(`[dreamloop] ${scene}: ${path.join(out, `${scene}.png`)}`);
}
process.exit(failed ? 1 : 0);
