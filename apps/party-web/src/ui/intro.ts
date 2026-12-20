import type { Sfx } from '../sfx';
import { h } from './dom';

/** The opening screen: the logo lands letter by letter. Any key or click goes on (that also lets the sound start). */
export function showIntro(root: HTMLElement, sfx: Sfx): Promise<void> {
  return new Promise((resolve) => {
    const letters = [...'SÀN CHƠI'].map((c, i) => h('span', { cls: `intro__l${i > 3 ? ' intro__l--hot' : ''}`, text: c === ' ' ? ' ' : c, style: { animationDelay: `${0.15 + i * 0.07}s` } }));
    const el = h('div', { cls: 'screen intro' },
      h('div', { cls: 'intro__rays' }),
      h('div', { cls: 'intro__logo' }, ...letters),
      h('div', { cls: 'intro__tag', text: 'Chơi cùng bạn bè · ngay trên trình duyệt' }),
      h('div', { cls: 'intro__press', text: 'Nhấn phím bất kỳ' }));
    root.append(el);
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      sfx.whoosh();
      el.classList.add('intro--out');
      removeEventListener('keydown', go);
      removeEventListener('pointerdown', go);
      setTimeout(() => {
        el.remove();
        resolve();
      }, 520);
    };
    addEventListener('keydown', go);
    addEventListener('pointerdown', go);
    setTimeout(() => sfx.chime(), 700);
  });
}
