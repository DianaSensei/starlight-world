// How often a part in hand can be put on a machine by someone who just stands beside it and looks roughly at it.
//   N=24 DECK=3x5 node tools/play/fit.mjs [part...]
import { open } from './drive.mjs';

const TRIES = Number(process.env.N ?? 24);
const [WIDE, LONG] = (process.env.DECK ?? '3x5').split('x').map(Number);
const only = process.argv.slice(2);
const SIM = `/@fs${process.env.ROOT ?? new URL('../..', import.meta.url).pathname}/packages/sim/src/index.ts`.replace('//packages', '/packages');
const g = await open({ width: 1280, height: 720, settings: { name: 'Thử', color: 3, tier: 'low', mouse: 1, music: 0, sound: 0 } });
await g.page.click('text=Vào phố');
await g.wait(500);
const kinds = await g.ev(async ([sim, W, L]) => {
  const S = await import(sim);
  const s = pd.app.link.host.game;
  s.sandbox = true;
  s.world.time = ((10 - 17.2 + 24) % 24) * 60;
  s.done.push('first', 'bridge', 'cart', 'pho', 'lamps');
  s.changed = true;
  const id = [...s.world.players.keys()][0];
  globalThis.meId = id;
  // A deck of blocks, one block above the ground, as a cart looks before it gets its wheels.
  s.world.players.get(id).body.setTranslation({ x: -72, y: 4, z: 54 }, true);
  s.command(id, { c: 'place', kind: 'wood', con: 0, x: -140, y: 7, z: 104, dir: 2, yaw: 0, paint: 0 });
  const id0 = [...s.world.machines.values()].at(-1).con.id; const m = { get con() { return s.world.constructs.get(id0); } };
  const root = m.con.parts[0].id; const at = (x, z) => m.con.parts.find((p) => p.x === x && p.z === z)?.id ?? root;
  for (let x = 0; x < W; x++) for (let z = 0; z < L; z++) if (x || z) s.command(id, { c: 'place', kind: 'wood', con: m.con.id, x, y: 0, z, dir: 2, yaw: 0, paint: 0, on: x ? at(x - 1, z) : at(x, z - 1) });
  globalThis.deck = m.con.id;
  return Object.keys(S.PARTS);
}, [SIM, WIDE, LONG]);

const rows = [];
for (const kind of kinds) {
  if (only.length && !only.includes(kind)) continue;
  rows.push(await g.ev(async ([kind, tries, W, L]) => {
    const { app } = pd;
    const w = app.link.host.game.world;
    const body = w.players.get(meId).body;
    const m = w.machines.get(deck);
    const p0 = m.posOf(m.con.parts[0]);
    const mid = { x: p0.x + (W - 1) / 4, z: p0.z + (L - 1) / 4 };
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    app.hands.setTool({ t: 'part', kind });
    const r = { kind, ok: 0, odd: 0, missed: {} };
    for (let i = 0; i < tries; i++) {
      const side = i % 4;
      const u = rnd() - 0.5;
      const gap = 0.5 + rnd() * 1.4;
      const x = mid.x + (side < 2 ? (side ? 1 : -1) * (W / 4 + gap) : (u * W) / 2);
      const z = mid.z + (side < 2 ? (u * L) / 2 : (side === 3 ? 1 : -1) * (L / 4 + gap));
      // From far away: after a bean that is put a few metres further the lens takes its time, and it would be asked on its way.
      body.setTranslation({ x: x + 60, y: 40, z }, true);
      app.frame(1 / 60);
      body.setTranslation({ x, y: app.terrain.ground(x, 5, z) + 0.6, z }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      app.eye.yaw = Math.atan2(mid.x - x, mid.z - z) + (rnd() - 0.5) * 0.7;
      app.eye.pitch = -0.02 - rnd() * 0.45;
      for (let k = 0; k < 14; k++) app.frame(1 / 60);
      if (i % 8 === 7) await new Promise((ok) => setTimeout(ok, 0));
      const h = app.hands;
      const c = h.cmd;
      // The one part that belongs on the ground goes where the reticle meets it.
      const down = kind === 'foundation' && c?.con === 0 && h.hit?.t === 'ground' && Math.hypot((c.x + 0.5) / 2 - h.hit.at.x, (c.z + 0.5) / 2 - h.hit.at.z) < 0.36;
      if (down) {
        r.down = (r.down ?? 0) + 1;
        r.ok++;
        // A wheel on top of a deck or hanging below it can be built, but nobody means that.
      } else if (c && c.con === deck) ((kind === 'wheel' || kind === 'motor') && (c.dir === 2 || c.dir === 3) ? r.odd++ : r.ok++);
      else {
        const why = h.tip?.bad ?? (c ? 'on the ground instead' : 'nothing');
        r.missed[why] = (r.missed[why] ?? 0) + 1;
      }
    }
    return r;
  }, [kind, TRIES, WIDE, LONG]));
}
const pct = (n) => `${Math.round((100 * n) / TRIES)}%`.padStart(5);
for (const r of rows) console.log(r.kind.padEnd(14), pct(r.ok), r.odd ? `odd ${pct(r.odd)}` : '', r.down ? `on the ground it points at ${pct(r.down)}` : '', JSON.stringify(r.missed));
console.log('all'.padEnd(14), pct(rows.reduce((a, r) => a + r.ok, 0) / rows.length), 'errors', g.errors.length);
await g.browser.close();
