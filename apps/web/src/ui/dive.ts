import type { Mirror } from '@starlight/net';
import { BREATH } from '@starlight/sim';
import { el, fill, kbd, show } from './dom';

const KEY = 'phodau.dives';
/** Lines about the keys go away after this many dives. */
const ENOUGH = 3;
/** This deep there is something to dive for, metres. */
const DEEP = -2.4;
const DOTS = 10;

/** Air of a diver as a row of bubbles, and the keys for whoever is new to it. */
export class Breath {
  readonly root = el('div.breath', { hidden: true });
  private readonly line = el('p');
  private readonly dots = Array.from({ length: DOTS }, () => el('i', el('b')));
  private readonly row = el('div.air', ...this.dots);
  private dives = Number(localStorage.getItem(KEY)) || 0;
  private was = false;
  private said = '';

  constructor() {
    this.root.append(this.line, this.row);
  }
  /** `bed`: height of the ground below. */
  frame(m: Mirror, bed: number, playing: boolean, touch: boolean): void {
    const p = m.players.get(m.you);
    const { air, lung } = m.me;
    const under = !!p?.dive;
    if (under && !this.was) localStorage.setItem(KEY, String(++this.dives));
    this.was = under;
    const share = air / lung;
    const low = under && share < 0.3;
    const teach = this.dives < ENOUGH || (under && this.dives === ENOUGH);
    const say = !p?.swim || p.seated ? '' : low ? 'up' : under ? (teach ? 'under' : '') : teach && bed < DEEP && share > 0.5 ? 'down' : '';
    show(this.root, playing && (under || share < 0.98 || !!say));
    if (this.root.hidden) return;
    show(this.row, under || share < 0.98);
    this.root.classList.toggle('low', low);
    this.row.style.setProperty('--wide', String(Math.min(1.7, lung / BREATH)));
    for (const [i, d] of this.dots.entries()) (d.firstChild as HTMLElement).style.scale = Math.max(0, Math.min(1, share * DOTS - i)).toFixed(2);
    if (say === this.said) return;
    this.said = say;
    show(this.line, !!say);
    const up = touch ? 'nút Ngoi' : kbd('Space');
    if (say === 'up') fill(this.line, 'Sắp hết hơi. Giữ ', up, touch ? '.' : ' để ngoi lên.');
    else if (say === 'under') fill(this.line, 'Nhìn đâu bơi tới đó. Giữ ', up, ' để ngoi lên.');
    else if (say === 'down') fill(this.line, 'Giữ ', touch ? 'nút Lặn' : kbd('C'), ' để lặn xuống.');
  }
}
