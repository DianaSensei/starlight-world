import { describe, expect, it } from 'vitest';
import { CONTENT } from '@starlight/content/content';
import { buildVillage, walkable } from './world';

/** What the map must hold whatever the seed or the content: nothing stands on water, nothing overlaps, everything can be reached. */
describe('world sanity', () => {
  const w = buildVillage();
  w.openStage = Infinity;
  const seen = Array.from({ length: w.height }, () => Array<boolean>(w.width).fill(false));
  const stack: [number, number][] = [[w.spawn.x, w.spawn.y]];
  seen[w.spawn.y][w.spawn.x] = true;
  while (stack.length) {
    const [x, y] = stack.pop()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < w.width && ny < w.height && !seen[ny][nx] && walkable(w, nx, ny)) (seen[ny][nx] = true), stack.push([nx, ny]);
    }
  }
  const reach = (x: number, y: number, r: number): boolean => {
    for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
      const nx = Math.round(x) + dx;
      const ny = Math.round(y) + dy;
      if (seen[ny]?.[nx] && Math.hypot(nx - x, ny - y) <= r) return true;
    }
    return false;
  };

  it('no free-looking tile is cut off from the spawn', () => {
    const lone: string[] = [];
    for (let y = 0; y < w.height; y++) for (let x = 0; x < w.width; x++) if (walkable(w, x, y) && !seen[y][x]) lone.push(`${x},${y}`);
    expect(lone).toEqual([]);
  });

  it('no prop or node stands in water', () => {
    const bad = w.props.filter((p) => p.kind !== 'bridge' && w.ground[p.y][p.x] === 'water').map((p) => `${p.kind}:${p.id ?? ''}@${p.x},${p.y}`);
    expect(bad).toEqual([]);
  });

  it('only cliffs share a tile', () => {
    const cell = new Map<string, string[]>();
    for (const p of w.props) for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) (cell.get(`${x},${y}`) ?? cell.set(`${x},${y}`, []).get(`${x},${y}`)!).push(p.kind + (p.id ? `:${p.id}` : ''));
    const bad = [...cell].filter(([, v]) => v.length > 1 && !v.every((n) => n === 'cliff')).map(([k, v]) => `${k}[${v}]`);
    expect(bad).toEqual([]);
  });

  it('every node, workshop, the board and the beacon can be reached on foot', () => {
    const bad = [...w.nodes.filter((n) => !reach(n.x, n.y, 1.6)).map((n) => n.id), ...w.stations.filter((s) => !reach(s.x, s.y, 1.6)).map((s) => s.id), ...(reach(w.board.x, w.board.y, 1.6) ? [] : ['board']), ...(reach(w.beacon.x, w.beacon.y, 1.6) ? [] : ['beacon'])];
    expect(bad).toEqual([]);
  });

  it('every pond has a shore to fish from', () => {
    const bad = w.ponds.filter((p) => {
      for (let y = p.y0 - 1; y <= p.y0 + p.h; y++) for (let x = p.x0 - 1; x <= p.x0 + p.w; x++) if (seen[y]?.[x]) return false;
      return true;
    });
    expect(bad.map((p) => p.id)).toEqual([]);
  });

  it('no resident place is inside a generated prop', () => {
    const bad = CONTENT.residents.flatMap((r) => [r.places.home, r.places.work, r.places.market].filter(([x, y]) => w.blocked[Math.round(y)][Math.round(x)]).map(() => r.id));
    expect(bad).toEqual([]);
  });
});
