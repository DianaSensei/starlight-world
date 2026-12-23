import type { Mirror } from '@starlight/net';
import { clamp, FINDS, findOf, hourAt, PLACE_NAMES, type Snap, type Terrain } from '@starlight/sim';
import type { Stage } from '../gfx/stage';
import { el, fill, icon, kbd, show, text } from '../ui/dom';
import type { WorldView } from '../view/world';
import { count, keep, ROOM } from './album';
import type { Eye } from './camera';
import { placeAt } from './music';
import { slope, subjects } from './subjects';

/** Pictures are this wide, pixels, and three to two. */
const WIDE = 1200;
const TALL = 800;
/** The shutter needs this long before it opens again, s. */
const REST = 0.65;
const HINTS: readonly [string, string][] = [['Chuột trái', 'Chụp'], ['Lăn chuột', 'Phóng'], ['R', 'Tự chụp'], ['V', 'Tạo dáng'], ['O', 'Cất máy']];
/** The same on glass; the wheel becomes two buttons. */
const PADS: [string, string][] = [['Chuột trái', 'Chụp'], ['Lăn chuột', 'Gần/Xa'], ['R', 'Quay máy'], ['V', 'Tạo dáng'], ['O', 'Cất máy']];

/** The camera in the bean's pocket: looks through a finder, tells when something is worth it, and keeps what it took. */
export class Lens {
  on = false;
  /** Turned round, at arm's length: the bean is in the picture itself. */
  self = false;
  private readonly note = el('div.worth');
  private readonly power = el('b.num');
  private readonly box = el('div.finder', el('i'), el('i'), el('i'), el('i'), this.power, this.note);
  private readonly white = el('div.white');
  private readonly print = el('div.print', { hidden: true });
  readonly root = el('div.lens', { hidden: true }, this.box, el('div.row.lens-keys', ...HINTS.map(([k, t]) => el('span', kbd(k), t))), this.white, this.print);
  private zoomWas = 4.2;
  private want = false;
  private rest = 0;
  private lookT = 0;
  private printT = 0;
  private of: Snap[] = [];
  private url = '';
  onShot: (of: Snap[]) => void = () => {};
  onTrouble: (text: string) => void = () => {};

  constructor(private readonly eye: Eye, private readonly stage: Stage, private readonly view: WorldView, private readonly terrain: Terrain) {
    count().catch(() => 0);
  }

  get pads(): [string, string][] {
    return PADS;
  }
  open(): void {
    if (this.on) return;
    this.on = true;
    this.zoomWas = this.eye.zoom;
    this.turn(false);
    show(this.root, true);
    show(this.print, false);
  }
  close(): void {
    if (!this.on) return;
    const { eye } = this;
    if (this.self) eye.yaw += Math.PI;
    this.on = this.self = eye.self = this.want = false;
    eye.tele = 1;
    eye.zoom = this.zoomWas;
    show(this.root, false);
  }
  /** Turns the camera round to its owner and back. */
  flip(): void {
    this.eye.yaw += Math.PI;
    this.eye.pitch = this.self ? 0 : -0.1;
    this.turn(!this.self);
  }
  private turn(self: boolean): void {
    this.self = this.eye.self = self;
    this.eye.tele = 1;
    this.eye.zoom = self ? 2.4 : 0;
    this.lookT = 0;
  }
  wheel(d: number): void {
    // Held at arm's length it only gets a longer arm.
    if (this.self) this.eye.zoom = clamp(this.eye.zoom + d * 0.35, 1.5, 5);
    else this.eye.tele = clamp(this.eye.tele * Math.pow(1.22, -d), 0.8, 7);
  }
  shoot(): void {
    if (this.on && this.rest <= 0) this.want = true;
  }

  frame(m: Mirror, dt: number): void {
    this.rest -= dt;
    if (this.printT > 0 && (this.printT -= dt) <= 0) show(this.print, false);
    if (!this.on || (this.lookT -= dt) > 0) return;
    this.lookT = 0.2;
    this.of = this.seen(m);
    text(this.power, this.self ? 'Tự chụp' : `${this.eye.tele.toFixed(1).replace('.', ',')}×`);
    // A name only for what the town knows already; the rest stays a promise.
    const fresh = this.of.filter((k) => !m.town?.found.includes(`snap_${k}`));
    this.box.classList.toggle('good', this.of.length > 0);
    this.box.classList.toggle('new', fresh.length > 0);
    text(this.note, fresh.length ? 'Cảnh này đáng chụp lắm!' : this.of.map((k) => findOf(`snap_${k}`)!.name).join(', '));
  }
  /** The part of the canvas inside the finder, pixels. */
  private cut(): { x: number; y: number; w: number; h: number; all: number } {
    const c = this.stage.engine.getRenderingCanvas()!;
    const [a, b] = [c.getBoundingClientRect(), this.box.getBoundingClientRect()];
    const k = c.height / a.height;
    return { x: (b.left - a.left) * k, y: (b.top - a.top) * k, w: b.width * k, h: b.height * k, all: c.height };
  }
  private seen(m: Mirror): Snap[] {
    const { stage, view, eye } = this;
    const { h, w, all } = this.cut();
    const tall = (slope(stage.camera.fov) * h) / all;
    const { dir, night } = stage.sky.state;
    return subjects({ m, terrain: this.terrain, nodes: view.nodes, drawn: (n) => view.places(n), eye: eye.pos, dir: eye.dir, tall, wide: (tall * w) / h, self: this.self, light: { x: dir.x, y: dir.y, z: dir.z }, night });
  }

  /** Right after the picture on the screen is drawn: only then can it be copied. */
  develop(m: Mirror): void {
    if (!this.want) return;
    this.want = false;
    this.rest = REST;
    const { x, y, w, h } = this.cut();
    const pic = el<'canvas'>('canvas', { width: WIDE, height: TALL });
    const g = pic.getContext('2d');
    const me = m.players.get(m.you);
    if (!g || !me) return;
    g.imageSmoothingQuality = 'high';
    g.drawImage(this.stage.engine.getRenderingCanvas()!, x, y, w, h, 0, 0, WIDE, TALL);
    const of = this.seen(m);
    const fresh = of.some((k) => !m.town?.found.includes(`snap_${k}`));
    const place = placeAt(me.track.p);
    const hour = hourAt(m.shown);
    const where = `${me.dive ? 'Dưới biển' : place === 'sea' ? 'Ngoài khơi' : PLACE_NAMES[place] ?? 'Phố Đậu'}, ${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')}`;
    const who = [...m.players.values()].filter((p) => (p.id === m.you ? this.self : of.includes('pals'))).map((p) => p.name);
    this.onShot(of);
    this.white.getAnimations().forEach((a) => a.cancel());
    this.white.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 260, easing: 'ease-out' });
    pic.toBlob((blob) => {
      if (!blob) return;
      URL.revokeObjectURL(this.url);
      this.url = URL.createObjectURL(blob);
      const names = of.map((k) => FINDS.find((f) => f.id === `snap_${k}`)!);
      fill(this.print, el<'img'>('img', { src: this.url, alt: '' }), el('p', where), fresh ? icon(names[0].icon) : null);
      show(this.print, true);
      this.printT = 3;
      keep({ at: Date.now(), where, who, of, blob }).catch(() => this.onTrouble(`Trình duyệt không cho cất ảnh, album giữ được tối đa ${ROOM} tấm khi có chỗ.`));
    }, 'image/jpeg', 0.88);
  }
}
