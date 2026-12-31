/** What the buttons are called where there are no keys. */
export const THUMB: Record<string, string> = { E: 'nút vàng', B: 'Bản vẽ', Q: 'Linh kiện', J: 'Đơn', M: 'Mua đủ', X: 'Nối', U: 'Thừng', Tab: 'Túi', Space: 'Nhảy', C: 'Lăn', 1: 'ô 1', 2: 'ô 2' };
const BUTTON: Record<string, string> = { ...THUMB, F: 'Thả cho chạy', O: 'hình máy ảnh', I: 'hình phao câu' };

/** A sentence of the rules names keys. Whoever plays with fingers reads what to touch instead. */
export function inHand(touch: boolean, s: string): string {
  if (!touch) return s;
  return s.replace(/([Bb])ấm F để giữ lại/gu, (_, b: string) => `${b === 'B' ? 'Chạm' : 'chạm'} Giữ lại để sửa`)
    .replace(/([Bb])ấm (Tab|Space|[A-Z])(?![\p{L}\d])/gu, (all, b: string, k: string) => (BUTTON[k] ? `${b === 'B' ? 'Chạm' : 'chạm'} ${BUTTON[k]}` : all));
}

/** What is missing, for a card without room for all of it: the button beside it buys the lot anyway. */
export function inShort(s: string): string {
  const all = /^Thiếu (.+?)\.?$/u.exec(s)?.[1].split(', ') ?? [];
  return all.length > 3 ? `Thiếu ${all.slice(0, 2).join(', ')} và ${all.length - 2} thứ nữa` : s;
}
