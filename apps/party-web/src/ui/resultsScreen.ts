import { gameInfo, type ResultRow } from '../games';
import { beanHex } from '../palette';
import type { Playable, ResultsState } from '../playable';
import { clear, h, Keyed } from './dom';
import { hintBar } from './hints';

const MEDALS = ['🥇', '🥈', '🥉'];

/** One line of the ranking: place, bean, name, a bar for how well it went, and the value. Rows come in from the bottom up. */
function row(r: ResultRow, k: number, total: number): HTMLElement {
  const hex = beanHex(r.color);
  return h(
    'div',
    { cls: `rs__row rs__row--${Math.min(r.place, 4)}${r.mine ? ' rs__row--me' : ''}`, style: { '--c': hex, '--ratio': String(r.ratio), animationDelay: `${(total - 1 - k) * 90 + 250}ms` } },
    h('span', { cls: 'rs__place', text: r.place <= 3 ? MEDALS[r.place - 1] : String(r.place) }),
    h('span', { cls: 'rs__bean' }),
    h('span', { cls: 'rs__name', text: r.name }),
    h('span', { cls: 'rs__bar' }, h('span', { cls: 'rs__fill' })),
    h('span', { cls: 'rs__value', text: r.value }),
  );
}

/** The end of a round: the headline, the whole ranking with bars, and the way on. */
export class ResultsScreen {
  readonly el = h('div', { cls: 'screen results' });
  private readonly keyed = new Keyed();
  /** The "back to the hub in N s" line and its bar: updated alone, so the screen is not rebuilt (and its animation restarted) every second. */
  private back: HTMLElement | null = null;
  private backFill: HTMLElement | null = null;
  private backMax = 0;

  constructor(private readonly game: () => Playable) {}

  render(s: ResultsState): void {
    const text = s.backInSec === null ? '' : `Về sảnh sau ${s.backInSec} giây…`;
    if (!this.keyed.changed({ ...s, backInSec: null })) {
      this.tickBack(s.backInSec, text);
      return;
    }
    const g = this.game();
    const def = gameInfo(s.game);
    clear(this.el);
    this.back = null;
    this.backFill = null;
    this.backMax = s.backInSec ?? 0;
    const winner = s.rows[0];
    this.el.append(
      h(
        'div',
        { cls: 'rs', style: { '--accent-game': def.accent } },
        h('div', { cls: 'rs__game', text: `${def.icon} ${def.name}` }),
        h('div', { cls: 'rs__title results__title', text: s.title }),
        s.subtitle ? h('div', { cls: 'rs__sub', text: s.subtitle }) : winner && s.rows.length > 1 ? h('div', { cls: 'rs__sub', text: `${winner.mine ? 'Bạn' : winner.name} dẫn đầu · ${winner.value}` }) : null,
        h('div', { cls: 'rs__list' }, ...s.rows.map((r, k) => row(r, k, s.rows.length))),
        s.canAgain
          ? h('div', { cls: 'rs__actions' }, h('button', { cls: 'btn btn--go', text: 'Chơi lại', onclick: () => g.again() }), h('button', { cls: 'btn btn--ghost', text: 'Về sảnh', onclick: () => g.toHub() }))
          : h('div', { cls: 'rs__back' }, (this.back = h('span', { text })), h('span', { cls: 'rs__backbar' }, (this.backFill = h('span', { cls: 'rs__backfill' })))),
      ),
      hintBar(s.canAgain ? [['←→', 'Chọn'], ['Enter', 'Xác nhận']] : [['Esc', 'Menu']]),
    );
    this.tickBack(s.backInSec, text);
    this.el.querySelector<HTMLElement>('.btn--go')?.focus();
  }

  private tickBack(sec: number | null, text: string): void {
    if (this.back) this.back.textContent = text;
    if (this.backFill && sec !== null) {
      this.backMax = Math.max(this.backMax, sec);
      this.backFill.style.width = `${this.backMax > 0 ? (sec / this.backMax) * 100 : 0}%`;
    }
  }
}
