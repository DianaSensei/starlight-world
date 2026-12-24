import { Builder, CELL, type Part } from '@starlight/sim';
import { describe, expect, it } from 'vitest';
import { BARE, PAINT_RGB } from '../gfx/kit';
import { dress, type Piece } from './blocks';

const piecesOf = (b: Builder, out?: Set<number>): Piece[] => [...dress(b.con.parts, out).values()].flat();
const count = (list: readonly Piece[], start: string): number => list.filter((x) => x.model.startsWith(start)).length;
/** Cells covered by boards or beams of one to three cells. */
const cells = (list: readonly Piece[], start: string): number => list.filter((x) => x.model.startsWith(start)).reduce((n, x) => n + Number(x.model.at(-1)), 0);

describe('what walls and frames wear', () => {
  it('beams follow the outline of a wall, and none runs between two of its cells', () => {
    const b = new Builder();
    b.box('wood', 0, 0, 0, 5, 3, 0);
    const all = piecesOf(b);
    // Twelve edges of a box of 6 by 4 by 1 cells.
    expect(cells(all, 'wood.beam')).toBe(4 * (6 + 4 + 1));
    expect(count(all, 'wood.corner')).toBe(8);
    // Three boards for each side of a cell that is seen.
    expect(cells(all, 'wood.board') + cells(all, 'wood.plain')).toBe(3 * 2 * (6 * 4 + 6 + 4));
  });
  it('board ends never lie side by side in a wall', () => {
    const b = new Builder();
    b.box('wood', 0, 0, 0, 8, 3, 0);
    const rows = new Map<string, string[]>();
    for (const x of piecesOf(b)) {
      if (!/^wood\.(board|plain)/.test(x.model) || x.p.z < CELL * 0.4) continue;
      const long = Number(x.model.at(-1)) * CELL;
      if (Math.abs(x.p.x + long / 2 - 8.5 * CELL) < 0.01) continue;
      const row = x.p.y.toFixed(3);
      rows.set(row, [...(rows.get(row) ?? []), (x.p.x + long / 2).toFixed(2)]);
    }
    const ends = [...rows].sort((a, c) => Number(a[0]) - Number(c[0])).map(([, e]) => e);
    expect(ends.length).toBe(12);
    for (let i = 1; i < ends.length; i++) for (const e of ends[i]) expect(ends[i - 1]).not.toContain(e);
  });
  it('nothing is laid where a wall touches a floor', () => {
    const b = new Builder();
    b.put('foundation', 0, 0, 0);
    b.put('wood', 0, 1, 0);
    const all = piecesOf(b);
    const joint = CELL / 2;
    for (const x of all) if (/^(wood\.(board|plain)|foundation\.(wall|top))/.test(x.model)) expect(Math.abs(x.p.y - joint)).toBeGreaterThan(0.05);
  });
  it('neighbours share their poles and the cord around them', () => {
    const one = new Builder();
    one.put('bamboo', 0, 0, 0);
    expect(count(piecesOf(one), 'bamboo.pole') + count(piecesOf(one), 'bamboo.cane')).toBe(12);
    expect(count(piecesOf(one), 'bamboo.knot')).toBe(8);
    const two = new Builder();
    two.box('bamboo', 0, 0, 0, 1, 0, 0);
    // Four long poles, and eight across the ends, with a frame of four between them.
    expect(cells(piecesOf(two), 'bamboo.pole') + cells(piecesOf(two), 'bamboo.cane')).toBe(4 * 2 + 3 * 4);
    expect(count(piecesOf(two), 'bamboo.knot')).toBe(12);
  });
  it('paint covers timber and iron, and bare cells keep the colour of what they are made of', () => {
    const b = new Builder();
    b.box('iron', 0, 0, 0, 1, 0, 0, { paint: 4 });
    b.box('iron', 2, 0, 0, 3, 0, 0);
    const near = (a: readonly number[], c: readonly number[]): boolean => a.every((v, i) => Math.abs(v / c[i] - 1) < 0.06);
    const skin = dress(b.con.parts);
    const of = (p: Part): Piece[] => (skin.get(p.id) ?? []).filter((x) => x.model.startsWith('iron.angle'));
    const [painted, bare] = [b.con.parts.filter((p) => p.paint === 4), b.con.parts.filter((p) => !p.paint)];
    expect(painted.flatMap(of).length).toBeGreaterThan(0);
    expect(painted.flatMap(of).every((x) => near(x.tint, PAINT_RGB[4]))).toBe(true);
    expect(bare.flatMap(of).every((x) => near(x.tint, BARE.iron))).toBe(true);
  });
  it('cells that are still springing up are left out, and what is behind them stays closed', () => {
    const b = new Builder();
    b.box('wood', 0, 0, 0, 1, 0, 0);
    const [first, second] = b.con.parts;
    const skin = dress(b.con.parts, new Set([second.id]));
    expect(skin.has(second.id)).toBe(false);
    expect(cells(skin.get(first.id)!, 'wood.beam')).toBe(12);
  });
});
