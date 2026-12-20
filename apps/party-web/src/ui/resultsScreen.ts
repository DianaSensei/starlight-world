import { gameInfo, type ResultRow } from '../games';
import type { Playable, ResultsState } from '../playable';
import { clear, h, Keyed } from './dom';
import { hintBar } from './hints';

/** The first three places as podium blocks (2nd, 1st, 3rd), the winner tallest. */
function podium(top: ResultRow[]): HTMLElement {
  const order = [top[1], top[0], top[2]].filter((x): x is ResultRow => !!x);
  return h('div', { cls: 'podium' }, ...order.map((r) => h('div', { cls: `podium__item podium__item--${r.place}${r.mine ? ' me' : ''}` }, h('span', { cls: 'podium__medal', text: r.place === 1 ? '🏆' : r.place === 2 ? '🥈' : '🥉' }), h('span', { cls: 'podium__name', text: r.name }), h('span', { cls: 'podium__value', text: r.value }), h('span', { cls: 'podium__block', text: String(r.place) }))));
}

/** The end of a round: who won, a table, and the way on. */
export class ResultsScreen {
  readonly el = h('div', { cls: 'screen results' });
  private readonly keyed = new Keyed();

  constructor(private readonly game: () => Playable) {}

  render(s: ResultsState): void {
    if (!this.keyed.changed(s)) return;
    const g = this.game();
    const def = gameInfo(s.game);
    clear(this.el);
    this.el.append(
      h(
        'div',
        { cls: 'panel results__card' },
        h('div', { cls: 'results__game', text: `${def.icon} ${def.name}` }),
        h('div', { cls: 'results__title', text: s.title }),
        s.subtitle ? h('div', { cls: 'results__sub', text: s.subtitle }) : null,
        podium(s.rows.slice(0, 3)),
        h('div', { cls: 'results__table' }, ...s.rows.slice(3).map((r) => h('div', { cls: `results__row${r.mine ? ' me' : ''}` }, h('span', { cls: 'results__place', text: String(r.place) }), h('span', { cls: 'results__name', text: r.name }), h('span', { cls: 'results__value', text: r.value })))),
        s.canAgain
          ? h('div', { cls: 'row' }, h('button', { cls: 'btn btn--go', text: 'Chơi lại', onclick: () => g.again() }), h('button', { cls: 'btn btn--ghost', text: 'Về sảnh', onclick: () => g.toHub() }))
          : h('div', { cls: 'results__back', text: s.backInSec === null ? '' : `Về sảnh sau ${s.backInSec} giây…` }),
      ),
      hintBar(s.canAgain ? [['←→', 'Chọn'], ['Enter', 'Xác nhận']] : [['Esc', 'Menu']]),
    );
    this.el.querySelector<HTMLElement>('.btn--go')?.focus();
  }
}
