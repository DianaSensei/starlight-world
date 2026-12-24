import type { Mirror } from '@starlight/net';
import { bellyAt, clamp, clothOf, FAIR, inFair, meantFor, smoothstep, STANDS, TURNS, turned, whole, type Cloth, type Command, type PotKind, type Vec } from '@starlight/sim';
import type { Say } from './things';

/** What is heard of a pot that swings. */
const HEARD: Record<PotKind, string> = {
  xu: 'Leng keng, leng keng…',
  sweets: 'Lộc cộc, lộc cộc…',
  flour: 'Im lìm. Có chút bụi trắng rơi ra.',
  soot: 'Im lìm. Có chút bụi đen rơi ra.',
  water: 'Óc ách, óc ách…',
  bell: 'Đinh đang, đinh đang…',
  hen: 'Cục… cục tác!',
};
/** A pot that was pushed is listened to for so long, s. */
const LISTENS = 3.5;
/** Cloth and stick are taken from this near, and a pot is shaken from this near, m; this close to the post one need not look at it. */
const TAKES = 2.2;
const SHAKES = 2.5;
const BESIDE = 1.1;
/** So far off the reticle may be from a pot, to the side and up or down, m: they hang above the head, 1.25 m apart. */
const [ASIDE, ABOVE] = [0.62, 1.3];

/** The cloth over the own eyes. */
export const myCloth = (m: Mirror): Cloth | undefined => clothOf(m.pots, m.you);

/** Where cloth and stick wait, under a pot, or with the cloth on: what E does there, and where the label hangs. */
export function potting(m: Mirror, at: Vec, eye: { pos: Vec; dir: Vec }): (Say & { at: Vec }) | null {
  const s = m.pots;
  if (myCloth(m)) return { tip: { title: 'Đập niêu', lines: [], keys: [['E', 'Tháo khăn']] }, cmd: { c: 'cloth' }, at };
  if (!s || Math.hypot(at.x - FAIR.x, at.z - FAIR.z) > 20 || Math.abs(at.y - FAIR.h) > 3) return null;
  const { pos, dir } = eye;
  const flat = Math.hypot(dir.x, dir.z) || 1e-6;
  let best: { i: number; p: Vec } | undefined;
  let least = ASIDE;
  s.pots.forEach((pot, i) => {
    if (!whole(pot, m.shown)) return;
    const p = bellyAt(pot, i, m.shown);
    if (Math.hypot(p.x - at.x, p.z - at.z) > SHAKES) return;
    const [dx, dz] = [p.x - pos.x, p.z - pos.z];
    const ahead = (dx * dir.x + dz * dir.z) / flat;
    const aside = Math.abs(dx * dir.z - dz * dir.x) / flat;
    if (ahead < 0.1 || aside > least || Math.abs(pos.y + (dir.y / flat) * ahead - p.y) > ABOVE) return;
    least = aside;
    best = { i, p };
  });
  if (best) {
    const { i, p } = best;
    const pot = s.pots[i];
    const swings = pot.at > s.hung + 0.05 && m.shown - pot.at < LISTENS;
    const friend = s.cloths.length ? m.players.get(s.cloths[0].who)?.name : undefined;
    return { tip: { title: 'Niêu đất', lines: [swings ? HEARD[pot.k] : 'Lắc thử, nghe tiếng mà đoán bên trong có gì.'], keys: [['E', friend ? `Lắc cho ${friend} nghe` : 'Lắc']] }, cmd: { c: 'rattle', i }, at: p };
  }
  const post = STANDS.map((p) => ({ p, d: Math.hypot(p.x - at.x, p.z - at.z) })).sort((a, b) => a.d - b.d)[0];
  // While somebody plays one stands here to watch: only a look right at the post means it.
  const busy = s.cloths.length > 0;
  if (post.d > TAKES || ((busy || post.d > BESIDE) && (dir.x * (post.p.x - at.x) + dir.z * (post.p.z - at.z)) / (Math.max(0.1, post.d) * flat) < (busy ? 0.94 : 0.5))) return null;
  const mark = { x: post.p.x, y: post.p.y + 0.85, z: post.p.z };
  if (s.cloths.length >= STANDS.length) return { tip: { title: 'Đập niêu', lines: ['Hết khăn rồi, chờ hai bạn kia đập xong đã.'], keys: [] }, cmd: null, at: mark };
  return { tip: { title: 'Đập niêu', lines: busy ? [] : ['Bị xoay mấy vòng, rồi nghe người ta gọi hướng mà tìm niêu. Có ba gậy.'], keys: [['E', busy ? 'Bịt mắt thi cùng' : 'Bịt mắt, cầm gậy']] }, cmd: { c: 'cloth' }, at: mark };
}

/** The one key under the cloth: the stick comes down the way one looks. */
export const strike = (m: Mirror, yaw: number): Command | null => (myCloth(m) ? { c: 'whack', yaw } : null);

/** Who the words of this player are for: a friend in earshot with a cloth over the eyes. Only for those on the ground or right beside it: next door somebody may be building. */
export function callee(m: Mirror, yaw: number): { cloth: Cloth; name: string } | null {
  const me = m.players.get(m.you);
  if (!me || me.seated || !m.pots?.cloths.length || myCloth(m) || !inFair(me.track.p.x, me.track.p.z, 3)) return null;
  const cloth = meantFor(m.pots.cloths, me.track.p, yaw, (id) => m.players.get(id)?.track.p);
  return cloth ? { cloth, name: m.players.get(cloth.who)?.name ?? 'Đậu' } : null;
}

/** The cloth is tied before the turning begins, and there is a breath after it, s. */
const TIES = 0.7;
const RESTS = 0.35;
/** The head is held a little down under the cloth, rad: nobody peeks over the top of it. */
const [LOWEST, HIGHEST] = [-1.2, -0.2];
const still = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The view under the cloth: the others turn it round, and where it stops nobody knows. */
class Blindfold {
  private since = -1;
  private was = 0;
  private turn = 0;
  /** True in the moment in which the cloth goes on. */
  frame(eye: { yaw: number; pitch: number; blind: boolean }, m: Mirror, dt: number): boolean {
    const c = myCloth(m);
    eye.blind = !!c;
    if (!c) {
      this.since = -1;
      return false;
    }
    const fresh = this.since !== c.from;
    if (fresh) Object.assign(this, { since: c.from, was: eye.yaw, turn: (Math.random() < 0.5 ? -1 : 1) * (1.4 + Math.random()) * 2 * Math.PI });
    if (turned(c, m.shown)) {
      const u = smoothstep(TIES, TURNS - RESTS, m.shown - c.from);
      eye.yaw = this.was + this.turn * (still() ? Math.round(u) : u);
      eye.pitch += (-0.32 - eye.pitch) * Math.min(1, dt * 5);
    }
    eye.pitch = clamp(eye.pitch, LOWEST, HIGHEST);
    return fresh;
  }
}
export const blindfold = new Blindfold();
