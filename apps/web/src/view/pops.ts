import { add, qAxis, qMul, qYaw, rotate, scale, v3, type Quat, type Vec } from '@starlight/sim';
import type { Batches } from './batches';
import type { Fx } from './fx';
import { fittings } from './pieces';

const X = v3(1, 0, 0);
/** How long a new part takes to spring to its size, s. */
export const POP = 0.26;
/** Time between two parts of a row that was laid in one pull, s. */
export const ZIP = 0.026;
const GONE = 0.15;

/** Size of a thing that sprang up `t` seconds ago: starts small, swings a little past 1. */
export function popIn(t: number): number {
  if (t <= 0) return 0;
  if (t >= POP) return 1;
  const u = t / POP - 1;
  return 0.3 + 0.7 * (1 + 3.1 * u * u * u + 2.1 * u * u);
}

interface Leaving {
  model: string;
  p: Vec;
  q: Quat;
  paint: number;
  t: number;
  /** Seconds it takes, and how far it floats up meanwhile. */
  life: number;
  rise: number;
}
interface Coin {
  p: Vec;
  v: Vec;
  t: number;
  /** When it stops falling and starts to follow its owner. */
  turn: number;
  no: number;
}

/** Things that shrink away, and coins that fly to whoever earned them. Only pictures: the rules are already done. */
export class Pops {
  private going: Leaving[] = [];
  private coins: Coin[] = [];
  onCoin: (at: Vec, no: number) => void = () => {};

  leave(model: string, p: Vec, q: Quat, paint: number, life = GONE, rise = 0): void {
    this.going.push({ model, p: { ...p }, q: { ...q }, paint, t: 0, life, rise });
  }
  burst(at: Vec, xu: number): void {
    const n = Math.min(30, 5 + Math.round(xu / 24));
    for (let i = 0; i < n; i++) {
      const a = i * 2.4;
      const r = 1 + Math.random() * 1.8;
      this.coins.push({ p: { ...at }, v: v3(Math.cos(a) * r, 4.6 + Math.random() * 2.4, Math.sin(a) * r), t: -0.25 - i * 0.02, turn: 0.62 + i * 0.035, no: i });
    }
  }

  step(dt: number, b: Batches, fx: Fx, owner: Vec | null): void {
    for (const x of this.going) {
      x.t += dt;
      const u = Math.min(1, x.t / x.life);
      const k = x.rise ? (1 - u * u) * (1 + 0.3 * Math.sin(u * Math.PI)) : 1 - u;
      if (k <= 0.02) continue;
      const [p, q] = [v3(x.p.x, x.p.y + x.rise * u * (2 - u), x.p.z), x.rise ? qMul(qYaw(u * 4), x.q) : x.q];
      b.lay(x.model, p, q, k, k, k, x.paint);
      // Whatever sat on it goes with it.
      for (const f of fittings(b.kit, x.model, x.q)) b.lay(f.model, add(p, rotate(q, scale(f.p, k))), qMul(q, f.q), k * f.size, k * f.size * f.long, k * f.size, x.paint);
    }
    this.going = this.going.filter((x) => x.t < x.life);
    const home: Coin[] = [];
    this.coins = this.coins.filter((c) => {
      c.t += dt;
      if (c.t < 0) return true;
      if (c.t < c.turn || !owner) {
        c.v.y -= 11 * dt;
        if (c.t > 1.5) return false;
      } else {
        const to = v3(owner.x - c.p.x, owner.y + 0.1 - c.p.y, owner.z - c.p.z);
        const l = Math.hypot(to.x, to.y, to.z);
        const fast = 3 + (c.t - c.turn) * 34;
        if (l < 0.4 + fast * dt) {
          home.push(c);
          return false;
        }
        const turn = Math.min(1, dt * 14);
        c.v.x += ((to.x / l) * fast - c.v.x) * turn;
        c.v.y += ((to.y / l) * fast - c.v.y) * turn;
        c.v.z += ((to.z / l) * fast - c.v.z) * turn;
      }
      c.p.x += c.v.x * dt;
      c.p.y += c.v.y * dt;
      c.p.z += c.v.z * dt;
      b.get('fx_coin').add(c.p, qMul(qYaw(c.t * 7 + c.no), qAxis(X, 1.35 + Math.sin(c.t * 5 + c.no) * 0.4)), 0.27, 0.27, 0.27, 0, 1, 0, 0.32);
      return true;
    });
    // They are off the list by now: what goes wrong here goes wrong once, and not in every picture from now on.
    for (const c of home) {
      fx.sparks(c.p, 5, 1.6, 3, 0.35, 2);
      this.onCoin(c.p, c.no);
    }
  }
}
