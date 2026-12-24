import type { Mirror } from '@starlight/net';
import { dayAt, HEARTS, heartsOf, MATS, PAINTS, welcome, type Command, type Liking, type MatId, type OrderDef, type Person } from '@starlight/sim';
import { beanFace, el, fill, icon, kbd, num, show, text } from './dom';
import { askAfter, chatOf, giftLine, helloOf, thanksOf } from './lines';

interface Page {
  text: string;
  /** Work that E takes on. */
  order?: OrderDef;
}
/** Letters a second. */
const SPEED = 48;
/** Presents shown at once. */
const MOST = 5;
/** Steps away from somebody that end the talk, m. */
const LEAVE = 4.4;

/** Talking with the people of the town: a strip under the view. The world goes on, and walking away ends it. */
export class Talk {
  readonly root = el('div.talk', { hidden: true });
  who: Person | null = null;
  /** The voice of whoever speaks: called for every few letters. */
  onVoice: (who: Person, letter: number) => void = () => {};
  onGift: (who: Person, how: Liking) => void = () => {};
  private pages: Page[] = [];
  private page = 0;
  private typed = 0;
  private gifts: MatId[] = [];
  private key = '';
  private readonly line = el('p.line');
  private readonly rest = el('span.rest');
  private readonly spoken = el('span');
  private readonly head = el('div.who');
  private readonly foot = el('div.foot');
  private readonly face = el('div.mug');

  constructor(private readonly send: (c: Command) => void, private readonly tap: (code: string) => void) {
    this.line.append(this.spoken, this.rest);
    this.root.append(this.face, el('div.words', this.head, this.line, this.foot));
  }

  open(m: Mirror, p: Person): void {
    const t = m.town;
    if (!t) return;
    this.who = p;
    const met = !!t.bonds[p.name];
    if (!met && p.no !== undefined) this.send({ c: 'greet', who: p.no });
    const order = t.offers.find((o) => o.who === p.name);
    const open = t.orders.find((o) => o.who === p.name && !o.brief);
    this.pages = [];
    if (!met) this.pages.push({ text: helloOf(p.name) });
    // Somebody with a story order comes to the point; a favour is asked for after a word about the day.
    if (order) this.pages.push(...(met && !order.story ? chatOf(m, p.name).map((text) => ({ text })) : []), { text: order.text, order });
    else if (open) this.pages.push({ text: askAfter(p.name, open.done, open.total) }, ...(met ? chatOf(m, p.name).map((text) => ({ text })) : []));
    else if (met) this.pages.push(...chatOf(m, p.name).map((text) => ({ text })));
    fill(this.face, beanFace(PAINTS[p.color]), icon(p.hat, 'hat'));
    this.turn(0);
    this.stage(true);
  }
  close(): void {
    this.who = null;
    this.stage(false);
  }
  /** While somebody talks the tools and their keys go away. */
  private stage(on: boolean): void {
    show(this.root, on);
    this.root.parentElement?.classList.toggle('talks', on);
  }
  private turn(i: number): void {
    this.page = i;
    this.typed = 0;
    this.key = '';
  }

  /** E or a click: the rest of the sentence, the next one, yes to the work, or goodbye. */
  next(): void {
    const p = this.pages[this.page];
    if (!this.who || !p) return this.close();
    if (this.typed < p.text.length) return void (this.typed = p.text.length);
    if (p.order) {
      this.send({ c: 'accept', id: p.order.id });
      this.pages = [{ text: thanksOf(this.who.name) }];
      return this.turn(0);
    }
    if (this.page + 1 < this.pages.length) return this.turn(this.page + 1);
    this.close();
  }
  /** Hands over one of the things on show. */
  give(i: number): void {
    const mat = this.gifts[i];
    const { who } = this;
    if (!who || !mat || who.no === undefined) return;
    this.send({ c: 'present', who: who.no, mat });
    const { text: words, how } = giftLine(who.name, mat);
    // Work that was on offer stays on offer.
    this.pages = [{ text: words }, ...this.pages.filter((p) => p.order)];
    this.turn(0);
    this.onGift(who, how);
  }
  /** What the button of the thumb says. */
  get label(): string {
    const p = this.pages[this.page];
    if (!p || this.typed < p.text.length) return 'Tiếp';
    return p.order ? 'Nhận việc' : this.page + 1 < this.pages.length ? 'Tiếp' : 'Chào';
  }

  frame(m: Mirror, me: { x: number; z: number }, dt: number, playing: boolean, touch: boolean): void {
    const { who } = this;
    const t = m.town;
    if (!who) return;
    if (!t || !playing || Math.hypot(who.x - me.x, who.z - me.z) > LEAVE) return this.close();
    const p = this.pages[this.page];
    const was = Math.floor(this.typed);
    this.typed = Math.min(p.text.length, this.typed + dt * SPEED);
    const now = Math.floor(this.typed);
    for (let i = was; i < now; i++) if (i % 4 === 0 && /[\p{L}\d]/u.test(p.text[i])) this.onVoice(who, p.text.charCodeAt(i));
    text(this.spoken, p.text.slice(0, now));
    text(this.rest, p.text.slice(now));
    const b = t.bonds[who.name];
    const given = b?.day === dayAt(m.shown).day;
    this.gifts = given || !b ? [] : (Object.keys(t.bag) as MatId[]).filter((k) => (t.bag[k] ?? 0) >= 1 && welcome(who.name, k)).slice(0, MOST);
    const full = now >= p.text.length;
    const key = JSON.stringify([who.name, this.page, full, this.gifts, b?.pts, given, touch, p.text]);
    if (key === this.key) return;
    this.key = key;
    const hearts = heartsOf(b);
    fill(this.head, el('b', who.name), el('span.hearts', { title: `Thân ${hearts} trên ${HEARTS.length}` }, ...HEARTS.map((_, i) => el(`i${i < hearts ? '.on' : ''}`))));
    const act = el('button.act', { onpointerdown: (e: PointerEvent) => (e.stopPropagation(), this.tap('KeyE')) }, kbd('E'), this.label, p.order && full && el('span.num', `${num(p.order.xu)} Xu`));
    fill(this.foot,
      this.gifts.length > 0 && el('div.gifts', el('span', 'Mời'), ...this.gifts.map((k, i) => el('button', { onpointerdown: (e: PointerEvent) => (e.stopPropagation(), this.give(i)) }, !touch && kbd(String(i + 1)), icon(`m_${k}`, 'mini'), MATS[k].name))),
      // Where thumbs play, the big button at the edge says the same.
      el('div.go', p.order && full && (touch ? el('span.num', `${num(p.order.xu)} Xu`) : el('span.soft', kbd('J'), 'Sổ đơn')), !touch && act));
  }
}
