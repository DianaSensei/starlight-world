import RAPIER from '@dimforge/rapier3d-compat';
import { Host, Mirror, type Peer } from '@starlight/net';
import { MAT_IDS, STORY, type Part } from '@starlight/sim';
import { beforeAll, expect, test } from 'vitest';
import { aboutMachine } from './about';

beforeAll(() => RAPIER.init());

test('an autopilot tells which beacon it is going to, and a beacon that there is another one on its channel', () => {
  const h = new Host(RAPIER, 3, true);
  const { game } = h;
  const w = game.world;
  game.done = STORY.map((s) => s.id);
  game.level = 5;
  for (const k of MAT_IDS) game.bag[k] = 300;
  const m = new Mirror();
  const { id } = h.join((s) => m.take(s), 'An', 1) as Peer;
  const bean = w.players.get(id)!;
  /** Puts a part on a stone at a place, and tells what its box says. */
  const put = (kind: 'autopilot' | 'beacon', x: number, z: number) => {
    const y = Math.round(w.terrain.at(x, z) * 2);
    bean.body.setTranslation({ x: x + 2, y: y / 2 + 1.2, z }, true);
    h.step();
    game.notes = [];
    for (const [k, up] of [['foundation', 0], [kind, 1]] as const) h.receive(id, { t: 'cmd', cmd: { c: 'place', kind: k, con: 0, x: x * 2, y: y + up, z: z * 2, dir: 2, yaw: 0, paint: 0 } });
    expect(game.notes.filter((n) => n.kind === 'bad')).toEqual([]);
    const con = [...w.constructs.values()].at(-1)!;
    const part = con.parts.find((p) => p.kind === kind)!;
    return (): string[] => {
      for (let i = 0; i < 12; i++) h.step();
      m.frame(1 / 60, 1 / 60);
      const c = m.cons.get(con.id)!;
      return aboutMachine(m, c, c.parts.find((p: Part) => p.id === part.id)!, 0).tip.lines;
    };
  };
  const pilot = put('autopilot', -66, 50);
  expect(pilot()).toContain('Chưa có cờ hiệu nào ở kênh 1');
  const far = put('beacon', 110, 71);
  expect(pilot()[0]).toMatch(/^Sẽ tới cờ ở Làng Chài, cách 17\d m$/);
  expect(far()).toContain('Máy nghe kênh 1 sẽ tới đây');
  // One that was put up long ago on another island is nearer: both of them tell.
  put('beacon', -89, -80);
  expect(pilot()[0]).toMatch(/^Sẽ tới cờ ở Đảo Băng, cách 13\d m$/);
  expect(far()).toContain('Kênh 1 còn cờ khác ở Đảo Băng. Máy tới lá nào gần nó nhất');
}, 30000);
