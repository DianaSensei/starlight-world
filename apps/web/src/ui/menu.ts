import { PAINTS } from '@starlight/sim';
import { el, fill } from './dom';
import { folkCard, type FolkHost } from './folk';
import { settingsRows, type SettingsHost } from './settings';

export interface MenuHost extends SettingsHost {
  hasSave: boolean;
  play(): void;
  fresh(): void;
  online: ((room: string) => void) | null;
}

export function startMenu(h: MenuHost): HTMLElement {
  const s = h.settings;
  const name = el<'input'>('input', { value: s.name, maxLength: 16, placeholder: 'Đậu', oninput: () => { s.name = name.value; h.apply(); } });
  const colors = el('div.paints');
  const drawColors = (): void => fill(colors, ...PAINTS.slice(1, 10).map((c, i) => el(`button${s.color === i + 1 ? '.on' : ''}`, { style: { background: c }, 'aria-label': `Màu ${i + 1}`, onclick: () => { s.color = i + 1; h.apply(); drawColors(); } })));
  drawColors();
  // The settings take the place of everything else here, or the two of them would not fit on the screen.
  const tune = (on: boolean): void => void menu.classList.toggle('tuning', on);
  const set = el('div.tune', el('div.rowb', el('h2', 'Cài đặt'), el('button.go', { onclick: () => tune(false) }, 'Xong')), settingsRows(h));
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
  const menu = el('div.menu',
    el('h1', 'Phố Đậu'),
    el('p.lead', 'Bão thổi tắt hết đèn trên quần đảo. Hãy xây bất cứ thứ gì đi được, bay được, nổi được, rồi thắp sáng lại từng con phố.'),
    el('label', 'Tên đậu', name), colors,
    el('button.go.big', { onclick: h.play }, h.hasSave ? 'Chơi tiếp' : 'Vào phố'),
    el('div.rowb', h.hasSave && again, el('button', { onclick: () => tune(true) }, 'Cài đặt')),
    h.online && el('div.rowb', room, el('button', { onclick: () => h.online!(room.value.trim().toUpperCase() || 'PHO') }, 'Chơi chung')),
    set);
  return menu;
}

export interface PauseHost extends SettingsHost {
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
