import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { Bot } from './bots';
import { CRAGS } from './crags';
import { GROWTH, STRINGS } from './growth';
import { Game } from './game';
import { resourceNodes, roadX, Terrain } from './terrain';
import { BUILDINGS, DEPOTS, PEOPLE, ZONES, type Building } from './town';

const half = (b: Building): readonly [number, number] => [b.half?.[0] ?? 0.3, b.half?.[2] ?? 0.3];
/** Corners and middles of the sides of what stands there. */
const rim = (b: Building, more = 0): { x: number; z: number }[] => {
  const [hx, hz] = half(b);
  return [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => [i * (hx + more), j * (hz + more)])).map(([x, z]) => ({ x: b.x + Math.cos(b.yaw) * x + Math.sin(b.yaw) * z, z: b.z - Math.sin(b.yaw) * x + Math.cos(b.yaw) * z }));
};
const inside = (p: { x: number; z: number }, b: Building, more: number): boolean => {
  const [x, z] = [p.x - b.x, p.z - b.z];
  const [s, c] = [Math.sin(b.yaw), Math.cos(b.yaw)];
  return Math.abs(x * c - z * s) < half(b)[0] + more && Math.abs(x * s + z * c) < half(b)[1] + more;
};

test('what the islands gain has room: nothing stands in anything else, in a ring, on a road or on a slope', () => {
  const t = new Terrain();
  const nodes = resourceNodes(t);
  const bad: string[] = [];
  GROWTH.forEach((g, i) => {
    const say = (what: string): number => bad.push(`${i} ${g.pad}${g.step} ${g.kind} ${g.x},${g.z}: ${what}`);
    const at = rim(g);
    for (const b of [...BUILDINGS, ...GROWTH.filter((_, j) => j !== i)]) if (at.some((p) => inside(p, b, 0.25)) || rim(b).some((p) => inside(p, g, 0.25))) say(`${b.kind} ${b.x.toFixed(1)},${b.z.toFixed(1)}`);
    for (const r of [ZONES[g.pad], DEPOTS[g.pad]]) if (r && at.some((p) => Math.hypot(p.x - r.x, p.z - r.z) < r.r + 0.4)) say('ring');
    for (const p of PEOPLE) if (inside(p, g, 0.9)) say(p.name);
    for (const n of nodes) if (inside(n, g, 0.8)) say(`node ${n.mat}`);
    for (const n of CRAGS) if (inside(n, g, 1.6)) say('crag');
    if (g.pad === 'sky') return;
    const hs = at.map((p) => t.at(p.x, p.z));
    if (Math.max(...hs) - Math.min(...hs) > 0.35 || Math.min(...hs) < 0.6) say(`ground ${Math.min(...hs).toFixed(2)}..${Math.max(...hs).toFixed(2)}`);
    // Ways that carts take from the ring to the store.
    if (g.pad === 'village' && at.some((p) => p.x > 107 && p.x < 126 && p.z > 67.4 && p.z < 74.6)) say('way');
    if (g.pad === 'forge' && at.some((p) => p.x > 98 && p.x < 109 && p.z > -57.6 && p.z < -50)) say('way');
    if (g.pad === 'hill' && at.some((p) => p.z > -53 && Math.abs(p.x - roadX(p.z)) < 2.2)) say('road');
  });
  expect(bad.join("\n")).toBe("");
});

test('every step brings something to every island, and a string of lanterns from the second on', () => {
  for (const pad of ['hill', 'village', 'frost', 'forge', 'sky']) for (const step of [1, 2, 3]) {
    expect(GROWTH.filter((g) => g.pad === pad && g.step === step).length, `${pad}${step}`).toBeGreaterThan(1);
    if (step > 1) expect(STRINGS.filter((s) => GROWTH[s.a].pad === pad && GROWTH[s.a].step === step).length, `${pad}${step}`).toBe(1);
  }
});

test('a stall comes up once there is room for it, is solid, and stands there again in the saved town', async () => {
  const b = await Bot.at('pho');
  const no = GROWTH.findIndex((g) => g.pad === 'village' && g.kind === 'stall');
  const s = GROWTH[no];
  b.go(s.x, s.y + 1, s.z);
  b.g.regulars.village = { on: true, grade: 1, days: 0, got: 0, day: -1 };
  b.run(5);
  // Somebody stands right there.
  expect(b.g.grown).not.toContain(no);
  expect(b.g.grown.length).toBe(GROWTH.filter((g) => g.pad === 'village' && g.step === 1).length - 1);
  b.go(s.x, s.y + 1, s.z + 4);
  b.run(3);
  expect(b.g.grown).toContain(no);
  // It walks against the counter and gets no further.
  b.run(4, () => {
    Object.assign(b.me.input, { mx: 0, mz: -1 });
    return false;
  });
  expect(b.me.body.translation().z).toBeGreaterThan(s.z + 0.8);
  const again = new Game(RAPIER);
  again.load(JSON.parse(JSON.stringify(b.g.save())) as ReturnType<Game['save']>);
  expect([...again.grown].sort()).toEqual([...b.g.grown].sort());
}, 30000);
