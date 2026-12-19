import path from 'node:path';
import { defineConfig } from 'vite';
import { starlightAliases } from '../../tools/build/aliases.mjs';

const dir = import.meta.dirname;
export default defineConfig({
  root: dir,
  resolve: { alias: starlightAliases() },
  server: { host: true },
  build: { outDir: path.join(dir, 'dist'), emptyOutDir: true, target: 'es2022' },
});
