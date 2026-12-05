import { CONTENT } from '@starlight/content/content';
import { MonsterField, type MonsterEnv } from '@starlight/sim/world/monsters';
import { buildVillage, findPath } from '@starlight/sim/world/world';
const world = buildVillage(); world.openStage = 3;
let sv = 99; const rnd = () => ((sv = (sv * 1664525 + 1013904223) >>> 0) / 4294967296);
const env: MonsterEnv = { night: false, bossAvailable: () => true, onHit: () => {}, onBurnKill: () => {}, onEvent: () => {} };
const kinds = Object.keys(CONTENT.combat.monsters);
const states = ['idle','chase','windup','act','recover','stagger','dead'];
const zones = CONTENT.combat.zones;
const res: any[] = [];
for (const z of zones.slice(0, 8)) {
  const p = { x: (z.area[0] + z.area[2]) / 2, y: (z.area[1] + z.area[3]) / 2 };
  const f = new MonsterField(world, CONTENT.combat.monsters, zones, rnd);
  for (let i = 0; i < 20 * 60; i++) f.update(0.05, p, env);
  for (const R of [12, 20]) {
    const near = f.list.filter((m) => Math.hypot(m.x - p.x, m.y - p.y) <= R);
    const compact = near.map((m) => [m.id, kinds.indexOf(m.kind), Math.round(m.x * 10), Math.round(m.y * 10), Math.round(m.hp), states.indexOf(m.state), m.facing]);
    const msg = JSON.stringify({ t: 1, k: 1, m: compact, p: [[1, 100, 200, 1], [2, 110, 210, 0], [3, 90, 190, 1]] });
    const t0 = performance.now(); for (let i = 0; i < 2000; i++) JSON.stringify({ t: 1, k: 1, m: compact });
    res.push({ R, total: f.list.length, near: near.length, jsonBytes: msg.length, binEst: near.length * 14 + 3 * 12 + 8, stringifyMs: +((performance.now() - t0) / 2000).toFixed(4) });
  }
}
console.log(JSON.stringify(res));
// A*
const a = { x: 10, y: 10 };
for (const [max, to] of [[2500, { x: 70, y: 150 }], [60000, { x: 70, y: 200 }]] as const) {
  const t = performance.now(); let r: any; for (let i = 0; i < 20; i++) r = findPath(world, a, to, max); console.log('astar', max, ((performance.now() - t) / 20).toFixed(2), 'ms', r ? r.length : null);
}
console.log('rss MB', process.memoryUsage().rss / 1e6);
