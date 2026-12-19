import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';

const pkg = (name: string) => path.resolve(import.meta.dirname, 'packages', name, 'src');

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^@starlight\/platform$/, replacement: path.join(pkg('platform'), 'index.ts') },
      { find: /^@starlight\/(net-protocol|client-net|party-sim|party-net)$/, replacement: (_m: string, p: string) => path.join(pkg(p), 'index.ts') },
      { find: /^@starlight\/(content|sim|save|runtime|ui|render-babylon)\//, replacement: (_m: string, p: string) => pkg(p) + '/' },
    ],
  },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['packages/**/*.test.{ts,tsx}', 'apps/**/*.test.{ts,tsx}', 'assets/**/*.test.ts', 'tools/**/*.test.ts'],
  },
});
