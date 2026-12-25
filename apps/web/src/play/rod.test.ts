import RAPIER from '@dimforge/rapier3d-compat';
import { Host, Mirror, type ServerMsg } from '@starlight/net';
import { BAITS, bagText, HELPED, REEFS, v3, type Cast, type Command, type Player } from '@starlight/sim';
import { beforeAll, describe, expect, it } from 'vitest';
import { Rod } from './rod';

beforeAll(() => RAPIER.init());

const REEF = REEFS[0];
const NONE = v3();

/** A bean on a platform in the sea, and what its own screen makes of it. */
function pier() {
  const h = new Host(RAPIER, 3, true);
  const w = h.game.world;
  const m = new Mirror();
  const j = h.join((msg: ServerMsg) => void m.take(JSON.parse(JSON.stringify(msg)) as ServerMsg), 'Tí', 1);
  if (typeof j === 'string') throw new Error(j);
  const p = w.players.get(j.id) as Player;
  w.wish = { season: 1, kind: 'clear' };
  w.addStatic(v3(REEF.x, 0.3, REEF.z), v3(3, 0.3, 2));
  p.body.setTranslation(v3(REEF.x, 1.3, REEF.z + 1.4), true);
  const eye = { yaw: 0, pitch: 0 };
  const send = (cmd: Command): void => h.receive(j.id, { t: 'cmd', cmd });
  const rod = new Rod(m, w.terrain, eye, send);
  const s = { h, w, m, p, eye, rod, send, left: false, time: 0, line: (): Cast => [...w.casts.values()][0], run: (sec: number, each?: () => void) => {} };
  s.run = (sec, each) => {
    for (let i = 0; i < sec * 60; i++) {
      each?.();
      Object.assign(p.input, { yaw: eye.yaw, pitch: eye.pitch });
      h.step();
      m.frame(1 / 60, 0.02);
      s.time += 1 / 60;
      rod.frame(true, s.left, NONE, s.time, 1 / 60);
    }
  };
  s.run(0.7);
  return s;
}

describe('the rod in the own hands', () => {
  it('shows where the hook will fall', () => {
    const s = pier();
    s.rod.toggle();
    s.run(0.3);
    expect(s.rod.on).toBe(true);
    for (const [pitch, swing] of [[-0.3, 0.45], [0, 0.8], [0.35, 1.2]]) {
      s.eye.pitch = pitch;
      expect(s.rod.press(s.time)).toBe(true);
      s.left = true;
      s.run(swing);
      expect(s.rod.info).toMatchObject({ k: 'draw', line: 0 });
      const end = s.rod.path.at(-1)!;
      s.left = false;
      s.run(0.2);
      expect(s.rod.path).toEqual([]);
      expect(s.rod.info?.k).toBe('air');
      s.run(3, () => s.line() && (s.line().left = 1e9));
      const fell = s.w.itemPos(s.line().bob);
      expect(Math.hypot(fell.x - end.x, fell.z - end.z)).toBeLessThan(1);
      s.send({ c: 'drop' });
      s.run(0.3);
      expect(s.w.casts.size).toBe(0);
    }
  });

  it('says when to pull and when to let go, and what hangs there once one can tell', () => {
    const s = pier();
    s.rod.toggle();
    s.run(0.2);
    expect(s.rod.info).toMatchObject({ k: 'idle', keys: [['Giữ chuột trái', 'Quăng câu'], ['R', 'Đổi mồi'], ['I', 'Cất cần']] });
    s.rod.press(s.time);
    s.left = true;
    s.run(0.6);
    s.left = false;
    const heard = new Map<string, string>();
    let struck = false;
    s.run(25, () => {
      const i = s.rod.info;
      if (i && !s.left && !heard.has(i.k)) heard.set(i.k, `${i.tone}|${i.say}`);
      const c = s.line();
      if (!i || !c) return;
      if (c.bob && !c.fish) c.left = 0;
      if (i.k !== 'bite') struck = false;
      else if (!struck) struck = s.rod.press(s.time);
      const f = s.w.fish.get(c.fish);
      if (f?.mood === 'hooked') Object.assign(f, { wind: 1, runs: true, until: s.w.time + 1 });
    });
    expect([...heard.keys()]).toEqual(['draw', 'air', 'wait', 'bite', 'fight']);
    expect(heard.get('bite')).toBe('now|GIẬT!');
    const { info } = s.rod;
    expect(info?.fish?.kind).toBeUndefined();
    expect(['nhẹ tay', 'vừa tay', 'nặng tay', 'nặng trịch']).toContain(info?.fish?.feels);
    // Close by, right under the surface, everybody sees what it is.
    const id = s.line().fish;
    const me = s.p.body.translation();
    s.run(0.4, () => s.w.itemBody(id)!.setTranslation(v3(me.x + 1, -0.3, me.z + 3), true));
    expect(s.rod.info?.fish?.kind).toBe(s.w.items.get(id)!.kind);
    expect(HELPED).toBeGreaterThan(1);
  });

  it('goes through every bait there is, and none', () => {
    const s = pier();
    s.h.game.sandbox = false;
    s.h.game.bag = { rice: 2, squid: 1, wood: 9 };
    s.h.game.changed = true;
    s.rod.toggle();
    s.run(0.6);
    const seen: (string | undefined)[] = [];
    for (let i = 0; i < 4; i++) {
      seen.push(s.rod.info?.bait);
      s.rod.swap();
      s.run(0.1);
    }
    expect(seen, bagText(s.h.game.bag)).toEqual(['rice', 'squid', undefined, 'rice']);
    expect(BAITS).toContain('squid');
  });
});
