import { it } from 'vitest';
import { drawLookout } from './lookout';
import { analyse } from './structure';
import type { Part } from './construct';
import type { PartKind } from './parts';

const kg = (parts: Part[], at: [number, number, number, number][]): Map<number, number> => {
  const m = new Map<number, number>();
  for (const [x, y, z, k] of at) {
    const p = parts.find((q) => q.x === x && q.y === y && q.z === z);
    if (!p) throw new Error(`no part at ${x} ${y} ${z}`);
    m.set(p.id, (m.get(p.id) ?? 0) + k);
  }
  return m;
};
const worst = (parts: Part[], load: Map<number, number>): string => {
  const s = analyse(parts, load);
  const l = [...s.ratio].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, r]) => { const p = parts.find((q) => q.id === id)!; return `${r.toFixed(2)} ${p.kind}(${p.x},${p.y},${p.z})`; });
  return l.join('  ');
};
const LOADS: Record<string, [number, number, number, number][]> = {
  empty: [],
  'two beans': [[2, 10, 2, 12], [2, 10, 1, 12]],
  'four beans': [[2, 10, 2, 12], [2, 10, 1, 12], [0, 10, 3, 12], [1, 10, 3, 12]],
  'bell on the floor + 2 beans + winch': [[1, 10, 2, 60], [2, 10, 2, 12], [2, 10, 1, 26]],
  'bell at the west edge + 2 beans + winch': [[0, 10, 2, 60], [2, 10, 2, 12], [2, 10, 1, 26]],
  'bell at the NW corner + 4 beans + winch': [[0, 10, 1, 60], [2, 10, 2, 12], [2, 10, 1, 38], [1, 10, 1, 24]],
  'bell on the roof beam': [[1, 15, 2, 60]],
  'bell on the roof beam + 4 beans + winch': [[1, 15, 2, 60], [2, 10, 2, 12], [2, 10, 1, 38], [1, 10, 1, 24]],
  'four crates and six beans': [[1, 10, 2, 60], [2, 10, 2, 60], [1, 10, 3, 72], [2, 10, 1, 12]],
  'rope over the roof edge 1200 N': [[0, 15, 2, 122], [2, 10, 2, 12]],
  'pulley under the eaves 1200 N': [[-1, 15, 2, 122], [2, 10, 2, 12]],
  'bell part + pulley under the eaves': [[1, 15, 2, 60], [-1, 15, 2, 122], [2, 10, 2, 24]],
};
const extra = (add: [PartKind, number, number, number][]): Part[] => {
  const { con } = drawLookout();
  let id = 9e6;
  for (const [kind, x, y, z] of add) {
    const i = con.parts.findIndex((p) => p.x === x && p.y === y && p.z === z);
    const p = { ...con.parts[0], id: ++id, kind, x, y, z } as Part;
    if (i >= 0) con.parts[i] = p;
    else con.parts.push(p);
  }
  return con.parts;
};
const post = (kind: PartKind, x: number, z: number, y0 = 1, y1 = 9): [PartKind, number, number, number][] => [['foundation', x, 0, z], ...Array.from({ length: y1 - y0 + 1 }, (_, k): [PartKind, number, number, number] => [kind, x, y0 + k, z])];
it('tower', () => {
  const corners = (kind: PartKind) => [0, 3].flatMap((x) => [0, 4].flatMap((z) => post(kind, x, z)));
  const roof = (kind: PartKind) => [0, 3].flatMap((x) => [0, 4].flatMap((z) => [11, 12, 13, 14].map((y): [PartKind, number, number, number] => [kind, x, y, z])));
  const mids = (kind: PartKind) => [...post(kind, 0, 2), ...post(kind, 3, 2)];
  const beams = (kind: PartKind, y: number): [PartKind, number, number, number][] => [0, 3].flatMap((x) => [0, 1, 2, 3, 4].map((z): [PartKind, number, number, number] => [kind, x, y, z]));
  const plans: Record<string, Part[]> = {
    'iron frame, no mids': extra([...corners('iron'), ...roof('iron'), ...beams('iron', 10), ...beams('iron', 15)]),
    'iron frame, wood corner legs, no mids': extra([...roof('iron'), ...beams('iron', 10), ...beams('iron', 15)]),
    'iron legs, bamboo roof posts, beams': extra([...corners('iron'), ...beams('iron', 10), ...beams('iron', 15)]),
    'iron legs, wood roof posts, beams': extra([...corners('iron'), ...roof('wood'), ...beams('iron', 10), ...beams('iron', 15)]),
    'all iron + iron floor beams': extra([...corners('iron'), ...mids('wood'), ...roof('iron'), ...beams('iron', 10), ...beams('iron', 15)]),
  };
  for (const [name, parts] of Object.entries(plans)) {
    console.log(`== ${name}, ${parts.length} parts`);
    for (const [l, at] of Object.entries(LOADS)) console.log(`${l.padEnd(44)} ${worst(parts, kg(parts, at))}`);
  }
});
