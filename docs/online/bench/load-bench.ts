import { gzipSync } from 'node:zlib';
import { CONTENT } from '@starlight/content/content';
import { MonsterField, type MonsterEnv } from '@starlight/sim/world/monsters';
import { buildVillage, PARCELS } from '@starlight/sim/world/world';
import { newVillage, advance, act } from '@starlight/sim/village';

const ms = (f: () => void, n = 1) => { const t = performance.now(); for (let i = 0; i < n; i++) f(); return (performance.now() - t) / n; };
const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const kb = (o: unknown) => { const j = JSON.stringify(o, (_k, v) => (v instanceof Set ? [...v] : v)); return [j.length, gzipSync(j).length]; };
const out: Record<string, unknown> = {};

// 1. build world cost + memory per world
global.gc?.();
const h0 = process.memoryUsage().heapUsed;
const worlds: any[] = [];
let tb = ms(() => { worlds.push(buildVillage()); }, 1);
for (let i = 0; i < 9; i++) worlds.push(buildVillage());
global.gc?.();
out.buildVillageMs = tb;
out.heapPerWorldMB = (process.memoryUsage().heapUsed - h0) / 10 / 1e6;
out.mapSize = { w: CONTENT.world.width, h: CONTENT.world.height };

// 2. monsters tick at 20 Hz with 1 player in the wilds (zones fill)
const world = worlds[0];
world.openStage = 3;
let seedv = 12345;
const rnd = () => ((seedv = (seedv * 1664525 + 1013904223) >>> 0) / 4294967296);
const env: MonsterEnv = { night: false, bossAvailable: () => true, onHit: () => {}, onBurnKill: () => {}, onEvent: () => {} };
const zones = CONTENT.combat.zones;
function runField(player: { x: number; y: number }, seconds: number, hz = 20) {
  const f = new MonsterField(world, CONTENT.combat.monsters, zones, rnd);
  const times: number[] = [];
  let maxAlive = 0;
  for (let t = 0; t < seconds; t += 1 / hz) {
    const t0 = performance.now();
    f.update(1 / hz, player, env);
    times.push(performance.now() - t0);
    maxAlive = Math.max(maxAlive, f.list.length);
  }
  return { f, mean: times.reduce((a, b) => a + b, 0) / times.length, p99: pct(times, 0.99), max: Math.max(...times), maxAlive };
}
// pick a player spot inside the first few zone areas
const spots = zones.slice(0, 6).map((z) => ({ x: (z.area[0] + z.area[2]) / 2, y: (z.area[1] + z.area[3]) / 2 }));
out.zones = zones.length;
out.field = spots.map((p) => { const r = runField(p, 120); return { p, mean: +r.mean.toFixed(3), p99: +r.p99.toFixed(3), max: +r.max.toFixed(2), maxAlive: r.maxAlive, snapshotBytes: kb(r.f.list) }; });
// fight-like stress: spawn a crowd near the player and chase
{
  const f = new MonsterField(world, CONTENT.combat.monsters, zones, rnd);
  const p = spots[0];
  const kinds = Object.keys(CONTENT.combat.monsters);
  for (let i = 0; i < 40; i++) f.spawnAt(kinds[i % kinds.length], p.x + (rnd() - 0.5) * 10, p.y + (rnd() - 0.5) * 10);
  const times: number[] = [];
  for (let i = 0; i < 20 * 60; i++) { const t0 = performance.now(); f.update(0.05, { x: p.x + Math.sin(i / 30) * 5, y: p.y + Math.cos(i / 30) * 5 }, env); times.push(performance.now() - t0); }
  out.stress40 = { mean: times.reduce((a, b) => a + b, 0) / times.length, p99: pct(times, 0.99), max: Math.max(...times), alive: f.list.length, snapshotBytes: kb(f.list) };
}

// 3. village state: size, advance cost, act cost
const v0 = newVillage(CONTENT, PARCELS, 777, 0, world.nodes);
out.villageNewBytes = kb(v0);
{
  let s = v0;
  const t0 = performance.now();
  let calls = 0;
  for (let m = 1; m <= 24 * 60 * 3; m++) { s = advance(s, 1000 * 1, CONTENT).state; calls++; }
  out.advance1sMsMean = (performance.now() - t0) / calls;
  out.villageAfter3DaysBytes = kb(s);
  const t1 = performance.now();
  for (let i = 0; i < 20000; i++) advance(s, 50, CONTENT);
  out.advance50msMs = (performance.now() - t1) / 20000;
}
console.log(JSON.stringify(out, null, 1));
