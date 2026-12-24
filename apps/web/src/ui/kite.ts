import type { Camera } from '@babylonjs/core/Cameras/camera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mirror } from '@starlight/net';
import { cargoDef, dist, isKite, type CargoKind, type Vec } from '@starlight/sim';
import { flightOf, type Flight } from '../play/kiting';
import { kitesOf, lineRow } from '../view/flying';
import { el, fill, kbd, show, text } from './dom';
import type { Tag } from './hud';

/** A piece of advice stays to be read for so long, s, unless it gets dangerous. */
const STAYS = 1.4;
/** The line has been coming in until so long ago, s. */
const WINDS = 0.5;

/** The kite on the line in the own hands, at the foot of the screen: how high it is, how hard it pulls, where the wind goes, and what to do about it. */
export class KiteBox {
  readonly root = el('div.gauge.kitebox', { hidden: true });
  private readonly say = el('div.alarm');
  private readonly high = el('span.big.num');
  private readonly highBox = el('div.speed', this.high, el('span.soft', 'm cao'));
  private readonly bar = el('i');
  private readonly line = el('span.num');
  private readonly pullBox = el('div.fuel', el('div.meter.pull', this.bar), this.line);
  private readonly vane = el('i');
  private readonly blow = el('span.num');
  private readonly air = el('div.air', { title: 'Gió thổi về phía mũi tên' }, el('div.rose', this.vane), this.blow);
  private readonly keys = el('div.menu-keys');
  private keyRow = '';
  private last: Flight | null = null;
  private since = 0;
  private pull = 0;
  /** The kite that was in the own hands last, how much of its line was out, m, and how long ago that got shorter, s. */
  private own = 0;
  private out = 0;
  private wound = 9;

  constructor() {
    this.root.append(this.say, el('div.dash', this.highBox, this.pullBox, this.air), this.keys);
  }

  /** `keys`: what hands can do, for those who have not learned it yet. True while the box is there. */
  frame(m: Mirror, cam: Camera, on: boolean, keys: readonly [string, string][], dt: number): boolean {
    const look = cam.getDirection(Vector3.Backward());
    const f = on ? flightOf(m, Math.atan2(look.x, look.z), this.wound < WINDS) : null;
    show(this.root, !!f);
    if (!f) {
      this.last = null;
      return false;
    }
    this.own = f.id;
    this.wound = f.line > 0 && f.line < this.out - 0.01 ? 0 : this.wound + dt;
    this.out = f.line;
    this.since += dt;
    if (!this.last || this.last.tone !== f.tone || this.since > STAYS) {
      if (this.last?.say !== f.say) this.since = 0;
      this.last = f;
      text(this.say, f.say);
      this.say.className = `alarm${f.tone === 'bad' ? '' : f.tone === 'good' ? ' fine' : ' calm'}`;
    }
    show(this.highBox, !f.arms);
    show(this.pullBox, f.line > 0);
    text(this.high, f.high.toFixed(0));
    text(this.line, `${f.line.toFixed(0)} m dây`);
    this.pull += (f.pull - this.pull) * Math.min(1, dt * 9);
    this.bar.style.transform = `scaleX(${Math.min(1, this.pull).toFixed(3)})`;
    this.bar.className = this.pull > 0.86 ? 'low' : this.pull > 0.62 ? 'mid' : '';
    // To the right of the way one looks.
    const [x, z] = [look.x, look.z];
    this.vane.style.transform = `rotate(${Math.atan2(f.wind.z * x - f.wind.x * z, f.wind.x * x + f.wind.z * z).toFixed(2)}rad)`;
    text(this.blow, `${f.wind.speed.toFixed(0)} m/s`);
    const row = JSON.stringify(keys);
    if (row === this.keyRow) return true;
    this.keyRow = row;
    show(this.keys, keys.length > 0);
    fill(this.keys, ...keys.map(([k, x]) => el('span', kbd(k), x)));
    return true;
  }

  /** The way to a kite that has got away: to its reel while that runs over the grass, to itself once the line has torn. */
  tags(m: Mirror, me: Vec): Tag[] {
    const it = this.own ? m.items.get(this.own) : undefined;
    if (!it || !isKite(it.kind)) {
      this.own = 0;
      return [];
    }
    const k = kitesOf(m).find((x) => x.id === this.own)!;
    if (k.who || k.held) {
      if (k.who !== m.you && k.held !== m.you) this.own = 0;
      return [];
    }
    const b = lineRow(m, this.own)?.b;
    const reel = b?.k === 'item' ? m.items.get(b.id) : undefined;
    if (b && reel?.kind !== 'spool') return [];
    const p = reel?.track.p ?? k.p;
    return [{ cls: 'from', text: `${reel ? 'Cuộn dây' : cargoDef(it.kind as CargoKind).name} ${dist(p, me).toFixed(0)} m`, p: { x: p.x, y: p.y + 0.8, z: p.z }, edge: true }];
  }
}
