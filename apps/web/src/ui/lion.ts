import type { Mirror } from '@starlight/net';
import { AT_ONCE, FAIR, lionOf, luckAt, STUMBLE, WIDE, type LionState } from '@starlight/sim';
import { el, kbd, show, text } from './dom';

/** What the last leap was worth stays to be read so long, s. */
const SAYS = 1.7;
/** Advice for whoever is new to it goes away after so many good leaps. */
const LEARNT = 3;
/** Luck is spoken of from this near, m; up to the first of these heights over the ground it is eaten standing, up to the second one in a leap. */
const NEAR = 3.4;
const [STANDING, LEAPING] = [1.7, 2.9];

/** The lion at the foot of the screen: whose knees are bent, whether both jumped as one, and how merry it is. */
export class LionBox {
  readonly root = el('div.lionbox', { hidden: true });
  private readonly line = el('p');
  private readonly names = [el('b'), el('b')] as const;
  private readonly knees = [el('i.knee'), el('i.knee')] as const;
  private readonly word = el('span.word');
  private readonly mood = el('i');
  private readonly does = el('span');
  private readonly click = el('span.hint', kbd('Chuột trái'), this.does);
  private leaps = 0;
  private last = -9;

  constructor() {
    this.root.append(this.line, el('div.pair', this.names[0], this.knees[0], el('div.keyed', kbd('Space'), this.word), this.knees[1], this.names[1]), el('div.foot', this.click, kbd('E'), el('span', 'Chui ra'), el('span.glee', 'Hứng'), el('div.meter', this.mood)));
  }

  /** True while the box is there. */
  frame(m: Mirror, on: boolean, touch: boolean): boolean {
    const l = lionOf(m.lions, m.you);
    show(this.root, on && !!l);
    if (!l || !on) return false;
    const head = l.head === m.you;
    const mate = m.players.get(head ? l.tail : l.head)?.name || 'bạn';
    text(this.does, head ? 'Đớp' : 'Vẫy đuôi');
    text(this.names[0], head ? 'Bạn' : mate);
    text(this.names[1], !l.tail ? 'Bé múa đuôi' : head ? mate : 'Bạn');
    [l.low[0], l.tail ? l.low[1] : l.low[0]].forEach((low, i) => this.knees[i].classList.toggle('low', low));
    const since = m.shown - l.leapt;
    if (l.leapt > this.last) {
      if (Math.abs(l.off) <= AT_ONCE && this.last > 0) this.leaps++;
      this.last = l.leapt;
    }
    const fresh = since >= 0 && since < SAYS && l.leapt > 0;
    const good = l.off <= AT_ONCE;
    const threw = l.off < 0;
    text(this.word, !fresh || !(l.tail || threw) ? 'Giữ rồi thả' : threw ? 'Tung cao!' : good ? 'Cùng nhịp!' : `Lệch ${l.off.toFixed(1).replace('.', ',')} giây`);
    this.word.className = `word${fresh && (l.tail || threw) ? (good ? ' good' : ' bad') : ''}`;
    this.mood.style.width = `${Math.round(l.mood * 100)}%`;
    text(this.line, this.say(m, l, head, mate, touch));
    return true;
  }
  /** What to do about the luck that hangs right before the lion. */
  private luck(m: Mirror, l: LionState, head: boolean, space: string, touch: boolean): string {
    const p = m.players.get(l.head)?.track.p;
    let near = NEAR;
    let high = 0;
    if (p && Math.abs(p.y - FAIR.h) < 6) for (const x of m.lions?.luck ?? []) {
      const at = luckAt(x);
      const d = Math.hypot(at.x - p.x, at.z - p.z);
      if (!x.t && d < near) [near, high] = [d, x.up];
    }
    if (!high) return '';
    const bite = head ? (touch ? 'bấm Đớp' : 'bấm chuột trái') : 'chờ đầu lân đớp';
    // The mouth is half a metre ahead of the bean.
    if (near > WIDE + 0.3) return 'Có lộc treo trước sạp: lại gần cho miệng lân ở ngay bên dưới.';
    if (high < STANDING) return `Lộc ngay trước miệng: ${bite}!`;
    if (high < LEAPING) return `Lộc treo cao hơn đầu: ${l.tail ? 'cả hai giữ' : 'giữ'} ${space} rồi thả, lên tới nơi thì ${bite}.`;
    return l.tail ? `Lộc cao quá tầm nhảy: người múa đuôi giữ ${space}, người múa đầu nhảy một mình lên vai.` : `Lộc cao quá tầm nhảy: bấm ${touch ? 'Đứng vai' : 'C'} để đứng lên vai bé.`;
  }
  private say(m: Mirror, l: LionState, head: boolean, mate: string, touch: boolean): string {
    const space = touch ? 'nút Nhún' : 'Space';
    const luck = l.up || l.low[0] !== l.low[1] ? '' : this.luck(m, l, head, space, touch);
    if (luck) return luck;
    if (!l.tail) return l.up ? `Giữ ${space} rồi thả để bé tung bạn lên.` : this.leaps > LEARNT ? '' : `Bấm ${touch ? 'Đứng vai' : 'C'} để đứng lên vai bé. Rủ thêm bạn vào múa đuôi thì nhảy cao hơn.`;
    if (l.up) return head ? `Bạn đang đứng trên vai ${mate}. Chờ ${mate} tung lên rồi đớp.` : `Thả ${space} để tung ${mate} lên thật cao.`;
    if (l.low[head ? 1 : 0] && !l.low[head ? 0 : 1]) return head ? `${mate} đang nhún: nhảy một mình để đứng lên vai, hoặc nhún theo rồi thả cùng lúc.` : `${mate} đang nhún. Nhún theo rồi thả cùng lúc.`;
    return this.leaps > LEARNT ? '' : `Cả hai giữ ${space} rồi thả cùng lúc (lệch dưới ${STUMBLE.toFixed(1).replace('.', ',')} giây) thì lân bật cao.`;
  }
}
