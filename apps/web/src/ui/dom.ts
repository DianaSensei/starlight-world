type Child = Node | string | null | undefined | false;
type Props = Record<string, unknown>;

/** Tiny element builder: `el('div.card', { onclick }, 'text', child)`. */
export function el<K extends keyof HTMLElementTagNameMap = 'div'>(spec: string, props?: Props | Child, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const [tag, ...cls] = spec.split('.');
  const e = document.createElement(tag || 'div') as HTMLElementTagNameMap[K];
  if (cls.length) e.className = cls.join(' ');
  if (props && typeof props === 'object' && !(props instanceof Node)) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener);
      else if (k === 'style') Object.assign(e.style, v);
      else if (k in e && k !== 'list') (e as unknown as Props)[k] = v;
      else e.setAttribute(k, String(v));
    }
  } else if (props) e.append(props as Node | string);
  for (const c of kids) if (c) e.append(c);
  return e;
}
export function fill(e: Element, ...kids: Child[]): void {
  e.replaceChildren(...(kids.filter(Boolean) as (Node | string)[]));
}
/** Writes text only when it changed, so the page is not laid out again every frame. */
export function text(e: HTMLElement, s: string): void {
  if (e.textContent !== s) e.textContent = s;
}
export function show(e: HTMLElement, on: boolean): void {
  if (e.hidden === on) e.hidden = !on;
}
/** Puts words on the clipboard. A page that came over plain http from another machine has only the old way to do it. */
export async function copy(words: string): Promise<void> {
  if (navigator.clipboard) return navigator.clipboard.writeText(words);
  const was = document.activeElement;
  const box = el<'textarea'>('textarea', { value: words, readOnly: true, style: { position: 'fixed', top: '0', opacity: '0' } });
  document.body.append(box);
  box.select();
  const done = document.execCommand('copy');
  box.remove();
  if (was instanceof HTMLElement) was.focus();
  if (!done) throw new Error('the browser does not copy');
}
export const icon = (name: string, cls = 'ico'): HTMLImageElement => el<'img'>(`img.${cls}`, { src: `./icons/${name}.webp`, alt: '', draggable: false });
export const kbd = (k: string): HTMLElement => el('kbd', k);
/** A small lantern bean drawn with styles only. */
export const beanFace = (hex: string): HTMLElement => el('div.face', { style: { background: hex } }, el('i'), el('i'));
export const num = (n: number): string => Math.round(n).toLocaleString('vi-VN');
