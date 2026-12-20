import { gameInfo } from '../games';
import type { Playable, ResultsState } from '../playable';
import { clear, h, Keyed } from './dom';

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
        h('div', { cls: 'results__table' }, ...s.rows.map((r) => h('div', { cls: `results__row${r.mine ? ' me' : ''}${r.place === 1 ? ' first' : ''}` }, h('span', { cls: 'results__place', text: r.place === 1 ? '🏆' : String(r.place) }), h('span', { cls: 'results__name', text: r.name }), h('span', { cls: 'results__value', text: r.value })))),
        s.canAgain
          ? h('div', { cls: 'row' }, h('button', { cls: 'btn btn--go', text: 'Chơi lại', onclick: () => g.again() }), h('button', { cls: 'btn btn--ghost', text: 'Về sảnh', onclick: () => g.toHub() }))
          : h('div', { cls: 'results__back', text: s.backInSec === null ? '' : `Về sảnh sau ${s.backInSec} giây…` }),
      ),
    );
  }
}
