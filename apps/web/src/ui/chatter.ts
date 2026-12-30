import type { Camera } from '@babylonjs/core/Cameras/camera';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PACE, type Mirror, type PlayerView, type Said } from '@starlight/net';
import { PAINTS, type Vec } from '@starlight/sim';
import { el, kbd, show, text } from './dom';
import { whereabouts, type Flag } from './marks';
import { isClear, lies, type Box } from './room';

/** Said with one tap, and what the bean does with it: waves, jumps for joy or dances. */
export const QUICK: readonly (readonly [text: string, emote?: 1 | 2 | 3])[] = [['Qua đây nè!', 1], ['Chờ mình tí'], ['Giúp mình với!', 1], ['Đi thôi!', 2], ['Cảm ơn nha', 1], ['Xong rồi!', 2], ['Đẹp quá!', 2], ['Ha ha ha', 3]];
/** How long a line stays when nobody has the chat open, s, and how many are kept to look back at. */
const STAYS = 12;
const MOST = 80;
/** So far away the bubble over a bean can be read, m. */
const SIGHT = 45;
/** Whoever has not touched a key for so long is not writing any more, s. */
const PAUSE = 8;
/** The name over the head of a friend is so high, px. */
const NAME = 27;
/** The own bubble keeps so far from the middle, where the own hands and the friend one talks to are, px. */
const AIM = 26;
/** It only goes over to the other side once its bean is so far past the middle, px. */
const OVER = 45;

/** How long the bubble with a line stays once all of it is there, s: time to read it, and no longer. */
export const readTime = (line: string): number => Math.min(9, 2.6 + [...line].length * 0.06);
/** What somebody says who wants to be found. */
export const hereLine = (at: Vec): string => `Mình đang ở ${whereabouts(at)}, qua đây nè!`;
/** The lines of `past` that a page does not know yet: after a broken line the town tells the last ones again. */
export const unknown = (past: readonly Said[], newest: number): Said[] => past.filter((s) => s.when > newest);

/** The side of the page the own bubble hangs on, -1 or 1, over a bean at `x`; `was`: where it hung until now, 0: nowhere. */
export const sideOf = (x: number, page: number, was: number): number => (was && Math.abs(x - page / 2) < OVER ? was : x <= page / 2 ? -1 : 1);
/** Where its middle goes, `w` px wide: clear of the middle of a page `page` px wide. */
export const besideAim = (x: number, w: number, page: number, side = sideOf(x, page, 0)): number => {
  const free = w / 2 + AIM;
  return side < 0 ? Math.min(x, page / 2 - free) : Math.max(x, page / 2 + free);
};

interface Bubble {
  e: HTMLElement;
  spoken: HTMLElement;
  rest: HTMLElement;
  /** The letters, how many of them have been said, and how long ago all were, s. */
  letters: string[];
  typed: number;
  t: number;
  stays: number;
  w: number;
  h: number;
  /** How far it is moved up, clear of the others, px. */
  up: number;
  /** The own one: which side of the middle it hangs on, and how far beside its bean, px. */
  side: number;
  beside: number;
  /** Not seen, because it would lie over a button. */
  shy: boolean;
}
/** What the chat needs to know of the moment. */
export interface Scene {
  m: Mirror;
  cam: Camera;
  /** The bubble over the own head would hang in front of what is being built, and in the eye of whoever looks out of it. */
  own: boolean;
  touch: boolean;
  /** Buttons and announcements: a bubble does not lie over them, nor under. */
  walls: readonly Box[];
  dt: number;
}

/** Talking with friends: what they said, a field to write in, and bubbles over the beans. */
export class Chatter {
  /** The list and the field, and the layer with the bubbles. */
  readonly root = el('div.chat');
  readonly air = el('div.bubbles');
  /** Open, with the mouse free. */
  on = false;
  /** Lines that came and went while nobody looked. */
  unread = 0;
  onSend: (line: string, here: boolean) => boolean = () => true;
  onWrites: (on: boolean) => void = () => {};
  onEmote: (e: number) => void = () => {};
  onFlag: (f: Flag) => void = () => {};
  onVisit: (who: number) => void = () => {};
  /** It is done with, and the game goes on. */
  onClose: () => void = () => {};
  /** A bean says a letter, and a line has come. */
  onVoice: (at: Vec, colour: number, letter: number) => void = () => {};
  onLine: () => void = () => {};
  private readonly list = el('div.lines');
  private readonly field = el<'input'>('input', { type: 'text', maxLength: 120, enterKeyHint: 'send', autocomplete: 'off', oninput: () => this.wrote(), onkeydown: (e: KeyboardEvent) => {
    if (e.key !== 'ArrowUp' || this.field.value || !this.last) return;
    e.preventDefault();
    this.field.value = this.last;
    this.wrote();
  } });
  private readonly tools = el('div.write', { hidden: true });
  private readonly lines: { e: HTMLElement; t: number }[] = [];
  private readonly bubbles = new Map<number, Bubble>();
  /** Those this player does not want to hear, by name: a new line gives the same bean a new number. */
  private readonly muted = new Set<string>();
  private m: Mirror | null = null;
  private last = '';
  private newest = 0;
  private writes = false;
  private idle = 0;
  private alone = false;

  constructor() {
    // The field keeps the focus, whatever is tapped beside it.
    const tap = (run: () => void): Record<string, unknown> => ({ type: 'button', onmousedown: (e: Event) => e.preventDefault(), onclick: run });
    this.tools.append(
      el('div.quick', ...QUICK.map(([line, e]) => el('button', tap(() => this.quick(line, e)), line)), el('button.here', tap(() => this.here()), 'Chỉ chỗ mình')),
      el('div.pen', this.field, el('button.go', tap(() => this.send()), 'Gửi'), el('button.quiet', tap(() => this.close()), 'Đóng')),
      el('p.soft', kbd('Enter'), 'gửi', kbd('Esc'), 'về lại phố', kbd('↑'), 'câu vừa rồi'));
    this.root.append(this.list, this.tools);
    // A keyboard on glass leaves a strip of the page, and some phones push the page up under it.
    const v = window.visualViewport;
    const fit = (): void => {
      this.root.style.setProperty('--room', `${Math.round(v!.height)}px`);
      this.root.style.setProperty('--shift', `${Math.round(v!.offsetTop)}px`);
    };
    for (const e of ['resize', 'scroll']) v?.addEventListener(e, fit);
  }

  /** Another town: nothing of the last one is known there. */
  clear(): void {
    this.shut();
    for (const l of this.lines) l.e.remove();
    for (const b of this.bubbles.values()) b.e.remove();
    this.lines.length = 0;
    this.bubbles.clear();
    this.muted.clear();
    this.newest = this.unread = 0;
    this.alone = false;
    this.field.value = '';
  }

  // ------------------------------------------------------------- what came

  hear(s: Said, m: Mirror): void {
    this.newest = Math.max(this.newest, s.when);
    if (this.muted.has(s.name)) return;
    this.write(s, m);
    this.speak(s);
    if (s.from === m.you) return;
    if (!this.on) this.unread++;
    this.onLine();
  }
  past(all: readonly Said[], m: Mirror): void {
    for (const s of unknown(all, this.newest)) if (!this.muted.has(s.name)) this.write(s, m, true);
    this.newest = Math.max(this.newest, ...all.map((s) => s.when));
  }
  private write(s: Said, m: Mirror, old = false): void {
    const mine = s.from === m.you;
    const at = s.at && { x: s.at[0], y: s.at[1], z: s.at[2] };
    const e = el(`div.line${mine ? '.mine' : ''}`, { title: new Date(s.when).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) },
      el('i', { style: { background: PAINTS[s.color] ?? PAINTS[0] } }),
      el('button.name', { type: 'button', disabled: mine, onmousedown: (x: Event) => x.preventDefault(), onclick: () => this.about(s, e) }, s.name),
      el('span', s.text),
      at && !mine && el('button.flagit', { type: 'button', onmousedown: (x: Event) => x.preventDefault(), onclick: () => {
        this.onFlag({ name: `Chỗ ${s.name}`, at, r: 4.5 });
        this.close();
      } }, 'Cắm cờ tới đó'));
    this.put(e, old);
  }
  /** What can be done about somebody, under the line they said. */
  private about(s: Said, line: HTMLElement): void {
    const was = line.querySelector('.about');
    for (const x of this.list.querySelectorAll('.about')) x.remove();
    if (was) return;
    const act = (name: string, run: () => void): HTMLElement => el('button', { type: 'button', onmousedown: (x: Event) => x.preventDefault(), onclick: run }, name);
    const there = [...(this.m?.players.values() ?? [])].find((p) => p.id === s.from || p.name === s.name);
    line.append(el('div.about', there && act(`Tới chỗ ${s.name}`, () => {
      this.onVisit(there.id);
      this.close();
    }), act(`Ẩn tin của ${s.name}`, () => this.mute(s.name))));
    line.scrollIntoView({ block: 'nearest' });
  }
  private mute(name: string): void {
    this.muted.add(name);
    for (const l of [...this.lines]) if (l.e.querySelector('.name')?.textContent === name) this.drop(l);
    const e = el('div.line.word', el('span', `Đã ẩn tin của ${name}.`), el('button', { type: 'button', onclick: () => {
      this.muted.delete(name);
      const l = this.lines.find((x) => x.e === e);
      if (l) this.drop(l);
    } }, 'Hiện lại'));
    this.put(e);
  }
  private put(e: HTMLElement, old = false): void {
    // Whoever reads further up stays there.
    const low = this.list.scrollHeight - this.list.scrollTop - this.list.clientHeight < 30;
    this.list.append(e);
    this.lines.push({ e, t: old ? STAYS : 0 });
    if (old) e.classList.add('old');
    if (this.lines.length > MOST) this.drop(this.lines[0]);
    if (low || !this.on) this.list.scrollTop = this.list.scrollHeight;
  }
  private drop(l: (typeof this.lines)[number]): void {
    l.e.remove();
    this.lines.splice(this.lines.indexOf(l), 1);
  }

  // -------------------------------------------------------------- writing

  open(touch: boolean): void {
    this.on = true;
    this.unread = 0;
    this.root.classList.add('on');
    show(this.tools, true);
    if (this.m && this.m.players.size < 2 && !this.alone) {
      this.alone = true;
      this.put(el('div.line.word', el('span', 'Phố này mới có mình bạn. Mở phố rủ bạn bè ở màn Dừng, rồi trò chuyện ở đây.')));
    }
    this.field.placeholder = this.m && this.m.players.size > 1 ? 'Nhắn cả phố' : 'Nói gì đó';
    this.list.scrollTop = this.list.scrollHeight;
    // On glass the keyboard would cover half of the screen, so it waits until the field is touched.
    if (!touch) this.field.focus();
  }
  /** Puts the chat away. What was begun is still there the next time. */
  shut(): void {
    if (!this.on) return;
    this.on = false;
    this.tell(false);
    this.root.classList.remove('on');
    for (const x of this.list.querySelectorAll('.about')) x.remove();
    show(this.tools, false);
    this.field.blur();
    // What was read is not shown again.
    for (const l of this.lines) l.t = Math.max(l.t, STAYS - 4);
    this.list.scrollTop = this.list.scrollHeight;
  }
  private close(): void {
    this.shut();
    this.onClose();
  }
  key(code: string, on: EventTarget | null): void {
    if (code === 'Escape') return this.close();
    // A button that was reached with Tab does what is written on it.
    if (code === 'Enter') return on instanceof HTMLButtonElement ? undefined : this.send();
    if (on !== this.field) this.field.focus();
  }
  private send(): void {
    // A word that is still being put together, as in Telex, is finished by that, and not left behind in an empty field.
    this.field.blur();
    setTimeout(() => {
      const line = this.field.value.trim();
      if (line && !this.onSend(line, false)) return void (this.on && this.field.focus());
      if (line) this.last = line;
      this.field.value = '';
      // The others know from the line that it is done.
      if (line) this.writes = false;
      this.close();
    });
  }
  private quick(line: string, emote?: number): void {
    if (!this.onSend(line, false)) return;
    if (emote) this.onEmote(emote);
    this.close();
  }
  private here(): void {
    const me = this.m?.players.get(this.m.you)?.track.p;
    if (me && this.onSend(hereLine(me), true)) this.close();
  }
  private wrote(): void {
    this.idle = 0;
    this.tell(this.on && this.field.value.trim() !== '');
  }
  private tell(on: boolean): void {
    if (on === this.writes) return;
    this.writes = on;
    this.onWrites(on);
  }

  // -------------------------------------------------------------- bubbles

  private speak(s: Said): void {
    this.bubbles.get(s.from)?.e.remove();
    const [spoken, rest] = [el('span'), el('span.rest')];
    const e = el('div.bubble', spoken, rest);
    text(rest, s.text);
    this.air.append(e);
    this.bubbles.set(s.from, { e, spoken, rest, letters: [...s.text], typed: 0, t: 0, stays: readTime(s.text), w: 0, h: 0, up: 0, side: 0, beside: 0, shy: false });
  }
  /** Three dots over whoever writes. */
  private think(who: number): void {
    const e = el('div.bubble.dots', el('i'), el('i'), el('i'));
    this.air.append(e);
    this.bubbles.set(who, { e, spoken: e, rest: e, letters: [], typed: 0, t: 0, stays: Infinity, w: 0, h: 0, up: 0, side: 0, beside: 0, shy: false });
  }
  private hush(who: number): void {
    this.bubbles.get(who)?.e.remove();
    this.bubbles.delete(who);
  }

  frame(now: Scene): void {
    const { m, dt } = now;
    this.m = m;
    if (this.writes && (this.idle += dt) > PAUSE) this.tell(false);
    for (const l of this.lines) {
      const was = l.t < STAYS;
      l.t += dt;
      if (was && l.t >= STAYS) l.e.classList.add('old');
    }
    this.root.classList.toggle('alone', m.players.size < 2);
    for (const p of m.players.values()) {
      const b = this.bubbles.get(p.id);
      const dots = p.writes && p.id !== m.you && !this.muted.has(p.name);
      if (b?.stays === Infinity ? !dots : b && b.t > b.stays) this.hush(p.id);
      if (dots && !this.bubbles.has(p.id)) this.think(p.id);
    }
    for (const id of this.bubbles.keys()) if (!m.players.has(id)) this.hush(id);
    if (this.bubbles.size) this.place(now);
  }
  /** One letter after the other, as fast as a bean babbles. The bubble has its full size from the start. */
  private say(b: Bubble, p: PlayerView, dt: number): void {
    const was = Math.floor(b.typed);
    const { length } = b.letters;
    if (was >= length) return void (b.t += dt);
    b.typed = Math.min(length, b.typed + dt * PACE);
    const now = Math.floor(b.typed);
    if (now === was) return;
    for (let i = was; i < now; i++) if (i % 3 === 0 && /[\p{L}\d]/u.test(b.letters[i])) this.onVoice(p.track.p, p.color, b.letters[i].charCodeAt(0));
    text(b.spoken, b.letters.slice(0, now).join(''));
    text(b.rest, b.letters.slice(now).join(''));
  }
  private place({ m, cam, own, touch, walls, dt }: Scene): void {
    const [w, h] = [this.air.clientWidth, this.air.clientHeight];
    const view = cam.viewport.toGlobal(w, h);
    const all = cam.getTransformationMatrix();
    const o = cam.globalPosition;
    const f = cam.getDirection(Vector3.Backward());
    const seen: { b: Bubble; x: number; y: number; far: number; k: number; mine: boolean }[] = [];
    for (const [id, b] of this.bubbles) {
      const p = m.players.get(id)!;
      this.say(b, p, dt);
      const at = p.track.p;
      const [dx, dy, dz] = [at.x - o.x, at.y + 0.95 - o.y, at.z - o.z];
      const far = Math.hypot(dx, dy, dz);
      const mine = id === m.you;
      if (far > SIGHT || f.x * dx + f.y * dy + f.z * dz < 0.3 || (mine && !own)) {
        show(b.e, false);
        continue;
      }
      show(b.e, true);
      b.e.classList.toggle('mine', mine);
      if (!b.w) [b.w, b.h] = [b.e.offsetWidth, b.e.offsetHeight];
      const s = Vector3.Project(new Vector3(at.x, at.y + 0.95, at.z), Matrix.IdentityReadOnly, all, view);
      seen.push({ b, mine, x: s.x, y: s.y - (mine ? 5 : NAME), far, k: Math.max(touch ? 0.86 : 0.78, Math.min(1, 1.1 - far / 90)) });
    }
    // Who stands nearer comes first, the others make room above it.
    seen.sort((a, b) => a.far - b.far);
    const kept: Box[] = [];
    for (const { b, x, y, k, mine } of seen) {
      const [bw, bh] = [b.w * k, b.h * k];
      const out = x < -20 || x > w + 20 || y < 0 || y > h + bh;
      show(b.e, !out);
      if (out) continue;
      if (mine) {
        const fresh = !b.side;
        b.side = sideOf(x, w, b.side);
        // To the other side it glides.
        b.beside += (besideAim(x, bw, w, b.side) - x - b.beside) * (fresh ? 1 : Math.min(1, dt * 7));
      }
      const mid = Math.max(bw / 2 + 6, Math.min(w - bw / 2 - 6, x + b.beside));
      let foot = Math.max(bh + 6, y);
      for (const q of kept) if (mid - bw / 2 < q.r + 4 && mid + bw / 2 > q.l - 4 && foot > q.t - 4 && foot - bh < q.b + 4) foot = q.t - 6;
      const up = foot - y;
      b.up += (up - b.up) * (b.t || b.typed > 2 ? Math.min(1, dt * 9) : 1);
      const box = { l: mid - bw / 2, r: mid + bw / 2, t: foot - bh, b: foot };
      // Once hidden it only comes back where it is well clear, or it would blink at the edge of a button.
      b.shy = b.shy ? !isClear(box, walls) : lies(box, walls);
      b.e.classList.toggle('shy', b.shy);
      if (!b.shy) kept.push(box);
      b.e.style.setProperty('--tail', `${((x - mid) / k).toFixed(1)}px`);
      b.e.style.transform = `translate(${mid.toFixed(1)}px, ${(y + b.up).toFixed(1)}px) translate(-50%, -100%) scale(${k.toFixed(3)})`;
    }
  }
}
