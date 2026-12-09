import { describe, expect, it } from 'vitest';
import { CONTENT } from '@starlight/content/content';
import { MonsterField, type MonsterEnv } from './monsters';
import { buildVillage, walkable } from './world';

const world = buildVillage();
world.openStage = 9;
const spot = (() => {
  for (let y = 6; y < 60; y++) for (let x = world.wildsX + 6; x < 70; x++) if (Array.from({ length: 11 }, (_, i) => walkable(world, x + i, y)).every(Boolean)) return { x: x + 2, y };
  throw new Error('no open ground');
})();

describe('monster soak', () => {
  for (const kind of Object.keys(CONTENT.combat.monsters)) {
    it(`${kind}: 40 s against a player who walks back and forth keeps sane state`, () => {
      let n = 0;
      const rng = () => ((n = (n * 1103515245 + 12345) % 2147483648) / 2147483648);
      const f = new MonsterField(world, CONTENT.combat.monsters, [], rng);
      const m = f.spawnAt(kind, spot.x + 5, spot.y)!;
      let hits = 0;
      const env: MonsterEnv = { night: true, bossAvailable: () => true, onHit: () => { hits++; }, onBurnKill: () => {}, onEvent: () => {} };
      for (let t = 0; t < 40; t += 1 / 60) {
        const p = { x: spot.x + 2 + Math.sin(t * 0.8) * 2, y: spot.y };
        f.update(1 / 60, p, env);
        for (const o of f.list) {
          expect(Number.isFinite(o.x) && Number.isFinite(o.y) && Number.isFinite(o.hp)).toBe(true);
          if (o.state !== 'dead') expect(walkable(world, Math.round(o.x), Math.round(o.y))).toBe(true);
        }
        if (f.list.length > 60) throw new Error('minion explosion');
      }
      expect(m.hp).toBeGreaterThan(0);
      expect(hits).toBeGreaterThanOrEqual(0);
    });
  }
});
