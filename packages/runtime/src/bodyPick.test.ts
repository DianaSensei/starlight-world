import { describe, expect, it } from 'vitest';
import { pickBody, pickFront, onTree } from './bodyPick';

// A flat projection: a tile's foot is at (x * 64, y * 32).
const project = (x: number, y: number) => ({ x: x * 64, y: y * 32 });
const body = (item: string, x: number, y: number) => ({ item, x, y, halfW: 22, up: 52 });

describe('picking a body under the pointer', () => {
  it('pointing at the head, chest or feet picks the body, though the head is over another tile', () => {
    const bodies = [body('a', 5, 5)];
    for (const dy of [-50, -25, 0]) expect(pickBody(bodies, project, 320, 160 + dy, 1)).toBe('a');
  });

  it('misses beside it, far above it and well below its feet', () => {
    const bodies = [body('a', 5, 5)];
    expect(pickBody(bodies, project, 320 + 30, 160, 1)).toBeNull();
    expect(pickBody(bodies, project, 320, 160 - 60, 1)).toBeNull();
    expect(pickBody(bodies, project, 320, 160 + 20, 1)).toBeNull();
  });

  it('where two overlap, the one nearer the camera (lower on screen) wins', () => {
    const bodies = [body('back', 5, 5), body('front', 5, 5.7)];
    expect(pickBody(bodies, project, 320, 170, 1)).toBe('front');
  });

  it('the body grows with the zoom', () => {
    const bodies = [body('a', 5, 5)];
    expect(pickBody(bodies, project, 320 + 30, 160, 1)).toBeNull();
    expect(pickBody(bodies, project, 320 + 30, 160, 1.5)).toBe('a');
  });

  it('reports the depth of what it picked, so a tree in front can outrank a body behind it', () => {
    const hit = pickFront([body('back', 5, 5), body('front', 5, 5.7)], project, 320, 170, 1);
    expect(hit?.item).toBe('front');
    expect(hit?.depth).toBe(5.7 * 32);
    expect(pickFront([body('a', 5, 5)], project, 0, 0, 1)).toBeNull();
  });
});

describe('onTree', () => {
  it('takes the crown and the trunk, not the empty corners beside or above them', () => {
    expect(onTree(0, 60, 100, 40)).toBe(true); // crown
    expect(onTree(5, 10, 100, 40)).toBe(true); // trunk
    expect(onTree(30, 10, 100, 40)).toBe(false); // beside the trunk
    expect(onTree(38, 98, 100, 40)).toBe(false); // corner above the crown
    expect(onTree(0, 120, 100, 40)).toBe(false); // over the top
  });
});
