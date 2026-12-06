#!/usr/bin/env node
/**
 * One step from a bundle model to a game-ready one: WebP textures to PNG/JPEG at most MAX px (glb_unwebp.mjs),
 * then gltfpack simplifies the mesh to RATIO of its triangles (error cap 0.02) and meshopt-compresses it.
 * Usage: node tools/glb_slim.mjs in.glb out.glb [ratio=0.3] [maxPx=256]
 * gltfpack: set GLTFPACK to its path, or have `gltfpack` on PATH (npx gltfpack).
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [inp, out, ratio = '0.3', maxPx = '256'] = process.argv.slice(2);
if (!inp || !out) throw new Error('usage: glb_slim.mjs in.glb out.glb [ratio] [maxPx]');
const here = dirname(fileURLToPath(import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), 'slim-'));
const plain = join(tmp, 'plain.glb');
execFileSync('node', [join(here, 'glb_unwebp.mjs'), inp, plain, maxPx], { stdio: 'ignore' });
execFileSync(process.env.GLTFPACK ?? 'gltfpack', ['-i', plain, '-o', out, '-si', ratio, '-se', '0.02', '-cc', '-kn'], { stdio: 'ignore' });
rmSync(tmp, { recursive: true, force: true });
