import { describe, expect, it } from 'vitest';
import { CONTENT } from '@starlight/content/content';
import { newVillage, type VillageState } from '../village';
import { walkMap } from './building';
import { buildVillage, escapeSpot, walkable } from './world';

const fresh = (): VillageState => {
  const w = buildVillage();
  return newVillage(CONTENT, w.parcels, 1, 0, w.nodes);
};

describe('escapeSpot', () => {
  it('steps out of something solid to the closest open tile that leads home', () => {
    const w = buildVillage();
    const house = w.props.find((p) => p.kind === 'house')!;
    const inside = { x: house.x + 1, y: house.y + 1 };
    expect(walkable(w, inside.x, inside.y)).toBe(false);
    const out = escapeSpot(w, inside);
    expect(walkable(w, out.x, out.y)).toBe(true);
    expect(Math.hypot(out.x - inside.x, out.y - inside.y)).toBeLessThan(4);
  });

  it('never picks a tile behind a shut gate, and falls back to the village', () => {
    const w = buildVillage();
    expect(escapeSpot(w, { x: 27, y: 12 }).x).toBeLessThan(26);
    expect(escapeSpot(w, { x: 80, y: 200 })).toEqual(w.spawn);
  });
});

describe('walkMap (what a server accepts)', () => {
  it('opens the stone bridge once the village has opened it', () => {
    const v = fresh();
    const walk = walkMap();
    expect(walk(v)(27, 12)).toBe(false);
    expect(walk({ ...v, beacon: { ...v.beacon, stage: 1 } })(27, 12)).toBe(true);
  });

  it('lets a player cross the ground of a pen that is not built', () => {
    expect(walkMap()(fresh())(14, 20)).toBe(true);
  });
});
