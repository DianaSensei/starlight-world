import path from 'node:path';
import { defineConfig } from 'vite';

const dir = import.meta.dirname;
const pkg = (name: string) => path.resolve(dir, '../../packages', name, 'src/index.ts');

export default defineConfig({
  root: dir,
  base: './',
  resolve: { alias: { '@starlight/sim': pkg('sim'), '@starlight/net': pkg('net') } },
  build: { outDir: path.join(dir, 'dist'), emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 4000 },
});
