import type { Camera } from '@babylonjs/core/Cameras/camera';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mirror } from '@starlight/net';
import { airTemp, FINDS, FLAMES, DEPOTS, FX_NAMES, HARBOURS, hourAt, partDef, PLACE_NAMES, QUAY_H, RULES, ZONES, wind, type MatId, type Note, type PartKind, type RuleDef, type Vec, type WorldEvent } from '@starlight/sim';
import type { Tip, Tool } from '../play/tool';
import { loadUsed, saveUsed } from '../play/store';
import { FOLK } from '../view/residents';
import { BlindBox, CallBar, Calls } from './blind';
import { Chatter } from './chatter';
import { CheckCard } from './check';
import { el, fill, icon, kbd, num, show, text } from './dom';
import { Gauge, type Drive } from './gauge';
import { flagTag, type Flag } from './marks';
import { Breath } from './dive';
import { heatTags } from './heats';
import { isleTags, lampTags, nestTags } from './isles';
import { marchTags, mateTags, Pings } from './mates';
import { eventTags, pickUp, RaceBox, strayed } from './race';
import { owed, regularTags, type Owed } from './regulars';
import { beside, boxOf, dodge, lies, type Box } from './room';
import { SkyPill } from './sky';
import { TugBox } from './tug';
import { LionBox } from './lion';
import { KiteBox } from './kite';
import { RodBox } from './rod';
import type { Angling } from '../play/rod';

const KEYS = [['KeyQ', 'Q', 'Linh kiện'], ['KeyX', 'X', 'Nối dây'], ['KeyU', 'U', 'Dây thừng'], ['KeyB', 'B', 'Bản vẽ'], ['Tab', 'Tab', 'Túi'], ['KeyJ', 'J', 'Sổ đơn'], ['KeyM', 'M', 'Bản đồ'], ['KeyO', 'O', 'Máy ảnh'], ['Enter', 'Enter', 'Trò chuyện'], ['KeyH', 'H', 'Trợ giúp']] as const;
/** Two fingers on a trackpad do what a wheel does by going apart. */
const PINCH: Record<string, string> = { 'Lăn chuột': 'Chụm ngón' };
/** What the buttons are called where there are no keys. */
const THUMB: Record<string, string> = { E: 'nút vàng', B: 'Bản vẽ', Q: 'Linh kiện', J: 'Đơn', M: 'Mua đủ', X: 'Nối', U: 'Thừng', Tab: 'Túi', Space: 'Nhảy', C: 'Lăn', 1: 'ô 1', 2: 'ô 2' };

export interface Tag {
  cls: string;
  text: string;
  p: Vec;
  /** Stays on the edge of the screen when out of sight. */
  edge?: boolean;
}

/** Orders that go over water: the way to the landing stage is shown while the goods still wait. */
const BY_SEA = new Set(['boat', 'cream']);
/** What can be done with nearly every part in hand: said only until it has been done a few times. */
const ROUTINE = new Set(['Đặt', 'Cả dãy', 'Tháo', 'Xoay', 'Đổi hướng', 'Nâng, hạ', 'Cả hai bên', 'Chỉ một bên', 'Soi lực', 'Tắt soi lực', 'Thôi', 'Thu dây', 'Thả dây', 'Nhìn từ diều', 'Quăng câu', 'Quăng', 'Đổi mồi', 'Cất cần', 'Giật', 'Quấn dây', 'Nhả dây', 'Thu câu', 'Bỏ cá, thu câu']);
const ENOUGH = 4;
/** Signs that show a way or an errand keep clear of each other, the coach's own first. */
const WAYS = new Set(['flag', 'from', 'dock', 'ask', 'ring', 'star', 'ping', 'isle']);
/** What is written on goods and friends makes way for a sign by so much at most, px. */
const STAYS = 34;
const rank = (t: Tag): number => { const c = t.cls.split(' ')[0]; return c === 'goal' ? 0 : WAYS.has(c) ? 1 : 2; };

/** Everything drawn over the picture while playing. */
export class Hud {
  readonly root = el('div.hud');
  /** A quick slot was tapped. */
  onSlot: (i: number) => void = () => {};
  /** Race the player asked the way to. */
  guide = '';
  /** Where the player put a flag on the map. */
  flag: Flag | null = null;
  /** What the coach points at. */
  private signs: Tag[] = [];
  /** Order whose goods can wait. */
  private later = '';
  private alone = false;
  /** Who the player is speaking with: their sign is out of the way. */
  talking = '';
  readonly check = new CheckCard();
  readonly pings = new Pings();
  readonly breath = new Breath();
  private readonly race = new RaceBox();
  private readonly tug = new TugBox();
  private readonly lion = new LionBox();
  private readonly kite = new KiteBox();
  private readonly rod = new RodBox();
  /** What the own rod tells, while it is out. */
  angling: Angling | null = null;
  private readonly blind = new BlindBox();
  readonly calling = new CallBar();
  private readonly calls = new Calls();
  private readonly orders = el('div.orders');
  private readonly coachBox = el('div.coach', { hidden: true });
  private readonly body = el('div.row.body');
  private bodyKey = '';
  private readonly orderList = el('div', { style: { display: 'grid', gap: '8px' } });
  private readonly xu = el('span.num');
  private readonly purse = el('div.pill.xu', el('span.coin'), this.xu);
  private readonly clock = el('span.num');
  private readonly hand = el('i');
  private readonly level = el('span');
  private readonly air = el('span.soft.num');
  private readonly flames = el('span.num');
  private readonly flamePill = el('div.pill.flames', { hidden: true }, el('span.flame'), this.flames);
  private flameN = -1;
  private flameT = 0;
  private readonly keys = el('div.menu-keys');
  private used = loadUsed();
  /** When each order was first seen, to put its long advice away after a while. */
  private readonly since = new Map<string, number>();
  private clockT = 0;
  private readonly reticle = el('div.reticle');
  private readonly tip = el('div.tip');
  /** Sits on the thing that E would use. */
  private readonly grip = el('i.grip', { hidden: true });
  private gripAt: { x: number; y: number } | null = null;
  /** Height of the label, px. */
  private tipH = 0;
  private readonly bar = el('div.bar');
  private readonly toasts = el('div.toasts');
  private readonly mends = el('div.toast.bad', { hidden: true });
  private readonly banners = el('div');
  /** Banners that came while another was up, and how long that one has been there, s. */
  private readonly big: HTMLElement[] = [];
  private bigT = 0;
  /** Discoveries wait here and show one at a time beside the view, not over the bean. */
  private readonly finds = el('div.finds');
  private readonly waiting: HTMLElement[] = [];
  private find: HTMLElement | undefined;
  private findT = 0;
  private calm = 0;
  private readonly gauge = new Gauge();
  private readonly skies = new SkyPill();
  private seated = 0;
  private readonly tags = el('div.tags');
  /** Right and lower edge of the orders, px, measured now and then. */
  private card: [number, number] = [0, 0];
  /** The buttons along the top, on a phone. */
  private pads: DOMRect | undefined;
  /** What words must not lie over: orders, what is being announced, the buttons of a phone; and the signs as they hang now. */
  walls: readonly Box[] = [];
  private hung: Box[] = [];
  private wallT = 0;
  /** So often still they are looked up again soon. */
  private recheck = 0;
  /** How far each sign, and the label, has been moved out of the way, px. */
  private readonly offs: number[] = [];
  private tipOff = { x: 0, y: 0 };
  /** Where the label hangs, once it found no place beside the signs: those for later make room for it then. */
  private tight: Box | null = null;
  private tipW = 0;
  private cardT = 0;
  private readonly pool: HTMLElement[] = [];
  private pays: { p: Vec; xu: number; t: number }[] = [];
  readonly chatter = new Chatter();
  /** Somebody else is in town. */
  private company = false;
  private tipKey = '';
  private tipOf: Tip | null = null;
  /** How much of it is left out where there is no room: 0 nothing, 1 all but its first line, 2 all but its name. */
  private brief = 0;
  private barKey = '';
  /** A tool is in hand. */
  private busy = false;
  private orderKey = '';
  private coachKey = '';

  /** Nothing to say before the town is known. */
  private readonly status = el('div.status', { hidden: true });

  constructor() {
    // On a phone the card of a machine stands in one column with them; elsewhere it has a corner of its own.
    this.orders.append(this.coachBox, this.orderList, this.check.root);
    this.skies.onNote = (kind, line, more) => this.note({ kind, text: line, more });
    this.status.append(
      el('div.row', this.skies.root, el('div.pill', el('span.dial', this.hand), this.clock, this.air), this.flamePill, el('div.pill', this.level), this.purse), this.body);
    this.drawKeys();
    this.root.append(this.tags, this.chatter.air, this.orders, this.status, this.reticle, this.grip, this.tip, this.bar, this.keys, this.gauge.root, this.breath.root, this.race.root, this.tug.root, this.lion.root, this.kite.root, this.rod.root, this.calling.root, this.blind.root, el('div.says', this.mends, this.banners, this.toasts), this.finds, this.chatter.root);
  }

  /** Key names leave the screen one by one, as the player shows they know them. */
  private drawKeys(): void {
    const left = KEYS.filter(([code]) => (this.used[code] ?? 0) < 3 && (code !== 'Enter' || this.company));
    fill(this.keys, ...left.map(([, k, t]) => el('span', kbd(k), t)), !left.some(([code]) => code === 'KeyH') && el('span.faint', kbd('H'), 'Trợ giúp'));
  }
  learned(code: string): void {
    if (!KEYS.some(([c]) => c === code) || (this.used[code] ?? 0) >= 3) return;
    this.used = { ...this.used, [code]: (this.used[code] ?? 0) + 1 };
    saveUsed(this.used);
    this.drawKeys();
  }

  /** The player did what a line beside the reticle offers. Lines that stand there all the time go away once they are known. */
  did(key: string, tip: Tip | null): void {
    if (!tip || tip.bad) return;
    for (const [k, x] of tip.keys) if (k === key && ROUTINE.has(x)) this.knows(x);
  }
  knows(what: string): void {
    const n = this.used[what] ?? 0;
    if (n > ENOUGH) return;
    this.used = { ...this.used, [what]: n + 1 };
    saveUsed(this.used);
    this.tipKey = '';
  }

  frame(m: Mirror, cam: Camera, me: Vec, tip: Tip | null, mark: Vec | null, hot: boolean, seat: Drive | null, ground: number, playing: boolean, dt: number): void {
    const t = m.town;
    show(this.status, !!t);
    if (m.players.size > 1 !== this.company) {
      this.company = !this.company;
      this.drawKeys();
    }
    const pulls = this.tug.frame(m, cam, playing, performance.now() / 1000);
    this.root.classList.toggle('blind', this.blind.frame(m, cam, playing, dt));
    const look = cam.getDirection(Vector3.Backward());
    this.root.classList.toggle('calling', this.calling.frame(m, Math.atan2(look.x, look.z), playing && !seat && !pulls && !this.talking && !this.busy, dt));
    show(this.reticle, playing && !seat && !pulls && !this.talking);
    this.reticle.classList.toggle('hot', hot);
    const flies = this.kite.frame(m, cam, playing && !seat && !pulls, tip?.quiet ? this.unknown(tip) : [], dt);
    const own = playing && !seat && !pulls && !flies ? this.angling : null;
    const fishes = this.rod.frame(own, own ? this.unknown(tip?.quiet ? { keys: [...own.keys, ...tip.keys] } : own) : [], dt);
    const dances = this.lion.frame(m, playing && !seat && !pulls, this.root.classList.contains('touch'));
    this.root.classList.toggle('pulling', pulls || flies || fishes || dances);
    this.drawTip(playing && !pulls && !tip?.quiet ? tip : null);
    if (playing) this.stepBanners(dt);
    this.stepFinds(playing, dt);
    this.measure(dt);
    const on = playing && tip && !pulls ? mark : null;
    if (!t) return this.hang(cam, on, dt);
    this.count(t.xu, dt);
    this.clockT += dt;
    if (t.flames.length !== this.flameN) {
      this.flameT = this.flameN < 0 ? 0 : 1.2;
      this.flameN = t.flames.length;
      show(this.flamePill, this.flameN > 0);
      text(this.flames, `${this.flameN}/${FLAMES.length}`);
    }
    this.flameT -= dt;
    this.flamePill.classList.toggle('got', this.flameT > 0);
    text(this.level, t.sandbox ? 'Sáng tạo' : `Cấp ${t.level}`);
    const h = hourAt(m.shown);
    text(this.clock, `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(((h % 1) * 60) / 10) * 10).padStart(2, '0')}`);
    this.hand.style.transform = `rotate(${((h % 12) / 12) * 360}deg)`;
    const blow = wind(me.x, me.y, me.z, m.shown, m.sky).speed;
    text(this.air, `${Math.round(airTemp(me.x, me.y, me.z, h, m.sky)) || 0}°${blow >= 5 ? `, gió ${blow.toFixed(0)} m/s` : ''}`);
    this.skies.frame(m, dt);
    this.race.frame(m);
    if (m.run) this.guide = '';
    this.drawBody(m);
    this.drawOrders(m, me);
    this.ride(m, seat, me, ground, dt);
    this.drawTags(m, cam, me, seat, dt);
    this.hang(cam, on, dt);
  }
  /** Looks up now and then where the buttons and the announcements are. */
  private measure(dt: number): void {
    this.wallT -= dt;
    if (this.wallT > 0) return;
    this.wallT = this.recheck ? 0.03 : 0.2;
    const touch = this.root.classList.contains('touch');
    const over = this.root.parentElement;
    const all = [...this.toasts.children, ...this.banners.children, ...this.finds.children, this.coachBox, ...this.orderList.children, this.check.root, this.race.root, ...(touch && over ? over.querySelectorAll('.acts button, .menu-pads button, .status .pill, .bar, .gauge') : [])];
    this.walls = all.map((e) => boxOf(e.getBoundingClientRect())).filter((b) => b.r > b.l && b.b > b.t);
    // Only now it is known how much room a new label has.
    if (this.recheck && --this.recheck === 0 && this.brief && this.tipOf) {
      this.brief = 0;
      this.write(this.tipOf);
    }
  }

  /** At the wheel the tools go away and the dashboard takes their place. */
  private ride(m: Mirror, seat: Drive | null, me: Vec, ground: number, dt: number): void {
    const id = seat?.con.id ?? 0;
    this.gauge.frame(m, seat, me, ground, (this.used.Drive ?? 0) <= ENOUGH, dt);
    if (id === this.seated) return;
    this.seated = id;
    this.root.classList.toggle('driving', id > 0);
    if (id) this.knows('Drive');
  }

  /** Food at work, and a warning before frost or heat slows the legs. */
  private drawBody(m: Mirror): void {
    const past = Math.max(0, m.time - m.me.at);
    const fx = m.me.fx.map(([k, s]) => [FX_NAMES[k], Math.max(0, Math.ceil((s - past) / 5) * 5)] as const).filter(([, s]) => s > 0);
    const f = m.me.feel;
    const key = JSON.stringify([fx, Math.round(f * 10)]);
    if (key === this.bodyKey) return;
    this.bodyKey = key;
    const share = `${Math.round(Math.abs(f) * 100)}%`;
    fill(this.body,
      f <= -0.2 && el('div.pill.cold', f <= -1 ? 'Cóng rồi! Trà nóng, mì cay hoặc bếp điện' : `Lạnh ${share}`),
      f >= 0.2 && el('div.pill.hot', f >= 1 ? 'Lả đi vì nóng! Uống trà đá' : `Nóng ${share}`),
      ...fx.map(([n, s]) => el('div.pill.num', `${n} ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`)));
  }

  /** Hangs the label on the thing in use, wherever that is on the screen; without one it stays beside the reticle. */
  private hang(cam: Camera, mark: Vec | null, dt: number): void {
    const was = this.gripAt;
    show(this.grip, !!mark);
    this.tip.classList.toggle('hung', !!mark);
    const w = this.root.clientWidth;
    const h = this.root.clientHeight;
    const touch = this.root.classList.contains('touch');
    if (!mark) {
      this.gripAt = null;
      if (touch) this.lay(w / 2 + 72, h / 2, w, h, dt);
      else if (was) this.tip.style.translate = '';
      return;
    }
    const s = Vector3.Project(new Vector3(mark.x, mark.y, mark.z), Matrix.IdentityReadOnly, cam.getTransformationMatrix(), cam.viewport.toGlobal(w, h));
    const x = Math.max(w * 0.12, Math.min(w * 0.74, s.x));
    // Over neither the tools nor the line that stands above them at times.
    const foot = touch ? 0 : (this.breath.root.hidden ? 96 : 152) + this.tipH;
    const y = Math.max(h * 0.16, Math.min(h * 0.74, h - foot, s.y));
    // A jump to another thing is made at once, the sway of walking is smoothed.
    const k = !was || Math.hypot(x - was.x, y - was.y) > 60 ? 1 : Math.min(1, dt * 22);
    const at = (this.gripAt = was ? { x: was.x + (x - was.x) * k, y: was.y + (y - was.y) * k } : { x, y });
    this.grip.style.translate = `${at.x.toFixed(1)}px ${at.y.toFixed(1)}px`;
    if (touch) this.lay(at.x + 54, at.y, w, h, dt);
    else this.tip.style.translate = `${(at.x - w / 2).toFixed(1)}px ${(at.y - h / 2).toFixed(1)}px`;
  }
  /** Puts the label on a phone with its lower left corner there, or where it neither lies under a button nor over a sign. */
  private lay(x: number, y: number, w: number, h: number, dt: number): void {
    if (!this.tipOf) return;
    const left = (): number => Math.min(x, w - this.tipW - 8);
    const find = (walls: readonly Box[]): { x: number; y: number } | null => beside({ l: left(), t: y - this.tipH, r: left() + this.tipW, b: y }, walls, 6, h - 6, this.tipOff.y);
    // Between many buttons there is no room for all it has to say, but always for the name.
    while (!find(this.walls) && this.brief < 2) {
      this.brief++;
      this.write(this.tipOf);
    }
    const beyond = find([...this.walls, ...this.hung]);
    const to = beyond ?? find(this.walls) ?? { x: 0, y: 0 };
    const k = Math.hypot(to.x - this.tipOff.x, to.y - this.tipOff.y) > 90 ? 1 : Math.min(1, dt * 16);
    this.tipOff = { x: this.tipOff.x + (to.x - this.tipOff.x) * k, y: this.tipOff.y + (to.y - this.tipOff.y) * k };
    this.tip.style.translate = `${(left() + this.tipOff.x).toFixed(1)}px ${(y + this.tipOff.y).toFixed(1)}px`;
    if (!beyond || this.tight) this.tight = { l: left() + to.x, t: y + to.y - this.tipH, r: left() + to.x + this.tipW, b: y + to.y };
  }

  /** What of its keys the player has not used often enough to know them. */
  private unknown(t: Pick<Tip, 'keys'>): [string, string][] {
    return t.keys.filter(([, x]) => !ROUTINE.has(x) || (this.used[x] ?? 0) < ENOUGH);
  }
  private drawTip(t: Tip | null): void {
    const key = t ? JSON.stringify(t) : '';
    if (key === this.tipKey) return;
    this.tipKey = key;
    this.tip.classList.toggle('block', !!t?.block);
    [this.tipOf, this.brief, this.tight] = [t, 0, null];
    if (!t) return fill(this.tip);
    this.write(t);
    // Its buttons change as well, a picture later.
    [this.wallT, this.recheck] = [0, 2];
  }
  private write(t: Tip): void {
    const { brief } = this;
    const keys = brief ? [] : this.unknown(t);
    fill(this.tip, el('b', t.title), ...t.lines.slice(0, brief ? 2 - brief : undefined).map((l) => el('div', l)), t.bad && el('div.bad', t.bad), !brief && t.warn && el('div.warn', t.warn), keys.length > 0 && el('div.keys', ...keys.map(([k, x]) => el('span', kbd((this.root.classList.contains('pad') && PINCH[k]) || k), x))));
    [this.tipW, this.tipH] = [this.tip.offsetWidth, this.tip.offsetHeight];
  }

  setBar(slots: readonly (PartKind | null)[], tool: Tool, bag: Partial<Record<MatId, number>>, sandbox: boolean): void {
    this.busy = tool.t !== 'none';
    const can = slots.map((k) => {
      if (!k) return 0;
      if (sandbox) return -1;
      const c = partDef(k).cost;
      return Math.min(99, ...(Object.keys(c) as MatId[]).map((x) => Math.floor((bag[x] ?? 0) / c[x]!)));
    });
    const key = JSON.stringify([slots, tool, can]);
    if (key === this.barKey) return;
    this.barKey = key;
    this.bar.classList.toggle('idle', tool.t === 'none');
    fill(this.bar, ...slots.map((k, i) => {
      const on = tool.t === 'part' && tool.kind === k;
      return el(`div.slot${on ? '.on' : ''}`, { onpointerdown: () => this.onSlot(i) }, el('span.n', String(i + 1)), k && icon(k), k && can[i] >= 0 && el(`span.c.num${can[i] ? '' : '.zero'}`, String(can[i])));
    }), tool.t === 'wire' && el('div.slot.tool.on', 'Nối dây'), tool.t === 'rope' && el('div.slot.tool.on', 'Dây thừng'), tool.t === 'stamp' && el('div.slot.tool.on', 'Bản vẽ'), tool.t === 'feed' && el('div.slot.tool.on', 'Mời'), tool.t === 'brush' && el('div.slot.tool.on', { soap: 'Xà phòng', glue: 'Hồ', water: 'Rửa', paint: 'Cọ' }[tool.what]));
  }

  coach(parts: (string | [string])[] | null, { signs, later, alone }: { signs: Tag[]; later: string; alone: boolean }): void {
    this.signs = signs;
    this.later = later;
    this.alone = alone;
    const key = JSON.stringify(parts);
    if (key === this.coachKey) return;
    this.coachKey = key;
    show(this.coachBox, !!parts);
    if (parts) fill(this.coachBox, ...parts.map((p) => (typeof p === 'string' ? p : kbd((this.root.classList.contains('touch') && THUMB[p[0]]) || p[0]))));
  }

  private drawOrders(m: Mirror, me: Vec): void {
    const list: { id: string; title: string; count: string; line: string; rule?: RuleDef; tip?: string; rows?: Owed['rows'] }[] = m.town!.orders.map((o) => {
      const z = ZONES[o.to];
      const d = Math.hypot(z.x - me.x, z.y - me.y, z.z - me.z);
      const unit = o.now !== undefined || !o.from;
      return { id: o.id, title: o.title, count: unit ? `${o.now ?? 0}/${o.total}${o.id === 'wind' ? ' W' : ''}` : `${o.done}/${o.total}`, line: o.from ? `${PLACE_NAMES[o.from]} tới ${PLACE_NAMES[o.to]}, còn ${Math.round(d / 5) * 5} m` : o.id === 'lamps' ? `Đèn sáng đêm: ${o.night ? 'đạt' : 'chưa'}. Tắt ngày: ${o.day ? 'đạt' : 'chưa'}` : 'Dựng đâu trên đỉnh Đồi Gió cũng tính, giữ đủ tám giây', rule: o.brief && RULES[o.brief.rule], tip: o.story && this.fresh(o.id) && this.coachBox.hidden ? o.tip : '' };
    });
    list.push(...owed(m, me));
    const key = JSON.stringify(list);
    if (key === this.orderKey) return;
    this.orderKey = key;
    fill(this.orderList, ...list.map((o) => el('div.order', el('div.top', el('b', o.title), el('span.count.num', o.count)), o.rule && el('p', el('span.rule', o.rule.name), ` ${o.rule.text}`), ...(o.rows ?? []).map((r) => el('p.row', el('span', r.text), el('span.count.num', r.count))), o.line && el('p', o.line), o.tip && el('p', o.tip))));
  }

  /** True for the first half minute after an order came. */
  private fresh(id: string): boolean {
    const t = this.since.get(id) ?? this.clockT;
    this.since.set(id, t);
    return this.clockT - t < 35;
  }

  /** Lights that stand over what friends point at, and over the player's own flag. */
  lights(m: Mirror): { at: Vec; left: number; paint: number }[] {
    return [...this.pings.signs(m), ...(this.flag ? [{ at: this.flag.at, left: 1, paint: 8 }] : [])];
  }

  private drawTags(m: Mirror, cam: Camera, me: Vec, seat: Drive | null, dt: number): void {
    const list = eventTags(m, me, this.guide);
    if (!m.run && !this.alone && this.later !== 'regulars') list.push(...regularTags(m, me));
    for (const x of this.pays) x.t += dt;
    this.pays = this.pays.filter((x) => x.t < 1.6);
    const seen = new Set<string>();
    // A race has the screen to itself, and so has the way out of the water.
    for (const o of m.run || this.alone ? [] : m.town?.orders ?? []) {
      if (o.id === this.later) continue;
      const z = ZONES[o.to];
      if (!seen.has(o.to)) {
        seen.add(o.to);
        const d = Math.hypot(z.x - me.x, z.z - me.z);
        if (d > z.r) list.push({ cls: 'goal', text: `${PLACE_NAMES[o.to][0].toUpperCase()}${PLACE_NAMES[o.to].slice(1)} ${d.toFixed(0)} m`, p: { x: z.x, y: z.y + 3, z: z.z }, edge: true });
      }
      if (o.from && o.items.length) {
        // Goods still waiting where they were handed out.
        const s = DEPOTS[o.from];
        const d = Math.hypot(s.x - me.x, s.z - me.z);
        const wait = o.items.filter((id) => {
          const i = m.items.get(id);
          return i && Math.hypot(i.track.p.x - s.x, i.track.p.z - s.z) < 3.4;
        });
        if (wait.length && !seen.has(`f${o.from}`)) {
          seen.add(`f${o.from}`);
          if (d > 5) list.push({ cls: 'from', text: `Lấy hàng: ${wait.length}, ${d.toFixed(0)} m`, p: { x: s.x, y: s.y + 2.4, z: s.z }, edge: true });
          else list.push(...pickUp(m, wait, me));
        }
        const lost = strayed(m, o.items, me, s, z);
        if (lost) list.push(lost);
        const dock = BY_SEA.has(o.id) && HARBOURS.find((h) => h.id === o.from);
        const far = dock ? Math.hypot(dock.x - me.x, dock.z - me.z) : 0;
        if (dock && wait.length && far > 9) list.push({ cls: 'dock', text: `Bến thuyền ${far.toFixed(0)} m`, p: { x: dock.x - dock.dir, y: QUAY_H + 2.2, z: dock.z }, edge: true });
      }
    }
    if (this.flag) {
      const t = flagTag(m, this.flag, me);
      if (t === 'there') this.note({ kind: 'good', text: `Tới nơi rồi: ${this.flag.name}.` });
      if (!t || t === 'there') this.flag = null;
      else if (!m.run && !this.alone) list.push(t);
    }
    // Whoever has work to give waves a sign; the first of them is pointed out while the player has nothing to do.
    const asks = (m.town?.offers ?? []).filter((o) => o.story && !m.town?.sandbox && !m.run);
    asks.forEach((o, i) => {
      const w = FOLK.find((x) => x.name === o.who);
      if (!w || w.name === this.talking) return;
      const d = Math.hypot(w.x - me.x, w.z - me.z);
      const lead = i === 0 && !m.town?.orders.length;
      if (!lead && d > 45) return;
      list.push({ cls: 'ask', text: lead && d > 6 ? `${w.name} ${d.toFixed(0)} m` : `${w.name} có việc`, p: { x: w.x, y: w.y + 1.75, z: w.z }, edge: lead });
    });
    // Favours are asked for by whoever is out in the street, when one comes by.
    if (!m.run && this.talking === '') for (const o of m.town?.offers ?? []) {
      const w = !o.story && FOLK.find((x) => x.name === o.who);
      if (w && Math.hypot(w.x - me.x, w.z - me.z) < 17 && !asks.some((x) => x.who === o.who)) list.push({ cls: 'ask', text: `${w.name} nhờ chút`, p: { x: w.x, y: w.y + 1.75, z: w.z } });
    }
    list.push(...heatTags(m, me), ...isleTags(m, me, seat).filter((t) => !this.flag || !t.text.startsWith(this.flag.name)), ...lampTags(m, me), ...nestTags(m, me), ...mateTags(m, me), ...this.pings.tags(m, me, dt), ...marchTags(m, me), ...this.kite.tags(m, me), ...this.rod.tags(m, me), ...this.calls.tags(m, dt), ...this.signs);
    for (const x of this.pays) if (Math.hypot(x.p.x - me.x, x.p.z - me.z) < 40) list.push({ cls: 'pay', text: `+${x.xu} Xu`, p: { x: x.p.x, y: x.p.y + 0.95 + x.t * 0.45, z: x.p.z } });
    const w = this.root.clientWidth;
    const h = this.root.clientHeight;
    const vp = cam.viewport.toGlobal(w, h);
    const vm = cam.getTransformationMatrix();
    const o = cam.globalPosition;
    const f = cam.getDirection(Vector3.Backward());
    const edge: [number, number][] = [];
    // The orders lie in the corner: signs that would slide under them go below, or beside them.
    this.cardT -= dt;
    if (this.cardT < 0) {
      this.cardT = 0.4;
      this.card = [this.orders.offsetLeft + this.orders.offsetWidth, this.orders.offsetTop + this.orders.offsetHeight];
      this.pads = this.root.classList.contains('touch') ? this.root.parentElement?.querySelector('.menu-pads')?.getBoundingClientRect() : undefined;
    }
    const [right, below] = this.card;
    const { pads } = this;
    // What the coach points at comes first: the others make room for it.
    this.hung = [];
    // Nor does a sign for later hang right over the thing somebody is looking at.
    const { gripAt } = this;
    const aimed: Box[] = gripAt ? [{ l: gripAt.x - 18, t: gripAt.y - 18, r: gripAt.x + 18, b: gripAt.y + 18 }] : [];
    if (this.tight) aimed.push(this.tight);
    const order = list.map((_, i) => i).sort((a, b) => rank(list[a]) - rank(list[b]));
    for (let i = this.pool.length; i < list.length; i++) {
      const e = el('div.tag', el('span', el('i'), el('b')));
      this.pool.push(e);
      this.tags.append(e);
    }
    for (const i of order) {
      const t = list[i];
      const e = this.pool[i];
      const s = Vector3.Project(new Vector3(t.p.x, t.p.y, t.p.z), Matrix.IdentityReadOnly, vm, vp);
      let x = s.x;
      let y = s.y;
      const front = f.x * (t.p.x - o.x) + f.y * (t.p.y - o.y) + f.z * (t.p.z - o.z) > 0;
      const out = !front || x < 70 || x > w - 70 || y < 40 || y > h - 40;
      if (out && t.edge) {
        let dx = x - w / 2;
        let dy = y - h / 2;
        if (!front) {
          dx = -dx;
          dy = Math.abs(dy);
        }
        const k = Math.min((w / 2 - 90) / Math.max(1, Math.abs(dx)), (h / 2 - 130) / Math.max(1, Math.abs(dy)));
        x = w / 2 + dx * (front && k > 1 ? 1 : k);
        y = h / 2 + dy * (front && k > 1 ? 1 : k);
        e.style.setProperty('--way', `${Math.atan2(dy, dx).toFixed(2)}rad`);
        if (x < right + 80 && y < below + 34) y = below + 34;
        // Two goals the same way: one above the other, or below where the orders are.
        const step = x < right + 80 && y < below + 100 ? 31 : -31;
        while (edge.some(([a, b]) => Math.abs(a - x) < 170 && Math.abs(b - y) < 30)) y += step;
        edge.push([x, y]);
      } else if (x < right + 60 && y < below + 26) [x, y] = right + 60 - x < below + 26 - y ? [right + 60, y] : [x, below + 26];
      // Nor does a goal hang behind the buttons at the top of a phone.
      if (pads && t.edge && x > pads.left - 50 && x < pads.right + 50) y = Math.max(y, pads.bottom + 27);
      show(e, !out || !!t.edge);
      const cls = `tag ${t.cls}${out ? ' off' : ''}`;
      if (e.className !== cls) e.className = cls;
      text(e.firstElementChild!.lastElementChild as HTMLElement, t.text);
      const way = rank(t) < 2;
      if (!out || (way && t.edge)) {
        const [a, b] = this.size(t, out);
        const box = { l: x - a / 2, t: y - b, r: x + a / 2, b: y };
        const free = dodge(box, way ? [...this.walls, ...this.hung, ...(rank(t) ? aimed : [])] : this.hung, 2, h - 2, this.offs[i]);
        // Where words fill the middle of the screen, a sign for later waits until they are read.
        if (free === null && rank(t) === 1) {
          show(e, false);
          delete this.offs[i];
          continue;
        }
        let dy = free ?? 0;
        // What is written on a thing stays with it.
        if (!way && Math.abs(dy) > STAYS) dy = 0;
        // Under a button nobody can read it.
        if (!way && lies({ ...box, t: box.t + dy, b: box.b + dy }, this.walls)) {
          show(e, false);
          delete this.offs[i];
          continue;
        }
        // A new sign is there at once, one that has been moved slides.
        const was = this.offs[i];
        const off = (this.offs[i] = was === undefined || Math.abs(dy - was) > 90 ? dy : was + (dy - was) * Math.min(1, dt * 14));
        if (way) this.hung.push({ ...box, t: box.t + dy, b: box.b + dy });
        y += off;
      } else delete this.offs[i];
      e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
    this.offs.length = Math.min(this.offs.length, list.length);
    for (let i = list.length; i < this.pool.length; i++) show(this.pool[i], false);
  }

  /** Width and height of a sign, px. Letters are about equally wide, so that not every metre has to be measured. */
  private size(t: Tag, out: boolean): [number, number] {
    return [t.text.length * 6.1 + 20 + (out ? 17 : 0), 23];
  }

  private shown = -1;
  private bump = 0;
  /** A coin arrived: the purse gives a little. */
  gain(): void {
    this.bump = 1;
  }
  /** The number runs up to what is really there. */
  private count(xu: number, dt: number): void {
    const gap = xu - this.shown;
    if (this.shown < 0 || Math.abs(gap) < 1) this.shown = xu;
    else this.shown += gap > 0 ? Math.max(gap * Math.min(1, dt * 2.6), Math.min(gap, dt * 14)) : gap;
    text(this.xu, `${num(Math.round(this.shown))} Xu`);
    if (this.bump <= 0) return;
    this.bump = Math.max(0, this.bump - dt * 5);
    this.purse.style.scale = `${1 + 0.13 * this.bump}`;
  }
  /** "+14 Xu" rises from a counter. */
  paid(p: Vec, xu: number): void {
    this.pays.push({ p, xu, t: 0 });
  }
  /** The line to a shared town is gone and being mended. `known`: the town has been seen on this page. */
  lost(on: boolean, known = true): void {
    this.mends.hidden = !on;
    this.mends.textContent = known ? 'Mất mạng. Đang nối lại với phố…' : `Phố chưa trả lời, đang thử lại. Bấm ${this.root.classList.contains('touch') ? 'Dừng' : 'Esc'} nếu muốn ra.`;
  }
  note(n: Pick<Note, 'kind' | 'text' | 'more'>): void {
    if (n.kind === 'story' || n.kind === 'level') {
      // An order that is done says so once: the count from a moment ago goes.
      const what = n.text.split(': ')[1];
      if (what) for (const t of [...this.toasts.children]) if (t.textContent?.endsWith(`: ${what}`)) t.remove();
      // On a phone a card would lie over it, and is shown again afterwards.
      if (this.find && this.root.classList.contains('touch')) {
        this.waiting.unshift(this.find);
        this.find.remove();
        this.find = undefined;
      }
      return void this.big.push(el('div.banner', el('strong', n.text), n.more && el('p', n.more)));
    }
    const last = this.toasts.lastElementChild;
    if (n.kind === 'found') {
      const pic = FINDS.find((f) => n.text.endsWith(`: ${f.name}`))?.icon;
      this.waiting.push(el('div.find', pic ? icon(pic) : null, el('b', n.text), el('p', n.more ?? '')));
      return;
    }
    const line = el(`div.toast.${n.kind}`, n.text, n.more ? el('span', n.more) : null);
    if (last?.textContent === line.textContent) last?.remove();
    this.toasts.append(line);
    while (this.toasts.children.length > 2) this.toasts.firstElementChild?.remove();
    // More to read stays longer.
    setTimeout(() => line.remove(), 3600 + 45 * (n.more?.length ?? 0));
  }
  /** The end of an order and whatever happens at the same moment are read one after the other. */
  private stepBanners(dt: number): void {
    this.bigT += dt;
    if (this.banners.firstElementChild && this.bigT < (this.big.length ? 3.4 : 5.2)) return;
    this.bigT = 0;
    fill(this.banners, this.big.shift());
  }
  /** One card at a time, and only when nothing else asks for attention. */
  private stepFinds(playing: boolean, dt: number): void {
    if (this.find) {
      this.findT -= dt;
      if (this.findT > 0) return;
      this.find.remove();
      this.find = undefined;
      this.calm = 1;
      return;
    }
    if (!this.waiting.length) return void (this.calm = 0);
    const busy = !playing || this.banners.childElementCount + this.big.length > 0;
    this.calm = busy ? 0 : this.calm + dt;
    if (this.calm < (this.coachBox.hidden ? 1.5 : 14)) return;
    this.find = this.waiting.shift()!;
    this.findT = this.waiting.length > 1 ? 6 : 9;
    this.finds.append(this.find);
  }
  /** Somebody calls the way to one with a cloth over the eyes, or the stick comes down. */
  atPots(e: Extract<WorldEvent, { t: 'call' | 'whack' }>, m: Mirror): void {
    if (e.t === 'whack') return void (e.who === m.you && this.blind.swung(e));
    this.calls.add(e);
    this.blind.hear(e, m);
    if (e.who === m.you) this.calling.called(e.w);
  }
}
