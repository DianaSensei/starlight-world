import { readFileSync } from 'node:fs';
import path from 'node:path';
import { FOLKS, HATS, qConj, rotate, sub, v3, type Quat, type Vec } from '@starlight/sim';
import { expect, test } from 'vitest';
import { readKit } from '../gfx/pack';
import type { Batches } from './batches';
import { drawBean, type BeanPose } from './beans';
import { blink } from './face';

interface Drawn {
  model: string;
  p: Vec;
  q: Quat;
}
/** What a pose puts on the screen. */
function drawn(pose: Partial<BeanPose>): Drawn[] {
  const list: Drawn[] = [];
  const lay = (model: string, p: Vec, q: Quat): void => void list.push({ model, p: { ...p }, q });
  const b = { get: (model: string) => ({ add: (p: Vec, q: Quat) => lay(model, p, q) }), lay, has: () => true, mine: () => undefined, over: {} };
  drawBean(b as unknown as Batches, { at: v3(3, 5, -2), face: 0.7, speed: 0, phase: 0.4, grounded: true, color: 3, time: 1.3, ...pose });
  return list;
}
const POSES: Readonly<Record<string, Partial<BeanPose>>> = {
  idle: {}, walk: { speed: 3, phase: 1.1 }, run: { speed: 7, phase: 2.4 }, wave: { emote: 1 }, cheer: { emote: 2 }, dance: { emote: 3 }, doze: { emote: 4 }, carry: { carry: true }, 'carry up': { carry: true, pitch: 0.5 }, jump: { grounded: false, vy: 4 }, fall: { grounded: false, vy: -9 },
  glide: { grounded: false, kite: 1, speed: 4 }, lift: { lifting: true }, steer: { seated: true }, bench: { seated: true, rests: true }, cord: { cord: { up: 0, pull: true } }, 'cord up': { cord: { up: 0.9, pull: true } }, tug: { tug: { lean: 0.6, heave: 0.5, side: 1, up: 0.62 } },
  sticks: { sticks: [0.2, 0.9] }, taps: { taps: [0.1, 0.9] }, whack: { whack: 0.1 }, swim: { swim: true, grounded: false }, dive: { dive: true, grounded: false, speed: 2 }, hang: { hang: v3(0, 1, 0), grounded: false }, fell: { falls: 1 }, clap: { clap: { apart: 0.2, up: 0.1 } }, says: { says: true }, roll: { roll: 0.6 },
  spool: { spool: { up: 0.7, pull: 0.7 } }, holds: { holds: () => undefined }, flank: { flank: true, carry: true },
};
/** Where something is as the bean sees it: its left at +x, ahead at +z, and how far from its middle. */
const seen = (all: Drawn[], d: Drawn): Vec => {
  const body = all.find((x) => x.model === 'b_body')!;
  return rotate(qConj(body.q), sub(d.p, body.p));
};

test('every pose is made of models that are there', async () => {
  const f = readFileSync(path.resolve(import.meta.dirname, '../../public/kit.bin'));
  const kit = await readKit(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) as ArrayBuffer);
  const used = new Set(Object.values(POSES).flatMap((p) => drawn({ ...p, sash: 1, pack: true }).map((d) => d.model)));
  for (const h of [...HATS.map((x) => `h_${x.id}`), ...FOLKS.map((x) => x.hat)]) used.add(h);
  for (const n of used) expect(kit.has(n), n).toBe(true);
  // Crowds are drawn with light models from some way off.
  for (const n of ['b_body', 'b_face', 'b_foot', 'b_sash', 'b_gui', 'b_palm.l', 'b_rest.r', 'b_fist.l', 'h_cone']) expect(kit.get(`${n}.far`)!.idx.length, n).toBeLessThan(kit.get(n)!.idx.length * 0.5);
});

test.each(Object.entries(POSES))('%s: two hands, two feet, two eyes, all of them within reach', (name, pose) => {
  const all = drawn(pose);
  const count = (re: RegExp): Drawn[] => all.filter((d) => re.test(d.model));
  if (pose.roll === undefined) {
    expect(count(/^b_(palm|rest|fist)\.l$/).length).toBe(1);
    expect(count(/^b_(palm|rest|fist)\.r$/).length).toBe(1);
  }
  expect(count(/^b_foot$/).length).toBe(2);
  expect(count(/^b_(eye|shut)$/).length).toBe(2);
  expect(count(/^b_(smile|laugh|oh|grit)$/).length).toBe(1);
  for (const d of all) {
    // A turn that is none would bend the model.
    expect(Math.abs(Math.hypot(d.q.x, d.q.y, d.q.z, d.q.w) - 1), d.model).toBeLessThan(1e-6);
    if (/^b_(palm|rest|fist|foot)/.test(d.model)) {
      const at = seen(all, d);
      expect(Math.hypot(at.x, at.y, at.z), d.model).toBeLessThan(name === 'cord up' ? 1.2 : 0.95);
    }
  }
});

test.each(['idle', 'walk', 'run', 'carry', 'cord', 'tug', 'spool', 'steer', 'bench', 'holds', 'taps', 'clap'])('%s: no hand hides the eyes', (name) => {
  for (const time of [0.2, 0.7, 1.3, 2.6]) {
    const all = drawn({ ...POSES[name], time });
    for (const d of all) {
      if (!/^b_(palm|rest|fist)/.test(d.model)) continue;
      const at = seen(all, d);
      if (at.z > 0.2 && Math.abs(at.x) < 0.17) expect(at.y, d.model).toBeLessThan(0.065);
    }
  }
});

test('beans blink now and then, and not all at once', () => {
  let shut = 0;
  let both = 0;
  const n = 6000;
  for (let i = 0; i < n; i++) {
    const [a, b] = [blink(i / 100, 1), blink(i / 100, 2)];
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThanOrEqual(1);
    if (a < 0.5) shut++;
    if (a < 0.5 && b < 0.5) both++;
  }
  expect(shut / n).toBeGreaterThan(0.01);
  expect(shut / n).toBeLessThan(0.05);
  expect(both).toBe(0);
});
