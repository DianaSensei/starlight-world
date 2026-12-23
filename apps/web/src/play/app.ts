import type RAPIER from '@dimforge/rapier3d-compat';
import { Mirror, PROTOCOL, type ConView, type ServerMsg } from '@starlight/net';
import { CANAL, MATS, partDef, PARTS, PEOPLE, RESIDENTS, sells, ZONES, clamp, coldness, fireness, hourAt, isMachine, kitOf, rotate, selfWired, v3, type Command, type MatId, type PartKind, type Terrain, type Vec } from '@starlight/sim';
import { Portraits } from '../gfx/portrait';
import type { Sea } from '../gfx/sea';
import type { Stage } from '../gfx/stage';
import { el, fill } from '../ui/dom';
import { Hud } from '../ui/hud';
import { pausePanel, startMenu } from '../ui/menu';
import { bagPanel } from '../ui/bag';
import { owns } from '../ui/hats';
import { benchPanel, endingPanel, helpPanel, ordersPanel, palettePanel, reactorPanel, type PanelHost } from '../ui/panels';
import { plansPanel } from '../ui/plans';
import { skyBox } from '../ui/sky';
import { stallPanel } from '../ui/stall';
import { Talk } from '../ui/talk';
import { partPose } from '../view/machines';
import { below, type Below } from './pilot';
import type { WorldView } from '../view/world';
import { Finale } from './finale';
import { Eye } from './camera';
import { snowy } from './carry';
import { Hands } from './hands';
import { Lens } from './lens';
import { Keys } from './keys';
import { pick } from './pick';
import { markOf } from './reach';
import { NetLink, SoloLink, type Link } from './link';
import { placeAt } from './music';
import { Sound } from './sound';
import { washOf } from './water';
import { Touch } from './touch';
import { clearGame, FINGERS, loadBar, loadGame, loadSettings, saveBar, saveSettings } from './store';

/** Neighbours on this machine while developing; on a real site their addresses come from the build. */
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const ARCADE = (import.meta.env.VITE_ARCADE_URL as string | undefined) ?? (LOCAL ? 'http://localhost:5199/' : '');
const SERVER = (import.meta.env.VITE_PHO_SERVER as string | undefined) ?? (LOCAL ? `ws://${location.hostname}:8790` : '');
const START_BAR: (PartKind | null)[] = ['foundation', 'wood', 'bamboo', 'wedge', 'motor', 'seat', 'battery', 'lamp', null];

type Panel = 'parts' | 'orders' | 'bag' | 'plans' | 'help' | 'bench' | 'reactor' | 'stove' | 'stall' | 'pause' | 'ending';

/** Ties the world, the hands, the camera and the screens together. */
export class App {
  readonly eye: Eye;
  readonly hud = new Hud();
  readonly sound = new Sound();
  readonly settings = loadSettings();
  mirror!: Mirror;
  hands!: Hands;
  link!: Link;
  private readonly keys: Keys;
  private readonly touch: Touch;
  private readonly veil = el('div.veil', { hidden: true });
  private menuBox: HTMLElement | null = null;
  private panel: Panel | null = null;
  private bar: (PartKind | null)[] = START_BAR;
  private time = 0;
  private mode: 'menu' | 'play' = 'menu';
  private seat: { con: number; part: number } | null = null;
  private seatSpeed = 0;
  private lookIdle = 0;
  private moved = 0;
  private drove = false;
  private lastMe: Vec = v3();
  private emoteNo = 0;
  private emoteAt = -9;
  private inputAt = 0;
  private useAt = 0;
  private lastFood: MatId | null = null;
  private readonly finale = new Finale();
  readonly lens: Lens;
  private readonly talk = new Talk((c) => this.cmd(c), (code) => {
    this.keys.press(code);
    this.keys.down.delete(code);
  });
  private wasDone = -1;

  constructor(private readonly R: typeof RAPIER, private readonly stage: Stage, private readonly view: WorldView, private readonly sea: Sea, private readonly terrain: Terrain, canvas: HTMLCanvasElement, private readonly ui: HTMLElement) {
    this.eye = new Eye(stage.camera);
    this.lens = new Lens(this.eye, stage, view, terrain);
    this.lens.onShot = (of) => this.cmd({ c: 'photo', of });
    this.lens.onTrouble = (text) => this.hud.note({ kind: 'bad', text });
    this.keys = new Keys(canvas);
    this.keys.blocked = () => this.panel !== null || this.mode === 'menu' || document.activeElement === this.hud.chatInput;
    this.keys.onKey = (c, e) => this.key(c, e);
    this.keys.onLeft = () => this.leftClick();
    this.keys.onRight = () => {
      if (this.lens.on) return this.lens.flip();
      this.hud.did('Chuột phải', this.hands.tip);
      this.hands.clickRight();
    };
    this.keys.onMiddle = () => this.mode === 'play' && !this.panel && !this.lens.on && this.point();
    this.keys.onLock = (on) => this.locked(on);
    canvas.addEventListener('click', () => {
      if (this.mode === 'play' && !this.panel) this.keys.lock();
    });
    this.touch = new Touch(this.keys);
    ui.append(this.hud.root, this.lens.root, this.touch.root, this.talk.root, this.veil, el('div.turn', 'Xoay ngang máy để chơi.'));
    this.hud.onSlot = (i) => this.keys.touch && this.keys.press(`Digit${i + 1}`);
    if (FINGERS) this.fingers();
    else window.addEventListener('pointerdown', (e) => e.pointerType === 'touch' && this.fingers());
    this.hud.root.hidden = true;
    const saved = loadBar();
    if (Array.isArray(saved) && saved.length === 9) this.bar = saved.map((k) => (typeof k === 'string' && Object.hasOwn(PARTS, k) ? (k as PartKind) : null));
    this.sound.volume(this.settings.music, this.settings.sound);
    view.onBang = (p) => this.sound.bang(p);
    view.seasons.onRumble = (far) => this.sound.thunder(far);
    view.pops.onCoin = (_, no) => {
      this.sound.earn(no);
      this.hud.gain();
    };
    view.town.onLight = (p, paint, no) => {
      this.sound.lantern(p, no);
      if (Math.hypot(p.x - this.eye.pos.x, p.z - this.eye.pos.z) < 90) view.fx.sparks(p, 12, 1.8, paint, 0.7, 1);
    };
    this.talk.onVoice = (p, letter) => this.sound.babble(p, p.color, RESIDENTS.find((r) => r.name === p.name)?.size ?? 1.2, letter);
    this.talk.onGift = (p, how) => {
      view.folk.react(p, how);
      if (how !== 'no') view.fx.sparks(v3(p.x, p.y + 1.3, p.z), how === 'love' ? 22 : 9, 1.7, how === 'love' ? 8 : 3, 0.9, 2);
    };
    view.shoppers.onPay = (p, xu) => {
      this.hud.paid(p, xu);
      this.sound.coin(p);
      view.fx.sparks(v3(p.x, p.y + 0.5, p.z), 5, 1.6, 3, 0.5, 3);
    };
    window.addEventListener('beforeunload', () => this.link.save());
    this.solo(false);
    this.openMenu();
  }

  /** From now on the game is played on the glass. */
  private fingers(): void {
    if (this.keys.touch) return;
    this.keys.touch = true;
    this.hud.root.classList.add('touch');
    this.ui.classList.add('touch');
  }

  // ------------------------------------------------------------- sessions

  private attach(): (m: ServerMsg) => void {
    const m = (this.mirror = new Mirror());
    this.view.town.forget();
    this.wasDone = -1;
    this.dressed = false;
    this.seat = null;
    m.onEvents = (e) => {
      this.view.events(e, m, this.eye.pos);
      this.sound.events(e);
      for (const x of e) if (x.t === 'star' && x.landed) this.eye.shake = Math.max(this.eye.shake, clamp(1.1 - Math.hypot(x.at.x - this.eye.pos.x, x.at.z - this.eye.pos.z) / 90, 0, 0.9));
      for (const x of e) {
        if (x.t === 'land' && x.who === m.you) this.eye.land(12);
        if (x.t === 'deliver' && x.xu && Math.hypot(x.at.x - this.eye.pos.x, x.at.z - this.eye.pos.z) < 30) this.eye.nod = 1;
      }
      for (const x of e) if (x.t === 'ping') this.hud.pings.add(x.at, x.who, x.what);
      for (const x of e) if (x.t === 'boom') this.eye.shake = Math.max(this.eye.shake, clamp(1.4 - Math.hypot(x.at.x - this.eye.pos.x, x.at.y - this.eye.pos.y, x.at.z - this.eye.pos.z) / 22, 0, 1));
    };
    m.onNote = (n) => {
      this.hud.note(n);
      this.sound.note(n.kind);
      if (n.kind === 'ending') this.finale.start(this.lastMe);
    };
    m.onChat = (from, text) => this.hud.chat(m.players.get(from)?.name ?? 'Đậu', text);
    m.onTown = (t) => {
      if (this.wasDone >= 0 && t.done.length > this.wasDone && t.done.includes('great')) this.finale.start(this.lastMe);
      this.wasDone = t.done.length;
      this.veil.firstElementChild?.dispatchEvent(new CustomEvent('phodau-town'));
    };
    this.hands = new Hands(m, this.view, this.terrain, this.eye, (c) => this.cmd(c));
    return (x) => m.take(x);
  }
  private get myName(): string {
    return this.settings.name.trim() || 'Đậu';
  }
  private solo(fresh: boolean): void {
    this.link?.close();
    if (fresh) clearGame();
    this.link = new SoloLink(this.R, this.attach(), this.myName, this.settings.color, fresh);
  }
  private online(room: string): void {
    this.link.close();
    const take = this.attach();
    this.link = new NetLink(`${SERVER}/?room=${encodeURIComponent(room)}`, take, this.myName, this.settings.color, (why) => {
      this.solo(false);
      this.openMenu();
      this.hud.root.hidden = false;
      this.hud.note({ kind: 'bad', text: why });
    });
    this.play();
  }
  cmd(c: Command): void {
    this.link.send({ t: 'cmd', cmd: c });
  }

  private openMenu(): void {
    this.mode = 'menu';
    this.lens.close();
    this.talk.close();
    this.closePanel(false);
    this.keys.unlock();
    this.hud.root.hidden = true;
    this.menuBox?.remove();
    this.menuBox = startMenu({
      settings: this.settings,
      apply: () => this.apply(),
      hasSave: loadGame() !== null,
      play: () => this.play(),
      fresh: () => {
        this.solo(true);
        this.play();
      },
      online: SERVER ? (room) => this.online(room) : null,
    });
    this.ui.append(this.menuBox);
  }
  private play(): void {
    this.mode = 'play';
    this.menuBox?.remove();
    this.menuBox = null;
    this.hud.root.hidden = false;
    this.sound.start();
    if (this.keys.touch) void document.documentElement.requestFullscreen?.().catch(() => {});
    this.facing = false;
    this.lookAhead();
    this.keys.lock();
  }
  /** Set once the look has been turned to where the game goes on. A shared town takes a moment to come in. */
  private facing = false;
  /** A new player starts out looking at whoever has the first job for them. */
  private lookAhead(): void {
    const t = this.mirror.town;
    const me = this.mirror.players.get(this.mirror.you);
    if (!t || !me?.track.p.y) return;
    const ask = !t.done.length && !t.orders.length ? PEOPLE.find((p) => p.name === t.offers.find((o) => o.story)?.who) : undefined;
    this.eye.yaw = ask ? Math.atan2(ask.x - me.track.p.x, ask.z - me.track.p.z) : me.face;
    this.eye.pitch = -0.1;
    this.facing = true;
  }
  private apply(): void {
    saveSettings(this.settings);
    this.sound.volume(this.settings.music, this.settings.sound);
    const me = this.mirror.players.get(this.mirror.you);
    if (me && (me.color !== this.settings.color || me.name !== this.myName)) this.link.send({ t: 'hello', protocol: PROTOCOL, name: this.myName, color: this.settings.color, key: '' });
  }

  // -------------------------------------------------------------- panels

  private studio?: Portraits;
  private readonly panels: PanelHost = {
    touch: false,
    m: null as unknown as Mirror,
    send: (c) => this.cmd(c),
    close: () => this.closePanel(true),
    toast: (kind, text) => this.hud.note({ kind, text }),
    pickPart: (k, slot) => this.takePart(k, slot),
    lineUp: (kinds) => this.lineUp(kinds),
    eat: (k) => this.eat(k),
    pickPlan: (p) => this.hands.setTool({ t: 'stamp', plan: p, name: p.name }),
    picture: (p) => (this.studio ??= new Portraits(this.view.kit)).of(p),
    feed: (mat) => this.hands.setTool({ t: 'feed', mat }),
    brush: (what) => this.hands.setTool({ t: 'brush', what }),
    paint: { get: () => this.hands.paint, set: (n) => (this.hands.paint = n) },
    guide: { get: () => this.hud.guide, set: (id) => (this.hud.guide = id) },
    aimed: () => this.hands.nearestMachine(7, () => true),
  };
  private open(p: Panel, con = 0, part = 0): void {
    const h = Object.assign(this.panels, { m: this.mirror, touch: this.keys.touch });
    if (!this.mirror.town) return;
    this.talk.close();
    this.lens.close();
    const node = p === 'parts' ? palettePanel(h) : p === 'orders' ? ordersPanel(h) : p === 'bag' ? bagPanel(h) : p === 'plans' ? plansPanel(h) : p === 'help' ? helpPanel(h) : p === 'bench' ? benchPanel(h) : p === 'reactor' || p === 'stove' ? reactorPanel(h, con, part, p === 'stove') : p === 'stall' ? stallPanel(h, con, part) : p === 'ending' ? endingPanel(h) : pausePanel({
      settings: this.settings, apply: () => this.apply(), sandbox: this.mirror.town.sandbox, sky: this.mirror.town.sandbox ? skyBox(this.mirror.town, (c) => this.cmd(c)) : null, folk: this.link.online ? { m: this.mirror, send: (c) => this.cmd(c), out: (who) => this.link.send({ t: 'out', who }), visit: (who) => (this.closePanel(true), this.cmd({ c: 'visit', who })) } : null,
      more: this.keys.touch ? ([['Hoàn tác', 'KeyZ'], ['Biểu cảm', 'KeyV'], ['Nhắn tin', 'Enter'], ['Trợ giúp', 'KeyH']] as const).map(([n, code]): [string, () => void] => [n, () => {
        this.closePanel(true);
        this.keys.press(code);
        this.keys.down.delete(code);
      }]) : [],
      resume: () => this.closePanel(true), setSandbox: (on) => this.cmd({ c: 'sandbox', on }), unstick: () => this.cmd({ c: 'unstick' }),
      leave: () => {
        this.link.save();
        if (this.link.online) this.solo(false);
        this.openMenu();
      },
    });
    this.panel = p;
    fill(this.veil, node);
    this.veil.hidden = false;
    this.keys.clear();
    this.keys.unlock();
  }
  private closePanel(relock: boolean): void {
    if (this.panel && this.panel !== 'pause') this.link?.save();
    this.panel = null;
    this.veil.hidden = true;
    this.veil.replaceChildren();
    if (relock && this.mode === 'play') this.keys.lock();
  }
  private locked(on: boolean): void {
    if (!on && this.mode === 'play' && !this.panel && document.activeElement !== this.hud.chatInput) this.open('pause');
    if (on && this.panel === 'pause') this.closePanel(false);
  }

  private takePart(k: PartKind, slot?: number): void {
    let i = slot ?? this.bar.indexOf(k);
    if (i < 0) i = this.bar.indexOf(null);
    if (i < 0) {
      const t = this.hands.tool;
      i = t.t === 'part' ? Math.max(0, this.bar.indexOf(t.kind)) : 8;
    }
    const old = this.bar.indexOf(k);
    if (old >= 0 && old !== i) this.bar[old] = null;
    this.bar[i] = k;
    saveBar(this.bar);
    if (slot === undefined) this.hands.setTool({ t: 'part', kind: k });
  }

  // ---------------------------------------------------------------- keys

  private key(code: string, e: KeyboardEvent): void {
    if (this.mode === 'menu' || this.finale.skip()) return;
    if (document.activeElement === this.hud.chatInput) {
      if (code === 'Enter' || code === 'Escape') {
        const text = this.hud.chatInput.value.trim();
        if (code === 'Enter' && text) this.link.send({ t: 'chat', text });
        this.hud.chatInput.value = '';
        this.hud.chatInput.blur();
        this.hud.chatInput.hidden = true;
        this.keys.lock();
      }
      return;
    }
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
    const digit = /^Digit([1-9])$/.exec(code);
    if (this.panel) {
      const same: Partial<Record<Panel, string>> = { parts: 'KeyQ', orders: 'KeyJ', bag: 'Tab', plans: 'KeyB', help: 'KeyH' };
      if (code === 'Escape' || (!typing && code === same[this.panel])) this.closePanel(true);
      else if (digit && this.panel === 'parts') this.veil.firstElementChild?.dispatchEvent(new CustomEvent('phodau-digit', { detail: Number(digit[1]) - 1 }));
      return;
    }
    // With the camera up, only what moves the bean and the keys to other pages do something.
    if (this.lens.on) {
      if (code === 'KeyR') return this.lens.flip();
      if (code === 'KeyO' || code === 'Escape') return this.lens.close();
      if (!['KeyV', 'KeyJ', 'Tab', 'KeyH', 'Enter'].includes(code)) return;
      if (code === 'Enter') this.lens.close();
    }
    const h = this.hands;
    // While somebody waits for an answer the numbers are presents.
    if (digit && this.talk.who) return this.talk.give(Number(digit[1]) - 1);
    if (digit) {
      const t = h.target();
      const n = Number(digit[1]) - 1;
      if (h.tool.t === 'none' && t?.part.kind === 'icebox' && n < 2) return this.cmd({ c: 'pack', con: t.con.id, part: t.part.id, mat: n ? 'coldpack' : 'heatpack' });
      const k = this.bar[n];
      if (!k || (h.tool.t === 'part' && h.tool.kind === k)) h.setTool({ t: 'none' });
      else h.setTool({ t: 'part', kind: k });
      return;
    }
    this.hud.learned(code);
    this.hud.did(`${e.shiftKey ? 'Shift ' : ''}${code.replace('Key', '')}`, h.tip);
    switch (code) {
      case 'KeyQ': return this.open('parts');
      case 'KeyJ': return this.open('orders');
      case 'Tab': return this.open('bag');
      case 'KeyB': return this.open('plans');
      case 'KeyH': return this.open('help');
      case 'KeyE': return this.use();
      case 'KeyR': {
        if (h.tool.t === 'brush' && h.tool.what !== 'paint') return this.cmd({ c: 'treat', who: this.mirror.you, mat: h.tool.what });
        const s = h.turn(e.shiftKey);
        if (s) this.hud.note({ kind: 'info', text: s });
        return;
      }
      case 'KeyY': {
        const s = h.pair();
        if (s) this.hud.note({ kind: 'info', text: s });
        return;
      }
      case 'KeyX': return h.setTool(h.tool.t === 'wire' ? { t: 'none' } : { t: 'wire' });
      case 'KeyM':
        if (h.tip?.short) this.cmd({ c: 'shop', goods: h.tip.short });
        return;
      case 'KeyN': return this.lastFood ? this.eat(this.lastFood) : this.hud.note({ kind: 'info', text: 'Mở túi (Tab) để ăn hoặc uống một món trước đã.' });
      case 'KeyZ': return this.cmd({ c: 'undo' });
      case 'KeyG': {
        const it = h.hit?.t === 'item' ? this.mirror.items.get(h.hit.id) : undefined;
        if (h.pet() && h.tool.t === 'none') return this.cmd({ c: 'feed', item: h.pet()!.id, mat: 'rice' });
        if (it?.load && h.tool.t === 'none') return this.cmd({ c: 'unpack', item: it.id });
        const t = h.target();
        const d = t && partDef(t.part.kind).cfg;
        if (!t || !d) return;
        const v = d.values as readonly number[];
        return this.cmd({ c: 'cfg', con: t.con.id, part: t.part.id, v: v[(v.indexOf(t.part.cfg) + 1) % v.length] });
      }
      case 'KeyP': {
        const t = h.target();
        if (t) this.cmd({ c: 'paint', con: t.con.id, part: t.part.id, paint: h.paint >= 0 ? h.paint : (t.part.paint + 1) % 11 });
        return;
      }
      case 'KeyF': {
        const c = h.nearestMachine(7, (x) => !x.anchored);
        if (!c) return this.hud.note({ kind: 'info', text: 'Không có máy nào gần đây.' });
        this.hud.note({ kind: 'info', text: c.live ? 'Đã giữ máy lại, sửa thoải mái.' : 'Máy được thả ra.' });
        return this.cmd({ c: 'live', con: c.id, on: !c.live });
      }
      case 'KeyK': {
        const t = h.target();
        const it = h.hit?.t === 'item' ? h.hit.id : 0;
        if (this.mirror.players.get(this.mirror.you)?.haul) return this.cmd({ c: 'drop' });
        if (h.tool.t !== 'none' || (!t && !it)) return;
        return this.cmd(t ? { c: 'haul', con: t.con.id, part: t.part.id } : { c: 'haul', item: it });
      }
      case 'KeyL': return this.point();
      case 'KeyT': {
        const c = h.nearestMachine(12, (x) => x.anchored);
        h.stressOn = !c || h.stressOn === c.id ? 0 : c.id;
        this.view.machines.stressOn = h.stressOn;
        this.link.send({ t: 'watch', con: h.stressOn });
        return this.hud.note({ kind: 'info', text: h.stressOn ? 'Xanh là nhẹ, đỏ là sắp gãy.' : c ? 'Đã tắt soi lực.' : 'Soi lực dùng cho công trình có móng.' });
      }
      case 'KeyO':
        this.talk.close();
        h.setTool({ t: 'none' });
        return this.lens.open();
      case 'KeyV':
        this.emoteNo = this.time - this.emoteAt < 3 ? (this.emoteNo % 4) + 1 : 1;
        this.emoteAt = this.time;
        return this.cmd({ c: 'emote', e: this.emoteNo });
      case 'Enter':
        this.hud.chatInput.hidden = false;
        this.hud.chatInput.focus();
        this.keys.unlock();
        return;
      case 'Escape': return this.open('pause');
    }
  }

  /** Shows everybody what the reticle is on, near or far; into the sky, the ground below that way. */
  private point(): void {
    const { mirror: m, eye } = this;
    const hit = pick(m, this.terrain, this.view.nodes, eye.pos, eye.dir, { from: eye.near, max: 140, items: true, pets: true, things: true, beans: true, water: true });
    if (!hit) {
      const far = eye.dir.y > 0.04 ? 60 : 140;
      const [x, z] = [eye.pos.x + Math.sin(eye.yaw) * far, eye.pos.z + Math.cos(eye.yaw) * far];
      return this.cmd({ c: 'ping', at: { x, y: Math.max(0, this.terrain.ground(x, 99, z)), z }, what: 'here' });
    }
    const it = hit.t === 'item' ? m.items.get(hit.id) : undefined;
    const what = it ? `item${it.kind}` : hit.t === 'part' ? `part${hit.part.kind}` : hit.t === 'node' ? `mat${hit.node.mat}` : hit.t === 'bean' ? `bean${hit.id}` : 'here';
    this.cmd({ c: 'ping', at: hit.t === 'ground' || hit.t === 'part' ? hit.at : markOf(m, hit), what });
  }
  private eat(k: MatId): void {
    this.lastFood = k;
    this.cmd({ c: 'eat', mat: k });
  }
  private leftClick(): void {
    if (this.finale.skip()) return;
    if (this.lens.on) return this.lens.shoot();
    const me = this.mirror.players.get(this.mirror.you);
    if (this.hands.building) {
      this.hud.did('Chuột trái', this.hands.tip);
      this.hands.click(false, this.time);
    }
    else if (me?.carry || me?.lifting) this.hands.winding = true;
    else this.use();
  }
  private early = 0;
  private use(): void {
    const me = this.mirror.players.get(this.mirror.you);
    if (!me) return;
    if (me.seated) return this.cmd({ c: 'stand' });
    const h = this.hands;
    if (h.tool.t !== 'none') {
      // Put the part away and look again with empty hands.
      h.setTool({ t: 'none' });
      h.update();
    }
    const hit = h.hit;
    const a = h.action;
    if (this.talk.who && !(a && a.c !== 'scoop') && hit?.t !== 'building' && hit?.t !== 'part') return this.talk.next();
    this.talk.close();
    // Pressed a step too early: it still counts once the thing is in reach.
    this.early = a || h.mark ? 0 : this.time + 0.35;
    if (a) {
      this.useAt = this.time;
      return this.cmd(a);
    }
    if (hit?.t === 'person') return this.talk.open(this.mirror, hit.person);
    if (hit?.t === 'part' && (hit.part.kind === 'furnace' || hit.part.kind === 'stove')) return this.open(hit.part.kind === 'stove' ? 'stove' : 'reactor', hit.con.id, hit.part.id);
    if (hit?.t === 'part' && hit.part.kind === 'stall') return this.open('stall', hit.con.id, hit.part.id);
    if (hit?.t === 'building') {
      if (hit.b.kind === 'board') return this.open('orders');
      if (hit.b.kind === 'stall') return this.open('bag');
      if (hit.b.kind === 'bench') return this.open('bench');
      if (hit.b.kind === 'portal') {
        if (!ARCADE) return this.hud.note({ kind: 'info', text: 'Cổng sang Arcade chưa mở.' });
        this.link.save();
        window.open(ARCADE, '_blank', 'noopener');
      }
      return;
    }
    // Nothing else to use: in the snow the hands take snow.
    if ((!hit || hit.t === 'ground') && snowy(this.mirror, this.terrain, me.track.p)) this.cmd({ c: 'snow' });
  }

  // --------------------------------------------------------------- frame

  frame(dt: number): void {
    this.time += dt;
    const { mirror: m, keys, eye, hands, hud, view, stage } = this;
    const filming = this.finale.tour(this.panel === 'ending');
    const playing = this.mode === 'play' && !this.panel && !filming;
    this.ui.classList.toggle('film', filming);
    if (filming) this.lens.close();
    const looks = this.lens.on;
    this.ui.classList.toggle('lensed', looks);
    if (keys.dx || keys.dy) {
      eye.look(keys.dx, keys.dy, this.settings.mouse);
      this.lookIdle = 0;
    } else this.lookIdle += dt;
    keys.dx = keys.dy = 0;
    if (keys.wheel) {
      if (looks) this.lens.wheel(keys.wheel);
      else if (hands.raise(-Math.sign(keys.wheel))) hud.did('Lăn chuột', hands.tip);
      else eye.wheel(keys.wheel * 0.7);
      keys.wheel = 0;
    }
    this.sendInput(playing);
    // A paused solo world stands still.
    if (this.link.online || this.panel !== 'pause') this.link.advance(dt);
    m.frame(dt, this.link.lag);
    if (playing && !this.facing) this.lookAhead();
    const p = m.players.get(m.you);
    const me = p?.track.p ?? v3(ZONES.home.x, 4, ZONES.home.z);
    const gone = Math.hypot(me.x - this.lastMe.x, me.y - this.lastMe.y, me.z - this.lastMe.z);
    this.moved += gone;
    const loose = !!p && (p.glide || p.roll);
    if (dt > 0 && gone < 4) this.pace += ((loose ? gone / dt : 0) - this.pace) * Math.min(1, dt * 5);
    if (p?.glide && this.pace > 3) this.flew = true;
    if (me.x > CANAL.x1 && me.y > 2 && me.z > CANAL.z0 && me.z < CANAL.z1) this.bridged = true;
    const was = this.lastMe;
    this.lastMe = { ...me };
    const ride = this.ride(!!p?.seated, me, dt);
    if (this.mode === 'menu') this.menuCamera(me, dt);
    else (eye.diving = !!p?.dive), eye.update(m, this.terrain, view.nodes, me, dt, ride ? ride.size : 0, ride?.con.id ?? 0, ride ? this.seatSpeed : this.pace * 1.25, hands.building);
    if (filming) this.finale.film(stage.camera, eye);
    if (dt > 0 && gone < 2) {
      const k = Math.min(1, dt * 14);
      hands.own.x += ((me.x - was.x) / dt - hands.own.x) * k;
      hands.own.z += ((me.z - was.z) / dt - hands.own.z) * k;
    }
    if (playing && !looks) {
      hands.update();
      if (hands.winding && !keys.left) {
        hands.winding = false;
        if (p?.carry || p?.lifting) this.cmd({ c: 'throw' });
      }
      if (hands.pull && !keys.left) {
        if (hands.pull.moved) hud.knows('Cả dãy');
        hands.letGo();
      }
      if (keys.left && hands.building) hands.click(true, this.time);
      const a = hands.action;
      if (this.early > this.time && hands.mark) this.use();
      if ((keys.held('KeyE') || (keys.left && !hands.building)) && a && (a.c === 'mine' || a.c === 'scoop') && this.time - this.useAt > 0.34) {
        this.useAt = this.time;
        this.cmd(a);
      }
    } else {
      hands.ghosts = [];
      hands.arrow = hands.land = null;
      hands.arc = [];
      hands.frame = hands.pull = hands.spot = null;
      hands.winding = false;
    }
    const wiring = hands.tool.t === 'wire' || (hands.tool.t === 'part' && selfWired(hands.tool.kind));
    const wires = wiring ? hands.nearestMachine(8, (c) => hands.tool.t === 'wire' || !c.anchored) ?? undefined : undefined;
    this.drop = ride && playing ? below(m, this.terrain, ride.con) : null;
    this.talk.frame(m, me, dt, playing, this.keys.touch);
    const who = this.talk.who?.name ?? '';
    hud.talking = view.folk.talking = who;
    const tip = !playing || looks || (who && (!hands.hit || hands.hit.t === 'person' || hands.hit.t === 'ground')) ? null : hands.tip;
    view.frame(m, dt, this.time, filming ? stage.camera.position : eye.pos, { ghosts: hands.ghosts, frame: hands.frame, spot: hands.spot, arrow: hands.arrow, land: hands.land, arc: hands.arc, ride: ride?.con.id, below: this.drop, pings: looks ? [] : hud.pings.signs(m), posing: looks, face: this.lens.self ? eye.yaw + Math.PI : undefined, target: !hands.building && hands.hit?.t === 'item' ? hands.hit.id : 0, wires, from: hands.wiring.from?.part, ends: hands.wiring.ends, loose: hands.wiring.loose, hideMe: this.mode === 'play' && eye.inside && !filming });
    this.sea.update(stage.sky.state, stage.camera.position, this.time, dt);
    const t = m.town;
    if (this.keys.touch) this.touch.frame(playing && document.activeElement !== hud.chatInput, looks ? this.lens.pads : who && !tip ? [['E', this.talk.label]] : hands.tip?.keys ?? [], !!ride, m.players.size > 1, !!p?.swim);
    if (this.mode === 'play' && t) {
      hud.setBar(this.bar, hands.tool, t.bag, t.sandbox);
      hud.coach(this.coach());
      hud.check.frame(playing && !ride ? this.bench() : null);
      hud.breath.frame(m, this.terrain.at(me.x, me.z), playing && !ride, this.keys.touch);
      hud.frame(m, stage.camera, me, tip, hands.mark, (!!hands.action && !hands.mark) || (hands.building && !!hands.ghosts.length && !hands.tip?.bad), ride ? { con: ride.con, speed: this.seatSpeed } : null, ride ? this.terrain.ground(me.x, me.y, me.z) : 0, playing, dt);
    }
    this.lens.frame(m, dt);
    this.dress(p?.hat);
    this.hear(me, ride, dt);
    if (this.finale.step(dt, eye.pos, view.fx, this.sound) && !this.panel) this.open('ending');
    this.festival(dt);
  }

  /** The vehicle somebody works on or looks at. */
  private bench(): ConView | null {
    const { hands } = this;
    const free = (c: ConView): boolean => !c.anchored && isMachine(c.parts);
    if (hands.tool.t === 'part' || hands.tool.t === 'wire') return hands.nearestMachine(5, (c) => free(c) && !c.live);
    const c = hands.tool.t === 'none' ? hands.target()?.con : undefined;
    return c && free(c) ? c : null;
  }

  private sendInput(playing: boolean): void {
    if (this.link.online && this.time - this.inputAt < 0.033) return;
    this.inputAt = this.time;
    const k = this.keys;
    const f = playing ? (k.held('KeyW', 'ArrowUp') ? 1 : 0) - (k.held('KeyS', 'ArrowDown') ? 1 : 0) || k.stick.y : 0;
    const r = playing ? (k.held('KeyD', 'ArrowRight') ? 1 : 0) - (k.held('KeyA', 'ArrowLeft') ? 1 : 0) || k.stick.x : 0;
    const l = Math.max(1, Math.hypot(f, r));
    const { yaw, pitch } = this.eye;
    const jump = playing && k.held('Space');
    this.link.send({ t: 'input', input: {
      mx: (Math.sin(yaw) * f - Math.cos(yaw) * r) / l, mz: (Math.cos(yaw) * f + Math.sin(yaw) * r) / l, yaw, pitch, jump, run: k.held('ShiftLeft', 'ShiftRight') || Math.hypot(k.stick.x, k.stick.y) > 0.96, slow: playing && this.hands.tool.t !== 'none' && (k.held('KeyC') || (k.left && this.hands.tool.t === 'part')), roll: playing && this.hands.tool.t === 'none' && k.held('KeyC'),
      drive: { fwd: f, turn: r, act: jump ? 1 : 0, down: playing && k.held('KeyC') ? 1 : 0 },
    } });
  }

  /** The machine the player sits in, its size and speed. */
  private ride(seated: boolean, me: Vec, dt: number): { con: ConView; size: number } | null {
    const m = this.mirror;
    if (!seated) {
      this.seat = null;
      this.seatSpeed = 0;
      return null;
    }
    let c = this.seat ? m.cons.get(this.seat.con) : undefined;
    let part = c?.byId.get(this.seat?.part ?? 0);
    if (!c || !part) {
      let best = 1.4;
      for (const x of m.cons.values()) for (const p of x.parts) if (p.kind === 'seat') {
        const a = partPose(x, p).p;
        const d = Math.hypot(a.x - me.x, a.y - me.y, a.z - me.z);
        if (d < best) {
          best = d;
          c = x;
          part = p;
        }
      }
      if (!c || !part) return null;
      this.seat = { con: c.id, part: part.id };
      this.drove = true;
    }
    const pose = partPose(c, part);
    const last = this.seatLast;
    const v = last && dt > 0 ? Math.hypot(pose.p.x - last.x, pose.p.y - last.y, pose.p.z - last.z) / dt : 0;
    this.seatLast = pose.p;
    if (v < 90) this.seatSpeed += (v - this.seatSpeed) * Math.min(1, dt * 5);
    // The view swings behind the machine when the mouse rests.
    if (this.lookIdle > 1.1 && this.seatSpeed > 1.6) {
      const f = rotate(pose.q, v3(0, 0, 1));
      let d = Math.atan2(f.x, f.z) - this.eye.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      if (Math.abs(d) < 2.4) {
        this.eye.yaw += d * Math.min(1, dt * 1.7);
        // Look down over the machine, so its load and the way ahead are both in view.
        this.eye.pitch += (-0.3 - this.eye.pitch) * Math.min(1, dt * 1.2);
      }
    }
    this.peek(dt);
    let r = 0;
    for (const p of c.parts) r = Math.max(r, Math.hypot(p.x - part.x, p.y - part.y, p.z - part.z) * 0.5);
    return { con: c, size: clamp(r * 0.8 + 1.2, 1.5, 9) };
  }
  /** Coming down, the view tips over so the pilot sees what is below, and rights itself afterwards. */
  private peek(dt: number): void {
    const { eye } = this;
    if (this.lookIdle < 0.4) this.peeking = false;
    else if (this.drop && this.keys.held('KeyC')) {
      this.peeking = true;
      eye.pitch += (-1.12 - eye.pitch) * Math.min(1, dt * 1.9);
    } else if (this.peeking) {
      eye.pitch += (-0.3 - eye.pitch) * Math.min(1, dt * 1.6);
      this.peeking = eye.pitch < -0.36;
    }
  }
  private peeking = false;
  /** Where the flying machine would come down. */
  private drop: Below | null = null;
  private seatLast: Vec | null = null;
  /** Speed under a lantern or as a ball, m/s. */
  private pace = 0;
  private flew = false;
  private flyHint = 0;
  private briefHint = 0;
  /** When an order whose parts are not in the quick slots was first seen. */
  private readonly kitHint = new Map<string, number>();
  /** Has walked over the canal while the bridge was asked for. */
  private bridged = false;

  private menuCamera(me: Vec, dt: number): void {
    void dt;
    const a = 0.55 + Math.sin(this.time * 0.13) * 0.35;
    const cam = this.stage.camera;
    const x = me.x + Math.sin(a) * 4.6;
    const z = me.z + Math.cos(a) * 4.6;
    this.eye.pos.x = x;
    this.eye.pos.y = Math.max(me.y + 0.7, this.terrain.ground(x, me.y + 1, z) + 0.4);
    this.eye.pos.z = z;
    cam.position.set(x, this.eye.pos.y, z);
    // The bean stands right of the title.
    const side = -1.5;
    cam.setTarget(cam.position.clone().set(me.x - Math.cos(a) * -side, me.y + 0.55, me.z + Math.sin(a) * -side));
    cam.fov = 0.9;
  }

  private hear(me: Vec, ride: { con: ConView } | null, dt: number): void {
    void dt;
    let power = 0;
    if (ride) {
      let n = 0;
      let s = 0;
      for (const p of ride.con.parts) if ((partDef(p.kind).use ?? 0) > 200) {
        n++;
        s += Math.abs(ride.con.effort.get(p.id) ?? 0);
      }
      power = n ? (s / n) * ride.con.served : 0;
    }
    const shore = clamp(1 - (this.terrain.at(me.x, me.z) - 0.5) / 3.5, 0, 1) * clamp(1 - me.y / 25, 0, 1);
    this.sound.frame({ ear: this.eye.pos, yaw: this.eye.yaw, place: placeAt(me), seaside: shore, height: me.y, power, speed: Math.max(this.seatSpeed, this.pace), night: this.stage.sky.state.night, fire: fireness(me.x, me.z), cold: coldness(me.x, me.z), wash: washOf(this.mirror, ride?.con, me, this.terrain.at(me.x, me.z), this.seatSpeed), breath: this.eye.diving ? this.mirror.me.air / this.mirror.me.lung : null, ...this.view.seasons.heard(me) });
  }

  private dressed = false;
  private given = '';
  /** Puts last time's hat on again if this town has it, and remembers a newly chosen one. The one a town gives to a newcomer is not a choice. */
  private dress(hat: string | undefined): void {
    const t = this.mirror.town;
    if (!t || !hat) return;
    if (!this.dressed) {
      this.dressed = true;
      if (this.settings.hat && this.settings.hat !== hat && owns(t, this.settings.hat)) this.cmd({ c: 'hat', hat: this.settings.hat });
      this.given = hat;
    } else if (hat !== this.given && hat !== this.settings.hat) {
      this.settings.hat = hat;
      saveSettings(this.settings);
      this.veil.firstElementChild?.dispatchEvent(new CustomEvent('phodau-town'));
    }
  }

  private shellAt = 0;
  /** Each evening the night market opens with fireworks from rafts out in the strait. */
  private festival(dt: number): void {
    const h = this.hour;
    if (h < 20 || h > 20.75 || this.panel === 'pause') return;
    this.shellAt -= dt;
    if (this.shellAt > 0 || Math.hypot(this.eye.pos.x - 98, this.eye.pos.z - 4) > 330) return;
    this.shellAt = 0.45 + Math.random() * 1.2;
    const lean = (Math.random() - 0.5) * 0.5;
    this.view.fx.shell(v3(92 + Math.random() * 12, 0.8, Math.random() * 14 - 3), v3(lean, 1.25, (Math.random() - 0.5) * 0.4), 1 + Math.floor(Math.random() * 8), (p) => this.sound.bang(p), true);
  }

  /** Parts for a job go to the first quick slots; what was there moves on, as far as there is room. */
  private lineUp(kinds: readonly PartKind[]): void {
    this.bar = [...kinds, ...this.bar.filter((k) => k && !kinds.includes(k)), ...Array<null>(9).fill(null)].slice(0, 9);
    saveBar(this.bar);
    this.hud.note({ kind: 'good', text: `Đã xếp ${kinds.length} linh kiện vào ô nhanh, từ phím 1.` });
  }
  /** Short help for the first minutes. */
  private coach(): (string | [string])[] | null {
    const t = this.mirror.town!;
    const has = (id: string): boolean => t.orders.some((o) => o.id === id);
    const me = this.mirror.players.get(this.mirror.you);
    if (t.sandbox) return null;
    if (this.moved < 6 && !t.done.length) return this.keys.touch ? ['Ngón trái kéo để đi, kéo hết cỡ để chạy. Ngón phải kéo để nhìn.'] : ['Rê chuột để nhìn, ', ['W'], ' ', ['A'], ' ', ['S'], ' ', ['D'], ' để đi, ', ['Shift'], ' để chạy.'];
    if (!t.orders.length && !t.done.length) return this.keys.touch ? ['Bác Mộc đứng cạnh bảng tin có việc cho bạn. Tới gần rồi chạm nút hiện ra.'] : ['Bác Mộc đứng cạnh bảng tin có việc cho bạn. Tới gần rồi bấm ', ['E'], '.'];
    if (has('first')) {
      const { touch } = this.keys;
      const o = t.orders.find((x) => x.id === 'first')!;
      if (!me?.carry) return o.done && (this.mirror.items.get(o.items[0])?.track.p.y ?? 0) > 7 ? ['Thùng còn lại nằm trên chòi gác phía bờ kênh. Leo thang lên lấy.'] : null;
      if (me.track.p.y > 7.5) return touch ? ['Nhìn về vòng sáng, nhảy ra rồi giữ nút Nhảy để mở đèn lồng bay về.'] : ['Nhìn về vòng sáng, nhảy ra rồi giữ ', ['Space'], ' để mở đèn lồng bay về.'];
      return touch ? ['Mang tới vòng sáng cạnh bàn thợ rồi chạm Giao hàng.'] : ['Mang tới vòng sáng cạnh bàn thợ, bấm ', ['E'], ' để giao.'];
    }
    if (has('bridge')) {
      const n = t.stats.placed;
      const drag = this.keys.touch ? 'giữ nút Đặt rồi kéo' : 'giữ chuột trái rồi kéo';
      if (n < 2) return ['Bấm ', ['1'], ` cầm móng đá, đặt ${n ? 'thêm một móng ở bờ bên kia' : 'một móng sát mép kênh'}. Nhìn vào khối đã đặt thì khối mới nối vào nó.`];
      if (n < 6) return ['Bấm ', ['2'], ` cầm khối gỗ, ngắm cạnh móng, ${drag} sang bờ bên kia. Kéo chéo thì cầu rộng ra.`];
      return this.bridged ? null : ['Cầu yếu thì cầm móng, ngắm vào giữa sàn để chống từ dưới lên.', ...(this.keys.touch ? [] : [' ', ['Z'], ' hoàn tác, ', ['T'], ' soi mối nối.'] as (string | [string])[])];
    }
    if (t.done.includes('first') && !t.orders.length && !this.flew && t.level < 3 && this.time - (this.flyHint ||= this.time) < 18) return this.keys.touch ? ['Nhảy lên rồi giữ nút Nhảy để mở đèn lồng bay. Giữ Lăn để lăn xuống dốc.'] : ['Nhảy lên rồi giữ ', ['Space'], ' để mở đèn lồng bay. Giữ ', ['C'], ' để lăn xuống dốc.'];
    if (t.done.includes('first') && !t.done.includes('bridge')) return ['Có đơn mới. Bấm ', ['J'], ' để mở sổ đơn.'];
    if (!t.orders.length && t.level >= 2 && !t.found.includes('sale') && (Object.keys(t.bag) as MatId[]).some((k) => sells(k) && MATS[k].kind === 'made' && k !== 'charcoal' && t.bag[k]! >= 4)) return ['Trong túi có món khách thích. Bấm ', ['Q'], ', đặt một Quầy hàng rồi bày lên bán.'];
    if (!t.orders.length && t.done.includes('bridge') && !t.stats.briefs && this.time - (this.briefHint ||= this.time) < 20) return ['Hôm nay có ba đề ráp máy, mỗi đề một luật riêng. Bấm ', ['J'], ', chọn Đề hôm nay.'];
    if (has('cart') && !this.drove) {
      const cars = [...this.mirror.cons.values()].filter((c) => !c.anchored && isMachine(c.parts));
      if (!cars.length) return ['Tự ráp xe: kéo một sàn gỗ, gắn bánh mô-tơ, ghế lái, pin. Hoặc bấm ', ['B'], ' lấy bản vẽ Xe thồ. Thiếu gì thì bấm ', ['M'], ' mua đủ.'];
      if (cars.every((c) => !c.live)) return ['Thẻ Khám máy cho biết xe còn thiếu gì. Đủ rồi thì bấm ', ['F'], ' thả cho chạy.'];
      return ['Xếp thùng lên xe rồi tới ghế lái bấm ', ['E'], '. Xe rộng 3,5 m, cầu hẹp hơn thì kéo thêm sàn bên cạnh.'];
    }
    const job = t.orders.find((o) => o.story && o.id !== 'bridge' && o.id !== 'cart' && !kitOf(o.id).every((k) => this.bar.includes(k) || partDef(k).level > t.level));
    if (job) {
      if (!this.kitHint.has(job.id)) this.kitHint.set(job.id, this.time);
      if (this.time - this.kitHint.get(job.id)! < 25) return ['Bấm ', ['J'], ' rồi chọn Xếp vào ô nhanh để có sẵn linh kiện cho đơn này.'];
    }
    return null;
  }
  render(): void {
    this.stage.scene.render();
    this.lens.develop(this.mirror);
  }
  get hour(): number {
    return hourAt(this.mirror.shown);
  }
}
