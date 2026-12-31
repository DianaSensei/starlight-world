import RAPIER from '@dimforge/rapier3d-compat';
import { Host, Mirror, type Peer } from '@starlight/net';
import { MAT_IDS, rotate, STORY, v3, type Command, type Player, type Terrain, type Vec } from '@starlight/sim';
import { partPose } from '../view/machines';
import type { Aid, Asked } from './bridge';
import type { Hold } from './carting';

/** For tests: a town, and somebody in it who does what the signs say. */
export interface Guide {
  next(m: Mirror, goods: readonly number[], time: number, asked: Asked, hold: Hold): Aid | null;
}
export interface Follower {
  m: Mirror;
  peer: Peer;
  bean: Player;
  /** What it has in its hands. */
  hold: Hold;
  next: (dt?: number) => Aid | null;
  /** What it has been told off for. */
  told: string[];
  /** Keys that the same words name on a phone: only some of them are a button there. */
  keys: Set<string>;
}
export const flat = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.z - b.z);
export const words = (a: Aid | null): string => a?.line.flat().join('') ?? '';

/** A town where all is done that comes before that order, and the order has just been taken. */
export function town(id: string, guide: (t: Terrain) => Guide, names = ['Đậu']) {
  const h = new Host(RAPIER, 3, true);
  const { game } = h;
  const w = game.world;
  const i = STORY.findIndex((s) => s.id === id);
  game.done = STORY.slice(0, i).map((s) => s.id);
  game.level = STORY[i].level;
  for (const k of MAT_IDS) game.bag[k] = 300;
  const all = names.map((name, n): Follower => {
    const m = new Mirror();
    const told: string[] = [];
    const peer = h.join((s) => {
      m.take(s);
      if (s.t === 'note' && s.note.kind === 'bad') told.push(s.note.text);
    }, name, n + 1, `mark-${name}`) as Peer;
    const bean = w.players.get(peer.id)!;
    const by = guide(w.terrain);
    const hold: Hold = { tool: { t: 'none' }, pulls: false };
    let now = 0;
    const keys = new Set<string>();
    const next = (dt = 0.3): Aid | null => {
      hold.ride = bean.seat ? m.cons.get(bean.seat.c) : undefined;
      const say = (touch: boolean): Aid | null => by.next(m, m.town!.orders.find((o) => o.id === id)?.items ?? [], now, { me: m.players.get(m.you)!.track.p, key: () => 'Q', touch }, hold);
      now += dt;
      for (const p of say(true)?.line ?? []) if (typeof p !== 'string') keys.add(p[0]);
      return say(false);
    };
    return { m, peer, bean, hold, next, told, keys };
  });
  const wait = (n = 20, each?: () => boolean): boolean => {
    for (let k = 0; k < n; k++) {
      h.step();
      for (const { m } of all) m.frame(1 / 60, 1 / 60);
      if (each?.()) return true;
    }
    return false;
  };
  /** Gives an order, and tells what was wrong with it. */
  const cmd = (who: Follower, c: Command): string[] => {
    game.notes = [];
    h.receive(who.peer.id, { t: 'cmd', cmd: c });
    const bad = game.notes.filter((n) => n.kind === 'bad').map((n) => `${c.c}: ${n.text}`);
    wait(4);
    return bad;
  };
  const go = ({ bean }: Follower, x: number, z: number, up = 9): void => {
    const y = w.terrain.ground(x, up, z) + 0.8;
    bean.body.setTranslation({ x, y, z }, true);
    if (bean.carry) w.itemBody(bean.carry)!.setTranslation({ x, y: y + 1, z }, true);
    wait();
  };
  const sit = (who: Follower, at: Vec): string[] => {
    const seats = [...who.m.cons.values()].flatMap((c) => c.parts.filter((x) => x.kind === 'seat').map((x) => ({ con: c.id, part: x.id, p: partPose(c, x).p })));
    const { p, ...seat } = seats.sort((a, b) => flat(a.p, at) - flat(b.p, at))[0];
    who.bean.body.setTranslation({ x: p.x, y: p.y + 1, z: p.z }, true);
    wait(10);
    return cmd(who, { c: 'use', ...seat });
  };
  /** The stick follows the sign, seen six times a second, until there is none. */
  const fly = (who: Follower, first: Aid, saw?: (a: Aid) => void): void => {
    const { bean, m } = who;
    const { c: id } = bean.seat!;
    let a: Aid | null = first;
    wait(60 * 90, () => {
      if (w.tick % 10 === 0 && (a = who.next(1 / 6))) saw?.(a);
      const drive = (bean.input.drive = { fwd: 0, turn: 0, act: 0, down: 0 });
      if (!a?.sign || /xuống (máy|xe) trước/.test(words(a))) return true;
      if (/[Gg]iữ Space/.test(words(a))) drive.act = 1;
      else if (/[Gg]iữ C/.test(words(a))) drive.down = 1;
      else if (a.sign.text !== 'Buông tay ra') {
        const c = m.cons.get(id)!;
        const { p: s, q } = partPose(c, c.parts.find((x) => x.kind === 'seat')!);
        const nose = rotate(q, v3(0, 0, 1));
        const off = Math.atan2(a.sign.p.x - s.x, a.sign.p.z - s.z) - Math.atan2(nose.x, nose.z);
        const e = Math.atan2(Math.sin(off), Math.cos(off));
        drive.turn = Math.max(-1, Math.min(1, -e * 2.4));
        // Does as it is told: "từng cái ngắn" is a fifth of a second, twice a second.
        drive.fwd = Math.abs(e) > 0.5 || (a.sign.text === 'Nhích tới đây' ? w.tick % 30 > 11 : w.speedOf(id) > 7) ? 0 : 1;
      }
      return false;
    });
    bean.input.drive = { fwd: 0, turn: 0, act: 0, down: 0 };
  };
  return { h, w, game, all, wait, cmd, go, sit, fly };
}
export type Town = ReturnType<typeof town>;
