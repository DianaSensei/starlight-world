import { generateRoomCode, normalizeRoomCode } from '@starlight/party-net';
import { cleanTypedName, savedName, saveName } from '../menu';
import { h } from './dom';

export type MenuChoice = { kind: 'local'; name: string } | { kind: 'online'; name: string; code: string };

/**
 * The first screen: a name, then make a room, join one by its code, or play with computer players. Resolves once the
 * player chooses and removes itself. `initialCode` (from a shared link) is filled in.
 */
export function showMenu(root: HTMLElement, opts: { initialName: string; initialCode: string; random: () => number }): Promise<MenuChoice> {
  return new Promise((resolve) => {
    const err = h('div', { cls: 'menu__err' });
    const nameIn = h('input', { cls: 'input', value: opts.initialName || savedName(), placeholder: 'Tên hiển thị', maxLength: 16 });
    const codeIn = h('input', { cls: 'input input--code', value: opts.initialCode, placeholder: 'MÃ PHÒNG', maxLength: 9 });
    let wrap: HTMLElement;

    const done = (c: MenuChoice) => {
      if (c.name) saveName(c.name);
      wrap.remove();
      resolve(c);
    };
    const name = () => cleanTypedName(nameIn.value);
    const needName = (): boolean => {
      if (name()) return true;
      err.textContent = 'Hãy nhập tên trước.';
      nameIn.focus();
      return false;
    };
    const join = () => {
      if (!needName()) return;
      const code = normalizeRoomCode(codeIn.value);
      if (!code) {
        err.textContent = 'Mã phòng gồm 3 đến 8 chữ hoặc số.';
        codeIn.focus();
        return;
      }
      done({ kind: 'online', name: name(), code });
    };
    const create = () => needName() && done({ kind: 'online', name: name(), code: generateRoomCode(opts.random) });
    const solo = () => needName() && done({ kind: 'local', name: name() });

    for (const i of [nameIn, codeIn]) {
      i.addEventListener('keydown', (e) => {
        e.stopPropagation(); // typing is not playing
        if (e.key === 'Enter') (codeIn.value.trim() ? join : create)();
      });
    }

    wrap = h(
      'div',
      { cls: 'screen menu' },
      h(
        'div',
        { cls: 'panel menu__card' },
        h('div', { cls: 'menu__logo' }, h('span', { text: 'Sàn' }), h('span', { cls: 'menu__logo2', text: 'chơi' })),
        h('div', { cls: 'menu__sub', text: 'Trò chơi nhỏ cho nhóm bạn: tạo phòng, gửi mã, chọn trò rồi chơi.' }),
        h('label', { cls: 'field' }, h('span', { cls: 'field__label', text: 'Tên của bạn' }), nameIn),
        h('button', { cls: 'btn btn--primary btn--big', text: 'Tạo phòng mới', onclick: create }),
        h('div', { cls: 'menu__or' }, h('span', { text: 'hoặc vào phòng của bạn bè' })),
        h('div', { cls: 'row' }, codeIn, h('button', { cls: 'btn btn--accent', text: 'Vào', onclick: join })),
        err,
        h('button', { cls: 'btn btn--ghost', text: 'Chơi với máy (3 bot)', onclick: solo }),
      ),
    );
    root.append(wrap);
    (opts.initialName || savedName() ? (opts.initialCode ? codeIn : nameIn) : nameIn).focus();
  });
}
