import { describe, expect, it } from 'vitest';
import { CONTENT } from '@starlight/content/content';
import { buildVillage, type Npc, type World } from '@starlight/sim/world/world';
import { PAUSE_RANGE, stepNpcs } from './npcMotion';

/** The talking distance in GameCanvas. */
const TALK_RANGE = 2.2;

/** Steps the village until some resident is out walking; returns the clock then. */
function untilSomeoneWalks(world: World): { gameMs: number; npc: Npc } {
  const far = { x: -100, y: -100 };
  let gameMs = 0;
  for (let i = 0; i < 200_000; i++) {
    stepNpcs(world, CONTENT, gameMs, far, 0.1);
    const npc = world.npcs.find((n) => !n.hidden && n.moving && (n.path?.length ?? 0) >= 4);
    if (npc) return { gameMs, npc };
    gameMs += 100;
  }
  throw new Error('nobody walked in the time tried');
}

describe('a resident in a conversation', () => {
  it('waits whoever is within talking distance', () => {
    expect(PAUSE_RANGE).toBeGreaterThan(TALK_RANGE);
  });

  it('stays put for the whole talk, however long, and walks on once it ends', () => {
    const world = buildVillage();
    const { gameMs, npc } = untilSomeoneWalks(world);
    const player = { x: npc.x + 2, y: npc.y };
    const at = { x: npc.x, y: npc.y };
    for (let i = 0; i < 300; i++) stepNpcs(world, CONTENT, gameMs, player, 0.1, undefined, npc.id); // 30 s of talking
    expect(Math.hypot(npc.x - at.x, npc.y - at.y)).toBeLessThan(0.05);
    for (let i = 0; i < 100; i++) stepNpcs(world, CONTENT, gameMs, { x: -100, y: -100 }, 0.1);
    expect(Math.hypot(npc.x - at.x, npc.y - at.y)).toBeGreaterThan(1);
  });

  it('only waits a moment for a player who just stands by without talking', () => {
    const world = buildVillage();
    const { gameMs, npc } = untilSomeoneWalks(world);
    const at = { x: npc.x, y: npc.y };
    for (let i = 0; i < 100; i++) stepNpcs(world, CONTENT, gameMs, { x: at.x + 2, y: at.y }, 0.1); // 10 s
    expect(Math.hypot(npc.x - at.x, npc.y - at.y)).toBeGreaterThan(1);
  });
});
