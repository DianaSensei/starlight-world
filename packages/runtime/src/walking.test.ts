import { describe, expect, it } from 'vitest';
import { CONTENT as C } from '@starlight/content/content';
import { BODY_RADIUS, buildVillage, findPath, pushOut, walkable } from '@starlight/sim/world/world';
import { stepNpcs } from './npcMotion';

const W = buildVillage();
const tree = W.props.find((p) => p.id === 'tree-4')!;

describe('a walker has width', () => {
  it('is kept a body radius off a trunk', () => {
    const p = { x: tree.x + 0.55, y: tree.y };
    expect(pushOut(W, p)).toBe(true);
    expect(p.x).toBeCloseTo(tree.x + 0.5 + BODY_RADIUS);
    expect(p.y).toBe(tree.y);
  });
  it('slides round a corner it clips, and leaves open ground alone', () => {
    const p = { x: tree.x + 0.6, y: tree.y + 0.6 };
    pushOut(W, p);
    expect(Math.hypot(p.x - tree.x - 0.5, p.y - tree.y - 0.5)).toBeCloseTo(BODY_RADIUS);
    const q = { x: tree.x + 3, y: tree.y };
    expect(walkable(W, q.x, q.y) && !pushOut(W, q)).toBe(true);
  });
  it('can still follow a path past solid things', () => {
    const path = findPath(W, { x: 7, y: 22 }, { x: 3, y: 22 })!;
    const p = { x: 7, y: 22 };
    for (const next of path)
      for (let i = 0; i < 400 && Math.hypot(next.x - p.x, next.y - p.y) > 0.05; i++) {
        const d = Math.hypot(next.x - p.x, next.y - p.y);
        const s = Math.min(d, 0.09);
        p.x += ((next.x - p.x) / d) * s;
        p.y += ((next.y - p.y) / d) * s;
        pushOut(W, p);
      }
    expect(Math.hypot(p.x - 3, p.y - 22)).toBeLessThan(0.06);
  });
});

describe('a resident on the move', () => {
  it('waits for the hero a while, then goes on', () => {
    const world = buildVillage();
    const lira = world.npcs.find((n) => n.id === 'lira')!;
    const at = (hour: number) => (hour - 6) * 60_000; // one game hour a real minute
    const far = { x: 60, y: 60 };
    stepNpcs(world, C, at(11.5), far, 0.1);
    const spot = { x: lira.x, y: lira.y };
    // Market time comes less than an hour later: she sets off on foot.
    stepNpcs(world, C, at(12.2), { ...spot }, 0.1);
    expect(Math.hypot(lira.x - spot.x, lira.y - spot.y)).toBeLessThan(0.05);
    for (let i = 0; i < 80; i++) stepNpcs(world, C, at(12.2), { ...spot }, 0.1);
    expect(Math.hypot(lira.x - spot.x, lira.y - spot.y)).toBeGreaterThan(1);
  });
});
