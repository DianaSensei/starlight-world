import type { ConView } from '@starlight/net';
import { Builder, buildPreset, type PresetId } from '@starlight/sim';
import { expect, test } from 'vitest';
import { helm, type Helm } from './pilot';

const seen = (b: Builder, anchored = false): Helm => {
  const { parts, wires } = b.con;
  return helm({ parts, wires, anchored, rev: 1, byId: new Map(parts.map((p) => [p.id, p])) } as unknown as ConView, parts.find((p) => p.kind === 'seat')!.id);
};
const preset = (id: PresetId, anchored = false): Helm => {
  const b = new Builder();
  Object.assign(b.con, buildPreset(id));
  return seen(b, anchored);
};

test('the keys that are shown in a seat are those its wires lead to', () => {
  expect(preset('derrick', true)).toEqual({ keys: [['A D', 'Quay'], ['Space', 'Cuốn dây'], ['C', 'Nhả dây']], pads: ['Nhả dây', 'Cuốn dây'], special: true, more: [['E', 'Rời ghế']] });
  expect(preset('cart')).toEqual({ keys: [['W A S D', 'Lái']], pads: ['Xuống', 'Lên'], special: false, more: [['E', 'Rời ghế'], ['F', 'Dừng hẳn']] });
  expect(preset('drone').keys).toContainEqual(['Space', 'Lên']);
  // Nobody can stop up in the air.
  expect(preset('drone').more).toEqual([['E', 'Rời ghế']]);
});

test('an arm somebody has built explains itself, and what is not wired to the seat is left out', () => {
  const b = new Builder();
  const seat = b.put('seat', 0, 0, 0);
  const [turn, bend, push, far] = [b.put('rotor', 1, 0, 0), b.put('hinge', 2, 0, 0), b.put('piston', 3, 0, 0), b.put('winch', 4, 0, 0)];
  bend.cfg = 1;
  push.cfg = 1;
  for (const p of [turn, bend, push]) b.wire(seat, p);
  far.cfg = 2;
  const h = seen(b);
  expect(h.keys).toEqual([['W A S D', 'Lái'], ['A D', 'Quay'], ['W S', 'Gập, đẩy ra']]);
  expect(h.pads).toEqual(['Xuống', 'Lên']);
});
