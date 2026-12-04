import { describe, expect, it } from 'vitest';
import manifest from './manifest.plugin.json';
import { GAME_INFO } from '@starlight/ui/gameInfo';

describe('plugin manifest', () => {
  it('has its own plugin id, separate from the old village-rpg plugin', () => {
    expect(manifest.id).toBe('starlight-world');
  });
  it('matches GAME_INFO used by the UI', () => {
    expect(GAME_INFO.version).toBe(manifest.version);
    expect([...GAME_INFO.hosts]).toEqual(manifest.hosts);
  });
});
