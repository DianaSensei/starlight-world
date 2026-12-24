import type { Mirror } from '@starlight/net';
import { BREATH, elderAt, FAIR, fairOn, FIRST, PAIRS, PITCH, STAIR, type Vec } from '@starlight/sim';
import { steps } from '../view/fair';
import { el, fill, kbd, show } from './dom';

const KEY = 'phodau.dives';
const RODE = 'phodau.rides';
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
  private rides = Number(localStorage.getItem(RODE)) || 0;
  private rode = false;
  private said = '';

  constructor() {
    this.root.append(this.line, this.row);
  }
  /** The old turtle swims at the surface close by. */
  private near(m: Mirror, at: Vec): boolean {
    const { p } = elderAt(m.shown);
    return p.y > -0.4 && Math.hypot(p.x - at.x, p.z - at.z) < 7;
  }
  /** A diver at the stair of jellyfish in a town that has not been up it yet. */
  private stair(m: Mirror, at: Vec): boolean {
    return Math.hypot(at.x - STAIR.x, at.z - STAIR.z) < 9 && !m.town?.found.includes('jelly');
  }
  /** On the festival ground: how the pole dance goes, and what to do in a town that has not danced it yet. */
  private dance(m: Mirror, at: Vec): string {
    if (Math.abs(at.y - FAIR.h - 1) > 1.5) return '';
    const { a, b } = fairOn(at.x, at.z);
    if (Math.abs(b) > 3.4 || a < FIRST - 2.6 || a > FIRST + PAIRS * PITCH + 1.6) return '';
    if (steps.until > performance.now()) return `sap ${steps.n}`;
    return m.town?.found.includes('sap') ? '' : 'sap';
  }
  /** `bed`: height of the ground below. */
  frame(m: Mirror, bed: number, playing: boolean, touch: boolean): void {
    const p = m.players.get(m.you);
    const { air, lung } = m.me;
    const under = !!p && (p.dive || p.rides);
    if (p?.rides && !this.rode) localStorage.setItem(RODE, String(++this.rides));
    this.rode = !!p?.rides;
    if (under && !this.was) localStorage.setItem(KEY, String(++this.dives));
    this.was = under;
    const share = air / lung;
    const low = under && share < 0.3;
    const teach = this.dives < ENOUGH || (under && this.dives === ENOUGH);
    const say = p?.rides ? (low ? 'up' : this.rides <= ENOUGH ? 'ride' : '') : !p || p.seated ? '' : !p.swim ? this.dance(m, p.track.p) : this.rides < ENOUGH && !p.dive && this.near(m, p.track.p) ? 'board' : low ? 'up' : under && this.stair(m, p.track.p) ? 'stair' : under ? (teach ? 'under' : '') : teach && bed < DEEP && share > 0.5 ? 'down' : '';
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
    else if (say === 'stair') fill(this.line, 'Bơi vào con sứa thấp nhất để nó hất lên. Mỗi lần chạm sứa, bấm ', up, ' một cái thì bật cao hơn.');
    else if (say === 'ride') fill(this.line, 'Đang bám mai Cụ Rùa. Đi hướng nào cũng buông ra được.');
    else if (say === 'board') fill(this.line, 'Bơi sát vào Cụ Rùa là leo được lên mai.');
    else if (say === 'sap') fill(this.line, 'Bước vào giữa hai sào lúc sào mở, bước ra trước lúc sào chập.');
    else if (say === 'sap 0') fill(this.line, 'Sào kẹp chân rồi! Đứng ở khoảng trống, chờ sào mở rồi bước vào.');
    else if (say.startsWith('sap ')) fill(this.line, `Qua liền ${say.slice(4)} cặp sào`);
    else if (say === 'down') fill(this.line, 'Giữ ', touch ? 'nút Lặn' : kbd('C'), ' để lặn xuống.');
  }
}
