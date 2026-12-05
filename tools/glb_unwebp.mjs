#!/usr/bin/env node
/**
 * Makes a GLB that uses EXT_texture_webp loadable by PixiJS 3D: every WebP image is re-encoded as PNG
 * (macOS `sips`) and the textures point at it with the plain `source`. Mesh data is left as it is.
 * Images with transparency stay PNG; the rest become JPEG (quality 80). Every image is capped at MAX px on its long side,
 * since these are small props seen from far away.
 * Usage: node tools/glb_unwebp.mjs in.glb out.glb [maxPx=512]
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [inp, out, maxArg] = process.argv.slice(2);
const MAX = Number(maxArg ?? 512);
if (!inp || !out) throw new Error('usage: glb_unwebp.mjs in.glb out.glb');
const buf = readFileSync(inp);
if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB');
const jsonLen = buf.readUInt32LE(12);
const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
const binStart = 20 + jsonLen + 8;
const bin = buf.subarray(binStart, binStart + buf.readUInt32LE(20 + jsonLen));
const tmp = mkdtempSync(join(tmpdir(), 'unwebp-'));
const chunks = [bin];
let size = bin.length;
const pad = (n) => (4 - (n % 4)) % 4;
chunks.push(Buffer.alloc(pad(size)));
size += pad(size);
for (const [i, img] of (json.images ?? []).entries()) {
  if (img.mimeType !== 'image/webp') continue;
  const bv = json.bufferViews[img.bufferView];
  const src = join(tmp, `${i}.webp`);
  writeFileSync(src, bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength));
  const alpha = /hasAlpha: yes/.test(execFileSync('sips', ['-g', 'hasAlpha', src]).toString());
  const dst = join(tmp, alpha ? `${i}.png` : `${i}.jpg`);
  execFileSync('sips', ['-Z', String(MAX), '-s', 'format', alpha ? 'png' : 'jpeg', ...(alpha ? [] : ['-s', 'formatOptions', '80']), src, '--out', dst], { stdio: 'ignore' });
  const png = readFileSync(dst);
  json.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: png.length });
  img.bufferView = json.bufferViews.length - 1;
  img.mimeType = alpha ? 'image/png' : 'image/jpeg';
  chunks.push(png, Buffer.alloc(pad(png.length)));
  size += png.length + pad(png.length);
}
for (const t of json.textures ?? []) {
  const w = t.extensions?.EXT_texture_webp;
  if (!w) continue;
  t.source = w.source;
  delete t.extensions.EXT_texture_webp;
  if (!Object.keys(t.extensions).length) delete t.extensions;
}
for (const k of ['extensionsUsed', 'extensionsRequired']) if (json[k]) json[k] = json[k].filter((e) => e !== 'EXT_texture_webp');
json.buffers[0].byteLength = size;
let js = Buffer.from(JSON.stringify(json), 'utf8');
js = Buffer.concat([js, Buffer.alloc(pad(js.length), 0x20)]);
const body = Buffer.concat(chunks);
const head = Buffer.alloc(12);
head.writeUInt32LE(0x46546c67, 0);
head.writeUInt32LE(2, 4);
head.writeUInt32LE(12 + 8 + js.length + 8 + body.length, 8);
const jh = Buffer.alloc(8);
jh.writeUInt32LE(js.length, 0);
jh.writeUInt32LE(0x4e4f534a, 4);
const bh = Buffer.alloc(8);
bh.writeUInt32LE(body.length, 0);
bh.writeUInt32LE(0x004e4942, 4);
writeFileSync(out, Buffer.concat([head, jh, js, bh, body]));
rmSync(tmp, { recursive: true, force: true });
console.log(`${inp} -> ${out} (${Buffer.concat([head, jh, js, bh, body]).length} bytes)`);
