import type { ConView, Mirror } from '@starlight/net';
import { DEPOTS, dist, SKY, v3, ZONES, type Part, type Terrain, type Vec } from '@starlight/sim';
import { partPose } from '../view/machines';
import { signAt, type Aid, type Asked } from './bridge';
import { GRIPS, Carting, mouths, type Hold } from './carting';
import { friends, sitter } from './friends';
import { skyward, Soar, type Aloft } from './soar';
import type { Trip } from './trips';

const flat = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.z - b.z);
const has = (parts: readonly Part[], ...kinds: Part['kind'][]): boolean => kinds.every((k) => parts.some((p) => p.kind === k));
/** Cores this low have fallen into the sea, m. */
const SUNK = 1.4;
/** Another core has to be so much nearer before the pilot is sent there instead, m: right over them the machine itself takes the nearest. */
const NEARER = 0.5;
/** In such a gale the wind is as strong as a machine with a core on it. */
const ROUGH = 0.7;
/** Whoever sits in a machine that stands is no higher above the ground, m. */
const STANDS = 2.2;
/** So many tubes of fireworks make a party. */
const PARTY = 8;

const CRANE: Trip = {
  order: 'great', plan: 'lifter', name: 'Máy bay cẩu', short: 'máy bay', needs: 'mười sáu quạt đẩy quay lên trời, con quay, bóng heli, ghế lái, tám pin và tay kẹp dưới bụng',
  could: (parts) => has(parts, 'fan', 'gyro', 'seat', 'clamp'), afloat: false, holds: 'clamp', piece: 'lõi đèn',
  yard: v3(-66, 3, 40), spare: v3(-66, 3, 52), stock: DEPOTS.home, road: [], rows: 0, past: 0, drive: '', arrive: '', aloft: skyward(ZONES.sky, SKY), near: 60,
};
/** The last order: three cores that nobody carries, one after the other up to the island in the sky. */
export class Lifting {
  private readonly crane: Carting;
  private readonly up = new Soar(CRANE.aloft!);
  /** Where the next core lies, and which one that is. */
  private readonly store: Aloft = { name: 'Bến Xưởng', ring: v3(), r: 3, over: 12, down: 0, middle: v3(), clear: 0, on: 'lõi đèn', then: ', máy tự canh rồi kẹp lấy lõi.' };
  private readonly down = new Soar(this.store);
  private goal = 0;

  constructor(private readonly terrain: Terrain) {
    this.crane = new Carting(terrain, CRANE);
  }

  next(m: Mirror, goods: readonly number[], time: number, asked: Asked, hold: Hold): Aid | null {
    const { me, touch } = asked;
    if (!me) return null;
    const got = this.crane.machine(m, goods, time, asked, hold);
    const n = m.town?.orders.find((o) => o.id === 'great')?.done ?? 0;
    if (!('con' in got)) {
      // High up or far off with nothing in its clamp the machine of a friend is no longer seen as the one to go by.
      const pilot = hold.tool.t === 'stamp' ? undefined : this.pilot(m);
      return pilot ? { line: [`${pilot} đang chở lõi ${n + 1}/3. `, ...this.party(m)] } : got;
    }
    const { con, p } = got;
    const seat = partPose(con, got.seat!).p;
    const driver = sitter(m, seat);
    const rough = m.sky.gale > ROUGH;
    const count = `Lõi ${n + 1}/3. ${rough ? 'Đang bão, máy chở lõi bay không nổi: hạ xuống chờ ít phút cho tan. ' : ''}`;
    if (driver) return { line: [`${driver.name} đang chở lõi ${n + 1}/3. `, ...this.party(m)] };
    if (hold.ride !== con) return { sign: signAt('Lên lái', seat.x, seat.y + 1.3, seat.z), board: { con: con.id, load: new Set() }, line: [...(hold.ride ? ['Bấm ', ['E'], ' xuống máy này. '] as Aid['line'] : []), rough ? 'Đang bão, gió mạnh hơn máy. Chờ ít phút cho bão tan. ' : '', 'Ba lõi đèn, mỗi lõi 45 kg, chở từng lõi một. Tới ghế lái máy bay bấm ', ['E'], '.'] };
    const air = p.y - this.terrain.ground(p.x, p.y, p.z);
    const held = this.held(m, con, goods);
    if (held) {
      return this.up.next(p, air, time, touch, [count], 'Đáp trong vòng sáng rồi. Buông tay, đợi lõi được dỡ xuống.');
    }
    const core = this.pick(m, goods, p);
    if (!core) return { line: friends(m).length ? ['Lõi còn lại đang có người chở. Quay lên Đảo Mây xem đèn sáng.'] : ['Lõi đèn rơi mất rồi. Bấm ', ['J'], ' mở sổ đơn để xin lại hàng.'] };
    this.store.ring = v3(core.x, core.y - 0.4, core.z);
    const aid = this.down.next(p, air, time, touch, [count], '');
    // Standing beside it with nothing in the clamp: first up.
    return air < STANDS && !aid.sign ? { line: [count, ...(touch ? ['Giữ nút Lên'] : ['Giữ ', ['Space']]) as Aid['line'], ' để bay lên trước đã.'] } : aid;
  }
  /** The name of a friend who flies a machine that can take a core, wherever that is. */
  private pilot(m: Mirror): string | undefined {
    for (const c of m.cons.values()) {
      const seat = has(c.parts, 'fan', 'gyro', 'clamp') && c.parts.find((p) => p.kind === 'seat');
      const who = seat && sitter(m, partPose(c, seat).p);
      if (who) return who.name;
    }
    return undefined;
  }
  /** What a friend of the pilot gets ready meanwhile. */
  private party(m: Mirror): Aid['line'] {
    const n = [...m.cons.values()].reduce((k, c) => k + c.parts.filter((p) => p.kind === 'firework' && !p.used).length, 0);
    const what = 'Đêm Đèn Lớn sáng, ống pháo hoa nào trong phố cũng tự bắn';
    if (n >= PARTY) return [`${what}: đã sẵn ${n} ống. Lên chỗ cao nhìn về Đảo Mây mà đợi, hoặc ráp thêm một máy bay chở phụ một lõi.`];
    return [`${what}. Bấm `, ['Q'], `, vào Vui chơi lấy Ống pháo hoa, dựng quanh phố${n ? `, đã có ${n} ống` : ''}.`];
  }
  /** Whether the clamp of this machine has one. */
  private held(m: Mirror, con: ConView, goods: readonly number[]): boolean {
    return mouths(con).some(({ at }) => goods.some((id) => dist(m.items.get(id)?.track.p ?? v3(0, -99, 0), at) < GRIPS));
  }
  /** The nearest core that no machine has. */
  private pick(m: Mirror, goods: readonly number[], from: Vec): Vec | null {
    const taken = [...m.cons.values()].flatMap(mouths);
    const free = goods.flatMap((id) => {
      const p = m.items.get(id)?.track.p;
      return p && p.y > SUNK && !taken.some(({ at }) => dist(at, p) < GRIPS) ? [{ id, p, far: flat(p, from) - (this.goal === id ? NEARER : 0) }] : [];
    }).sort((a, b) => a.far - b.far)[0];
    this.goal = free?.id ?? 0;
    return free?.p ?? null;
  }
}
