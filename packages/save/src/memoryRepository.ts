import type { SaveData } from '@starlight/sim/data/model';
import type { SaveRepository } from './repository';

/**
 * A save that lives only in memory: used by the LAN/co-op game, where the
 * server owns the real state and this device keeps nothing between sessions.
 */
export class MemorySaveRepository implements SaveRepository {
  readonly mode = 'offline' as const;
  constructor(readonly label = 'LAN session') {}
  async load(): Promise<SaveData | null> {
    return null;
  }
  async save(save: SaveData): Promise<SaveData> {
    return { ...save, revision: save.revision + 1 };
  }
}
