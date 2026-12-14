import { describe, expect, it } from 'vitest';
import { CONTENT } from '@starlight/content/content';
import { anchorFor, isInReach } from '@starlight/sim/anchors';
import { timeOf } from '@starlight/sim/clock';
import { buildVillage } from '@starlight/sim/world/world';
import { stepNpcs } from './npcMotion';

/** The talking distance in GameCanvas. */
const TALK_RANGE = 2.2;

describe('the server reaches residents wherever the client draws them', () => {
  it('lets a player beside a resident talk to them at any moment of two days, on the road included', () => {
    const world = buildVillage();
    const far = { x: -100, y: -100 };
    const refused = new Set<string>();
    let gameMs = 0;
    let hours = 0;
    let last = timeOf(gameMs, CONTENT.rules).hour;
    for (let step = 0; step < 200_000 && hours < 48; step++) {
      stepNpcs(world, CONTENT, gameMs, far, 0.1);
      for (const n of world.npcs) {
        const a = anchorFor({ kind: 'talk', npc: n.id }, CONTENT);
        // Standing anywhere within talking distance of them.
        for (const [dx, dy] of [[TALK_RANGE, 0], [-TALK_RANGE, 0], [0, TALK_RANGE], [0, -TALK_RANGE]]) {
          if (!isInReach(a, n.x + dx, n.y + dy)) refused.add(`${n.id} at ${Math.round(n.x)},${Math.round(n.y)}`);
        }
      }
      gameMs += 100;
      const hour = timeOf(gameMs, CONTENT.rules).hour;
      if (hour !== last) (hours += 1), (last = hour);
    }
    expect(hours).toBeGreaterThanOrEqual(48);
    expect([...refused]).toEqual([]);
  });
});
