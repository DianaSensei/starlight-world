import { PAINTS } from '@starlight/sim';
import { TIERS, type Tier } from '../gfx/stage';
import { FINGERS, type Settings } from '../play/store';
import { el, fill } from './dom';
import { folkCard, type FolkHost } from './folk';

export interface MenuHost {
  settings: Settings;
  /** Saves settings and applies what can change at once. */
  apply(): void;
  hasSave: boolean;
  play(): void;
  fresh(): void;
  online: ((room: string) => void) | null;
}

export function settingsRows(h: Pick<MenuHost, 'settings' | 'apply'>): HTMLElement {
  const s = h.settings;
  const range = (label: string, k: 'mouse' | 'wide' | 'music' | 'sound', lo: number, hi: number): Node[] => [
    el('label', { htmlFor: `set-${k}` }, label),
    el<'input'>('input', { id: `set-${k}`, type: 'range', min: String(lo), max: String(hi), step: '0.05', value: String(s[k]), oninput: (e: Event) => { s[k] = Number((e.target as HTMLInputElement).value); h.apply(); } }),
  ];
  const choice = <K extends 'flip' | 'raw' | 'slide'>(label: string, k: K, of: readonly (readonly [Settings[K], string])[]): Node[] => {
    const row = el('div.tabs');
    const draw = (): void => fill(row, ...of.map(([v, name]) => el(`button${s[k] === v ? '.on' : ''}`, { onclick: () => { s[k] = v; h.apply(); draw(); } }, name)));
    draw();
    return [el('span', label), row];
  };
  const tiers = el('div.tabs');
  const note = el('span.soft');
  const first = s.tier;
  const draw = (): void => {
    fill(tiers, ...(Object.keys(TIERS) as Tier[]).map((t) => el(`button${s.tier === t ? '.on' : ''}`, { onclick: () => { s.tier = t; h.apply(); note.textContent = t === first ? '' : 'Tải lại trang để áp dụng.'; draw(); } }, TIERS[t].name)));
  };
  draw();
  const look = [...range('Độ nhạy nhìn', 'mouse', 0.2, 3), ...range('Góc nhìn rộng', 'wide', 0.85, 1.3), ...choice('Nhìn lên, xuống', 'flip', [[false, 'Thuận'], [true, 'Đảo ngược']])];
  // Fingers on glass have neither a wheel nor a pointer.
  const hand = FINGERS ? [] : [...choice('Lăn, vuốt hai ngón', 'slide', [['auto', 'Tự nhận'], ['zoom', 'Xa, gần'], ['look', 'Xoay nhìn']]), ...choice('Gia tốc chuột', 'raw', [[false, 'Theo máy'], [true, 'Tắt']])];
  return el('div.set', el('span', 'Hình ảnh'), el('div', tiers, note), ...look, ...hand, ...range('Nhạc', 'music', 0, 1), ...range('Âm thanh', 'sound', 0, 1));
}

export function startMenu(h: MenuHost): HTMLElement {
  const s = h.settings;
  const name = el<'input'>('input', { value: s.name, maxLength: 16, placeholder: 'Đậu', oninput: () => { s.name = name.value; h.apply(); } });
  const colors = el('div.paints');
  const drawColors = (): void => fill(colors, ...PAINTS.slice(1, 10).map((c, i) => el(`button${s.color === i + 1 ? '.on' : ''}`, { style: { background: c }, 'aria-label': `Màu ${i + 1}`, onclick: () => { s.color = i + 1; h.apply(); drawColors(); } })));
  drawColors();
  const set = el('div', { hidden: true }, settingsRows(h));
  let sure = false;
  const again = el<'button'>('button', { onclick: () => {
    if (!sure && h.hasSave) {
      sure = true;
      again.textContent = 'Xoá phố cũ, chắc chưa?';
      return;
    }
    h.fresh();
  } }, 'Phố mới');
  const room = el<'input'>('input', { maxLength: 12, placeholder: 'Mã phòng', style: { minWidth: '0' } });
  return el('div.menu',
    el('h1', 'Phố Đậu'),
    el('p.lead', 'Bão thổi tắt hết đèn trên quần đảo. Hãy xây bất cứ thứ gì đi được, bay được, nổi được, rồi thắp sáng lại từng con phố.'),
    el('label', 'Tên đậu', name), colors,
    el('button.go.big', { onclick: h.play }, h.hasSave ? 'Chơi tiếp' : 'Vào phố'),
    el('div.rowb', h.hasSave && again, el('button', { onclick: () => { set.hidden = !set.hidden; } }, 'Cài đặt')),
    h.online && el('div.rowb', room, el('button', { onclick: () => h.online!(room.value.trim().toUpperCase() || 'PHO') }, 'Chơi chung')),
    set);
}

export interface PauseHost extends Pick<MenuHost, 'settings' | 'apply'> {
  sandbox: boolean;
  /** Buttons that call seasons and weather; sandbox only. */
  sky: HTMLElement | null;
  /** Shared towns only. */
  folk: FolkHost | null;
  resume(): void;
  setSandbox(on: boolean): void;
  unstick(): void;
  leave(): void;
  /** Things that have no button of their own while playing with fingers. */
  more: [name: string, run: () => void][];
}
export function pausePanel(h: PauseHost): HTMLElement {
  const folk = h.folk && folkCard(h.folk);
  const p = el('div.panel', { style: { width: 'min(560px, calc(100vw - 48px))' } }, el('header', el('h2', h.folk ? 'Phố vẫn đang chạy' : 'Tạm dừng'), el('button.go', { onclick: h.resume }, 'Chơi tiếp')),
    el('div.list.scroll', { style: { gap: '18px' } }, h.more.length > 0 && el('div.tabs', ...h.more.map(([n, run]) => el('button', { onclick: run }, n))), settingsRows(h), folk,
      el('div.card', el('div.foot', el('div', el('h3', 'Chế độ sáng tạo'), el('p.soft', 'Linh kiện miễn phí và mở hết, để thử nghiệm thoải mái.')), el('button', { onclick: () => { h.setSandbox(!h.sandbox); h.resume(); } }, h.sandbox ? 'Tắt' : 'Bật'))), h.sky,
      el('div.foot', { style: { display: 'flex', gap: '8px' } }, el('button', { onclick: () => { h.unstick(); h.resume(); } }, 'Kẹt? Về chỗ đất phẳng'), el('button', { onclick: () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()) }, 'Toàn màn hình'), el('button.quiet', { onclick: h.leave }, 'Về màn hình đầu'))));
  p.addEventListener('phodau-town', () => folk?.dispatchEvent(new CustomEvent('phodau-town')));
  return p;
}
