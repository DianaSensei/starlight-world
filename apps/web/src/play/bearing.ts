import type { Mirror, PlayerView } from '@starlight/net';
import { beansToLift, CANAL, dist, v3, weightOf, ZONES, type Vec } from '@starlight/sim';
import { HIGH, signAt, Widening, type Aid } from './bridge';
import { friends } from './friends';
import { onward } from './trips';

/** A friend counts from this near on, to the goods or to the bean, m, and is counted on until they are this far away. */
const COMES = 60;
const LEAVES = 90;
/** Hands take hold from about here, m from the middle of the goods, on one of so many sides. */
const STANDS = 0.95;
const SIDES = 8;
/** Two beans need so much room from middle to middle, m. */
const APART = 1;
/** A place by one crate is so much further from every other one, m, or it would not be clear which one is meant. */
const CLEAR = 0.2;
/** Another side has to be so much nearer before the sign goes there, m. */
const KEEPS = 0.4;
/** Goods that lie lower than that have fallen into the canal, m. */
const SUNK = 1.4;
/** Two walk in line over a floor so many rows wide, or a narrower one if there is no other. */
const LANES = [4, 2, 1] as const;
/** So far before a place the sign goes on to the next one, m. */
const PAST = 2.5;
/** The bridge is walked onto and off so far from its ends, m. */
const RUNUP = 3;
/** The goods are down inside the ring when they are let go so far from its edge, m. */
const INSIDE = 0.6;

/** Goods too heavy for one bean, carried by two: where each of them takes hold, and the way they go together. */
export class Bearing {
  private readonly lanes = LANES.map((rows) => ({ rows, wide: new Widening() }));
  private lane = 40;
  private lookAt = 0;
  private met = false;
  /** The side the sign was at last. */
  private last = '';

  /** `out`: where the goods are carried out of the store. `by`: a machine for them stands there already. */
  next(m: Mirror, goods: readonly number[], out: Vec, time: number, me: Vec, by: boolean): Aid | null {
    const you = m.players.get(m.you);
    if (!you) return null;
    const lie = goods.map((id) => ({ id, at: m.items.get(id)?.track.p })).filter((g): g is Load => !!g.at && g.at.y > SUNK);
    const mine = lie.find((g) => g.id === you.haul);
    const near = (p: PlayerView): boolean => !p.seated && (dist(p.track.p, me) < (this.met ? LEAVES : COMES) || lie.some((g) => dist(p.track.p, g.at) < (this.met ? LEAVES : COMES)));
    const others = friends(m).filter(near);
    this.met = others.length > 0;
    const hands = (id: number): PlayerView[] => others.filter((p) => p.haul === id);
    const needs = (id: number): number => beansToLift(weightOf(m.items.get(id)!));
    // With a machine at hand nobody has to carry, but who has begun is not left alone with it.
    if (!mine && (!others.length || (by && !lie.some((g) => hands(g.id).length)))) return null;
    // What has just been handed out is on its way.
    if (goods.some((id) => !m.items.has(id))) return { line: ['Thùng sắt đang được mang ra bãi ở Bến Xưởng.'] };
    // What lies in the ring is as good as delivered. The rest goes from the way out inwards.
    const left = lie.filter((g) => !inside(g.at)).sort((a, b) => Math.round(dist(a.at, out) - dist(b.at, out)) || a.id - b.id);
    if (mine) return this.together(m, lie, mine, hands(mine.id), others, needs(mine.id), out, time, me) ?? this.apart(lie, left, mine, others, me);
    if (!left.length) return lie.length ? { line: ['Thùng nằm trong vòng sáng rồi. Buông tay ra là khách nhận.'] } : null;
    // Whoever holds on already gets help first; then two by two, by the order they came to town.
    const free = [...others, you].filter((p) => !lie.some((g) => g.id === p.haul)).sort((a, b) => a.id - b.id);
    const slots = left.map((g) => ({ g, with: hands(g.id) })).sort((a, b) => b.with.length - a.with.length)
      .flatMap((s) => Array.from({ length: Math.max(0, needs(s.g.id) - s.with.length) }, (_, i) => ({ ...s, i })));
    const slot = slots[free.indexOf(you)];
    if (!slot) return { line: ['Đủ người khiêng rồi. Nắm thêm vào cho nhẹ, hoặc đi trước dẫn đường.'] };
    const { g } = slot;
    const [friend] = slot.with;
    // Straight back for the next one there is water, and then the workbench.
    if (me.x > out.x + PAST && g.at.x < out.x) {
      const to = me.x > CANAL.x1 + RUNUP + PAST ? this.at(m, CANAL.x1 + RUNUP, time, me) : me.x > CANAL.x0 - 1 ? this.at(m, CANAL.x0 - RUNUP, time, me) : out;
      return { sign: signAt(me.x > CANAL.x0 - 1 ? 'Quay lại qua cầu' : 'Đi tới đây', to.x, to.y + 1.6, to.z), line: [`Còn ${left.length} thùng sắt ở Bến Xưởng. ${friend ? `${friend.name} đang đợi ở đó.` : 'Quay lại lấy tiếp.'}`] };
    }
    // Any side will do that is free: the nearest one, and the second of two leaves the first one theirs.
    const first = friend?.track.p ?? (slot.i ? this.side(lie, g, free[free.indexOf(you) - 1].track.p, []) : null);
    const spot = this.side(lie, g, me, first ? [first] : [], true);
    const line = friend
      ? [`${friend.name} đang đợi bạn. Đứng vào chỗ nhãn vàng, nhìn thùng sắt rồi bấm `, ['E'], ' để khiêng cùng.'] as Aid['line']
      : [`Thùng này ${needs(g.id)} đậu cùng khiêng mới nổi. Đứng vào chỗ nhãn vàng, nhìn thùng sắt rồi bấm `, ['E'], '. Muốn chở bằng xe thì bấm ', ['B'], ', chọn Xe kẹp.'] as Aid['line'];
    return { sign: signAt(friend ? 'Nắm vào đây' : 'Đứng đây khiêng', spot.x, g.at.y + HIGH, spot.z), line };
  }

  /** Each has taken hold of another crate: the one that is nearer to the way out goes first. */
  private apart(lie: readonly Load[], left: readonly Load[], mine: Load, others: readonly PlayerView[], me: Vec): Aid {
    const friend = others.find((p) => left.some((g) => g.id === p.haul));
    const theirs = left.find((g) => g.id === friend?.haul);
    if (!friend || !theirs) return { line: ['Một mình không nhấc nổi. Gọi thêm một bạn, hoặc bấm ', ['E'], ' buông ra rồi dựng Xe kẹp.'] };
    const first = left.indexOf(mine) < left.indexOf(theirs);
    const { at } = first ? mine : theirs;
    const spot = first ? this.side(lie, mine, friend.track.p, [me]) : this.side(lie, theirs, me, [friend.track.p], true);
    return {
      sign: signAt(first ? `Chỗ của ${friend.name}` : 'Nắm vào đây', spot.x, at.y + HIGH, spot.z),
      line: first ? [`${friend.name} đang nắm thùng kia. Đợi ${friend.name} sang đây rồi khiêng thùng này trước.`] : [`Mỗi người một thùng thì không ai nhấc nổi. Bấm `, ['E'], ` buông ra, rồi sang nắm cùng thùng với ${friend.name}.`],
    };
  }
  /** With the hands on it: wait for the friend, then the same way for both, and down inside the ring. Null when nobody has a hand free. */
  private together(m: Mirror, lie: readonly Load[], { id, at }: Load, crew: readonly PlayerView[], others: readonly PlayerView[], needs: number, out: Vec, time: number, me: Vec): Aid | null {
    if (inside(at)) return { sign: signAt('Đặt xuống đây', at.x, at.y + HIGH, at.z), line: [crew.length ? 'Tới vòng sáng rồi. Mỗi người bấm ' : 'Tới vòng sáng rồi. Bấm ', ['E'], ' để đặt thùng xuống.'] };
    if (crew.length + 1 < needs) {
      const friend = others.find((p) => !p.haul);
      if (!friend) return null;
      const spot = this.side(lie, { id, at }, friend.track.p, [me]);
      return { sign: signAt(`Chỗ của ${friend.name}`, spot.x, at.y + HIGH, spot.z), line: [`Đợi ${friend.name} nắm vào rồi hãy đi.`] };
    }
    const to = this.way(m, at, out, time, me);
    const over = at.x > CANAL.x0 - RUNUP && at.x < CANAL.x1 + 1;
    return { sign: signAt('Cùng đi tới đây', to.x, to.y + 1.6, to.z), line: [over ? 'Giữ giữa cầu, đi chậm thôi.' : `Đi cùng một hướng với ${crew[0]?.name ?? 'bạn'}. Mỗi người đi một ngả là tuột tay.`] };
  }

  /** The nearest side of the goods for a bean, clear of other goods and of who stands there. `own`: it is what the sign shows, which does not go round and round. */
  private side(lie: readonly Load[], { id, at }: Load, from: Vec, there: readonly Vec[], own = false): Vec {
    let best = at;
    let least = Infinity;
    let no = 0;
    for (let i = 0; i < SIDES; i++) {
      const a = (i / SIDES) * 2 * Math.PI;
      const p = v3(at.x + Math.sin(a) * STANDS, at.y, at.z + Math.cos(a) * STANDS);
      const far = (q: Vec): number => Math.hypot(p.x - q.x, p.z - q.z);
      const cost = far(from) + (lie.some((g) => g.id !== id && far(g.at) < STANDS + CLEAR) ? 9 : 0) + (there.some((q) => far(q) < APART) ? 9 : 0) - (own && this.last === `${id}:${i}` ? KEEPS : 0);
      if (cost < least) [best, least, no] = [p, cost, i];
    }
    if (own) this.last = `${id}:${no}`;
    return best;
  }
  /** The middle of the bridge, this far across. */
  private at(m: Mirror, x: number, time: number, me: Vec): Vec {
    if (time > this.lookAt) {
      this.lookAt = time + 0.5;
      this.lane = this.lanes.map(({ rows, wide }) => wide.find(m, rows, me)).find((w) => !w.missing)?.z ?? this.lane;
    }
    return v3(x, 3, this.lane);
  }
  /** Out of the store, over the middle of the bridge, and to the ring. */
  private way(m: Mirror, at: Vec, out: Vec, time: number, me: Vec): Vec {
    return onward({ road: [out, this.at(m, CANAL.x0 - RUNUP, time, me), this.at(m, CANAL.x1 + RUNUP, time, me), ZONES.market], past: PAST }, at)!;
  }
}
interface Load {
  id: number;
  at: Vec;
}
const inside = (at: Vec): boolean => Math.hypot(at.x - ZONES.market.x, at.z - ZONES.market.z) < ZONES.market.r - INSIDE;
