import type { TownState } from '@starlight/sim';
import { owns } from '../ui/hats';
import { saveSettings, type Settings } from './store';

/** Remembers the hat somebody has chosen, for the next town. */
export class Wardrobe {
  /** Whether last time's hat has been looked for in this town. */
  open = false;
  private given = '';

  /** `wear`: last time's hat, which this town has as well. `chosen`: a new one was put on. The one a town gives to a newcomer is not a choice. */
  frame(town: TownState, hat: string, settings: Settings): { wear?: string; chosen?: true } | null {
    if (!this.open) {
      this.open = true;
      this.given = hat;
      return settings.hat && settings.hat !== hat && owns(town, settings.hat) ? { wear: settings.hat } : null;
    }
    if (hat === this.given || hat === settings.hat) return null;
    settings.hat = hat;
    saveSettings(settings);
    return { chosen: true };
  }
}
