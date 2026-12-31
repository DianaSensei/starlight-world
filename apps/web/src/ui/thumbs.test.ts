import { PART_KINDS, partDef, PRESETS, STORY } from '@starlight/sim';
import { expect, test } from 'vitest';
import { inHand, inShort } from './thumbs';

test('on a phone the sentences of the rules name buttons', () => {
  expect(inHand(true, 'Chưa chọn món để đóng. Lại gần bấm E.')).toBe('Chưa chọn món để đóng. Lại gần chạm nút vàng.');
  expect(inHand(true, 'Đang bị nhấc. Bấm Space để nhảy xuống.')).toBe('Đang bị nhấc. Chạm Nhảy để nhảy xuống.');
  expect(inHand(true, 'Máy đang chạy. Bấm F để giữ lại rồi hãy sửa.')).toBe('Máy đang chạy. Chạm Giữ lại để sửa rồi hãy sửa.');
  expect(inHand(true, 'Bấm Mua đủ, rồi bấm Nấu 5 lần.')).toBe('Bấm Mua đủ, rồi bấm Nấu 5 lần.');
  expect(inHand(false, 'Lại gần bấm E.')).toBe('Lại gần bấm E.');
});
test('no key is left to press in what parts, drawings and orders say', () => {
  const all = [...PART_KINDS.map((k) => partDef(k).text), ...Object.values(PRESETS).map((p) => p.text), ...STORY.flatMap((o) => [o.text, o.tip])];
  expect(all.filter((s) => /bấm E/i.test(s)).length).toBeGreaterThan(8);
  expect(all.map((s) => inHand(true, s)).filter((s) => /bấm (Tab|Space|[A-Z])(?![\p{L}\d])/iu.test(s))).toEqual([]);
});
test('a long list of what is missing is cut short where there is no room', () => {
  expect(inShort('Thiếu 36 đá, 49 gỗ, 8 sắt, 6 mạch điện, 5 cao su, 9 đồng, 1 tre')).toBe('Thiếu 36 đá, 49 gỗ và 5 thứ nữa');
  expect(inShort('Thiếu 3 đá, 2 gỗ')).toBe('Thiếu 3 đá, 2 gỗ');
  expect(inShort('Vướng công trình của phố')).toBe('Vướng công trình của phố');
});
