import { startsOver } from './store';

/** So long, ms, the browser has to give the card back before we ask for a click. */
const WAITS = 8000;

/**
 * A browser takes the graphics card away from a page when its driver fails or a phone runs out of memory, and may give it back a moment later. What was
 * painted once and sent once would be missing from then on, houses and grass first of all, so the page is loaded anew. A card that goes
 * again and again would have it load for ever: after the first time it waits for a click.
 */
export function regain(canvas: HTMLCanvasElement): void {
  const cover = document.createElement('div');
  cover.id = 'boot';
  let wait = 0;
  const load = (): void => location.reload();
  const ask = (): void => {
    cover.textContent = 'Card đồ hoạ bị ngắt. Bấm vào đây để mở lại phố.';
    window.addEventListener('pointerdown', load);
  };
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    cover.textContent = 'Card đồ hoạ vừa bị ngắt. Đang mở lại phố…';
    document.body.append(cover);
    if (document.pointerLockElement) document.exitPointerLock();
    wait = window.setTimeout(ask, WAITS);
  });
  // Before the engine hears of it, which would build all it knows of anew just for the page to go.
  canvas.addEventListener(
    'webglcontextrestored',
    (e) => {
      e.stopImmediatePropagation();
      clearTimeout(wait);
      if (startsOver()) load();
      else ask();
    },
    true,
  );
}
