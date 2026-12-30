import path from 'node:path';
import { defineConfig } from 'vitest/config';

const pkg = (name: string) => path.resolve(import.meta.dirname, 'packages', name, 'src/index.ts');

export default defineConfig({
  resolve: { alias: { '@starlight/sim': pkg('sim'), '@starlight/net': pkg('net') } },
  test: {
    environment: 'node',
    include: ['packages/**/*.test.ts', 'apps/**/*.test.ts', 'tools/**/*.test.ts'],
    testTimeout: 60_000,
    setupFiles: ['tools/breathe.ts'],
  },
});
