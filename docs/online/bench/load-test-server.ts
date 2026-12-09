// Load test server: ONE shared world, N websocket players, interest management (AOI), 20 Hz tick, 10 Hz snapshots.
import { WebSocketServer, type WebSocket } from 'ws';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { CONTENT } from '@starlight/content/content';
import { MonsterField, type MonsterEnv } from '@starlight/sim/world/monsters';
import { buildVillage, walkable } from '@starlight/sim/world/world';

const N = +(process.env.N ?? 100), AOI = +(process.env.AOI ?? 20), CAP = +(process.env.CAP ?? 1e9), SNAP_HZ = +(process.env.SNAP_HZ ?? 10), SECS = +(process.env.SECS ?? 20), PORT = +(process.env.PORT ?? 8799), SCEN = process.env.SCEN ?? 'spread';
const TICK_HZ = 20;
const world = buildVillage(); world.openStage = 3;
let sv = 7; const rnd = () => ((sv = (sv * 1664525 + 1013904223) >>> 0) / 4294967296);
const env: MonsterEnv = { night: false, bossAvailable: () => true, onHit: () => {}, onBurnKill: () => {}, onEvent: () => {} };
const zones = CONTENT.combat.zones.filter((z) => z.stage <= 3);
const kinds = Object.keys(CONTENT.combat.monsters);
// Static snapshot list: every zone full (sum of max) at its zone area. Cost proxy: same number of monsters in chase around one player.
const mons: { id: number; k: number; x: number; y: number; hp: number; s: number }[] = [];
for (const z of zones) for (let i = 0; i < z.max; i++) mons.push({ id: mons.length + 1, k: kinds.indexOf(z.monster), x: z.area[0] + rnd() * (z.area[2] - z.area[0]), y: z.area[1] + rnd() * (z.area[3] - z.area[1]), hp: 50, s: 1 });
const field = new MonsterField(world, CONTENT.combat.monsters, CONTENT.combat.zones, rnd);
const proxyP = { x: 40, y: 20 };
for (let i = 0; i < mons.length; i++) field.spawnAt(kinds[i % kinds.length], proxyP.x + (rnd() - 0.5) * 10, proxyP.y + (rnd() - 0.5) * 10);

type P = { id: number; x: number; y: number; ws: WebSocket; dir: number };
const players = new Map<number, P>();
let nextId = 1;
const wss = new WebSocketServer({ port: PORT });
let bytesOut = 0, msgsOut = 0, bytesIn = 0, msgsIn = 0;
wss.on('connection', (ws) => {
  const id = nextId++;
  let x: number, y: number;
  if (SCEN === 'crowd') { x = 14 + rnd() * 20; y = 6 + rnd() * 20; } else { x = 4 + rnd() * 88; y = 4 + rnd() * 208; }
  const p: P = { id, x, y, ws, dir: 0 }; players.set(id, p);
  ws.on('message', (d) => {
    bytesIn += (d as Buffer).length; msgsIn++;
    const m = JSON.parse(d.toString()); // {dx,dy}: intended step; server clamps speed and checks walkable
    const nx = p.x + Math.max(-0.4, Math.min(0.4, m.dx)), ny = p.y + Math.max(-0.4, Math.min(0.4, m.dy));
    if (walkable(world, Math.round(nx), Math.round(ny))) { p.x = nx; p.y = ny; }
  });
  ws.on('close', () => players.delete(id));
});

const h = monitorEventLoopDelay({ resolution: 1 }); h.enable();
const tickMs: number[] = [], snapMs: number[] = [];
let tickN = 0, started = 0, cpu0 = process.cpuUsage(), t0 = 0, aoiMonsSum = 0, aoiPlSum = 0, snaps = 0;
function snapshot() {
  const ps = [...players.values()];
  for (const me of ps) {
    const pl: number[][] = [];
    for (const o of ps) if (o !== me && Math.abs(o.x - me.x) <= AOI && Math.abs(o.y - me.y) <= AOI) pl.push([o.id, Math.round(o.x * 10), Math.round(o.y * 10), o.dir]);
    if (pl.length > CAP) { pl.sort((a, b) => (a[1] - me.x * 10) ** 2 + (a[2] - me.y * 10) ** 2 - ((b[1] - me.x * 10) ** 2 + (b[2] - me.y * 10) ** 2)); pl.length = CAP; }
    const ms: number[][] = [];
    for (const m of mons) if (Math.abs(m.x - me.x) <= AOI && Math.abs(m.y - me.y) <= AOI) ms.push([m.id, m.k, Math.round(m.x * 10), Math.round(m.y * 10), m.hp, m.s]);
    const s = JSON.stringify({ t: tickN, p: pl, m: ms });
    bytesOut += s.length; msgsOut++; aoiMonsSum += ms.length; aoiPlSum += pl.length; snaps++;
    me.ws.send(s);
  }
}
const iv = setInterval(() => {
  if (players.size < N) return;
  if (!started) { started = 1; t0 = performance.now(); cpu0 = process.cpuUsage(); h.reset(); bytesOut = msgsOut = bytesIn = msgsIn = aoiMonsSum = aoiPlSum = snaps = 0; }
  const a = performance.now();
  field.update(1 / TICK_HZ, proxyP, env);
  // nearest-player lookup per monster (naive O(M*P)) so every monster has a target
  let acc = 0; for (const m of mons) { let best = 1e9; for (const p of players.values()) { const d = (p.x - m.x) ** 2 + (p.y - m.y) ** 2; if (d < best) best = d; } acc += best; }
  tickN++;
  const b = performance.now();
  if (tickN % (TICK_HZ / SNAP_HZ) === 0) snapshot();
  const c = performance.now();
  tickMs.push(b - a); snapMs.push(c - b);
  if (performance.now() - t0 > SECS * 1000) {
    const wall = (performance.now() - t0) / 1000, cpu = process.cpuUsage(cpu0);
    const pct = (arr: number[], q: number) => [...arr].sort((x, y) => x - y)[Math.floor(arr.length * q)];
    const snapOnly = snapMs.filter((_, i) => (i + 1) % (TICK_HZ / SNAP_HZ) === 0);
    console.log(JSON.stringify({ scen: SCEN, N, AOI, CAP: CAP > 1e8 ? 'none' : CAP, snapHz: SNAP_HZ, monsters: mons.length,
      serverCpuPct: +(((cpu.user + cpu.system) / 1e6 / wall) * 100).toFixed(1), rssMB: +(process.memoryUsage().rss / 1e6).toFixed(0),
      tickSimMs: { mean: +(tickMs.reduce((x, y) => x + y, 0) / tickMs.length).toFixed(2), p99: +pct(tickMs, 0.99).toFixed(2) },
      snapRoundMs: { mean: +(snapOnly.reduce((x, y) => x + y, 0) / snapOnly.length).toFixed(2), p99: +pct(snapOnly, 0.99).toFixed(2), max: +Math.max(...snapOnly).toFixed(2) },
      eventLoopLagMs: { p99: +(h.percentile(99) / 1e6).toFixed(1), max: +(h.max / 1e6).toFixed(1) },
      outKBps: +(bytesOut / 1024 / wall).toFixed(0), outKBpsPerPlayer: +(bytesOut / 1024 / wall / N).toFixed(1), inKBps: +(bytesIn / 1024 / wall).toFixed(0),
      avgMsgBytes: Math.round(bytesOut / msgsOut), avgMonstersInAOI: +(aoiMonsSum / snaps).toFixed(1), avgPlayersInAOI: +(aoiPlSum / snaps).toFixed(1) }));
    clearInterval(iv); wss.close(); process.exit(0);
  }
}, 1000 / TICK_HZ);
