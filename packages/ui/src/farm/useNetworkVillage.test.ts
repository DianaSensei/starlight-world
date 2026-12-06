import { describe, expect, it } from 'vitest';
import { refusalText } from './useNetworkVillage';

describe('refusalText', () => {
  it('says someone else got there first when a gather finds the node already used up', () => {
    expect(refusalText({ kind: 'gather', node: 'tree-1' }, 'Cây đã hết, sẽ mọc lại ở chỗ khác sau khoảng 14 phút.')).toBe('Người khác đã lấy trước rồi.');
    expect(refusalText({ kind: 'gather', node: 'tree-1' }, 'Đứng gần hơn để khai thác.')).toBe('Đứng gần hơn để khai thác.');
  });
  it('passes the server reason for other actions, with a fallback', () => {
    expect(refusalText({ kind: 'till', x: 0, y: 0 }, 'Đứng gần hơn.')).toBe('Đứng gần hơn.');
    expect(refusalText({ kind: 'till', x: 0, y: 0 }, '')).toBe('Máy chủ không nhận việc này.');
  });
});
