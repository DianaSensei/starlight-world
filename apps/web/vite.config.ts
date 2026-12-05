import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { starlightAliases } from '../../tools/build/aliases.mjs';
import { charactersStatic } from '../../tools/build/charactersStatic.mjs';
import { glbInline } from '../../tools/build/glbInline.mjs';

const dir = import.meta.dirname;
export default defineConfig({
  root: dir,
  plugins: [glbInline, charactersStatic(path.join(dir, '../..')), react()],
  resolve: { alias: starlightAliases() },
  build: { outDir: path.join(dir, 'dist'), emptyOutDir: true, target: 'es2022' },
});
