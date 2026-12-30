import { SKY, v3, ZONES } from '@starlight/sim';
import { expect, test } from 'vitest';
import { glide, skyward, Soar } from './soar';

const TO = skyward(ZONES.sky, SKY);
/** Flies towards the ring at that speed and height from so far south of it, and tells what the signs say on the way, each once in turn. */
function pass(v: number, from: number, y = 54, step = 1 / 6): { said: string[]; at: Record<string, number> } {
  const s = new Soar(TO);
  const said: string[] = [];
  const at: Record<string, number> = {};
  for (let k = 0; from - v * k * step > 0; k++) {
    const d = from - v * k * step;
    const { sign } = s.next(v3(TO.ring.x, y, TO.ring.z + d), y - 3, k * step, false, [], '');
    if (sign && said.at(-1) !== sign.text) said.push(sign.text), (at[sign.text] ??= d);
  }
  return { said, at };
}

test('the pilot is told to let go early enough, the faster the earlier', () => {
  for (const v of [4, 7, 10]) {
    const { said, at } = pass(v, 70);
    expect(said.slice(0, 2)).toEqual(['Bay tới đây', 'Buông tay ra']);
    // A sixth of a second goes by before it is seen.
    expect(at['Buông tay ra']).toBeGreaterThan(glide(v));
    expect(at['Buông tay ra']).toBeLessThan(Math.max(glide(v) + TO.r, 14));
  }
  // Whoever comes slowly may come close before that: from 8 m away one would creep for a quarter of a minute.
  expect(pass(2.9, 70).at['Buông tay ra']).toBeLessThan(glide(2.9) + TO.r / 2 + 2.6);
  // Somebody who creeps along is left alone.
  expect(pass(1, 8).said).toEqual(['Nhích tới đây', 'Hạ xuống đây']);
});
test('whoever climbs right under the island is sent out from below it first', () => {
  const s = new Soar(TO);
  const { x, z } = TO.middle;
  const out = s.next(v3(x + 6, 30, z), 28, 0, false, [], '');
  expect(out.sign!.text).toBe('Ra khỏi gầm đảo');
  expect(Math.hypot(out.sign!.p.x - x, out.sign!.p.z - z)).toBeGreaterThan(SKY.r + 5);
  // Beside it, and above it, all is well.
  expect(s.next(v3(x + SKY.r + 8, 30, z), 28, 2, false, [], '').sign!.text).toBe('Đảo Mây');
  expect(s.next(v3(x + 6, 48, z - 6), 2, 4, false, [], '').sign!.text).toBe('Đảo Mây');
});
test('a machine that sags a little up there is not told to climb again', () => {
  const s = new Soar(TO);
  const says = (y: number, t: number): string => s.next(v3(26, y, -58), y - 24, t, false, [], '').sign!.text;
  expect([says(52, 0), says(53.4, 1), says(51.5, 2), says(53, 3), says(49, 4)]).toEqual(['Đảo Mây', 'Bay tới đây', 'Bay tới đây', 'Bay tới đây', 'Đảo Mây']);
});
