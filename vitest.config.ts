import { defineConfig } from 'vitest/config';
import path from 'node:path';

const pkg = (name: string) => path.resolve(import.meta.dirname, 'packages', name, 'src');

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@starlight\/(party-sim|party-net)$/, replacement: (_m: string, p: string) => path.join(pkg(p), 'index.ts') },
      { find: /^@starlight\/render-babylon\//, replacement: pkg('render-babylon') + '/' },
    ],
  },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['packages/**/*.test.ts', 'apps/**/*.test.ts', 'tools/**/*.test.ts'],
  },
});
