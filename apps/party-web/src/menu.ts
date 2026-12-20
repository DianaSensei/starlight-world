import { generateRoomCode, normalizeRoomCode } from '@starlight/party-net';
import type { GameId } from '@starlight/party-sim';
import { GAMES } from './games';

export type MenuChoice = { kind: 'local'; game: GameId } | { kind: 'online'; name: string; code: string; game: GameId };

const NAME_KEY = 'party.name';
const NAME_MAX = 16;

/** Where the party server is when the page does not say: the same machine that served the page, port 8789. */
export function defaultServerBase(loc: Pick<Location, 'protocol' | 'hostname'>): string {
  return `${loc.protocol === 'https:' ? 'wss' : 'ws'}://${loc.hostname}:8789/party`;
}

/** The address of one room: `base` is `ws://host:port/party`. */
export const roomUrl = (base: string, code: string): string => `${base.replace(/\/$/, '')}/${code}`;

/** What the page shows while a name is typed: trimmed and cut to length. */
export const cleanTypedName = (raw: string): string => raw.trim().slice(0, NAME_MAX);

const css = (el: HTMLElement, s: Partial<CSSStyleDeclaration>): void => void Object.assign(el.style, s);

function el<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, s: Partial<CSSStyleDeclaration>, text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  css(e, s);
  e.textContent = text;
  parent.appendChild(e);
  return e;
}

/**
 * The first screen: a name, then make a room, join one by its code, or play alone. Resolves once the player chooses
 * and removes itself. `initialCode` (from a shared link) is filled in and focused.
 */
export function showMenu(root: HTMLElement, opts: { initialName: string; initialCode: string; initialGame: GameId; random: () => number }): Promise<MenuChoice> {
  return new Promise((resolve) => {
    const wrap = el(root, 'div', { position: 'absolute', inset: '0', display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'auto', background: 'rgba(143,180,232,0.55)' });
    const card = el(wrap, 'div', { width: '380px', padding: '26px 28px', borderRadius: '18px', background: 'rgba(255,255,255,0.94)', color: '#1d2b4d', textShadow: 'none', boxShadow: '0 10px 40px rgba(20,30,60,0.35)', font: '500 16px system-ui' });
    el(card, 'div', { font: '800 34px system-ui', marginBottom: '4px' }, 'Sàn sụp');
    el(card, 'div', { opacity: '0.7', marginBottom: '14px' }, 'Chơi cùng bạn bè: chọn trò, tạo phòng và gửi mã.');

    // Which game to play alone, or to start a new room with. Joining a room plays whatever its host chose.
    let game: GameId = opts.initialGame;
    el(card, 'div', { font: '600 13px system-ui', margin: '0 0 4px', opacity: '0.75' }, 'Trò chơi (khi chơi một mình hoặc tạo phòng)');
    const gameRow = el(card, 'div', { display: 'flex', gap: '6px' });
    const gameBtns = GAMES.map((g) => {
      const b = el(gameRow, 'button', { flex: '1', padding: '8px 4px', borderRadius: '10px', font: '700 14px system-ui', cursor: 'pointer', border: '2px solid #c9d6ee' }, g.name);
      b.onclick = () => {
        game = g.id;
        paint();
      };
      return { id: g.id, b };
    });
    const blurb = el(card, 'div', { font: '500 13px system-ui', opacity: '0.75', margin: '6px 0 4px', minHeight: '34px' });
    const paint = () => {
      for (const { id, b } of gameBtns) css(b, { background: id === game ? '#3da5ff' : '#fff', color: id === game ? '#fff' : '#1d2b4d', borderColor: id === game ? '#3da5ff' : '#c9d6ee' });
      blurb.textContent = GAMES.find((g) => g.id === game)!.blurb;
    };
    paint();

    const field = (label: string, value: string, placeholder: string): HTMLInputElement => {
      el(card, 'div', { font: '600 13px system-ui', margin: '10px 0 4px', opacity: '0.75' }, label);
      const i = el(card, 'input', { width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: '10px', border: '2px solid #c9d6ee', font: '600 18px system-ui', outline: 'none' });
      i.value = value;
      i.placeholder = placeholder;
      return i;
    };
    const nameIn = field('Tên của bạn', opts.initialName, 'Tên hiển thị');
    nameIn.maxLength = NAME_MAX;
    const codeIn = field('Mã phòng', opts.initialCode, 'Ví dụ K7P2M');
    codeIn.maxLength = 9;
    css(codeIn, { textTransform: 'uppercase', letterSpacing: '3px' });
    const err = el(card, 'div', { color: '#c0392b', font: '600 13px system-ui', minHeight: '18px', marginTop: '6px' });

    const btn = (text: string, primary: boolean): HTMLButtonElement => {
      const b = el(card, 'button', { width: '100%', marginTop: '8px', padding: '11px', borderRadius: '10px', border: primary ? 'none' : '2px solid #c9d6ee', background: primary ? '#3da5ff' : '#fff', color: primary ? '#fff' : '#1d2b4d', font: '700 16px system-ui', cursor: 'pointer' }, text);
      return b;
    };
    const join = btn('Vào phòng', true);
    const create = btn('Tạo phòng mới', false);
    const solo = btn('Chơi với máy (3 bot)', false);

    const finish = (c: MenuChoice) => {
      if (c.kind === 'online') {
        try {
          localStorage.setItem(NAME_KEY, c.name);
        } catch {
          // Storage may be blocked; the name is just not remembered.
        }
      }
      wrap.remove();
      resolve(c);
    };
    const name = () => cleanTypedName(nameIn.value);
    const go = (code: string | null) => {
      if (!name()) {
        err.textContent = 'Hãy nhập tên.';
        nameIn.focus();
        return;
      }
      if (!code) {
        err.textContent = 'Mã phòng gồm 3 đến 8 chữ hoặc số.';
        codeIn.focus();
        return;
      }
      finish({ kind: 'online', name: name(), code, game });
    };
    const doJoin = () => go(normalizeRoomCode(codeIn.value));
    join.onclick = doJoin;
    create.onclick = () => go(generateRoomCode(opts.random));
    solo.onclick = () => finish({ kind: 'local', game });
    for (const i of [nameIn, codeIn]) {
      i.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') doJoin();
      });
    }
    (opts.initialCode && opts.initialName ? join : opts.initialName ? codeIn : nameIn).focus();
  });
}

export function savedName(): string {
  try {
    return cleanTypedName(localStorage.getItem(NAME_KEY) ?? '');
  } catch {
    return '';
  }
}
