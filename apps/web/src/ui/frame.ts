import { bagText, lack, priceOf, type Bag } from '@starlight/sim';
import { el, num } from './dom';
import type { PanelHost } from './panels';

export const frame = (title: string, head: Node | null, body: Node, close: () => void): HTMLElement => el('div.panel', el('header', el('h2', title), head, el('button.quiet', { onclick: close }, 'Đóng', el('span.esc', ' (Esc)'))), body);
/** One button that buys everything still missing. */
export const buyRest = (h: PanelHost, cost: Bag): HTMLElement | false => {
  const t = h.m.town!;
  const short = lack(t.bag, cost);
  const price = priceOf(short);
  return !t.sandbox && price > 0 && el('button', { disabled: price > t.xu, title: bagText(short), onclick: () => h.send({ c: 'shop', goods: short }) }, 'Mua đủ', el('span.xu', ` ${num(price)} Xu`));
};
