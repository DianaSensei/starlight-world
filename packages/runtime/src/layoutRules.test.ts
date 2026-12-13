/**
 * The world layout rules (docs/WORLD_LAYOUT_RULES.md): props, set dressing and residents keep the roads clear.
 * Failures list every offender with its tile so a future change can be fixed from the message alone.
 */
import { describe, expect, it } from 'vitest';
import { CONTENT as C } from '@starlight/content/content';
import { buildVillage, doorOf, doorsteps, PARCELS, walkable } from '@starlight/sim/world/world';
import { DECOR, NATURE_DECOR } from './decorData';

const W = buildVillage();
const VILLAGE_X = 26; // the village is x 0–25; the wilds start beyond the river
const road = (x: number, y: number) => x >= 0 && y >= 0 && x < W.width && y < W.height && (W.ground[y][x] === 'stone' || W.ground[y][x] === 'bridge');
/** On the road's edge: a neighbour (8 ways) that is not road. Only edge tiles may be covered by a prop. */
const edge = (x: number, y: number) => {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!road(x + dx, y + dy)) return true;
  return false;
};
/** The road's centre lines (x = 12 on the north-south road, y = 12 on the east-west one) and the crossing. */
const centre = (x: number, y: number) => road(x, y) && (x === 12 || y === 12 || (Math.abs(x - 12) <= 1 && Math.abs(y - 12) <= 1));
/** Landmarks that are meant to stand in the road (the beacon is the end of the north road). */
const EXEMPT = new Set(['beacon']);

describe('world layout rules: the roads stay clear', () => {
  it('blocking props and the stall counter cover at most the road edge, never the centre line', () => {
    const exempt = new Set<string>();
    for (const p of W.props) if (p.kind && EXEMPT.has(p.kind)) for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) exempt.add(`${x},${y}`);
    const bad: string[] = [];
    for (let y = 0; y < W.height; y++)
      for (let x = 0; x < VILLAGE_X; x++)
        if (W.blocked[y][x] && road(x, y) && !exempt.has(`${x},${y}`) && (!edge(x, y) || centre(x, y))) bad.push(`blocked tile (${x},${y}) sits inside the road`);
    expect(bad).toEqual([]);
  });

  it('set dressing stands off the road centre and no deeper than the road edge', () => {
    const bad: string[] = [];
    const check = (name: string, x: number, z: number) => {
      const tx = Math.floor(x), ty = Math.floor(z);
      if (tx >= VILLAGE_X) return;
      if (road(tx, ty) && (!edge(tx, ty) || centre(tx, ty))) bad.push(`decor ${name} at (${x},${z}) is on road tile (${tx},${ty})`);
    };
    for (const [, name, x, z] of DECOR) check(name, x, z);
    for (const [name, x, z] of NATURE_DECOR) check(name, x, z);
    expect(bad).toEqual([]);
  });

  it('every road keeps more than half its width free (3 of 5, 2 of 3)', () => {
    const bad: string[] = [];
    for (let x = 0; x < VILLAGE_X; x++) {
      const rows = [10, 11, 12, 13, 14].filter((y) => road(x, y));
      const free = rows.filter((y) => walkable(W, x, y)).length;
      if (road(x, 12) && free < Math.ceil((rows.length + 1) / 2)) bad.push(`east-west road at x=${x}: only ${free} of ${rows.length} tiles free`);
    }
    for (let y = 0; y < 40; y++) {
      const cols = y <= 14 ? [10, 11, 12, 13, 14] : [11, 12, 13];
      const width = cols.filter((x) => road(x, y)).length;
      const free = cols.filter((x) => road(x, y) && walkable(W, x, y)).length;
      if (road(12, y) && free < Math.ceil((width + 1) / 2)) bad.push(`north-south road at y=${y}: only ${free} of ${width} tiles free`);
    }
    expect(bad).toEqual([]);
  });

  it('residents stand near the road, never on its centre line or the crossing', () => {
    const bad: string[] = [];
    for (const r of C.residents)
      for (const [k, v] of Object.entries(r.places)) {
        const [x, y] = [Math.round(v[0]), Math.round(v[1])];
        if (x < VILLAGE_X && centre(x, y)) bad.push(`${r.id}.${k} stands on the road centre at (${x},${y})`);
      }
    expect(bad).toEqual([]);
  });

  it('nothing tall stands in front of a resident (toward the camera), so nobody is hidden', () => {
    // The camera looks from +x,+z. A tall prop whose tile lies up to 2.5 tiles toward the camera and within 0.8 tile sideways would cover the resident.
    const TALL_KINDS = new Set(['tree', 'deadtree', 'house', 'barn', 'forge', 'lair', 'camp']);
    const tall: { what: string; x: number; z: number }[] = [];
    for (const p of W.props) if (TALL_KINDS.has(p.kind)) for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) tall.push({ what: `${p.kind}${p.id ? ' ' + p.id : ''}`, x, z: y });
    for (const [n, x, z] of NATURE_DECOR) if (n === 'market_stall') tall.push({ what: 'market stall', x: Math.floor(x), z: Math.floor(z) });
    const bad: string[] = [];
    for (const r of C.residents)
      for (const [k, v] of Object.entries(r.places)) {
        const [x, y] = v;
        if (x >= VILLAGE_X) continue;
        for (const t of tall) {
          const dx = t.x - x;
          const dz = t.z - y;
          const along = (dx + dz) * Math.SQRT1_2;
          const across = Math.abs(dx - dz) * Math.SQRT1_2;
          if (along > 0.1 && along < 2.5 && across < 0.8) bad.push(`${r.id}.${k} at (${x},${y}) is hidden by ${t.what} at (${t.x},${t.z})`);
        }
      }
    expect(bad).toEqual([]);
  });
});

describe('world layout rules: residents do not crowd the trunks', () => {
  it('no village resident spot is within 1.4 tiles of a tree', () => {
    const trees = W.props.filter((p) => p.kind === 'tree' || p.kind === 'deadtree');
    const bad: string[] = [];
    for (const r of C.residents)
      for (const [k, [x, y]] of Object.entries(r.places))
        if (x < VILLAGE_X) for (const t of trees) if (Math.hypot(t.x - x, t.y - y) < 1.4) bad.push(`${r.id}.${k} at (${x},${y}) crowds the tree at (${t.x},${t.y})`);
    expect(bad).toEqual([]);
  });

  it('no resident spot is on a farm plot', () => {
    const bad: string[] = [];
    for (const r of C.residents)
      for (const [k, [x, y]] of Object.entries(r.places))
        for (const p of PARCELS) if (x >= p.x0 && x < p.x0 + p.w && y >= p.y0 && y < p.y0 + p.h) bad.push(`${r.id}.${k} at (${x},${y}) is on the ${p.id} plot`);
    expect(bad).toEqual([]);
  });
});

describe('world layout rules: doors face roads', () => {
  const buildings = W.props.filter((p) => (p.kind === 'house' || p.kind === 'barn') && p.x < VILLAGE_X);
  it('every house and barn has a door side', () => {
    expect(buildings.filter((p) => !doorOf(p)).map((p) => `${p.kind}@${p.x},${p.y}`)).toEqual([]);
  });
  it('the doorstep is free and walks to a road within 8 steps', () => {
    const bad: string[] = [];
    for (const p of buildings) {
      const steps = doorsteps(p);
      if (!steps.length || steps.some((s) => !walkable(W, s.x, s.y))) {
        bad.push(`${p.kind}@${p.x},${p.y}: doorstep ${steps.map((s) => `(${s.x},${s.y})`).join(' ')} is blocked`);
        continue;
      }
      // Breadth-first over walkable tiles from the doorstep to the nearest road tile.
      const seen = new Set<string>(steps.map((s) => `${s.x},${s.y}`));
      let frontier = steps.map((s) => ({ x: s.x, y: s.y }));
      let reached = frontier.some((t) => road(t.x, t.y));
      for (let d = 0; d < 8 && !reached; d++) {
        const next: { x: number; y: number }[] = [];
        for (const t of frontier)
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const x = t.x + dx;
            const y = t.y + dy;
            if (seen.has(`${x},${y}`) || !walkable(W, x, y)) continue;
            seen.add(`${x},${y}`);
            next.push({ x, y });
            if (road(x, y)) reached = true;
          }
        frontier = next;
      }
      if (!reached) bad.push(`${p.kind}@${p.x},${p.y}: no road within 8 steps of the door`);
    }
    expect(bad).toEqual([]);
  });
});
