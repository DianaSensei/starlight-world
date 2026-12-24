import type { Camera } from '@babylonjs/core/Cameras/camera';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mirror } from '@starlight/net';
import { BEAT, breath, FAIR, fairAt, FOES, HEAVES, LINE, lineAt, REST, sideOf, TUG_B, WEAK, type TugState } from '@starlight/sim';
import { myPlace, press } from '../play/tugging';
import { el, kbd, show, text } from './dom';

/** Within so much of the DÔ a heave is called a good one, s. */
const GOOD = 0.11;
/** What the last press was worth stays to be read so long, s. */
const SAYS = 0.75;
/** After a win or a defeat the box stays for a moment, s. */
const AFTER = 2.6;
/** How far the two brackets are from the key when somebody calls HÒ, px. */
const FAR = 46;
/** So long after the marks have begun to move it says so, s. */
const TELLS = 7;

/** The tug of war at the foot of the screen: how far the cloth is, when to heave, and how much breath is left. */
export class TugBox {
  readonly root = el('div.tugbox', { hidden: true });
  private readonly names = [el('b.l'), el('b.r')] as const;
  private readonly halves = [el('i.half'), el('i.half')] as const;
  /** How far the marks have come in from both ends. */
  private readonly goals = [el('i.goal'), el('i.goal')] as const;
  private readonly flag = el('i.flag');
  private readonly ring = el('i.ring');
  private readonly beat = el('div.beat', this.ring, kbd('Space'));
  private readonly word = el('b.word');
  private readonly air = el('i');
  private readonly line = el('p');
  private mine: 0 | 1 = 0;
  private held = false;
  /** 1 when the side of the higher numbers is on the right of the screen. */
  private way = 1;
  private good = 0;
  private told = -9;

  constructor() {
    this.root.append(this.line, ...this.names, el('div.rail', ...this.halves, ...this.goals, this.flag), this.word, this.beat, el('div.wind', el('span', 'Hơi'), el('div.meter', this.air)));
  }
  /** `now`: the clock of the page, s. True while the box is there. */
  frame(m: Mirror, cam: Camera, on: boolean, now: number): boolean {
    const i = myPlace(m);
    const t = m.tug;
    if (i >= 0) this.mine = sideOf(i);
    this.held = i >= 0 || (this.held && !!t?.won && m.shown - t.won.t < AFTER);
    show(this.root, on && this.held);
    if (!this.held || !t || !m.pull || !on) return this.held && on;
    this.turn(cam);
    const [left, right] = this.way > 0 ? ([0, 1] as const) : ([1, 0] as const);
    [left, right].forEach((s, k) => {
      if (!t.won) text(this.names[k], team(m, t, s));
      this.halves[k].className = `half${s === this.mine ? ' me' : ''}${tired(t, s, m.shown) ? ' weak' : ''}`;
    });
    const line = lineAt(t, m.shown) / LINE;
    for (const g of this.goals) g.style.width = `${(50 * (1 - line)).toFixed(1)}%`;
    this.flag.style.left = `${(50 + 50 * Math.max(-1, Math.min(1, m.pull.x / LINE)) * this.way).toFixed(1)}%`;
    this.time(m, t, i, now);
    return true;
  }
  /** The cloth goes on the screen the way it goes in the world, from wherever one looks. */
  private turn(cam: Camera): void {
    const x = (a: number): number => {
      const p = fairAt(a, TUG_B);
      return Vector3.Project(new Vector3(p.x, FAIR.h + 0.5, p.z), Matrix.IdentityReadOnly, cam.getTransformationMatrix(), cam.viewport.toGlobal(1, 1)).x;
    };
    const d = x(0.5) - x(-0.5);
    if (Math.abs(d) > 0.02) this.way = Math.sign(d);
  }
  private time(m: Mirror, t: TugState, i: number, now: number): void {
    const due = Math.max(t.from, t.call[this.mine]);
    const left = due - m.shown;
    const near = !t.won && left < BEAT + 0.1 && left > -0.16;
    this.ring.style.opacity = near ? '1' : '0';
    this.ring.style.setProperty('--d', `${((FAR * Math.max(0, left)) / BEAT).toFixed(1)}px`);
    const free = !t.won && i >= 0 && m.shown > t.from && left < -REST;
    this.beat.className = `beat${t.won ? ' over' : near && Math.abs(left) < GOOD ? ' now' : ''}${free ? ' free' : ''}`;
    if (i >= 0) this.air.style.transform = `scaleX(${breath(t, i, m.shown).toFixed(3)})`;
    if (press.at > this.told) {
      this.told = press.at;
      if (!press.call && Math.abs(press.off) < GOOD) this.good++;
    }
    const fresh = now - press.at < SAYS && !press.call && m.shown > t.from - 0.4;
    this.word.className = `word${t.won ? (t.won.side === this.mine ? ' good' : '') : fresh && Math.abs(press.off) < GOOD ? ' good' : ''}`;
    text(this.word, t.won ? (t.won.side === this.mine ? 'Thắng rồi!' : 'Thua keo này') : left > BEAT ? `${Math.ceil(left)}` : near && left > 0 ? 'HÒ…' : fresh ? (Math.abs(press.off) < GOOD ? 'Đúng nhịp!' : press.off < 0 ? 'Sớm một chút' : 'Trễ một chút') : near ? 'DÔ!' : free ? 'Hô HÒ' : '');
    text(this.line, t.won ? '' : this.advice(m, t));
  }
  private advice(m: Mirror, t: TugState): string {
    const line = lineAt(t, m.shown);
    if (line < LINE && lineAt(t, m.shown - TELLS) === LINE) return 'Hai cờ mốc đang tiến vào giữa: khăn đỏ chạm cờ bên nào thì bên đó thắng.';
    if (m.sky.cover > 0.3 && !m.town?.found.includes('heave3')) return 'Sân đóng băng, đã trượt là trượt luôn. Chờ bên kia DÔ rồi hẵng hô HÒ.';
    if (m.town?.found.includes('heave')) return '';
    return this.good < 3 ? 'Hai vạch khép lại là DÔ. Bấm đúng lúc đó thì cả đội mới nhúc nhích.' : 'Vừa DÔ xong thì chân yếu. Hô HÒ đúng lúc bên kia DÔ là kéo được họ.';
  }
}

/** Who pulls on a side. */
function team(m: Mirror, t: TugState, s: 0 | 1): string {
  const beans = t.at.flatMap((id, i) => (id && sideOf(i) === s ? [m.players.get(id)?.name ?? 'Đậu'] : []));
  if (beans.length) return `${beans.join(', ')}${beans.length < 4 ? ` và ${4 - beans.length} người phố` : ''}`;
  const { name } = FOES[t.foe?.no ?? 0];
  return t.foe?.side === s ? `${name[0].toUpperCase()}${name.slice(1)}` : 'Đội của bạn';
}
/** Most of a side have just heaved, so their feet hold badly. */
function tired(t: TugState, s: 0 | 1, now: number): boolean {
  return t.heaved.filter((at, i) => sideOf(i) === s && now > at + HEAVES * 0.8 && now < at + HEAVES + WEAK).length > 2;
}
