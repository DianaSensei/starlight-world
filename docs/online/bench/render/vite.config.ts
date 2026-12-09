import { defineConfig } from 'vite';
import { starlightAliases } from '../../../../tools/build/aliases.mjs';
import { glbInline } from '../../../../tools/build/glbInline.mjs';

// Build: npx vite build --config docs/online/bench/render/vite.config.ts   (output: docs/online/bench/render/dist)
const dir = import.meta.dirname;
export default defineConfig({
  root: dir,
  base: './',
  plugins: [glbInline],
  resolve: { alias: starlightAliases() },
  build: { outDir: `${dir}/dist`, emptyOutDir: true, target: 'es2022' },
});
