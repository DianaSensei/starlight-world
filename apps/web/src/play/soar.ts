import { v3, type Vec } from '@starlight/sim';
import { signAt, type Aid } from './bridge';

/** A place to fly to, as the trip there needs it: the ring, how high over that one flies and from what height on one is down, m, and how far out it has rock over the head of whoever climbs. */
export interface Aloft {
  name: string;
  /** Moves with what lies there. */
  ring: Vec;
  r: number;
  over: number;
  down: number;
  /** So far from its middle one climbs past its rim, m. */
  clear: number;
  middle: Vec;
  /** What is down there, and what is said once the machine is right over it. */
  on?: string;
  then?: string;
}
/** Once up there it may sink by so much before it is told to climb again, m. */
const SAGS = 3;
/** Slower than this it hovers, m/s; nearer to the ring than this it is worth creeping there, m. */
const HOVERS = 1.6;
const CREEPS = 5;
/** What the gyro needs to stop a machine once nobody pushes the stick, m: it leans over first, and then no further than it can carry itself. */
export const glide = (v: number): number => 0.35 * v + (v * v) / 7.5;
/** How long it takes to read that one is to let go and to do it, s, and what that is worth at most, m. */
const READS = 0.8;
const EARLY = 2.5;
/** Above so much ground a machine is clear of what grows there, m. */
const FREE = 5;
/** Coming down it may drift out of the ring by so much and is brought back as low as it is, m. */
const DRIFTS = 3;

/** What the pilot does next on the way to a ring up there. Remembers whether the height has been reached, so nothing flickers around it. */
export class Soar {
  private high = false;
  /** It has been told to let go, until it hovers. */
  private stops = false;
  private creeps = false;
  /** It hovers right over the ring, until it has left that. */
  private right = false;
  private was: { p: Vec; t: number; v: number } | null = null;

  constructor(private readonly to: Aloft) {}

  /** `has`: what is said first about the goods; `air`: how far the machine is above the ground, m; `t`: now, s. */
  next(p: Vec, air: number, t: number, touch: boolean, has: Aid['line'], arrive: string): Aid {
    const { name, ring, r, over, down: low, middle, clear, on = 'vòng sáng', then = ' để hạ từ từ, gần tới đất máy tự chậm lại.' } = this.to;
    const far = Math.hypot(ring.x - p.x, ring.z - p.z);
    const top = ring.y + over;
    const v = this.speed(p, t);
    this.high = (p.y > top && air > FREE) || (this.high && (p.y > top - SAGS || far < r + DRIFTS) && air > FREE / 2);
    const up: Aid['line'] = touch ? ['Giữ nút Lên'] : ['Giữ ', ['Space']];
    const down: Aid['line'] = touch ? ['Giữ nút Xuống'] : ['Giữ ', ['C']];
    this.right = p.y > ring.y && (this.right ? far < r : far < r * 0.75 && v < HOVERS);
    if (this.right) {
      if (air < low) return { line: [...has, arrive] };
      return { sign: signAt('Hạ xuống đây', ring.x, ring.y + 1.2, ring.z), line: [...has, `Ngay trên ${on} rồi. `, ...down, then] };
    }
    if (!this.high) {
      const [x, z] = [p.x - middle.x, p.z - middle.z];
      const out = Math.hypot(x, z);
      // Its belly is rock.
      if (out < clear && p.y < ring.y) {
        const k = (clear + 4) / Math.max(out, 0.1);
        return { sign: signAt('Ra khỏi gầm đảo', middle.x + x * k, p.y, middle.z + z * k), line: [`Đang ở ngay dưới ${name}, bay lên là đụng đá. Bay ra chỗ có nhãn vàng rồi hãy lên.`] };
      }
      const left = Math.max(5, Math.ceil(Math.max(top - p.y, FREE - air) / 5) * 5);
      return { sign: signAt(name, ring.x, top, ring.z), line: [...has, ...up, ` để bay lên, còn chừng ${left} m nữa là đủ cao để sang ${name}.`] };
    }
    // Whoever comes in at speed stops first, and creeps after that.
    this.creeps = far < CREEPS + r && (this.creeps || v < HOVERS);
    this.stops = v > HOVERS && (this.stops || far < glide(v) + r / 2 + (this.creeps ? 0 : Math.min(EARLY, v * READS)) || (!this.creeps && v > HOVERS * 2 && far < CREEPS + r));
    const at = (text: string): Aid['sign'] => signAt(text, ring.x, ring.y + 2, ring.z);
    if (this.stops) return { sign: at('Buông tay ra'), line: [...has, touch ? 'Thả cần lái ra' : 'Buông hết phím ra', ', máy tự hãm lại. Nó còn trôi một đoạn mới dừng.'] };
    if (far < CREEPS + r) return { sign: at('Nhích tới đây'), line: [...has, ...(touch ? ['Đẩy nhẹ cần lái'] : ['Bấm ', ['W'], ' từng cái ngắn']) as Aid['line'], `, nhích tới ngay trên ${on}.`] };
    return { sign: at('Bay tới đây'), line: [...has, ...(touch ? ['Đủ cao rồi, buông nút Lên. Đẩy cần lái'] : ['Đủ cao rồi, buông ', ['Space'], '. Giữ ', ['W']]) as Aid['line'], ' bay tới nhãn vàng, máy tự giữ độ cao.'] };
  }
  /** Over the ground, m/s. */
  private speed(p: Vec, t: number): number {
    const { was } = this;
    const dt = was ? t - was.t : 0;
    if (!was || dt > 1 || dt < 0) this.was = { p: { ...p }, t, v: 0 };
    else if (dt > 0.05) this.was = { p: { ...p }, t, v: was.v + (Math.hypot(p.x - was.p.x, p.z - was.p.z) / dt - was.v) * Math.min(1, dt * 6) };
    return this.was!.v;
  }
}
/** Down to a place on the ground, high enough on the way to be clear of all that stands around it. */
export const landward = (name: string, p: Vec, over = 14): Aloft => ({ name, ring: p, r: 4, over, down: 0.9, middle: p, clear: 0 });
/** Where the machine stands over: the sky island. */
export const skyward = (zone: { x: number; y: number; z: number; r: number }, pad: { x: number; z: number; r: number }): Aloft => ({ name: 'Đảo Mây', over: 7, down: 2.5, ring: v3(zone.x, zone.y, zone.z), r: zone.r, middle: v3(pad.x, zone.y, pad.z), clear: pad.r + 5 });
