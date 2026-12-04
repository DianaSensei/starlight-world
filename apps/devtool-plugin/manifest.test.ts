import { describe, expect, it } from 'vitest';
import manifest from './manifest.plugin.json';
import { GAME_INFO } from '@starlight/ui/gameInfo';

describe('plugin manifest', () => {
  it('keeps the plugin id stable so installed copies auto-update', () => {
    expect(manifest.id).toBe('village-rpg');
  });
  it('matches GAME_INFO used by the UI', () => {
    expect(GAME_INFO.version).toBe(manifest.version);
    expect([...GAME_INFO.hosts]).toEqual(manifest.hosts);
  });
});
