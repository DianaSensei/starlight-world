import type { ConView, Mirror } from '@starlight/net';
import { CELL, cargoDef, frontOf, partDef, qConj, rotate, sub, trimOf, wind, type CargoKind, type PartKind, type Vec } from '@starlight/sim';
import { helm, type Below, type Hook } from '../play/pilot';
import { partPose } from '../view/machines';
import { el, fill, icon, kbd, show, text } from './dom';

const FLYERS: readonly PartKind[] = ['fan', 'rocket', 'balloon'];
/** A winch can hardly take up more than this, kg. */
const HEAVY = 145;
/** What the keys of a machine with moving arms do is shown for so long each time, s. */
const TOLD = 14;
/** Goods this close to losing their worth are painted as a warning, °C. */
const CLOSE = 8;

/** Wind over a machine: its speed, and the way it goes, radians to the right of the bow. */
export function breeze(m: Mirror, c: ConView, me: Vec): { speed: number; to: number } | null {
  const sail = c.parts.find((p) => p.kind === 'sail');
  const b = sail && c.bodies.get(sail.g);
  if (!b) return null;
  const f = rotate(b.q, frontOf(c.parts, sail));
  const w = wind(me.x, me.y + 1, me.z, m.shown, m.sky);
  return { speed: w.speed, to: Math.atan2(w.z * f.x - w.x * f.z, w.x * f.x + w.z * f.z) };
}
/** Closer to the wind than this a sail only flaps, radians. */
export const IRONS = 2.45;

/** The machine somebody drives, and from which seat. */
export interface Drive {
  con: ConView;
  part: number;
  speed: number;
  /** The rope on its winch, and the spot below what hangs there. */
  hook: Hook | null;
  drop: Below | null;
}
/** What stops the driver, most pressing first. */
function trouble(c: ConView, air: { to: number } | null, speed: number, pull: number): string {
  if (air && Math.abs(air.to) > IRONS && speed < 1.2 && c.parts.some((p) => p.kind === 'sail' && trimOf(c.effort.get(p.id) ?? 0).open > 0.6)) return `Gió thổi ngược mũi. Giữ ${air.to > 0 ? 'A' : 'D'} để quay thuyền, đi xiên rồi vòng lại.`;
  if (c.served < 0.95 && c.demand > 40) return `Thiếu điện, chỉ đủ ${Math.round(c.served * 100)}%`;
  if (pull >= HEAVY && c.parts.some((p) => p.kind === 'winch' && (c.effort.get(p.id) ?? 0) > 0)) return 'Tời kéo hết sức rồi. Gắn ròng rọc lên món hàng rồi luồn dây về cần thì nhẹ đi một nửa.';
  const props = c.parts.filter((p) => p.kind === 'prop');
  if (props.length && !c.parts.some((p) => p.kind === 'motor' || p.kind === 'fan' || p.kind === 'rocket') && props.every((p) => partPose(c, p).p.y > 0.1)) return 'Chân vịt chưa chạm nước nên chưa đẩy được. Dựng thuyền ngay trên mặt nước.';
  return '';
}
interface Load {
  kind: CargoKind;
  n: number;
  /** The one that is worst off. */
  temp?: number;
  state: '' | '.warn' | '.bad';
}
/** Goods on, in and under a machine, whatever holds them there. */
export function aboard(m: Mirror, c: ConView): Load[] {
  const xs = c.parts.map((p) => p.x);
  const ys = c.parts.map((p) => p.y);
  const zs = c.parts.map((p) => p.z);
  const lo = { x: Math.min(...xs) - 1.8, y: Math.min(...ys) - 2.4, z: Math.min(...zs) - 1.8 };
  const hi = { x: Math.max(...xs) + 1.8, y: Math.max(...ys) + 2.6, z: Math.max(...zs) + 1.8 };
  const g = c.bodies.get(c.parts.find((p) => p.kind === 'seat')?.g ?? c.parts[0].g);
  const out = new Map<CargoKind, Load>();
  if (!g) return [];
  for (const it of m.items.values()) {
    const l = rotate(qConj(g.q), sub(it.track.p, g.p));
    if (l.x < lo.x * CELL || l.y < lo.y * CELL || l.z < lo.z * CELL || l.x > hi.x * CELL || l.y > hi.y * CELL || l.z > hi.z * CELL) continue;
    const kind = it.kind as CargoKind;
    const d = cargoDef(kind);
    const o: Load = out.get(kind) ?? { kind, n: 0, state: '' };
    o.n++;
    // How far it still is from being refused.
    const left = Math.min(d.min === undefined ? 1e9 : it.temp - d.min, d.max === undefined ? 1e9 : d.max - it.temp);
    if (d.min !== undefined || (d.max !== undefined && kind !== 'star')) o.temp = o.temp === undefined ? it.temp : d.min !== undefined ? Math.min(o.temp, it.temp) : Math.max(o.temp, it.temp);
    if (it.broken || left < 0) o.state = '.bad';
    else if (left < CLOSE && !o.state) o.state = '.warn';
    out.set(kind, o);
  }
  return [...out.values()];
}

/** Speed, charge and goods of the machine being driven, at the foot of the screen in place of the quick slots. */
export class Gauge {
  readonly root = el('div.gauge', { hidden: true });
  private readonly speed = el('span.big.num');
  private readonly speedBox = el('div.speed', this.speed, el('span.soft', 'km/h'));
  private readonly hook = el('span.big.num');
  private readonly hookBox = el('div.speed', this.hook, el('span.soft', 'kg trên dây'));
  private readonly fill = el('i');
  private readonly power = el('span.num');
  private readonly tank = el('div.fuel', el('div.meter', this.fill), this.power);
  private readonly high = el('span.num');
  private readonly highBox = el('div.high', this.high, el('span.soft', 'm cao'));
  private readonly vane = el('i');
  private readonly blow = el('span.num');
  private readonly air = el('div.air', { title: 'Hướng gió so với mũi thuyền' }, el('div.rose', this.vane), this.blow);
  private readonly load = el('div.load');
  private readonly alarm = el('div.alarm', { hidden: true });
  private readonly keys = el('div.menu-keys');
  private con = -1;
  private rev = -1;
  private flies = false;
  private cap = 0;
  private draw = 0;
  private wait = 0;
  private sat = 0;
  private pull = 0;
  private loadKey = '';

  constructor() {
    this.root.append(this.alarm, el('div.dash', this.speedBox, this.hookBox, this.tank, this.highBox, this.air, this.load), this.keys);
  }

  /** `fresh`: the player has not driven much yet, so the keys are shown. */
  frame(m: Mirror, seat: Drive | null, me: Vec, ground: number, fresh: boolean, dt: number): void {
    show(this.root, !!seat);
    if (!seat) {
      this.con = -1;
      return;
    }
    const c = seat.con;
    const wheel = helm(c, seat.part);
    if (c.id !== this.con || c.rev !== this.rev) {
      this.con = c.id;
      this.rev = c.rev;
      this.draw = c.demand;
      this.wait = 0;
      this.cap = c.parts.reduce((s, p) => s + (partDef(p.kind).store ?? 0), 0);
      this.flies = c.parts.some((p) => FLYERS.includes(p.kind));
      this.sat = 0;
      fill(this.keys, ...[...wheel.keys, ['E', 'Rời ghế']].map(([k, x]) => el('span', kbd(k), x)));
    }
    show(this.keys, fresh || (wheel.special && (this.sat += dt) < TOLD));
    show(this.speedBox, !c.anchored);
    text(this.speed, (seat.speed * 3.6).toFixed(0));
    const { hook } = seat;
    show(this.hookBox, !!hook);
    // A load that swings pulls now more, now less.
    this.pull += ((hook?.kg ?? 0) - this.pull) * Math.min(1, dt * 2.5);
    text(this.hook, String(Math.round(this.pull / 5) * 5));
    const hangs = !!hook && !this.flies;
    show(this.highBox, this.flies || hangs);
    text(this.high, hangs ? (seat.drop ? seat.drop.from.y - seat.drop.foot.y : 0).toFixed(1).replace('.', ',') : Math.max(0, me.y - ground).toFixed(0));
    const air = breeze(m, c, me);
    show(this.air, !!air);
    if (air) {
      this.vane.style.transform = `rotate(${air.to.toFixed(2)}rad)`;
      this.air.classList.toggle('ahead', Math.abs(air.to) > IRONS);
      text(this.blow, `${air.speed.toFixed(0)} m/s`);
    }
    show(this.tank, !!this.cap || (c.demand > 40 && !hangs));
    const share = this.cap ? Math.min(1, c.stored / this.cap) : c.served;
    this.fill.style.transform = `scaleX(${share.toFixed(3)})`;
    this.fill.classList.toggle('low', share < 0.2);
    this.draw += (c.demand - this.draw) * Math.min(1, dt / 3);
    const mins = this.cap && this.draw > 30 ? (c.stored / this.draw) * 60 : 99;
    text(this.power, this.cap ? `${Math.round(share * 100)}%${mins < 20 ? `, còn ${Math.max(1, Math.round(mins))} phút` : ''}` : `${Math.round(c.demand)}/${Math.round(c.supply)} W`);
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.25;
    const bad = trouble(c, air, seat.speed, hook?.kg ?? 0);
    show(this.alarm, !!bad);
    text(this.alarm, bad);
    const load = c.anchored ? [] : aboard(m, c);
    const key = JSON.stringify(load.map((l) => [l.kind, l.n, l.state, l.temp?.toFixed(0)]));
    if (key === this.loadKey) return;
    this.loadKey = key;
    show(this.load, load.length > 0);
    fill(this.load, ...load.map((l) => el(`div.item.num${l.state}`, { title: cargoDef(l.kind).name }, icon(`c_${l.kind}`), el('b', `×${l.n}`), l.temp !== undefined && `${l.temp.toFixed(0)}°`)));
  }
}
