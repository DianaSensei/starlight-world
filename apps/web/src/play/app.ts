import type RAPIER from '@dimforge/rapier3d-compat';
import { Mirror, PROTOCOL, type ConView, type ServerMsg } from '@starlight/net';
import { Ashore, CANAL, partDef, PARTS, PEOPLE, RESIDENTS, WORDS, ZONES, clamp, coldness, fireness, hourAt, isCritter, selfWired, v3, type Command, type MatId, type PartKind, type Terrain, type Vec } from '@starlight/sim';
import { Portraits } from '../gfx/portrait';
import type { Sea } from '../gfx/sea';
import type { Stage } from '../gfx/stage';
import { el, fill } from '../ui/dom';
import { Hud } from '../ui/hud';
import { pausePanel, startMenu } from '../ui/menu';
import { bagPanel } from '../ui/bag';
import { owns } from '../ui/hats';
import { chartPanel } from '../ui/chart';
import type { Flag } from '../ui/marks';
import { benchPanel, endingPanel, helpPanel, ordersPanel, palettePanel, reactorPanel, turnTo, type PanelHost } from '../ui/panels';
import { plansPanel } from '../ui/plans';
import { skyBox } from '../ui/sky';
import { stallPanel } from '../ui/stall';
import { Talk } from '../ui/talk';
import { ARCADE, asked, GIVEN, SERVER } from './doors';
import { below, helm, hookOf, strain } from './pilot';
import { Riding } from './riding';
import type { WorldView } from '../view/world';
import { Finale } from './finale';
import { Ahead } from './ahead';
import { partFor } from './bridge';
import { bring, codeFor } from './bring';
import { Eye } from './camera';
import { Coach } from './coach';
import { snowy } from './carry';
import { outlook } from './dragon';
import { Hands, type Tip } from './hands';
import { Lens } from './lens';
import { Keys, steer } from './keys';
import { pointed } from './pointing';
import { blindfold, callee, myCloth, strike } from './pots';
import { aloft } from './kiting';
import { kiteBy } from '../view/flying';
import { NetLink } from './line';
import { SoloLink, type Link } from './link';
import { lineOf, Rod } from './rod';
import { hanging } from './rope';
import { placeAt } from './music';
import { Sound } from './sound';
import { Shells } from './shells';
import { meeting } from './meeting';
import { myPlace, side, STEP_BACK, tugKey } from './tugging';
import { bare, drum } from './drumming';
import { myLion, prance } from './lion';
import { washOf } from './water';
import { Touch } from './touch';
import { clearGame, FINGERS, lastTown, loadBar, loadGame, loadSettings, myKey, saveBar, saveSettings, saveTown, setAside, stayedIn, stayIn } from './store';
import { atHome, codeOf, linkTo, Neighbours } from './where';

const START_BAR: (PartKind | null)[] = ['foundation', 'wood', 'bamboo', 'wedge', 'motor', 'seat', 'battery', 'lamp', null];

type Panel = 'chart' | 'parts' | 'orders' | 'bag' | 'plans' | 'help' | 'bench' | 'reactor' | 'stove' | 'stall' | 'pause' | 'ending';

/** Ties the world, the hands, the camera and the screens together. */
export class App {
  readonly eye: Eye;
  readonly hud = new Hud();
  readonly sound = new Sound();
  readonly settings = loadSettings();
  mirror!: Mirror;
  hands!: Hands;
  rod!: Rod;
  link!: Link;
  private readonly keys: Keys;
  private readonly touch: Touch;
  private readonly veil = el('div.veil', { hidden: true });
  private menuBox: HTMLElement | null = null;
  private panel: Panel | null = null;
  private bar: (PartKind | null)[] = START_BAR;
  private time = 0;
  private mode: 'menu' | 'play' = 'menu';
  private lookIdle = 0;
  /** Part of a step of the wheel that a pinch has made. */
  private notch = 0;
  private lastMe: Vec = v3();
  private emoteNo = 0;
  private emoteAt = -9;
  private readonly ahead = new Ahead();
  private useAt = 0;
  private lastFood: MatId | null = null;
  private readonly finale = new Finale();
  private readonly shells = new Shells();
  readonly lens: Lens;
  private readonly riding: Riding;
  private readonly coach: Coach;
  private readonly talk = new Talk((c) => this.cmd(c), (code) => {
    this.keys.press(code);
    this.keys.down.delete(code);
  });
  private wasDone = -1;

  constructor(private readonly R: typeof RAPIER, private readonly stage: Stage, private readonly view: WorldView, private readonly sea: Sea, private readonly terrain: Terrain, canvas: HTMLCanvasElement, private readonly ui: HTMLElement) {
    this.eye = new Eye(stage.camera);
    this.riding = new Riding(this.eye);
    this.lens = new Lens(this.eye, stage, view, terrain);
    this.lens.onShot = (of) => this.cmd({ c: 'photo', of });
    this.lens.onTrouble = (text) => this.hud.note({ kind: 'bad', text });
    this.keys = new Keys(canvas);
    this.coach = new Coach(this.keys, new Ashore(terrain), terrain);
    this.keys.blocked = () => this.panel !== null || this.mode === 'menu' || this.hud.chatter.on;
    this.keys.onKey = (c, e) => this.key(c, e);
    this.keys.onLeft = () => this.leftClick();
    this.keys.onRight = () => {
      if (this.lens.on) return this.lens.flip();
      for (const k of ['Chuột phải', 'Giữ chuột phải']) this.hud.did(k, this.offers);
      if (!this.rod.cancel()) this.hands.clickRight();
    };
    this.keys.onMiddle = () => this.mode === 'play' && !this.panel && !this.lens.on && this.point();
    this.keys.onLock = (on) => this.locked(on);
    canvas.addEventListener('click', () => {
      if (this.mode === 'play' && !this.panel) this.keys.lock();
    });
    // Whoever talks goes on playing with a tap beside the words, also on what lies over the picture.
    this.hud.root.addEventListener('click', (e) => this.hud.chatter.on && !e.composedPath().includes(this.hud.chatter.root) && this.keys.lock());
    this.touch = new Touch(this.keys);
    ui.append(this.hud.root, this.lens.root, this.touch.root, this.talk.root, this.veil, el('div.turn', 'Xoay ngang máy để chơi.'));
    this.chats();
    this.hud.onSlot = this.hud.calling.onWord = (i) => this.keys.touch && this.keys.press(`Digit${i + 1}`);
    if (FINGERS) this.fingers();
    else window.addEventListener('pointerdown', (e) => e.pointerType === 'touch' && this.fingers());
    this.hud.root.hidden = true;
    const saved = loadBar();
    if (Array.isArray(saved) && saved.length === 9) this.bar = saved.map((k) => (typeof k === 'string' && Object.hasOwn(PARTS, k) ? (k as PartKind) : null));
    this.tune();
    [view.onBang, view.onStep] = [(p) => this.sound.bang(p), (s) => this.sound.step(s, terrain, view.seasons.weather)];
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
    // No sound before the first touch, and a phone that slept has stopped it.
    window.addEventListener('pointerdown', () => this.mode === 'play' && this.sound.start());
    // A finger anywhere takes the player back from the ending, and presses none of the buttons that are not seen then.
    window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && this.mode === 'play' && this.finale.skip()) e.stopPropagation(); }, true);
    // Another tab may be opened next: it finds the town as it is now.
    document.addEventListener('visibilitychange', () => (this.link.online ? stayIn(this.town) : this.link.save()));
    window.addEventListener('storage', () => this.link.check());
    const was = stayedIn();
    this.solo(false);
    this.openMenu();
    // Loaded again in the middle of a shared town. A link to another one goes first.
    if (SERVER && was && [was, ''].includes(asked())) this.online(was, true);
  }

  /** From now on the game is played on the glass. */
  private fingers(): void {
    if (this.keys.touch) return;
    this.keys.touch = true;
    this.hud.root.classList.add('touch');
    this.ui.classList.add('touch');
  }

  /** The chat with everything it sets going. */
  private chats(): void {
    const { chatter } = this.hud;
    Object.assign(chatter, {
      onSend: (text: string, here: boolean) => {
        if (!this.link.holds) this.hud.note({ kind: 'bad', text: 'Đang mất mạng, tin chưa gửi được.' });
        else this.link.send({ t: 'chat', text, here });
        return this.link.holds;
      },
      onWrites: (on: boolean) => this.link.send({ t: 'writes', on }),
      onEmote: (e: number) => this.cmd({ c: 'emote', e }),
      onVisit: (who: number) => this.cmd({ c: 'visit', who }),
      onFlag: (f: Flag) => {
        this.hud.flag = f;
        this.hud.note({ kind: 'good', text: `Đã cắm cờ ở ${f.name}. Theo biển hồng mà đi.` });
      },
      onClose: () => this.mode === 'play' && !this.panel && this.keys.lock(),
      onVoice: (at: Vec, colour: number, letter: number) => this.sound.babble(at, colour, 1, letter),
      onLine: () => this.sound.word(),
    } satisfies Partial<typeof chatter>);
  }

  // ------------------------------------------------------------- sessions

  private attach(): (m: ServerMsg) => void {
    const m = (this.mirror = new Mirror());
    this.view.town.forget();
    this.wasDone = -1;
    this.dressed = false;
    this.riding.forget();
    m.onEvents = (e) => {
      this.view.events(e, m, this.eye.pos);
      this.sound.events(e.filter((x) => x.t !== 'beat' || x.who !== m.you));
      this.eye.feel(e, m.you);
      for (const x of e) if (x.t === 'ping') this.hud.pings.add(x.at, x.who, x.what);
      for (const x of e) if (x.t === 'call' || x.t === 'whack') this.hud.atPots(x, m);
    };
    m.onNote = (n) => {
      this.hud.note(n);
      this.sound.note(n.kind);
      if (n.kind === 'ending') this.finale.start(this.lastMe);
    };
    m.onChat = (s) => this.hud.chatter.hear(s, m);
    m.onPast = (past) => this.hud.chatter.past(past, m);
    m.onTown = (t) => {
      this.panels.m = m;
      // Opened before the town answered, or while its line was gone.
      if (this.wasDone < 0 && this.panel === 'pause') this.open('pause');
      if (this.wasDone >= 0 && t.done.length > this.wasDone && t.done.includes('great')) this.finale.start(this.lastMe);
      this.wasDone = t.done.length;
      this.veil.firstElementChild?.dispatchEvent(new CustomEvent('phodau-town'));
    };
    this.hands = new Hands(m, this.view, this.terrain, this.eye, (c) => this.cmd(c));
    this.rod = new Rod(m, this.terrain, this.eye, (c) => this.cmd(c));
    return (x) => m.take(x);
  }
  private get myName(): string {
    return this.settings.name.trim() || 'Đậu';
  }
  private solo(fresh: boolean): void {
    this.link?.close();
    this.hud.lost(false);
    this.hud.chatter.clear();
    stayIn('');
    if (fresh) clearGame();
    try {
      this.start(fresh);
    } catch (e) {
      // A save that cannot be read must not keep anybody out.
      console.error('the saved town could not be opened', e);
      const why = this.anew();
      setTimeout(() => this.tell(why));
    }
  }
  private start(fresh: boolean, keeps = true): void {
    const link: Link = (this.link = new SoloLink(this.R, this.attach(), this.myName, this.settings.color, fresh, keeps, {
      // Out of the frame first in which it came to a stop.
      stuck: () => setTimeout(() => this.stuck()),
      unsaved: () => this.tell('Trình duyệt không cho lưu phố này (hết chỗ hoặc đang ở chế độ riêng tư). Đóng trang là mất.'),
      taken: () => setTimeout(() => link === this.link && this.backHome('Phố này vừa mở ở một tab khác nên tab này dừng lại. Muốn chơi ở đây thì bấm Chơi tiếp, phố mở lại đúng bản mới nhất.')),
    }));
  }
  /** Opens a new town in place of a saved one that is of no use, and says so. */
  private anew(): string {
    const room = setAside();
    this.start(true, room);
    return `Bản lưu của phố không dùng được nữa. ${room ? 'Nó được cất riêng, còn đây là một phố mới.' : 'Trình duyệt hết chỗ để cất nó, nên phố mới này sẽ không được lưu.'}`;
  }
  private stuckAt = -Infinity;
  /** The own town does not move any more: back to its last save, and to a new town if that does not help. */
  private stuck(): void {
    const again = this.time - this.stuckAt < 30;
    this.stuckAt = this.time;
    if (!again) return this.backHome('Phố vừa trục trặc, đã quay về lần lưu gần nhất.');
    const why = this.anew();
    this.openMenu();
    this.tell(why);
  }
  private backHome(why: string): void {
    this.solo(false);
    this.openMenu();
    this.tell(why);
  }
  /** Says it over the menu, too. */
  private tell(why: string): void {
    this.hud.root.hidden = false;
    this.hud.note({ kind: 'bad', text: why });
  }
  /** Code of the shared town. */
  private town = '';
  private readonly near = new Neighbours(GIVEN, location);
  /** `reads`: with the way in for friends on the screen, so the mouse stays free. */
  private online(code: string, again = false, reads = false): void {
    this.link.close();
    this.hud.chatter.clear();
    if (again) stayIn(code);
    const first = this.attach();
    this.town = code;
    if (codeOf(code) === code) saveTown(code);
    // For the link in the pause menu; whoever came by a link has not asked yet.
    void this.near.ask();
    this.link = new NetLink(`${SERVER}/?room=${encodeURIComponent(code)}`, this.myName, this.settings.color, {
      enter: (again) => {
        stayIn(code);
        this.hud.lost(false);
        return again ? this.attach() : first;
      },
      lost: () => this.hud.lost(true, !!this.mirror.town),
      // Loaded anew, this tab goes back in by itself.
      over: (why, old) => (old ? location.reload() : this.backHome(why)),
    }, again);
    this.play(!reads);
    if (reads) this.open('pause');
  }
  /** Takes the own town to the server and goes on there. */
  private async bring(code: string): Promise<string> {
    const { link } = this;
    if (!(link instanceof SoloLink)) return '';
    const why = await bring(SERVER, code, { key: myKey(), name: this.myName, save: link.host.game.save() });
    if (why || link !== this.link) return why;
    this.closePanel(false);
    this.online(code, false, true);
    this.hud.note({ kind: 'good', text: `Phố ${code} đã mở. Phố riêng ở máy này vẫn còn nguyên.` });
    return '';
  }
  cmd(c: Command): void {
    this.link.send({ t: 'cmd', cmd: c });
  }

  private openMenu(): void {
    this.mode = 'menu';
    this.link.play(false);
    this.lens.close();
    this.talk.close();
    this.closePanel(false);
    this.keys.unlock();
    this.hud.root.hidden = true;
    this.menuBox?.remove();
    this.menuBox = startMenu({
      settings: this.settings, pace: this.stage.pace,
      apply: () => this.apply(),
      hasSave: loadGame() !== null,
      play: () => this.play(),
      fresh: () => {
        this.solo(true);
        this.play();
      },
      online: SERVER ? (code) => this.online(code) : null,
      asked: asked(),
      last: lastTown(),
      near: async () => ({ towns: await this.near.ask(), door: atHome(location) && this.near.at ? `${this.near.at}${location.port && `:${location.port}`}` : '' }),
    });
    this.ui.append(this.menuBox);
  }
  private play(looks = true): void {
    if (!this.link.play(true)) {
      this.solo(false);
      this.link.play(true);
    }
    this.mode = 'play';
    this.menuBox?.remove();
    this.menuBox = null;
    this.hud.root.hidden = false;
    this.sound.start();
    if (this.keys.touch) void document.documentElement.requestFullscreen?.().catch(() => {});
    this.facing = false;
    this.lookAhead();
    if (looks) this.keys.lock();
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
  private tune(): void {
    const { keys, settings: s } = this;
    this.sound.volume(s.music, s.sound);
    Object.assign(this.eye, { wide: s.wide, pace: s.zoom, soft: s.soft, stir: s.stir });
    Object.assign(keys, { raw: s.raw, slide: s.slide });
    Object.assign(keys.speed, { mouse: s.mouse, pad: s.pad, turn: s.turn });
    this.stage.pace.all = s.fast ?? this.stage.tier === 'low';
  }
  private apply(): void {
    saveSettings(this.settings);
    this.tune();
    const me = this.mirror.players.get(this.mirror.you);
    // Behind the menu the bean is glad of its new colour.
    if (me && me.color !== this.settings.color && this.mode === 'menu') this.cmd({ c: 'emote', e: 2 });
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
    look: (tab) => (turnTo('', tab), this.open('orders')),
    film: () => (this.closePanel(false), this.finale.again()),
  };
  private open(p: Panel, con = 0, part = 0): void {
    const h = Object.assign(this.panels, { m: this.mirror, touch: this.keys.touch, missed: this.finale.missed, want: partFor(this.hands) });
    const t = this.mirror.town;
    // Before the town has answered there is nothing to look up, but there is a way out.
    if (!t && p !== 'pause') return;
    this.talk.close();
    this.lens.close();
    this.hud.chatter.shut();
    const node = p === 'chart' ? chartPanel({ ...h, yaw: () => this.eye.yaw, ground: (x, z) => this.terrain.at(x, z), flag: { get: () => this.hud.flag, set: (f) => (this.hud.flag = f) } }) : p === 'parts' ? palettePanel(h) : p === 'orders' ? ordersPanel(h) : p === 'bag' ? bagPanel(h) : p === 'plans' ? plansPanel(h) : p === 'help' ? helpPanel(h) : p === 'bench' ? benchPanel(h) : p === 'reactor' || p === 'stove' ? reactorPanel(h, con, part, p === 'stove') : p === 'stall' ? stallPanel(h, con, part) : p === 'ending' ? endingPanel(h) : pausePanel({
      settings: this.settings, pace: this.stage.pace, apply: () => this.apply(), known: !!t, sandbox: !!t?.sandbox, sky: t?.sandbox ? skyBox(t, (c) => this.cmd(c)) : null, folk: t && this.link.online ? { m: this.mirror, code: this.town, link: linkTo(this.town, location, this.near.at), toast: this.panels.toast, send: (c) => this.cmd(c), out: (who) => this.link.send({ t: 'out', who }), visit: (who) => (this.closePanel(true), this.cmd({ c: 'visit', who })) } : null,
      bring: SERVER && t && this.link instanceof SoloLink ? { m: this.mirror, suggest: () => codeFor(this.settings.name), bring: (code) => this.bring(code) } : null,
      more: t && this.keys.touch ? ([['Hoàn tác', 'KeyZ'], ['Biểu cảm', 'KeyV'], ['Trò chuyện', 'Enter'], ['Trợ giúp', 'KeyH']] as const).map(([n, code]): [string, () => void] => [n, () => {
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
    // The town stands still from here on, and whoever opens it in another window now is to find it as it is.
    if (p === 'pause') this.link?.save();
  }
  private closePanel(relock: boolean): void {
    if (this.panel && this.panel !== 'pause') this.link?.save();
    this.panel = null;
    this.veil.hidden = true;
    this.veil.replaceChildren();
    if (relock && this.mode === 'play') this.keys.lock();
  }
  private locked(on: boolean): void {
    if (!on && this.mode === 'play' && !this.panel && !this.hud.chatter.on) this.open('pause');
    // A click on the world puts the chat away.
    if (on) this.hud.chatter.shut();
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
    if (this.hud.chatter.on) return this.hud.chatter.key(code, e.target);
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
    const digit = /^Digit([1-9])$/.exec(code);
    if (this.panel) {
      const same: Partial<Record<Panel, string>> = { chart: 'KeyM', parts: 'KeyQ', orders: 'KeyJ', bag: 'Tab', plans: 'KeyB', help: 'KeyH' };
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
    // Under the cloth there are the stick, the knot and words.
    if (myCloth(this.mirror) && !['Space', 'KeyE', 'KeyV', 'Enter', 'Escape'].includes(code)) return;
    // While somebody waits for an answer the numbers are presents, and words for a friend who sees nothing.
    if (digit && this.talk.who) return this.talk.give(Number(digit[1]) - 1);
    if (digit && !h.building && callee(this.mirror, this.eye.yaw)) return Number(digit[1]) > WORDS.length ? undefined : this.cmd({ c: 'call', w: Number(digit[1]) - 1 });
    if (digit) {
      const t = h.target();
      const n = Number(digit[1]) - 1;
      if (h.tool.t === 'none' && t?.part.kind === 'icebox' && n < 2) return this.cmd({ c: 'pack', con: t.con.id, part: t.part.id, mat: n ? 'coldpack' : 'heatpack' });
      const k = this.bar[n];
      if (!k || (h.tool.t === 'part' && h.tool.kind === k)) h.setTool({ t: 'none' });
      else h.setTool({ t: 'part', kind: k });
      return;
    }
    const buys = code === 'KeyM' ? h.buys(this.time) : null;
    if (!buys) this.hud.learned(code);
    this.hud.did(`${e.shiftKey ? 'Shift ' : ''}${code.replace('Key', '')}`, this.offers);
    switch (code) {
      case 'KeyQ': return this.open('parts');
      case 'KeyJ': return this.open('orders');
      case 'Tab': return this.open('bag');
      case 'KeyB': return this.open('plans');
      case 'KeyH': return this.open('help');
      case 'KeyE': return this.use();
      case 'KeyR': {
        if (h.tool.t === 'brush' && h.tool.what !== 'paint') return this.cmd({ c: 'treat', who: this.mirror.you, mat: h.tool.what });
        if (this.rod.on && !this.roped) return this.rod.swap();
        const s = h.turn(e.shiftKey);
        if (s) this.hud.note({ kind: 'info', text: s });
        return;
      }
      case 'KeyY': {
        if (h.cord('y')) return;
        const s = h.pair();
        if (s) this.hud.note({ kind: 'info', text: s });
        return;
      }
      case 'KeyX': return lineOf(this.mirror) ? this.cmd({ c: 'drop' }) : this.rod.on ? undefined : h.setTool(h.tool.t === 'wire' ? { t: 'none' } : { t: 'wire' });
      case 'KeyI':
        h.setTool({ t: 'none' });
        return this.rod.toggle();
      case 'KeyU': return h.setTool(h.tool.t === 'rope' || this.roped ? { t: 'none' } : { t: 'rope' });
      case 'Chart': return this.open('chart');
      case 'KeyM':
        if (buys === 'dear') return this.hud.note({ kind: 'bad', text: 'Chưa đủ Xu để mua hết.' });
        return !buys ? this.open('chart') : buys === 'late' ? undefined : this.cmd({ c: 'shop', goods: buys });
      case 'KeyN': return this.lastFood ? this.eat(this.lastFood) : this.hud.note({ kind: 'info', text: 'Mở túi (Tab) để ăn hoặc uống một món trước đã.' });
      case 'KeyZ': return this.cmd({ c: 'undo' });
      case 'KeyG': {
        if (h.cord('g')) return;
        if (h.hit?.t === 'building' && h.hit.b.kind === 'drum' && bare(this.mirror)) return this.cmd(drum(this, true));
        const it = h.hit?.t === 'item' ? this.mirror.items.get(h.hit.id) : undefined;
        if (it && isCritter(it.kind) && h.tool.t === 'none') return this.cmd({ c: 'feed', item: it.id, mat: 'rice' });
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
        // Whoever drives means the machine under them, wherever they look.
        const own = this.mirror.cons.get(this.riding.on);
        if (own?.anchored) return this.hud.note({ kind: 'info', text: 'Máy này gắn với móng nên lúc nào cũng đứng yên.' });
        const c = own ?? h.nearestMachine(7, (x) => !x.anchored);
        if (!c) return this.hud.note({ kind: 'info', text: 'Không có máy nào gần đây.' });
        this.hud.note({ kind: 'info', text: !c.live ? 'Máy được thả ra.' : own ? 'Đã giữ máy đứng yên. Nhấn ga là chạy tiếp.' : 'Đã giữ máy lại, sửa thoải mái.' });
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
      case 'Space': return this.heave();
      case 'KeyT': {
        // Held down, it lets the rope in hand out.
        if (this.roped) return;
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
        // Held down, it looks from the kite.
        if (kiteBy(this.mirror, this.mirror.you)) return;
        this.emoteNo = this.time - this.emoteAt < 3 ? (this.emoteNo % 4) + 1 : 1;
        this.emoteAt = this.time;
        return this.cmd({ c: 'emote', e: this.emoteNo });
      case 'Enter':
        this.hud.chatter.open(this.keys.touch);
        return this.keys.unlock();
      case 'Escape': return this.open('pause');
    }
  }

  private point(): void {
    if (!myCloth(this.mirror)) this.cmd(pointed(this.mirror, this.terrain, this.view.nodes, this.eye));
  }
  private eat(k: MatId): void {
    this.lastFood = k;
    this.cmd({ c: 'eat', mat: k });
  }
  private leftClick(): void {
    if (this.finale.skip()) return;
    if (this.lens.on) return this.lens.shoot();
    if (myPlace(this.mirror) >= 0 || myCloth(this.mirror)) return this.heave();
    if (myLion(this.mirror)) return this.cmd({ c: 'snap', t: this.mirror.shown });
    const me = this.mirror.players.get(this.mirror.you);
    this.hud.did('Giữ chuột trái', this.offers);
    if (this.rod.press(this.time)) return this.hud.did('Chuột trái', this.offers);
    if (me?.rope) return this.hands.tieTo();
    if (this.hands.building) {
      this.hud.did('Chuột trái', this.hands.tip);
      this.hands.click(false, this.time);
    }
    else if (this.hands.startled(this.time)) return;
    else if (me?.carry || me?.lifting) this.hands.winding = true;
    else this.use();
  }
  /** The key at the rope of the tug of war, or of the stick under the cloth. */
  private heave(): void {
    const c = tugKey(this.mirror, performance.now() / 1000) ?? strike(this.mirror, this.eye.yaw);
    if (c) this.cmd(c);
  }
  private get roped(): boolean | 'line' {
    const rope = this.mirror.players.get(this.mirror.you)?.rope ?? 0;
    return this.mirror.ropes.get(rope)?.line ? 'line' : !!rope;
  }
  /** All keys on offer: those of the rod in the hands, and those of what is under the reticle. */
  private get offers(): Tip | null {
    const { info } = this.rod;
    return info ? { title: '', lines: [], keys: [...info.keys, ...(this.hands.tip?.keys ?? [])] } : this.hands.tip;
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
    if (this.talk.who && (meeting.leads || (!(a && a.c !== 'scoop') && hit?.t !== 'building' && hit?.t !== 'part'))) return this.talk.next();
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
      if (hit.b.kind === 'photowall') {
        turnTo('lens');
        return this.open('orders');
      }
      if (hit.b.kind === 'stall') return this.open('bag');
      if (hit.b.kind === 'drum') return bare(this.mirror) ? this.cmd(drum(this, false)) : this.hud.note({ kind: 'info', text: 'Rảnh cả hai tay thì mới gõ trống được.' });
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
    this.ui.classList.toggle('dark', this.finale.dark(filming, dt));
    if (filming) this.lens.close();
    const looks = this.lens.on;
    this.ui.classList.toggle('lensed', looks);
    keys.drives = !!m.players.get(m.you)?.seated;
    keys.gather(stage.pace.now);
    if (playing) keys.hold(dt);
    if (keys.dx || keys.dy) {
      eye.look(keys.dx, keys.dy * this.settings.tall * (this.settings.flip ? -1 : 1));
      this.lookIdle = 0;
    } else this.lookIdle += dt;
    keys.dx = keys.dy = 0;
    if (keys.wheel) {
      if (looks) this.lens.wheel(keys.wheel);
      else if (hands.raises) {
        // A knock or a key is a step of its own, whatever a pinch has left over.
        const whole = Math.trunc((this.notch = Number.isInteger(keys.wheel) ? keys.wheel : this.notch + keys.wheel));
        if (whole) {
          this.notch -= whole;
          hands.raise(-whole);
          hud.did('Lăn chuột', hands.tip);
        }
      } else eye.wheel(keys.wheel);
      keys.wheel = 0;
    }
    if (keys.pinch) (looks ? this.lens : eye).wheel(keys.pinch);
    keys.pinch = 0;
    hud.root.classList.toggle('pad', keys.scroll.pad && keys.slide !== 'zoom');
    this.sendInput(playing);
    prance.frame(m, keys, playing, (c) => this.cmd(c));
    // A paused solo world stands still.
    if (this.link.online || this.panel !== 'pause') this.link.advance(dt);
    m.frame(dt, this.link.lag, this.link.pull);
    if (this.link.online) this.ahead.frame(m, this.terrain, view.nodes, stage.pace.now / 1000, dt);
    if (playing && !this.facing) this.lookAhead();
    const p = m.players.get(m.you);
    const me = p?.track.p ?? v3(ZONES.home.x, 4, ZONES.home.z);
    const gone = Math.hypot(me.x - this.lastMe.x, me.y - this.lastMe.y, me.z - this.lastMe.z);
    if (gone < 2) this.coach.moved += gone;
    const loose = !!p && (p.glide || p.roll || p.flies || hanging(p));
    outlook.frame(eye, p, this.lookIdle, dt);
    if (blindfold.frame(eye, m, dt)) {
      hands.setTool({ t: 'none' });
      this.talk.close();
      this.lens.close();
    }
    if (dt > 0 && gone < 4) this.pace += ((loose ? gone / dt : 0) - this.pace) * Math.min(1, dt * 5);
    if (p?.glide && this.pace > 3) this.coach.flew = true;
    if (me.x > CANAL.x1 && me.y > 2 && me.z > CANAL.z0 && me.z < CANAL.z1) this.coach.bridged = true;
    if (p?.rope) this.coach.roped = true;
    const was = this.lastMe;
    this.lastMe = { ...me };
    const ride = this.riding.frame(m, !!p?.seated, me, this.lookIdle, keys.held('KeyC'), dt);
    const hook = ride ? hookOf(m, this.terrain, ride.con) : null;
    eye.heed = hook && ride!.con.anchored ? hook.at : meeting.frame(eye, p, this.talk.who, this.mode === 'menu', dt) ?? side.frame(eye, m, this.lookIdle, dt);
    if (this.mode === 'menu') eye.circle(this.terrain, me, this.time, this.menuBox ? this.menuBox.offsetLeft + this.menuBox.offsetWidth : 0);
    else (eye.diving = !!p && (p.dive || p.rides)), eye.update(m, this.terrain, view.nodes, me, dt, ride ? ride.size : p?.flies ? 3.2 : myLion(m) ? 1.4 : meeting.extra ?? (eye.heed ? STEP_BACK : 0), ride?.con.id ?? 0, ride ? this.riding.speed : this.pace * 1.25, hands.building && hands.tool.t !== 'rope');
    if (filming) this.finale.film(stage.camera, eye);
    eye.borrow(playing && !looks && keys.held('KeyV') ? aloft(m) : null, dt);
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
      if ((keys.held('KeyE') || (keys.left && !hands.building && !this.rod.on)) && a && (a.c === 'mine' || a.c === 'scoop') && this.time - this.useAt > 0.34) {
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
    this.rod.frame(playing && !looks, keys.left, hands.own, this.time, dt);
    const wiring = hands.tool.t === 'wire' || (hands.tool.t === 'part' && selfWired(hands.tool.kind));
    const wires = wiring ? hands.nearestMachine(8, (c) => hands.tool.t === 'wire' || !c.anchored) ?? undefined : undefined;
    this.riding.drop = ride && playing ? below(m, this.terrain, ride.con, hook) : null;
    this.talk.frame(m, me, dt, playing, this.keys.touch);
    const who = this.talk.who?.name ?? '';
    hud.talking = view.folk.talking = who;
    const tip = !playing || looks || (who && (meeting.leads || !hands.hit || hands.hit.t === 'person' || hands.hit.t === 'ground')) ? null : hands.tip;
    view.frame(m, dt, this.time, filming ? stage.camera.position : eye.pos, { ghosts: hands.ghosts, frame: hands.frame, spot: hands.spot, arrow: hands.arrow, land: hands.land, arc: this.rod.path.length ? this.rod.path : hands.arc, rod: this.rod.own, ride: ride?.con.id, through: filming || looks || this.mode !== 'play' ? undefined : eye.through, below: looks ? null : this.riding.drop, pings: looks ? [] : hud.lights(m), posing: looks, face: this.lens.self ? eye.yaw + Math.PI : meeting.face, target: !looks && !hands.building && hands.hit?.t === 'item' ? hands.hit.id : 0, wires, from: hands.wiring.from?.part, ends: hands.wiring.ends, loose: hands.wiring.loose, hideMe: this.mode === 'play' && eye.inside && !filming, yaw: eye.yaw });
    this.sea.update(stage.sky.state, stage.camera.position, this.time, dt);
    const t = m.town;
    if (this.keys.touch) this.touch.unread(hud.chatter.unread);
    if (this.keys.touch) this.touch.frame(playing && !hud.chatter.on, looks ? this.lens.pads : ride ? helm(ride.con, ride.part).more : who && !tip ? [['E', this.talk.label]] : [...this.rod.pads, ...(this.hands.tip?.keys ?? [])].filter(([, x]) => x !== 'Thu dây'), !!ride, m.players.size > 1, ride ? helm(ride.con, ride.part).pads : myPlace(m) >= 0 ? ['', 'HÒ DÔ'] : myCloth(m) ? ['', 'ĐẬP'] : myLion(m) ? [myLion(m)!.tail ? '' : 'Đứng vai', 'Nhún'] : p?.swim || p?.rides ? ['Lặn', 'Ngoi'] : p?.rope ? (!hanging(p) ? [this.roped === 'line' ? 'Thu dây' : 'Kéo', 'Nhảy'] : m.ropes.get(p.rope)?.b ? ['Phanh', 'Leo'] : ['Tụt', 'Leo']) : undefined);
    if (this.mode === 'play' && t) {
      hud.setBar(this.bar, hands.tool, t.bag, t.sandbox);
      hud.coach(this.coach.say(m, this.bar, this.time, { tool: hands.tool, pulls: !!hands.pull, ride: ride?.con }), this.coach);
      if (hands.asks(this.coach, this.time)) hud.note({ kind: 'info', text: 'Chỗ này không cần bản vẽ nữa, đã cất.' });
      hud.check.frame(playing && !ride ? hands.bench() : null, t.orders.some((o) => o.from));
      hud.angling = this.rod.info;
      hud.breath.frame(m, this.terrain.at(me.x, me.z), playing && !ride, this.keys.touch);
      hud.frame(m, stage.camera, me, tip, hands.mark, (!!hands.action && !hands.mark) || (hands.building && !!hands.ghosts.length && !hands.tip?.bad), ride ? { ...ride, speed: this.riding.speed, hook, drop: this.riding.drop } : null, ride ? this.terrain.ground(me.x, me.y, me.z) : 0, playing, dt);
    }
    hud.chatter.frame({ m, cam: stage.camera, own: playing && !eye.inside && !hands.building, touch: this.keys.touch, walls: hud.walls, dt });
    this.lens.frame(m, dt);
    this.dress(p?.hat);
    this.hear(me, ride, dt);
    if (this.finale.step(dt, eye.pos, view.fx, this.sound) && !this.panel) this.open('ending');
    if (this.panel !== 'pause') this.shells.frame(this.hour, eye.pos, view.fx, (at) => this.sound.bang(at), dt);
  }

  private sendInput(playing: boolean): void {
    // With the camera turned round, forward is still where the bean was going, not where the lens looks.
    const yaw = this.eye.yaw + (this.lens.self ? Math.PI : 0);
    const input = steer(this.keys, playing, { yaw, pitch: this.eye.pitch }, this.hands.tool.t, this.roped, !!this.mirror.players.get(this.mirror.you)?.lamp);
    this.ahead.say(this.link, input, this.stage.pace.now / 1000);
  }

  /** Speed under a lantern or as a ball, m/s. */
  private pace = 0;

  private hear(me: Vec, ride: { con: ConView } | null, dt: number): void {
    const power = ride ? strain(ride.con) : 0;
    const shore = clamp(1 - (this.terrain.at(me.x, me.z) - 0.5) / 3.5, 0, 1) * clamp(1 - me.y / 25, 0, 1);
    this.sound.frame({ ear: this.eye.pos, yaw: this.eye.yaw, place: placeAt(me), seaside: shore, height: me.y, power, speed: Math.max(this.riding.speed, this.pace), night: this.stage.sky.state.night, fire: fireness(me.x, me.z), cold: coldness(me.x, me.z), wash: washOf(this.mirror, ride?.con, me, this.terrain.at(me.x, me.z), this.riding.speed), breath: this.eye.diving ? this.mirror.me.air / this.mirror.me.lung : null, ...this.view.seasons.heard(me), land: this.terrain });
    this.sound.reels(this.mirror, dt, this.view.kites.singing);
    this.sound.drum(this.view.folk.drummer, this.mirror.shown);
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

  /** Parts for a job go to the first quick slots; what was there moves on, as far as there is room. */
  private lineUp(kinds: readonly PartKind[]): void {
    this.bar = [...kinds, ...this.bar.filter((k) => k && !kinds.includes(k)), ...Array<null>(9).fill(null)].slice(0, 9);
    saveBar(this.bar);
    this.hud.note({ kind: 'good', text: `Đã xếp ${kinds.length} linh kiện vào ô nhanh, từ phím 1.` });
  }
  render(): void {
    this.stage.scene.render();
    this.lens.develop(this.mirror);
  }
  get hour(): number {
    return hourAt(this.mirror.shown);
  }
}
