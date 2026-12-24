import { it } from 'vitest';
import { Bells } from './bell';
import type { Part } from './construct';
import { QID, v3, type Vec } from './math';
import { wind } from './terrain';

const run = (note: number, at: Vec, gale: number, secs = 240) => {
  const b = new Bells();
  const p = { id: 7 + note, kind: 'bell', cfg: note, x: 0, y: 0, z: 0, dir: 2, yaw: 0, g: 1, paint: 0 } as Part;
  b.parts.push(p);
  const body = { isDynamic: () => false, isSleeping: () => false } as never;
  const hull = { con: { id: 1 }, bodyOf: () => body, posOf: () => at, rotOf: () => QID, helm: () => ({ v: 0 }) };
  const [sig, eff] = [new Map<number, number>(), new Map<number, number>()];
  let n = 0;
  let k = 0;
  let u = 0;
  let top = 0;
  const gaps: number[] = [];
  let last = 0;
  for (let i = 0; i < secs * 60; i++) {
    const t = 1000 + i / 60;
    const s = wind(at.x, at.y, at.z, t, { gale }).speed;
    u += s / (secs * 60);
    top = Math.max(top, s);
    for (const e of b.step(hull, sig, eff, t, { gale } as never, 1 / 60)) {
      n++;
      k += e.k;
      gaps.push(t - last);
      last = t;
    }
  }
  return `${String(note)}: wind ${u.toFixed(1)} up to ${top.toFixed(1)}  ${(n / (secs / 60)).toFixed(1)}/min  loud ${(k / Math.max(1, n)).toFixed(2)}`;
};
it('wind', () => {
  const sites: [string, Vec, number][] = [['lookout clear', v3(-47, 9.75, 30), 0], ['lookout rain', v3(-47, 9.75, 30), 0.35], ['lookout storm', v3(-47, 9.75, 30), 0.85], ['yard clear', v3(-60, 4, 40), 0], ['hill clear', v3(24, 18, -62), 0], ['sea clear', v3(80, 1.5, 20), 0], ['cloud isle', v3(-47, 48, 30), 0]];
  for (const [name, at, gale] of sites) console.log(name.padEnd(14), [0, 3, 5, 7].map((n) => run(n, at, gale)).join(' | '));
});
