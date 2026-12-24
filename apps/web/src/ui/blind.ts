import type { Camera } from '@babylonjs/core/Cameras/camera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mirror } from '@starlight/net';
import { CALLERS, DOWN, PAINTS, SEEKS, SWINGS, TURNS, turned, WORDS, type Vec, type WorldEvent } from '@starlight/sim';
import { callee, myCloth } from '../play/pots';
import { el, kbd, show, text } from './dom';
import type { Tag } from './hud';

type Call = Extract<WorldEvent, { t: 'call' }>;
/** A word stays to be read so long, s. */
const STAYS = 1.6;
/** Colours of the two children, as they are painted in the world. */
const KIDS = [8, 4] as const;
/** So near the end the time that is left is counted out, s. */
const LAST = 10;
/** The word at the start of the search is up so long, and what became of a swing, s. */
const GO = 1.3;
const TOLD = 1.1;

const nameOf = (m: Mirror, who: number): string => (who < 0 ? CALLERS[-1 - who].name : m.players.get(who)?.name ?? 'Đậu');
const paintOf = (m: Mirror, who: number): string => PAINTS[who < 0 ? KIDS[-1 - who] : m.players.get(who)?.color ?? 3];

interface Word {
  e: HTMLElement;
  way: HTMLElement;
  at: Vec;
  who: number;
  t: number;
  /** Half its size, px. */
  w: number;
  h: number;
}

/** What somebody with a cloth over the eyes goes by: words from where they are called, and the swings and the time that are left. */
export class BlindBox {
  readonly root = el('div.blindbox', { hidden: true });
  private readonly field = el('div.words');
  private words: Word[] = [];
  private readonly big = el('b.shout');
  private readonly sticks = Array.from({ length: SWINGS }, () => el('i'));
  private readonly left = el('i');
  private readonly secs = el('b.num');
  private readonly line = el('p');
  private readonly state = el('div.row', el('div.sticks', ...this.sticks), el('div.meter', this.left), this.secs, el('span.key', kbd('Space'), 'Đập'), el('span.key', kbd('E'), 'Tháo khăn'));
  /** What became of the last swing, and since when, s. */
  private swing = { text: '', t: 9 };

  constructor() {
    this.root.append(this.field, this.big, el('div.state', this.state, this.line));
  }
  /** Somebody calls the way. */
  hear(e: Call, m: Mirror): void {
    if (e.to !== m.you) return;
    for (const w of this.words) if (w.who === e.who) w.t = STAYS;
    const way = el('i');
    const box = el(`div.word${e.who < 0 ? '' : '.friend'}`, way, el('b', `${WORDS[e.w]}${e.w === 5 ? '' : '!'}`), el('span', { style: { background: paintOf(m, e.who) } }, nameOf(m, e.who)));
    this.field.append(box);
    this.words.push({ e: box, way, at: { ...e.at }, who: e.who, t: 0, w: box.offsetWidth / 2, h: box.offsetHeight / 2 });
  }
  /** The own stick comes down. */
  swung(e: Extract<WorldEvent, { t: 'whack' }>): void {
    this.swing = { text: e.pot >= 0 ? 'Trúng rồi!' : e.near >= 0 ? 'Sượt qua rồi!' : 'Trượt!', t: -DOWN };
  }
  /** True while the cloth is on. */
  frame(m: Mirror, cam: Camera, on: boolean, dt: number): boolean {
    const c = myCloth(m);
    show(this.root, on && !!c);
    if (!c) {
      for (const w of this.words) w.e.remove();
      this.words = [];
      this.swing.t = 9;
      return false;
    }
    this.place(m, cam, dt);
    const past = m.shown - c.from - TURNS;
    const rest = Math.max(0, Math.min(SEEKS, c.until - m.shown));
    this.sticks.forEach((s, i) => s.classList.toggle('gone', i >= c.swings));
    this.left.style.transform = `scaleX(${(rest / SEEKS).toFixed(3)})`;
    this.root.classList.toggle('late', past > 0 && rest < LAST && c.swings > 0);
    text(this.secs, `${Math.ceil(rest)}`);
    this.swing.t += dt;
    const told = this.swing.t > 0 && this.swing.t < TOLD;
    text(this.big, turned(c, m.shown) ? 'Xoay nào, xoay nào!' : told ? this.swing.text : past < GO ? 'Tìm niêu đi!' : '');
    show(this.state, c.swings > 0);
    text(this.line, m.town?.found.includes('pot') ? '' : m.players.size > 1 ? 'Nghe bạn bè gọi hướng. Bống với Tèo thì một đứa nói thật, một đứa nói ngược.' : 'Bống và Tèo gọi hướng cho bạn. Một đứa nói thật, một đứa nói ngược.');
    return on;
  }
  /** The words stand round the middle, ahead at the top and behind at the bottom, and go round as the head turns. */
  private place(m: Mirror, cam: Camera, dt: number): void {
    const me = m.players.get(m.you)?.track.p;
    if (!me) return;
    const f = cam.getDirection(Vector3.Backward());
    const flat = Math.hypot(f.x, f.z) || 1;
    const [w, h] = [this.root.clientWidth, this.root.clientHeight];
    const [rx, ry] = [Math.min(w * 0.33, h * 0.62), h * 0.27];
    const kept: { x: number; y: number }[] = [];
    this.words = this.words.filter((x) => {
      if ((x.t += dt) > STAYS) {
        x.e.remove();
        return false;
      }
      const [dx, dz] = [x.at.x - me.x, x.at.z - me.z];
      const ahead = (dx * f.x + dz * f.z) / flat;
      const right = (dz * f.x - dx * f.z) / flat;
      const far = Math.hypot(ahead, right) || 1;
      const [s, c] = [right / far, ahead / far];
      const at = { x: s * rx, y: -c * ry };
      while (kept.some((k) => Math.abs(k.x - at.x) < 130 && Math.abs(k.y - at.y) < 56)) at.y += 58;
      kept.push(at);
      x.e.style.transform = `translate(calc(${at.x.toFixed(1)}px - 50%), calc(${at.y.toFixed(1)}px - 50%))`;
      x.e.style.opacity = `${Math.min(1, (STAYS - x.t) * 3).toFixed(2)}`;
      x.way.style.transform = `translate(${(s * (x.w + 20)).toFixed(1)}px, ${(-c * (x.h + 14)).toFixed(1)}px) rotate(${Math.atan2(s, c).toFixed(2)}rad)`;
      return true;
    });
  }
}

/** The words a friend can call to somebody with a cloth on, in place of the tools. */
export class CallBar {
  readonly root = el('div.callbar', { hidden: true });
  /** A word was tapped. */
  onWord: (w: number) => void = () => {};
  private readonly line = el('p');
  private readonly keys = WORDS.map((w, i) => el(`button${i === WORDS.length - 1 ? '.hit' : ''}`, { onpointerdown: () => this.onWord(i) }, kbd(String(i + 1)), w));
  private readonly said = WORDS.map(() => 0);

  constructor() {
    this.root.append(this.line, el('div.row', ...this.keys));
  }
  /** The own word went out. */
  called(w: number): void {
    this.said[w] = 0.28;
  }
  /** `yaw`: the way this player looks. True while the bar is there. */
  frame(m: Mirror, yaw: number, on: boolean, dt: number): boolean {
    const to = on ? callee(m, yaw) : null;
    show(this.root, !!to);
    if (!to) return false;
    const { cloth, name } = to;
    const spun = turned(cloth, m.shown);
    text(this.line, spun ? `Đang xoay ${name} mấy vòng…` : !cloth.swings ? 'Mở khăn thôi!' : `${name} đang bịt mắt: còn ${cloth.swings} gậy, ${Math.max(0, Math.ceil(cloth.until - m.shown))} giây. Gọi hướng đi!`);
    this.keys.forEach((k, i) => {
      this.said[i] = Math.max(0, this.said[i] - dt);
      k.classList.toggle('said', this.said[i] > 0);
    });
    return true;
  }
}

/** Words in the air, over the heads of those who call them. */
export class Calls {
  private list: { who: number; w: number; t: number }[] = [];
  add(e: Call): void {
    this.list = [...this.list.filter((x) => x.who !== e.who), { who: e.who, w: e.w, t: 0 }];
  }
  tags(m: Mirror, dt: number): Tag[] {
    for (const x of this.list) x.t += dt;
    this.list = this.list.filter((x) => x.t < STAYS);
    return this.list.flatMap((x) => {
      const p = x.who < 0 ? CALLERS[-1 - x.who] : m.players.get(x.who)?.track.p;
      return p ? [{ cls: 'say', text: `${WORDS[x.w]}${x.w === 5 ? '' : '!'}`, p: { x: p.x, y: p.y + (x.who < 0 ? 1.2 : 1.3), z: p.z } }] : [];
    });
  }
}
