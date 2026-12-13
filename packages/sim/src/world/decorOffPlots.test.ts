import { describe, expect, it } from 'vitest';
import { CONTENT } from '@starlight/content/content';
import { newVillage, placePlots } from '../village';
import { DECOR, decorTiles, NATURE_DECOR } from './decorData';
import { buildVillage, clickableNear, PARCELS } from './world';

const onParcel = (x: number, y: number) => PARCELS.find((p) => x >= p.x0 && x < p.x0 + p.w && y >= p.y0 && y < p.y0 + p.h)?.id;

describe('land parcels', () => {
  const world = buildVillage();

  it('lie on open grass, clear of roads, footpaths, water and anything solid', () => {
    for (const p of PARCELS) for (let y = p.y0; y < p.y0 + p.h; y++) for (let x = p.x0; x < p.x0 + p.w; x++) {
      expect(world.ground[y][x], `parcel ${p.id} ${x},${y}`).toBe('grass');
      expect(world.blocked[y][x], `parcel ${p.id} ${x},${y}`).toBe(false);
    }
  });

  it('are where a saved plot ends up, with what grew on it', () => {
    const saved = newVillage(CONTENT, [{ id: 'home', x0: 6, y0: 14, w: 4, h: 4, starter: true }], 1, 0).plots;
    saved[0].tiles[5] = { ...saved[0].tiles[5], tilled: true };
    const [home] = placePlots(saved, PARCELS);
    expect([home.x0, home.y0]).toEqual([PARCELS[0].x0, PARCELS[0].y0]);
    expect(home.tiles[5].tilled).toBe(true);
  });
});

describe('set dressing', () => {
  it('never stands on a land parcel (a pumpkin in the middle of the crops)', () => {
    const all = [...DECOR.map(([, name, x, y]) => [name, x, y] as const), ...NATURE_DECOR.map(([name, x, y]) => [name, x, y] as const)];
    for (const [name, x, y] of all) expect(onParcel(Math.floor(x), Math.floor(y)), `${name} at ${x},${y}`).toBeUndefined();
  });
});

describe('the clear border around clickable fixtures', () => {
  const world = buildVillage();

  it('has no crop land in it', () => {
    for (const p of PARCELS) for (let y = p.y0; y < p.y0 + p.h; y++) for (let x = p.x0; x < p.x0 + p.w; x++) expect(clickableNear(world, x, y)?.kind, `parcel ${p.id} ${x},${y}`).toBeUndefined();
  });

  it('has no set dressing in it', () => {
    // The stall's own counter is a fixture of its own, away from every clickable one.
    for (const t of decorTiles()) expect(clickableNear(world, t.x, t.y)?.kind, `${t.name} at ${t.x},${t.y}`).toBeUndefined();
  });
});
