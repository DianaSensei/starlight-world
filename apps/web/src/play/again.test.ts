import RAPIER from '@dimforge/rapier3d-compat';
import { presetPlan, rotate, v3 } from '@starlight/sim';
import { beforeAll, expect, test } from 'vitest';
import { partPose } from '../view/machines';
import { Carting } from './carting';
import { flat, town, words } from './follower';
import { TRIPS } from './trips';

beforeAll(() => RAPIER.init());

test('eggs: with one basket broken up there the signs lead down to the store for another one, and up again', () => {
  const trip = TRIPS.find((t) => t.order === 'eggs')!;
  const t = town('eggs', (terrain) => new Carting(terrain, trip));
  const [an] = t.all;
  t.go(an, -4, 38);
  expect(t.cmd(an, { c: 'accept', id: 'eggs' })).toEqual([]);
  t.wait(60);
  const signs: string[] = [];
  const saw = (text = ''): void => void (text && signs.at(-1) !== text && signs.push(text));
  let broke = false;
  for (let k = 0; k < 40 && !t.game.done.includes('eggs'); k++) {
    const aid = an.next()!;
    const text = aid.sign?.text ?? '';
    const says = words(aid);
    const p = aid.sign?.p ?? v3(0, 0, 0);
    const machine = [...an.m.cons.values()].find((c) => !c.anchored && c.parts.some((x) => x.kind === 'seat'))!;
    saw(text);
    if (/Gọi lại hàng/.test(says)) {
      saw('Gọi lại hàng');
      expect(t.cmd(an, { c: 'resend', id: 'eggs' })).toEqual([]);
      t.wait(60);
    } else if (/^Ráp/.test(text)) {
      t.go(an, p.x - 5, p.z, 40);
      expect(t.cmd(an, { c: 'stamp', plan: presetPlan('drone'), x: Math.floor(trip.yard.x * 2), y: Math.round(trip.yard.y * 2), z: Math.floor(trip.yard.z * 2), yaw: 0 })).toEqual([]);
      t.wait(90);
    } else if (an.bean.seat && /xuống máy trước/.test(says)) {
      // Not before it is down.
      const { x, y, z } = machine.bodies.get(machine.parts[0].g)!.p;
      expect(y - t.w.terrain.ground(x, y, z)).toBeLessThan(1.3);
      expect(t.cmd(an, { c: 'stand' })).toEqual([]);
      t.wait(40);
    } else if (/^Ôm/.test(text)) {
      t.go(an, p.x + 1, p.z, 60);
      const [{ id }] = [...an.m.items.values()].sort((a, b) => flat(a.track.p, p) - flat(b.track.p, p));
      expect(t.cmd(an, { c: 'grab', item: id })).toEqual([]);
      t.wait(30);
    } else if (/^Cất/.test(text)) {
      const [box] = machine.parts.filter((x) => x.kind === 'icebox').sort((a, b) => flat(partPose(machine, a).p, p) - flat(partPose(machine, b).p, p));
      const side = rotate(partPose(machine, box).q, v3(-1.2, 0, 0));
      t.go(an, p.x + side.x, p.z + side.z, 60);
      expect(t.cmd(an, { c: 'use', con: machine.id, part: box.id })).toEqual([]);
      t.wait(30);
    } else if (text === 'Lên lái') expect(t.sit(an, p)).toEqual([]);
    else if (aid.sign && an.bean.seat) {
      t.fly(an, aid, (a) => {
        saw(a.sign?.text);
        if (broke || a.sign?.text !== 'Hạ xuống đây') return;
        broke = true;
        [...t.w.items.values()].find((i) => i.kind === 'eggs')!.broken = true;
      });
    } else t.wait(60);
  }
  expect(t.game.done).toContain('eggs');
  const trips = signs.filter((s) => s !== 'Nhích tới đây');
  const up = ['Lên lái', 'Đảo Mây', 'Bay tới đây', 'Buông tay ra', 'Hạ xuống đây'];
  const load = ['Ôm giỏ trứng này', 'Cất vào thùng này'];
  expect(trips).toEqual(['Ráp máy bay ở đây', ...load, ...load, ...up, 'Gọi lại hàng', 'Bãi hàng', 'Bay tới đây', 'Buông tay ra', 'Hạ xuống đây', ...load, ...up]);
  t.h.game.world.dispose();
}, 60000);
