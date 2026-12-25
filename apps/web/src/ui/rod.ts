import type { Mirror } from '@starlight/net';
import { cargoDef, dist, isFish, kgText, MATS, SCALES, type FishKind, type Vec } from '@starlight/sim';
import { fishKg, helpless, whereAt, type Angling } from '../play/rod';
import { el, fill, icon, kbd, show, text } from './dom';
import type { Tag } from './hud';

/** Advice stays to be read for so long, s, unless it gets urgent. */
const STAYS = 1.3;
/** Fish that lie or hang about are told by weight and freshness from this near, m. */
const TELLS = 9;
/** From this near the way to a scale needs no sign, m. */
const AT_SCALE = 6;

/** The rod in the own hands, at the foot of the screen: what is on the hook, how far the arm is drawn back, how hard the line is pulled, and who lives there. */
export class RodBox {
  readonly root = el('div.gauge.rodbox', { hidden: true });
  private readonly say = el('div.alarm');
  private readonly hook = el('div.hook');
  private readonly bar = el('i');
  private readonly under = el('span.num');
  private readonly pull = el('div.fuel', el('div.meter.pull', this.bar), this.under);
  private readonly place = el('span.soft');
  private readonly who = el('div.who');
  private readonly water = el('div.water', this.place, this.who);
  private readonly keys = el('div.menu-keys');
  private hookKey = '';
  private whoKey = '';
  private keyRow = '';
  private last: Angling | null = null;
  private since = 0;
  private is = 0;

  constructor() {
    this.root.append(this.say, el('div.dash', this.hook, this.pull, this.water), this.keys);
  }

  /** `keys`: what hands can do, for those who have not learned it yet. True while the box is there. */
  frame(a: Angling | null, keys: readonly [string, string][], dt: number): boolean {
    show(this.root, !!a);
    if (!a) {
      this.last = null;
      return false;
    }
    this.since += dt;
    const was = this.last;
    if (!was || a.k === 'draw' || was.k !== a.k || (a.tone !== was.tone && (a.tone === 'bad' || a.tone === 'now' || this.since > 0.5)) || this.since > STAYS) {
      if (was?.say !== a.say) this.since = 0;
      this.last = a;
      text(this.say, a.say);
      this.say.className = `alarm${{ bad: '', now: ' now', good: ' fine', '': ' calm' }[a.tone]}`;
    }
    this.drawHook(a);
    const draws = a.k === 'draw';
    // While the arm goes back the bar tells how far, with a line out how hard that is pulled.
    const share = draws ? a.charge : Math.min(1, a.pull);
    this.is += (share - this.is) * Math.min(1, dt * (draws ? 30 : 9));
    show(this.pull, draws || a.line > 0);
    this.pull.classList.toggle('draws', draws);
    this.bar.style.transform = `scaleX(${this.is.toFixed(3)})`;
    this.bar.className = draws ? 'go' : this.is > 0.86 ? 'low' : this.is > 0.62 ? 'mid' : '';
    text(this.under, draws ? 'Lấy đà' : `${a.line.toFixed(a.line < 10 ? 1 : 0).replace('.', ',')} m dây`);
    this.drawWater(a);
    const row = JSON.stringify(keys);
    if (row === this.keyRow) return true;
    this.keyRow = row;
    show(this.keys, keys.length > 0);
    fill(this.keys, ...keys.map(([k, x]) => el('span', kbd(k), x)));
    return true;
  }
  private drawHook(a: Angling): void {
    const key = JSON.stringify([a.bait, a.has, a.fish, a.k === 'snag']);
    if (key === this.hookKey) return;
    this.hookKey = key;
    const { fish } = a;
    if (fish) return fill(this.hook, fish.kind ? icon(`c_${fish.kind}`) : el('b.riddle.big', '?'), el('span', el('b', fish.kind ? fishName(fish.kind) : 'Cá gì đây?'), el('span.soft', fish.feels)));
    fill(this.hook, a.bait ? icon(`m_${a.bait}`) : icon('c_bob'), el('span', el('b', a.k === 'snag' ? 'Vướng câu' : a.bait ? MATS[a.bait].name : 'Không mồi'), a.bait && a.has >= 0 && el('span.soft.num', `còn ${a.has}`)));
  }
  /** Water, and who would come to that hook there: those the town has caught before by their picture, the others as a riddle. */
  private drawWater(a: Angling): void {
    const s = a.k === 'fight' || a.k === 'snag' || a.k === 'air' ? undefined : a.spot;
    const wet = !!s && s.haunt.deep > 0.05;
    show(this.water, wet);
    if (!wet) return;
    text(this.place, whereAt(s));
    const key = JSON.stringify(s.who);
    if (key === this.whoKey) return;
    this.whoKey = key;
    fill(this.who, ...s.who.map(({ kind, known }) => (known ? Object.assign(icon(`c_${kind}`), { title: cargoDef(kind).name }) : el('b.riddle', { title: 'Loài phố chưa bắt được' }, '?'))), !s.who.length && el('span.soft', 'Không con nào thèm mồi này'));
  }

  /** The way to a scale for whoever carries a fish, and what every fish near by weighs and how fresh it is. */
  tags(m: Mirror, me: Vec): Tag[] {
    const out: Tag[] = [];
    const mine = m.items.get(m.players.get(m.you)?.carry ?? 0);
    if (mine && isFish(mine.kind) && mine.kind !== 'fish_dep' && mine.kind !== 'fish_noc') {
      const s = [...SCALES].sort((a, b) => dist(a, me) - dist(b, me))[0];
      const d = dist(s, me);
      if (d > AT_SCALE) out.push({ cls: 'dock', text: `Cân cá ${d.toFixed(0)} m`, p: { x: s.x, y: s.y + 0.9, z: s.z }, edge: true });
    }
    if (this.last) for (const { fish, who } of helpless(m)) if (dist(fish.track.p, me) < 60) out.push({ cls: 'ask', text: `Cá của ${who.name || 'bạn'}`, p: { x: fish.track.p.x, y: 0.7, z: fish.track.p.z }, edge: true });
    for (const i of m.items.values()) {
      if (!isFish(i.kind) || i.kind === 'fish_dep' || i.id === mine?.id) continue;
      const { p } = i.track;
      if (p.y < 0.1 || dist(p, me) > TELLS) continue;
      const fresh = i.fin?.fresh ?? 1;
      out.push({ cls: fresh < 0.4 ? 'warn' : '', text: `${kgText(fishKg(i))}${i.fin?.alive ? '' : `, ${freshness(fresh)}`}`, p: { x: p.x, y: p.y + 0.4, z: p.z } });
    }
    return out;
  }
}
/** How fresh a fish is, in a word. */
export const freshness = (k: number): string => (k > 0.85 ? 'tươi rói' : k > 0.6 ? 'còn tươi' : k > 0.3 ? 'hơi ươn' : 'ươn rồi');
export const fishName = (k: FishKind): string => cargoDef(k).name;
