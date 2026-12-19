import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const pkg = (name) => path.join(repoRoot, 'packages', name, 'src');

/** Workspace package aliases, same mapping as tsconfig `paths` and vitest.config.ts. */
export function starlightAliases() {
  return [
    { find: /^@starlight\/platform$/, replacement: path.join(pkg('platform'), 'index.ts') },
    { find: /^@starlight\/(net-protocol|client-net|party-sim|party-net)$/, replacement: (_m, p) => path.join(pkg(p), 'index.ts') },
    { find: /^@starlight\/(content|sim|save|runtime|ui|render-babylon)\//, replacement: (_m, p) => pkg(p) + '/' },
  ];
}
