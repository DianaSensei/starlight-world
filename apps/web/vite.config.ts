import { readFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const dir = import.meta.dirname;
const pkg = (name: string) => path.resolve(dir, '../../packages', name, 'src/index.ts');

/**
 * The physics comes as a script with its machine code written out as text, a third larger to download than it has to be.
 * The same package holds that code as a file, so the finished page fetches it. While developing nothing changes.
 */
const wasmApart = (): Plugin => ({
  name: 'wasm-apart',
  apply: 'build',
  transform(code, id) {
    if (!/rapier3d-compat\/dist\/rapier\.mjs$/.test(id)) return null;
    const ref = this.emitFile({ type: 'asset', name: 'rapier.wasm', source: readFileSync(path.join(path.dirname(id), 'rapier_wasm3d_bg.wasm')) });
    const out = code.replace(/\w+\.toByteArray\("[A-Za-z0-9+/=]{100000,}"\)\.buffer/, `fetch(import.meta.ROLLUP_FILE_URL_${ref})`);
    if (out === code) this.error('the physics package is built differently now: look at wasmApart');
    return { code: out, map: null };
  },
});

export default defineConfig({
  plugins: [wasmApart()],
  root: dir,
  base: './',
  resolve: { alias: { '@starlight/sim': pkg('sim'), '@starlight/net': pkg('net') } },
  // Only a worker asks for it: found late, it would load a page that is open once more.
  optimizeDeps: { include: ['meshoptimizer/simplifier'] },
  // A machine may be called by its name on its own network, too.
  preview: { allowedHosts: ['.local'] },
  build: { outDir: path.join(dir, 'dist'), emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 4000 },
});
