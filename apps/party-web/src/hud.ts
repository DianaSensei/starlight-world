import { MAX_PLAYERS } from '@starlight/party-sim';
import type { Playable } from './playable';

const css = (el: HTMLElement, s: Partial<CSSStyleDeclaration>) => Object.assign(el.style, s);
const mk = (parent: HTMLElement, s: Partial<CSSStyleDeclaration>, text = ''): HTMLDivElement => {
  const d = document.createElement('div');
  css(d, s);
  d.textContent = text;
  parent.appendChild(d);
  return d;
};

const seconds = (s: number): string => s.toFixed(1).replace('.', ',');

/** Text and bars over the canvas. Everything here is DOM; the game state is only read. */
export class Hud {
  private readonly top: HTMLDivElement;
  private readonly center: HTMLDivElement;
  private readonly sub: HTMLDivElement;
  private readonly cdFill: HTMLDivElement;
  private readonly hint: HTMLDivElement;
  private readonly fps: HTMLDivElement;
  private last = '';

  constructor(root: HTMLElement) {
    this.top = mk(root, { position: 'absolute', top: '14px', left: '0', right: '0', textAlign: 'center', font: '700 22px system-ui' });
    this.center = mk(root, { position: 'absolute', top: '34%', left: '0', right: '0', textAlign: 'center', font: '800 84px system-ui' });
    this.sub = mk(root, { position: 'absolute', top: 'calc(34% + 100px)', left: '0', right: '0', textAlign: 'center', font: '600 22px system-ui', whiteSpace: 'pre-line' });
    const bar = mk(root, { position: 'absolute', bottom: '54px', left: '50%', width: '180px', height: '10px', marginLeft: '-90px', borderRadius: '6px', background: 'rgba(20,30,60,0.35)', overflow: 'hidden' });
    this.cdFill = mk(bar, { height: '100%', width: '100%', background: '#ffd34d' });
    this.hint = mk(root, { position: 'absolute', bottom: '18px', left: '0', right: '0', textAlign: 'center', font: '600 16px system-ui', opacity: '0.9' }, 'WASD hoặc mũi tên: chạy   ·   Space: đẩy   ·   R: chơi lại');
    this.fps = mk(root, { position: 'absolute', left: '10px', bottom: '8px', font: '500 12px ui-monospace, monospace', opacity: '0.7' });
  }

  update(game: Playable, fps: number): void {
    const h = game.hud();
    const out = h.phase === 'playing' && h.meOut ? 'Bạn đã rơi   ·   ' : '';
    const time = h.roundSec === null ? '' : `   ·   ${seconds(h.roundSec)} s`;
    this.top.textContent = h.phase === 'countdown' || h.phase === 'lobby' ? '' : `${out}Còn lại: ${h.alive}/${h.startCount}${time}`;

    let big = '';
    let small = '';
    if (h.phase === 'lobby') {
      small = h.notes.join('\n');
    } else if (h.phase === 'countdown') {
      big = String(Math.max(1, Math.ceil(h.countdown)));
      small = 'Đứng lâu trên một ô là ô đó sụp: hãy di chuyển';
    } else if (h.phase === 'over') {
      if (h.startCount === 1) {
        big = h.meLastedSec === null ? 'Hết vòng' : `${seconds(h.meLastedSec)} s`;
        small = h.meLastedSec === null ? '' : 'Bạn trụ được từng ấy';
      } else {
        big = h.place === 1 ? 'Bạn thắng!' : `Hạng ${h.place ?? '?'}/${h.startCount}`;
      }
    }
    if (h.phase !== 'lobby' && h.notes.length > 0) small = [small, ...h.notes].filter(Boolean).join('\n');
    const key = `${big}|${small}|${h.hint}`;
    if (key !== this.last) {
      this.center.textContent = big;
      this.sub.textContent = small;
      this.hint.textContent = h.hint;
      this.last = key;
    }

    this.cdFill.style.width = `${h.shoveReady * 100}%`;
    this.cdFill.style.background = h.shoveReady >= 1 ? '#ffd34d' : '#a8b3c9';
    this.fps.textContent = `${Math.round(fps)} fps · tối đa ${MAX_PLAYERS} người`;
  }
}
