/**
 * Host-independent facts the UI shows. `apps/devtool-plugin` has a test that keeps
 * this in sync with manifest.plugin.json (the source of truth for the plugin build).
 */
export const GAME_INFO = {
  version: '1.7.0',
  hosts: ['localhost', '127.0.0.1'],
} as const;
