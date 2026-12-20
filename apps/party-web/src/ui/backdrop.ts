import type { GameId } from '@starlight/party-sim';
import { GAMES, gameInfo } from '../games';
import { h } from './dom';

/**
 * A full-screen picture behind a screen: the clip of the game in focus, blurred and darkened. One video per game stays in
 * place and they cross-fade, so changing the focus never reloads anything.
 */
export class Backdrop {
  readonly el = h('div', { cls: 'backdrop' });
  private readonly layers = new Map<GameId, { wrap: HTMLElement; video: HTMLVideoElement }>();
  private current: GameId | null = null;

  constructor() {
    for (const g of GAMES) {
      const video = h('video', { cls: 'backdrop__clip' });
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.src = `previews/${g.id}.webm`;
      video.addEventListener('error', () => video.remove());
      const wrap = h('div', { cls: 'backdrop__layer', style: { background: g.cover } }, video);
      this.layers.set(g.id, { wrap, video });
      this.el.append(wrap);
    }
    this.el.append(h('div', { cls: 'backdrop__shade' }));
  }

  /** Brings a game's picture forward (null: none). */
  show(id: GameId | null): void {
    if (id === this.current) return;
    this.current = id;
    for (const [gid, l] of this.layers) {
      const on = gid === id;
      l.wrap.classList.toggle('backdrop__layer--on', on);
      if (on) void Promise.resolve(l.video.play()).catch(() => {});
      else l.video.pause();
    }
    this.el.style.setProperty('--tint', id ? gameInfo(id).accent : '#28e7ff');
  }
}
