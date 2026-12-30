import type { Mirror } from '@starlight/net';
import { codeOf } from '../play/where';
import { el, fill } from './dom';

export interface BringHost {
  m: Mirror;
  /** A code nobody has yet, most likely. */
  suggest(): string;
  /** Opens the town for friends under that code and goes there. Answers why not. */
  bring(code: string): Promise<string>;
}

/** Fewer parts than this are something that broke off, not a building. */
const BUILT = 4;
/** What was there before anybody built anything. */
const LOOKOUT = 'Chòi gác';
/** What is taken along, in short. */
export function inside(m: Mirror): string {
  const t = m.town!;
  const built = [...m.cons.values()].filter((c) => c.parts.length >= BUILT && c.name !== LOOKOUT).length;
  return [`cấp ${t.level}`, `${t.xu.toLocaleString('vi')} Xu`, built > 0 && `${built} công trình`, t.orders.length > 0 && `${t.orders.length} đơn đang làm`].filter(Boolean).join(', ');
}

/** The own town, opened for friends. It is asked once more, with what goes along and what stays. */
export function bringCard(h: BringHost): HTMLElement {
  const card = el('div.card.bring');
  const offer = (): void => fill(card, el('div.foot', el('div', el('h3', 'Rủ bạn vào phố này'), el('p.soft', 'Mang cả phố vào phố chung, bạn bè vào là xây tiếp cùng bạn.')), el('button.go', { onclick: ask }, 'Rủ bạn')));
  const ask = (): void => {
    let busy = false;
    const why = el('p.bad', { hidden: true, role: 'alert' });
    const say = (text: string): void => {
      why.textContent = text;
      why.hidden = !text;
    };
    const go = async (): Promise<void> => {
      if (busy) return;
      const c = codeOf(code.value);
      if (!c) return say('Mã phố cần ít nhất ba chữ hoặc số.');
      busy = open.disabled = back.disabled = true;
      open.textContent = 'Đang mở…';
      say('');
      const no = await h.bring(c);
      // Else the page is in the shared town by now, and this card is gone.
      if (!no) return;
      busy = open.disabled = back.disabled = false;
      open.textContent = 'Mở phố chung';
      say(no);
    };
    const code = el<'input'>('input', { value: h.suggest(), maxLength: 24, autocapitalize: 'characters', spellcheck: false, onkeydown: (e: KeyboardEvent) => void (e.key === 'Enter' && !e.isComposing && void go()) });
    const open = el<'button'>('button.go', { onclick: () => void go() }, 'Mở phố chung');
    const back = el<'button'>('button', { onclick: offer }, 'Để sau');
    fill(card, el('h3', 'Mang phố này vào phố chung?'),
      el('p', `Mang theo: ${inside(h.m)}. Bạn là chủ phố, ai có mã thì vào được.`),
      el('p.soft', 'Phố riêng ở máy này vẫn còn nguyên. Từ đó hai phố đi riêng, xây bên này thì bên kia không đổi.'),
      el('div.foot', el('label', 'Mã phố', code), el('div.rowb', back, open)), why);
  };
  offer();
  return card;
}
