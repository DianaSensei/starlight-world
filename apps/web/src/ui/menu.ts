import { PAINTS } from '@starlight/sim';
import { codeOf, type OpenTown } from '../play/where';
import { bringCard, type BringHost } from './bring';
import { el, fill } from './dom';
import { folkCard, inviteCard, type FolkHost } from './folk';
import { settingsRows, type SettingsHost } from './settings';
import { EDITION } from './version';

export interface MenuHost extends SettingsHost {
  hasSave: boolean;
  play(): void;
  fresh(): void;
  online: ((code: string) => void) | null;
  /** The town a friend's link leads to, '' without one. */
  asked: string;
  /** The town shared last. */
  last: string;
  /** Towns people of this network are in, and what others here have to open to get to this game ('' when it is not open to them). */
  near(): Promise<{ towns: OpenTown[]; door: string }>;
}

/** Friends on the same network are one click away, without a code or an address. `onCompany`: whether anybody plays there. */
function nearBox(h: MenuHost, home: () => boolean, onCompany: (some: boolean) => void): HTMLElement {
  const box = el('div.near', { hidden: true });
  let was = '';
  const look = async (): Promise<void> => {
    const { towns, door } = await h.near();
    if (!home()) return;
    const now = JSON.stringify([towns, door]);
    // Only what changed is drawn again: a button that is replaced under the finger takes no click.
    if (now !== was) {
      was = now;
      box.hidden = !towns.length && !door;
      onCompany(towns.some((t) => !t.full));
      fill(box, towns.length > 0 && el('b', 'Đang chơi trong mạng này'),
        ...towns.map((t) => el('button.go', { disabled: t.full, onclick: () => h.online!(t.code) }, el('b', t.code), el('span', t.full ? `đủ ${t.folk.length} đậu` : t.folk.join(', ')))),
        door && el('p', 'Máy khác cùng mạng mở ', el('b', door)));
    }
    setTimeout(() => home() && void look(), 3000);
  };
  void look();
  return box;
}

export function startMenu(h: MenuHost): HTMLElement {
  const s = h.settings;
  const asked = h.online && h.asked;
  const enter = (go: () => void) => (e: KeyboardEvent): void => void (e.key === 'Enter' && !e.isComposing && go());
  const name = el<'input'>('input', { value: s.name, maxLength: 16, placeholder: 'Đậu', onkeydown: asked ? enter(() => h.online!(asked)) : undefined, oninput: () => { s.name = name.value; h.apply(); } });
  const colors = el('div.paints');
  const drawColors = (): void => fill(colors, ...PAINTS.slice(1, 10).map((c, i) => el(`button${s.color === i + 1 ? '.on' : ''}`, { style: { background: c }, 'aria-label': `Màu ${i + 1}`, onclick: () => { s.color = i + 1; h.apply(); drawColors(); } })));
  drawColors();
  // The settings take the place of everything else here, or the two of them would not fit on the screen.
  const tune = (on: boolean): void => {
    menu.classList.toggle('tuning', on);
    menu.scrollTop = 0;
  };
  const set = el('div.tune', el('div.rowb', el('h2', 'Cài đặt'), el('button.go', { onclick: () => tune(false) }, 'Xong')), settingsRows(h));
  // The question goes away by itself, or a button that wipes the town would lie there waiting for a slip of the finger.
  let sure = false;
  const ask = (on: boolean): void => {
    sure = on;
    again.textContent = on ? 'Xoá phố cũ, chắc chưa?' : 'Phố mới';
    again.classList.toggle('sure', on);
  };
  const again = el<'button'>('button', { onclick: () => {
    if (sure || !h.hasSave) return h.fresh();
    ask(true);
    setTimeout(ask, 6000, false);
  } }, 'Phố mới');
  const join = (): void => h.online!(codeOf(room.value) || (room.value.trim() ? room.value : 'PHO'));
  const room = el<'input'>('input', { value: h.last, maxLength: 24, placeholder: 'Mã phố', style: { minWidth: '0' }, onkeydown: enter(join) });
  const tuning = el('button', { onclick: () => tune(true) }, 'Cài đặt');
  const menu: HTMLElement = el('div.menu',
    el('h1', 'Phố Đậu'),
    el('p.lead', asked ? `Bạn được rủ vào phố ${asked}. Đặt tên, chọn màu rồi vào thôi.` : 'Bão thổi tắt hết đèn trên quần đảo. Hãy xây bất cứ thứ gì đi được, bay được, nổi được, rồi thắp sáng lại từng con phố.'),
    el('label', 'Tên đậu', name), colors,
    ...(asked
      ? [el('button.go.big', { onclick: () => h.online!(asked) }, `Vào phố ${asked}`), el('div.rowb', el('button', { onclick: h.play }, 'Chơi một mình'), tuning)]
      : [el('button.go.big', { onclick: h.play }, h.hasSave ? 'Chơi tiếp' : 'Vào phố'), el('div.rowb', h.hasSave && again, tuning), h.online && el('div.rowb', room, el('button', { onclick: join }, 'Chơi chung')), h.online && nearBox(h, () => menu.isConnected, (some) => menu.classList.toggle('company', some))]),
    el('p.edition', EDITION), set);
  return menu;
}

export interface PauseHost extends SettingsHost {
  /** The town has answered. Until then there is only the way out. */
  known: boolean;
  sandbox: boolean;
  /** Buttons that call seasons and weather; sandbox only. */
  sky: HTMLElement | null;
  /** Shared towns only. */
  folk: FolkHost | null;
  /** The own town only, where there is a server to take it to. */
  bring: BringHost | null;
  resume(): void;
  setSandbox(on: boolean): void;
  unstick(): void;
  leave(): void;
  /** Things that have no button of their own while playing with fingers. */
  more: [name: string, run: () => void][];
}
export function pausePanel(h: PauseHost): HTMLElement {
  const folk = h.folk && folkCard(h.folk);
  const leave = el(`button${h.known ? '.quiet' : ''}`, { onclick: h.leave }, 'Về màn hình đầu');
  const p = el('div.panel', { style: { width: 'min(560px, calc(100vw - 48px))' } }, el('header', el('h2', !h.known ? 'Phố chưa trả lời' : h.folk ? 'Phố vẫn đang chạy' : 'Tạm dừng', el('small.edition', EDITION)), el('button.go', { onclick: h.resume }, h.known ? 'Chơi tiếp' : 'Chờ tiếp')),
    el('div.list.scroll', { style: { gap: '18px' } }, !h.known && el('div.card', el('div.foot', el('p.soft', 'Máy giữ phố đang tắt hay mất mạng. Trang vẫn tự thử lại, phố trả lời là vào ngay.'), leave)), h.folk && inviteCard(h.folk), h.bring && bringCard(h.bring), h.more.length > 0 && el('div.tabs', ...h.more.map(([n, run]) => el('button', { onclick: run }, n))), settingsRows(h), folk,
      h.known && el('div.card', el('div.foot', el('div', el('h3', 'Chế độ sáng tạo'), el('p.soft', 'Linh kiện miễn phí và mở hết, để thử nghiệm thoải mái.')), el('button', { onclick: () => { h.setSandbox(!h.sandbox); h.resume(); } }, h.sandbox ? 'Tắt' : 'Bật'))), h.sky,
      el('div.foot', { style: { display: 'flex', gap: '8px' } }, h.known && el('button', { onclick: () => { h.unstick(); h.resume(); } }, 'Kẹt? Về chỗ đất phẳng'), el('button', { onclick: () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()) }, 'Toàn màn hình'), h.known && leave)));
  p.addEventListener('phodau-town', () => folk?.dispatchEvent(new CustomEvent('phodau-town')));
  return p;
}
