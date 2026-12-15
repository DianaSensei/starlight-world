import type { Content } from '@starlight/content/content';
import { act, type Action, type VillageState } from '@starlight/sim/village';

/**
 * Actions the game has applied for the player but the server has not answered yet.
 *
 * The server sends a snapshot every tick. One that left the server before it read our action shows the world without it,
 * and taking it as it is undoes the action on screen until the answer comes: a dialogue choice jumps back, gold just
 * spent comes back, a quest step reopens. So every snapshot is shown with these actions played over it again, and an
 * action leaves the list once the server has answered it (its own snapshot follows the answer).
 */
export class PendingActions {
  private list: { id: number; action: Action }[] = [];
  private next = 0;
  private readonly content: Content;

  constructor(content: Content) {
    this.content = content;
  }

  get size(): number {
    return this.list.length;
  }

  /** Remembers an action sent to the server; returns its id for `settle`. */
  add(action: Action): number {
    const id = ++this.next;
    this.list.push({ id, action });
    return id;
  }

  /** The server answered (yes or no): the action is no longer played over its snapshots. */
  settle(id: number): void {
    this.list = this.list.filter((p) => p.id !== id);
  }

  /** The server's state with the unanswered actions played on top, in the order they were sent. One that no longer applies is left out. */
  over(server: VillageState): VillageState {
    let v = server;
    for (const p of this.list) {
      try {
        const r = act(v, p.action, this.content);
        if (r.ok) v = r.state;
      } catch {
        // A replay must never break the screen: the server's answer settles it.
      }
    }
    return v;
  }
}
