import type { ConView, Mirror } from '@starlight/net';
import { CELL, cargoDef, partDef, qConj, rotate, sub, type CargoKind, type PartKind, type Vec } from '@starlight/sim';
import { partPose } from '../view/machines';
import { el, fill, icon, kbd, show, text } from './dom';

const FLYERS: readonly PartKind[] = ['fan', 'rocket', 'balloon'];
const MOVERS: readonly PartKind[] = ['piston', 'hinge', 'rotor', 'clamp'];
/** Goods this close to losing their worth are painted as a warning, °C. */
const CLOSE = 8;

/** What stops the driver, most pressing first. */
function trouble(c: ConView): string {
  if (c.served < 0.95 && c.demand > 5) return `Thiếu điện, chỉ đủ ${Math.round(c.served * 100)}%`;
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
  private readonly fill = el('i');
  private readonly power = el('span.num');
  private readonly high = el('span.num');
  private readonly highBox = el('div.high', this.high, el('span.soft', 'm cao'));
  private readonly load = el('div.load');
  private readonly alarm = el('div.alarm', { hidden: true });
  private readonly keys = el('div.menu-keys');
  private con = -1;
  private rev = -1;
  private flies = false;
  private cap = 0;
  private draw = 0;
  private wait = 0;
  private loadKey = '';

  constructor() {
    this.root.append(this.alarm, el('div.dash', el('div.speed', this.speed, el('span.soft', 'km/h')), el('div.fuel', el('div.meter', this.fill), this.power), this.highBox, this.load), this.keys);
  }

  /** `fresh`: the player has not driven much yet, so the keys are shown. */
  frame(m: Mirror, seat: { con: ConView; speed: number } | null, me: Vec, ground: number, fresh: boolean, dt: number): void {
    show(this.root, !!seat);
    if (!seat) {
      this.con = -1;
      return;
    }
    const c = seat.con;
    if (c.id !== this.con || c.rev !== this.rev) {
      this.con = c.id;
      this.rev = c.rev;
      this.draw = c.demand;
      this.wait = 0;
      this.cap = c.parts.reduce((s, p) => s + (partDef(p.kind).store ?? 0), 0);
      this.flies = c.parts.some((p) => FLYERS.includes(p.kind));
      const moves = c.parts.some((p) => MOVERS.includes(p.kind) && c.wires.some((w) => w.b === p.id));
      const keys: [string, string][] = [['W A S D', 'Lái'], ...(this.flies ? [['Space', 'Lên'], ['C', 'Xuống']] : moves ? [['Space', 'Kích máy']] : []) as [string, string][], ['E', 'Rời ghế']];
      fill(this.keys, ...keys.map(([k, x]) => el('span', kbd(k), x)));
      show(this.highBox, this.flies);
    }
    show(this.keys, fresh);
    text(this.speed, (seat.speed * 3.6).toFixed(0));
    if (this.flies) text(this.high, Math.max(0, me.y - ground).toFixed(0));
    const share = this.cap ? Math.min(1, c.stored / this.cap) : c.served;
    this.fill.style.transform = `scaleX(${share.toFixed(3)})`;
    this.fill.classList.toggle('low', share < 0.2);
    this.draw += (c.demand - this.draw) * Math.min(1, dt / 3);
    const mins = this.cap && this.draw > 30 ? (c.stored / this.draw) * 60 : 99;
    text(this.power, this.cap ? `${Math.round(share * 100)}%${mins < 20 ? `, còn ${Math.max(1, Math.round(mins))} phút` : ''}` : `${Math.round(c.demand)}/${Math.round(c.supply)} W`);
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.25;
    const bad = trouble(c);
    show(this.alarm, !!bad);
    text(this.alarm, bad);
    const load = aboard(m, c);
    const key = JSON.stringify(load.map((l) => [l.kind, l.n, l.state, l.temp?.toFixed(0)]));
    if (key === this.loadKey) return;
    this.loadKey = key;
    show(this.load, load.length > 0);
    fill(this.load, ...load.map((l) => el(`div.item.num${l.state}`, { title: cargoDef(l.kind).name }, icon(`c_${l.kind}`), el('b', `×${l.n}`), l.temp !== undefined && `${l.temp.toFixed(0)}°`)));
  }
}
