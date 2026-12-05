#!/usr/bin/env node
/**
 * Makes a plain glTF binary out of a GLB that uses EXT_meshopt_compression, KHR_mesh_quantization and
 * EXT_texture_webp (the animal models of the environment asset set), so PixiJS 3D can load it:
 * geometry is decoded and de-quantized, WebP textures become JPEG (PNG when they have transparency), capped at MAX px.
 * Skins and animations are kept as they are.
 * Needs (not part of the game's dependencies): npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
 * Usage: node tools/glb_plain.mjs in.glb out.glb [maxPx=256]
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const [inp, out, maxArg] = process.argv.slice(2);
const MAX = Number(maxArg ?? 256);
if (!inp || !out) throw new Error('usage: glb_plain.mjs in.glb out.glb [maxPx]');
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(inp);
for (const tex of doc.getRoot().listTextures()) {
  if (tex.getMimeType() !== 'image/webp') continue;
  let img = sharp(Buffer.from(tex.getImage()));
  const meta = await img.metadata();
  img = img.resize({ width: MAX, height: MAX, fit: 'inside', withoutEnlargement: true });
  const alpha = meta.hasAlpha;
  tex.setImage(new Uint8Array(await (alpha ? img.png() : img.jpeg({ quality: 82 })).toBuffer()));
  tex.setMimeType(alpha ? 'image/png' : 'image/jpeg');
}
await doc.transform(dequantize());
for (const ext of doc.getRoot().listExtensionsUsed()) {
  if (['EXT_meshopt_compression', 'EXT_texture_webp', 'KHR_mesh_quantization'].includes(ext.extensionName)) ext.dispose();
}
await io.write(out, doc);
