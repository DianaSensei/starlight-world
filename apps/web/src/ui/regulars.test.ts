import type { Mirror } from '@starlight/net';
import { REGULARS, v3, ZONES, type Regulars } from '@starlight/sim';
import { expect, test } from 'vitest';
import { owed } from './regulars';

const world = (regulars: Regulars): Mirror => ({ shown: 0, town: { regulars } }) as unknown as Mirror;
const on = (grade = 0, got = 0) => ({ on: true, grade, days: 0, got, day: 0 });
const at = v3(ZONES.hill.x, ZONES.hill.y, ZONES.hill.z);

test('one customer has a card that says where to; several share one, the nearest first', () => {
  expect(owed(world({}), at)).toEqual([]);
  const [one, ...none] = owed(world({ hill: on() }), at);
  expect(none).toEqual([]);
  expect(one).toMatchObject({ title: 'Cô Ba: cơm nắm', count: '0/1', line: 'Thùng hàng bán tới Đồi Gió, còn 0 m' });

  const all = owed(world(Object.fromEntries(Object.keys(REGULARS).map((k) => [k, on(1, k === 'hill' ? 1 : 0)]))), at);
  expect(all).toHaveLength(1);
  expect(all[0].count).toBe('1/10');
  expect(all[0].rows).toHaveLength(3);
  expect(all[0].rows![0]).toEqual({ text: 'Cô Ba: trà nóng', count: '1/2' });
  expect(all[0].line).toBe('và 2 mối nữa trong Sổ đơn');
  // Whoever has got everything for today is off the list.
  expect(owed(world({ hill: on(0, 1), village: on() }), at)[0].title).toBe('Ông Năm: cơm nắm');
});
