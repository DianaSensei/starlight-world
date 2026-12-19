import { DT, MAX_PLAYERS, SHOVE_COOLDOWN_TICKS, aliveCount } from '@starlight/party-sim';
import type { LocalGame } from './game';

const css = (el: HTMLElement, s: Partial<CSSStyleDeclaration>) => Object.assign(el.style, s);
const mk = (parent: HTMLElement, s: Partial<CSSStyleDeclaration>, text = ''): HTMLDivElement => {
  const d = document.createElement('div');
  css(d, s);
  d.textContent = text;
  parent.appendChild(d);
  return d;
};

const seconds = (ticks: number): string => (ticks * DT).toFixed(1).replace('.', ',');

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
    this.sub = mk(root, { position: 'absolute', top: 'calc(34% + 100px)', left: '0', right: '0', textAlign: 'center', font: '600 22px system-ui' });
    const bar = mk(root, { position: 'absolute', bottom: '54px', left: '50%', width: '180px', height: '10px', marginLeft: '-90px', borderRadius: '6px', background: 'rgba(20,30,60,0.35)', overflow: 'hidden' });
    this.cdFill = mk(bar, { height: '100%', width: '100%', background: '#ffd34d' });
    this.hint = mk(root, { position: 'absolute', bottom: '18px', left: '0', right: '0', textAlign: 'center', font: '600 16px system-ui', opacity: '0.9' }, 'WASD hoặc mũi tên: chạy   ·   Space: đẩy   ·   R: chơi lại');
    this.fps = mk(root, { position: 'absolute', left: '10px', bottom: '8px', font: '500 12px ui-monospace, monospace', opacity: '0.7' });
  }

  update(game: LocalGame, fps: number): void {
    const r = game.round;
    const me = r.bodies.find((b) => b.id === game.you);
    const alive = aliveCount(r);
    const out = game.phase === 'playing' && me && !me.alive ? 'Bạn đã rơi, nhấn R để chơi lại   ·   ' : '';
    this.top.textContent = game.phase === 'countdown' ? '' : `${out}Còn lại: ${alive}/${r.startCount}   ·   ${seconds(r.tick)} s`;

    let big = '';
    let small = '';
    if (game.phase === 'countdown') {
      big = String(Math.max(1, Math.ceil(game.countdown)));
      small = 'Đứng lâu trên một ô là ô đó sụp: hãy di chuyển';
    } else if (game.phase === 'over') {
      const mine = r.placements.find((p) => p.id === game.you);
      if (r.startCount === 1) {
        big = `${seconds(me && me.outTick >= 0 ? me.outTick : r.tick)} s`;
        small = 'Bạn trụ được từng ấy. Nhấn R để chơi lại';
      } else {
        big = mine?.place === 1 ? 'Bạn thắng!' : `Hạng ${mine?.place ?? '?'}/${r.startCount}`;
        small = 'Nhấn R để chơi lại';
      }
    }
    const key = `${big}|${small}`;
    if (key !== this.last) {
      this.center.textContent = big;
      this.sub.textContent = small;
      this.last = key;
    }

    const cd = me ? me.shoveCooldown : 0;
    this.cdFill.style.width = `${(1 - cd / SHOVE_COOLDOWN_TICKS) * 100}%`;
    this.cdFill.style.background = cd === 0 ? '#ffd34d' : '#a8b3c9';
    this.fps.textContent = `${Math.round(fps)} fps · tối đa ${MAX_PLAYERS} người`;
  }
}
