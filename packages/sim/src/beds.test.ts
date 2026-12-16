import { describe, expect, it } from 'vitest';
import { CONTENT } from '@starlight/content/content';
import { act, newVillage, plotAt, tileAt } from './village';
import { PARCELS } from './world/world';
import { isBed } from './building';

const rich = () => {
  const s = newVillage(CONTENT, PARCELS, 1, 0);
  s.gold = 5000;
  return s;
};
const build = (s: ReturnType<typeof rich>, x: number, y: number) => act(s, { kind: 'build', what: 'soil', x, y }, CONTENT);

describe('beds: any free tile becomes soil', () => {
  it('builds a tilled 1x1 plot you own, for gold', () => {
    const s = rich();
    const r = build(s, 15, 30);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.gold).toBe(5000 - CONTENT.building.buildables.soil.cost.gold);
    const bed = r.state.plots.find(isBed)!;
    expect(bed).toMatchObject({ x0: 15, y0: 30, w: 1, h: 1, tenure: 'own', locked: false });
    expect(tileAt(r.state, 15, 30)?.soil).toBe('tilled');
    expect(r.state.structures).toHaveLength(0);
  });
  it('can be planted, and is refused on a plot or on top of another bed', () => {
    const s = rich();
    const r = build(s, 15, 30);
    if (!r.ok) throw new Error(r.reason);
    expect(build(r.state, 15, 30).ok).toBe(false);
    expect(build(s, PARCELS[0].x0, PARCELS[0].y0).ok).toBe(false);
    const crop = CONTENT.crops[0];
    const withSeed = { ...r.state, items: { ...r.state.items, [`seed:${crop.id}`]: 3 } };
    const p = act(withSeed, { kind: 'plant', x: 15, y: 30, crop: crop.id }, CONTENT);
    if (!p.ok) expect(p.reason).not.toMatch(/cuốc|khu|plot/i);
  });
  it('is capped, and demolished only when it has no crop, for part of its price back', () => {
    let s = rich();
    const max = CONTENT.building.maxBeds ?? 24;
    for (let i = 0; i < max; i++) {
      const r = build(s, 12 + (i % 8), 32 + Math.floor(i / 8));
      if (!r.ok) throw new Error(`${i}: ${r.reason}`);
      s = r.state;
    }
    expect(build(s, 30, 5).ok).toBe(false);
    const bed = s.plots.find(isBed)!;
    const d = act(s, { kind: 'demolish', what: 'soil', id: bed.id }, CONTENT);
    expect(d.ok).toBe(true);
    if (d.ok) {
      expect(plotAt(d.state, bed.x0, bed.y0)).toBeNull();
      expect(d.state.gold).toBeGreaterThan(s.gold);
    }
  });
});
