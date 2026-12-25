import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, expect, test } from 'vitest';
import type { ConView } from '@starlight/net';
import { add, CALM, CARGO, CellMap, isCritter, isKite, localCentre, partDef, PARTS, qAxis, QID, rotate, Terrain, v3, wind, type CargoKind, type Climate, type Part, type PartKind, type Quat, type Vec } from '@starlight/sim';
import type { Model } from '../gfx/kit';
import { readKit } from '../gfx/pack';
import type { Batches } from './batches';
import { BellView } from './bells';
import { grows } from './blocks';
import { GOODS } from './goods';
import { hides } from './machines';
import { fittings, piecesOf, SHELL } from './pieces';
import { arrow, blink, dial, thread, Works, type Job } from './works';

const kinds = Object.keys(PARTS) as PartKind[];
let kit: Map<string, Model>;
beforeAll(async () => {
  const f = readFileSync(path.resolve(import.meta.dirname, '../../public/kit.bin'));
  kit = await readKit(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) as ArrayBuffer);
});

interface Drawn {
  name: string;
  p: Vec;
  q: Quat;
  size: [number, number, number];
}
const X = v3(1, 0, 0);
const Y = v3(0, 1, 0);
const terrain = new Terrain();
/** A machine of one part, with a block on its joint, and what is drawn of it after `t` seconds. */
class Bench {
  readonly part: Part;
  /** How the machine lies, how far it has gone, and its weather. */
  q: Quat = QID;
  gone = v3();
  sky: Climate = CALM;
  readonly c: ConView;
  constructor(kind: PartKind, more: Partial<Part> = {}, beside: PartKind[] = [], readonly works = new Works(terrain, new Map(), new BellView())) {
    const part = (k: PartKind, i: number): Part => ({ id: i + 1, kind: k, x: i, y: 0, z: 0, dir: 2, yaw: 0, g: 0, paint: 0, cfg: partDef(k).cfg?.start ?? 0 });
    const parts = [kind, ...beside].map(part);
    this.part = Object.assign(parts[0], more);
    const body = (): { p: Vec; q: Quat } => ({ p: v3(4, 9, 7), q: { ...QID } });
    this.c = { id: 1, parts, byId: new Map(parts.map((p) => [p.id, p])), cells: new CellMap(parts), wires: [], live: true, owner: 0, anchored: true, bodies: new Map([[0, body()], [1, body()]]), effort: new Map(), served: 1, stored: 0, demand: 0, supply: 0, stress: new Map(), rev: 1 } as unknown as ConView;
  }
  get at(): Vec {
    const l = localCentre(this.part);
    return v3(4 + l.x + this.gone.x, 9 + l.y + this.gone.y, 7 + l.z + this.gone.z);
  }
  draw(raw = 0, dt = 1 / 60, now = 0): Drawn[] {
    const list: Drawn[] = [];
    const lay = (name: string, p: Vec, q: Quat, sx = 1, sy = sx, sz = sx): void => void list.push({ name, p, q, size: [sx, sy, sz] });
    Object.assign(this.works, { dt, time: now, now, sky: this.sky });
    const job: Job = { c: this.c, p: this.part, at: this.at, q: this.q, e: Math.abs(raw), raw, k: 1, lit: 1, heat: 0, flash: 0 };
    this.works.draw(job, { kit, lay } as unknown as Batches);
    return list;
  }
  run(raw: number, seconds: number, from = 0): Drawn[] {
    let last: Drawn[] = [];
    for (let i = 0; i < seconds * 60; i++) last = this.draw(raw, 1 / 60, from + i / 60);
    return last;
  }
}
const close = (a: Vec, b: Vec): void => {
  for (const k of ['x', 'y', 'z'] as const) expect(a[k], k).toBeCloseTo(b[k], 4);
};
/** Turn about the Y of the part, radians. */
const yaw = (q: Quat): number => 2 * Math.atan2(q.y, q.w);

test('every part, every load and all goods have a model, and a light one for eyes far away', () => {
  // Kites, their spool, animals, snowballs and stars are drawn by views of their own.
  const loads = (Object.keys(CARGO) as CargoKind[]).filter((k) => !isKite(k) && !isCritter(k) && !['spool', 'snow', 'star'].includes(k));
  for (const n of [...kinds, ...loads.map((k) => `c_${k}`), ...Object.values(GOODS).map((g) => g[0])]) expect(kit.has(n), n).toBe(true);
  for (const n of ['wheel', 'motor', 'generator', 'stall', 'lamp', 'and', 'seat', 'c_crate', 'c_core', 'g_cup']) expect(kit.has(`${n}.far`), n).toBe(true);
});

/** How much surface a model turns to each side: left, down, back, right, up, front. */
function sides(m: Model): number[] {
  const out = [0, 0, 0, 0, 0, 0];
  const at = (i: number): Vec => v3(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]);
  for (let t = 0; t < m.idx.length; t += 3) {
    const [a, b, c] = [at(m.idx[t]), at(m.idx[t + 1]), at(m.idx[t + 2])];
    const [u, v] = [v3(b.x - a.x, b.y - a.y, b.z - a.z), v3(c.x - a.x, c.y - a.y, c.z - a.z)];
    [u.y * v.z - u.z * v.y, u.z * v.x - u.x * v.z, u.x * v.y - u.y * v.x].forEach((n, i) => (out[n < 0 ? i : i + 3] += Math.abs(n) / 2));
  }
  return out;
}
const far = (m: Model): number[] => [0, 1, 2].flatMap((i) => [Math.min, Math.max].map((f) => m.pos.reduce((w, x, k) => (k % 3 === i ? f(w, x) : w), 0)));

test('from afar a part looks as large as from close by, and none of its sides is missing', () => {
  const seen = [...kit.keys()].filter((n) => kit.has(`${n}.far`) && (PARTS[n.split('.')[0] as PartKind] || /^[cg]_/.test(n)));
  expect(seen.length).toBeGreaterThan(80);
  for (const n of seen) {
    const [fine, light] = [kit.get(n)!, kit.get(`${n}.far`)!];
    expect(light.idx.length, n).toBeLessThan(fine.idx.length * 0.9);
    const [a, b] = [sides(fine), sides(light)];
    // Wings are sheets in pleats: what of them faces forwards or back is only the pleats, which the light model leaves out.
    // Boards, bricks and plates are sheets from afar, and nobody sees their rims.
    const rim = n.includes('.') && grows(n.split('.')[0] as PartKind) ? 0.2 * Math.max(...a) : 0;
    a.forEach((x, i) => (n.endsWith('.wings') && i % 3 === 2) || x < rim || expect(b[i] / x, `${n}, side ${i}`).toBeGreaterThan(0.35));
    far(fine).forEach((x, i) => expect(Math.abs(x - far(light)[i]), `${n}, end ${i}`).toBeLessThan(0.03));
  }
});

test('whatever moves on a part knows where it rests', () => {
  const cut = /^(piston\.rod|pulley\.(block|wheel)|bell\.(cup|tongue)|winch\.rope|foundation\.leg)$/;
  for (const n of kit.keys()) {
    const kind = n.split('.')[0] as PartKind;
    if (!n.includes('.') || n.endsWith('.far') || !PARTS[kind] || grows(kind) || n === SHELL[kind] || cut.test(n)) continue;
    expect(kit.get(n)!.rest?.length, n).toBeGreaterThan(0);
  }
  expect(piecesOf(kit, 'clamp')).toHaveLength(4);
  expect(fittings(kit, 'bell', QID, 7)[0].size).toBeLessThan(fittings(kit, 'bell', QID, 0)[0].size);
});

test('all parts can be drawn, at work and at rest, before they are let go and after', () => {
  for (const k of kinds) {
    if (grows(k) || k === 'ice') continue;
    for (const live of [true, false]) {
      const b = new Bench(k);
      Object.assign(b.c, { live });
      for (const raw of [0, 1, -1])
        for (const d of b.run(raw, 0.2)) for (const v of [...Object.values(d.p), ...Object.values(d.q), ...d.size]) expect(Number.isFinite(v), `${k} ${d.name}`).toBe(true);
    }
  }
});

test('a hinge folds about its pin together with what it carries', () => {
  const b = new Bench('hinge', { cg: 1 });
  Object.assign(b.c.bodies.get(1)!, { q: qAxis(X, Math.PI / 2) });
  const [leaf] = b.draw();
  close(leaf.p, v3(b.at.x, b.at.y + 0.25, b.at.z));
  close(rotate(leaf.q, Y), v3(0, 0, 1));
});

test('the small wheel of a turntable goes round without a jump, however the turn is written down', () => {
  const b = new Bench('rotor', { cg: 1 });
  const teeth = (2 * Math.PI) / 9;
  const seen = [3.1, 3.18, -3.1].map((a) => {
    Object.assign(b.c.bodies.get(1)!, { q: qAxis(Y, a) });
    const [top, pinion] = b.draw();
    expect(Math.cos(yaw(top.q) - a)).toBeCloseTo(1, 5);
    return (((yaw(pinion.q) + (a < 0 ? a + 2 * Math.PI : a) * (40 / 9)) % teeth) + teeth * 1.5) % teeth;
  });
  for (const s of seen) expect(s).toBeCloseTo(seen[0], 4);
});

test('the head of a piston lies under its load, on a rod just as long', () => {
  const b = new Bench('piston', { cg: 1 });
  Object.assign(b.c.bodies.get(1)!, { p: v3(4, 9.7, 7) });
  const [rod, head] = b.draw();
  close(head.p, v3(b.at.x, b.at.y + 0.25 + 0.7, b.at.z));
  const end = rod.p.y + rod.size[1];
  expect(end).toBeGreaterThan(head.p.y - 0.05);
  expect(end).toBeLessThan(head.p.y);
});

test('belts carry their arrows the way they push, in step with those that were started later', () => {
  const [one, two] = [new Bench('belt'), new Bench('belt')];
  const ribs = (l: Drawn[]): number[] => l.filter((d) => d.name === 'belt.rib').map((d) => d.p.z).sort((a, b) => a - b);
  one.run(1, 2.37);
  two.run(1, 1.21, 2.37 - 1.21);
  const [a, b] = [ribs(one.draw(1, 0, 2.37)), ribs(two.draw(1, 0, 2.37))];
  a.forEach((z, i) => expect(z).toBeCloseTo(b[i], 1));
  const before = ribs(one.draw(1, 0));
  const after = ribs(one.draw(1, 0.004));
  expect(after[0]).toBeGreaterThan(before[0]);
  const back = ribs(one.draw(-1, 0.004));
  expect(back[0]).toBeLessThan(after[0]);
});

test('an arrow bends round the rollers of its belt and is gone inside the rubber before the next belt takes over', () => {
  expect(arrow(0)).toEqual({ z: 0, y: 0, a: 0 });
  // Above the rubber, wherever it goes: flat on top, round the axle of a roller at both ends.
  const over = (z: number, y: number): number => (Math.abs(z) > 0.175 ? Math.hypot(Math.abs(z) - 0.175, y + 0.0735) - 0.0735 : y);
  let last = arrow(-0.25);
  for (let s = -0.249; s <= 0.25; s += 0.001) {
    const now = arrow(s);
    expect(now.z).toBeGreaterThan(last.z);
    expect(over(now.z, now.y)).toBeGreaterThan(-0.0201);
    expect(over(now.z, now.y)).toBeLessThan(0.0001);
    last = now;
  }
  for (const s of [-0.25, 0.25]) expect(over(arrow(s).z, arrow(s).y)).toBeLessThan(-0.019);
  // The same for all strips as they are drawn, with their own place on the part.
  const b = new Bench('belt');
  for (let i = 0; i < 40; i++) {
    const strips = b.draw(1, 0.011).filter((d) => d.name.startsWith('belt.rib'));
    expect(strips.length).toBeGreaterThan(8);
    for (const d of strips) {
      const y = d.p.y - b.at.y - 0.2125;
      expect(over(d.p.z - b.at.z, y)).toBeLessThan(0.0001);
      expect(over(d.p.z - b.at.z, y)).toBeGreaterThan(-0.0201);
      expect(Math.abs(d.p.x - b.at.x)).toBeLessThan(0.1);
    }
  }
});

test('instruments point at what they measure', () => {
  const b = new Bench('altimeter', { cfg: 20 });
  // 20 metres above whatever is below, the hand lies on the mark.
  const ground = Math.max(0, terrain.ground(b.at.x, b.at.y, b.at.z));
  const lift = ground + 20 - b.at.y;
  for (const body of b.c.bodies.values()) body.p.y += lift;
  Object.defineProperty(b, 'at', { value: { ...b.at, y: b.at.y + lift } });
  const [hand, mark] = b.run(1, 3);
  const along = (q: Quat): Vec => rotate(q, v3(0, 0, -1));
  close(along(hand.q), along(mark.q));
  expect(dial(50)).toBe(1);
  expect(thread(30)).toBeGreaterThan(thread(-10));
  // Next to a cold box it only knows what its signal says.
  const t = new Bench('thermo', { cfg: 0 }, ['icebox']);
  const column = (l: Drawn[]): number => l.find((d) => d.name === 'thermo.column')!.size[1];
  expect(column(t.run(0, 3))).toBeLessThan(thread(0));
  expect(column(t.run(1, 3))).toBeGreaterThan(thread(0));
});

test('an hourglass is turned over while its signal is on the way', () => {
  const b = new Bench('timer', {}, ['lever']);
  b.c.wires.push({ a: 2, b: 1, s: 1 });
  const up = (l: Drawn[]): number => rotate(l[0].q, Y).y;
  expect(up(b.run(0, 1))).toBeCloseTo(1, 3);
  b.c.effort.set(2, 1);
  expect(up(b.run(0, 1))).toBeCloseTo(-1, 3);
  expect(up(b.run(1, 1))).toBeCloseTo(1, 3);
});

test('eyes blink, but hardly ever two at once', () => {
  let both = 0;
  let one = 0;
  for (let t = 0; t < 200; t += 0.05) {
    const [a, b] = [blink(t, 3), blink(t, 4)];
    one += Number(a > 0);
    both += Number(a > 0 && b > 0);
  }
  expect(one).toBeGreaterThan(80);
  expect(both).toBeLessThan(one / 5);
});

test('a firework loses its paper lids once it has been lit', () => {
  const b = new Bench('firework');
  expect(b.draw().map((d) => d.name)).toEqual(['firework.cap']);
  b.part.used = true;
  expect(b.draw()).toEqual([]);
});

test('jaws close on power', () => {
  const b = new Bench('clamp');
  const tip = (l: Drawn[]): number => {
    const d = l[0];
    const t = rotate(d.q, v3(0, 0.2, 0));
    return Math.hypot(d.p.x + t.x - b.at.x, d.p.z + t.z - b.at.z);
  };
  expect(tip(b.run(1, 1))).toBeLessThan(tip(b.run(0, 1)) - 0.05);
});

/** Which way the string of a gas bag goes, and where the middle of the bag is, in the world. */
const string = (l: Drawn[]): Vec => rotate(l[0].q, Y);
const crown = (b: Bench): Vec => b.works.crown(b.part, b.at);

test('a gas bag stands up however its machine lies, and the wind leans it over as hard as the rules have it pull', () => {
  const b = new Bench('balloon');
  b.q = qAxis(X, 1.3);
  b.run(0, 30);
  expect(string(b.draw(0, 0, 30)).y).toBeGreaterThan(0.99);
  b.sky = { ...CALM, gale: 1 };
  // In a wind that blows evenly.
  for (let i = 0; i < 25 * 60; i++) b.draw(0, 1 / 60, 55);
  const s = string(b.draw(0, 0, 55));
  const c = crown(b);
  const w = wind(c.x, c.y, c.z, 55, b.sky);
  expect(Math.atan2(Math.hypot(s.x, s.z), s.y)).toBeCloseTo(Math.atan((1.8 * w.speed ** 2) / (46.4 * 9.81)), 2);
  expect((s.x * w.x + s.z * w.z) / Math.hypot(s.x, s.z) / w.speed).toBeGreaterThan(0.97);
  // Its string is as long as ever.
  const tie = add(b.at, rotate(b.q, v3(0, -0.06, 0)));
  expect(Math.hypot(c.x - tie.x, c.y - tie.y, c.z - tie.z)).toBeCloseTo(3.72, 3);
});

test('a gas bag comes after its machine, swings on when that stops, and comes to rest', () => {
  const b = new Bench('hydro');
  let t = b.run(0, 5) && 5;
  let back = 0;
  for (let i = 0; i < 150; i++, t += 1 / 60) {
    b.gone.x += 6 / 60;
    back = Math.min(back, string(b.draw(0, 1 / 60, t)).x);
  }
  expect(back).toBeLessThan(-0.25);
  let on = 0;
  for (let i = 0; i < 180; i++, t += 1 / 60) on = Math.max(on, string(b.draw(0, 1 / 60, t)).x);
  expect(on).toBeGreaterThan(0.1);
  b.run(0, 15, t);
  expect(string(b.draw(0, 0, t + 15)).y).toBeGreaterThan(0.99);
  // Whoever is taken elsewhere finds it upright at once.
  b.gone.x += 60;
  expect(string(b.draw(0, 1 / 60, t + 15)).y).toBeCloseTo(1, 2);
});

test('gas bags of one machine push each other aside like a bunch', () => {
  const works = new Works(terrain, new Map(), new BellView());
  const four = [0, 1, 2, 3].map((i) => new Bench('balloon', { id: i + 1, x: i % 2, z: i >> 1 }, [], works));
  for (let i = 0; i < 12 * 60; i++) for (const b of four) b.draw(0, 1 / 60, i / 60);
  for (const a of four)
    for (const b of four) {
      if (a === b) continue;
      const [p, q] = [crown(a), crown(b)];
      expect(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)).toBeGreaterThan(3.2);
    }
  works.keep((id) => id === 1);
  for (let i = 0; i < 15 * 60; i++) four[0].draw(0, 1 / 60, 12 + i / 60);
  expect(string(four[0].draw(0, 0, 27)).y).toBeGreaterThan(0.99);
});

test('the yard of a sail hangs from its rope, however far it is lowered', () => {
  const b = new Bench('sail');
  const cloth = kit.get('sail.cloth')!.pos;
  // Where the yard crosses the mast.
  const yard = [...cloth.keys()].filter((i) => i % 3 === 1 && Math.abs(cloth[i - 1]) < 0.05 && cloth[i] > 1.9).map((i) => cloth[i]);
  const seen = new Set<number>();
  for (const open of [0, 0.4, 1]) {
    const l = b.draw(Math.floor(open * 20) * 10 + 5);
    const [rope, sail] = ['sail.lift', 'sail.cloth'].map((n) => l.find((d) => d.name === n)!);
    const end = rope.p.y - rope.size[1] - sail.p.y;
    expect(end).toBeGreaterThan(Math.min(...yard) * sail.size[1]);
    expect(end).toBeLessThan(Math.max(...yard) * sail.size[1]);
    seen.add(sail.size[1]);
  }
  expect(seen.size).toBe(3);
});

test('a gas bag over its pilot stays see-through while it sways, one beside the way does not', () => {
  // The lens follows six metres behind and a little higher.
  const pilot = { me: v3(0, 1, 0), eye: v3(0, 2.4, -6) };
  const knot = v3(0.5, 1.6, 0.5);
  let thin = false;
  const seen = Array.from({ length: 240 }, (_, i) => {
    const lean = 1.6 * Math.sin(i / 9);
    return (thin = hides(knot, add(knot, v3(lean, Math.sqrt(3.72 ** 2 - lean ** 2), 0.8 * Math.cos(i / 13))), pilot, thin));
  });
  expect(seen.every(Boolean)).toBe(true);
  expect(hides(v3(6, 1.6, 0), v3(6, 5.3, 0), pilot, false)).toBe(false);
  expect(hides(v3(0, 1.6, 9), v3(0, 5.3, 9), pilot, true)).toBe(false);
});
