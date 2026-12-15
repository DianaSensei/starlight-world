import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { starlightAliases } from '../../tools/build/aliases.mjs';
import { charactersStatic } from '../../tools/build/charactersStatic.mjs';

const dir = import.meta.dirname;
export default defineConfig({
  root: dir,
  plugins: [charactersStatic(path.join(dir, '../..')), react()],
  assetsInclude: ['**/*.glb'],
  resolve: { alias: starlightAliases() },
  build: { outDir: path.join(dir, 'dist'), emptyOutDir: true, target: 'es2022' },
});
