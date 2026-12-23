// How often a bean that simply walks up to something can use it at once.
// Every try stands somewhere round the thing, looks roughly at it, and asks what E would do.
//   N=60 node tools/play/reach.mjs [name...]
import { open } from './drive.mjs';

const TRIES = Number(process.env.N ?? 40);
const only = process.argv.slice(2);
const SIM = `/@fs${process.env.ROOT ?? new URL('../..', import.meta.url).pathname}/packages/sim/src/index.ts`.replace('//packages', '/packages');
const g = await open({ width: 1280, height: 720, settings: { name: 'Thử', color: 3, tier: 'low', mouse: 1, music: 0, sound: 0 } });
await g.page.click('text=Vào phố');
await g.wait(500);

/** Things to walk up to: where, how far their middle is from their edge, and what E has to do there. */
const cases = await g.ev(async (sim) => {
  const S = await import(sim);
  const { app } = pd;
  const s = app.link.host.game;
  const w = s.world;
  s.sandbox = true;
  s.world.time = ((10 - 17.2 + 24) % 24) * 60;
  s.done.push('first', 'bridge', 'cart', 'pho', 'lamps');
  s.changed = true;
  const id = [...w.players.keys()][0];
  globalThis.meId = id;
  const go = (x, y, z) => w.players.get(id).body.setTranslation({ x, y, z }, true);
  const out = [];
  const newest = () => [...w.machines.values()].at(-1);
  const single = (kind, i, name = kind) => {
    const x = -84 + i * 6;
    go(x + 2, 4, 44);
    s.command(id, { c: 'place', kind, con: 0, x: Math.floor(x / 0.5), y: 6, z: 88, dir: 2, yaw: 0, paint: 0 });
    const m = newest();
    out.push({ name, x: x + 0.25, y: 3.25, z: 44.25, r: 0.3, con: m.con.id });
  };
  ['lever', 'furnace', 'stove', 'icebox', 'stall'].forEach((k, i) => single(k, i));
  const cart = S.toBlueprint(S.buildPreset('cart'), 'Xe thồ');
  {
    go(-70, 4, 52);
    s.command(id, { c: 'stamp', plan: cart, x: -150, y: 6, z: 104, yaw: 0 });
    const m = newest();
    const seat = m.con.parts.find((p) => p.kind === 'seat');
    const at = m.posOf(seat);
    out.push({ name: 'cart seat', ...at, r: 1.4, con: m.con.id });
  }
  const crate = (name, x, y, z, r = 0.25) => out.push({ name, x, y, z, r, item: w.spawnItem('crate', { x, y, z }).id });
  crate('crate', -64, 3.4, 50);
  crate('crate at a wall', -66, 3.4, 23.75);
  crate('crate by a person', -68.9, 3.4, 24.9);
  const at = (kind, pad) => S.BUILDINGS.find((b) => b.kind === kind && b.pad === pad);
  for (const [name, b] of [['board', at('board', 'home')], ['bench', at('bench', 'home')], ['market stall', at('stall', 'market')]]) out.push({ name, x: b.x, y: b.y + 0.5, z: b.z, r: Math.max(b.half[0], b.half[2]) * 0.8, building: b.kind, yaw: b.yaw });
  const p = S.PEOPLE[0];
  out.push({ name: 'person', x: p.x, y: p.y + 0.6, z: p.z, r: 0.35, person: p.name });
  for (const mat of ['wood', 'stone', 'rice', 'bamboo']) {
    const n = w.nodes.find((x) => x.mat === mat);
    out.push({ name: `node ${mat}`, x: n.x, y: n.y + 0.5, z: n.z, r: 0.4, node: n.id });
  }
  // The same with goods in the arms: onto a vehicle, into a box, into the ring of a customer.
  const cartOne = out.find((o) => o.name === 'cart seat');
  const load = w.spawnItem('crate', { x: -64, y: 3.4, z: 54 }).id;
  const mid = w.machines.get(cartOne.con);
  const bed = mid.posOf(mid.con.parts[0]);
  out.push({ name: 'crate onto cart', x: bed.x + 1, y: bed.y, z: bed.z + 1, r: 1.7, carry: load, bed: cartOne.con });
  // Building on a parked vehicle, and on open ground.
  for (const kind of ['wood', 'motor']) out.push({ name: `${kind} on a cart`, x: bed.x + 1, y: bed.y, z: bed.z + 1, r: 1.7, tool: kind, on: cartOne.con });
  out.push({ name: 'wood on the ground', x: -60, y: 3.2, z: 52, r: 1, tool: 'wood' });
  // From the water: into a boat, and to goods that float.
  const sea = (() => { for (let x = -120; x < 60; x += 2) for (let z = 60; z < 110; z += 2) if ([-6, 0, 6].every((i) => [-6, 0, 6].every((j) => app.terrain.at(x + i, z + j) < -2.5))) return { x, z }; })();
  go(sea.x + 4, 0.5, sea.z);
  s.command(id, { c: 'stamp', plan: S.toBlueprint(S.buildPreset('boat'), 'Thuyền'), x: sea.x * 2, y: 0, z: sea.z * 2, yaw: 0 });
  const boatId = newest().con.id;
  s.command(id, { c: 'live', con: boatId, on: true });
  const hull = w.machines.get(boatId);
  out.push({ name: 'boat, swimming', ...hull.posOf(hull.con.parts.find((p) => p.kind === 'seat')), r: 1.3, con: hull.con.id });
  crate('crate afloat', sea.x + 5, 0.3, sea.z + 5);
  for (const kind of ['pig', 'hen']) { const i = [...w.items.values()].find((x) => x.kind === kind); const q = w.itemBody(i.id).translation(); out.push({ name: kind, x: q.x, y: q.y, z: q.z, r: 0.25, item: i.id }); }
  out.push({ name: 'paint on a cart', x: bed.x + 1, y: bed.y, z: bed.z + 1, r: 1.7, brush: 'paint', on: cartOne.con });
  const box = out.find((o) => o.name === 'icebox');
  out.push({ ...box, name: 'crate into icebox', carry: load, con: box.con });
  return out;
}, SIM);

const rows = [];
for (const c of cases) {
  if (only.length && !only.some((o) => c.name.includes(o))) continue;
  const r = await g.ev(async ([c, tries]) => {
    const { app } = pd;
    const s = app.link.host.game;
    const body = s.world.players.get(meId).body;
    // The same tries every time.
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const nap = (ms) => new Promise((ok) => setTimeout(ok, ms));
    if (c.on) s.world.setLive(s.world.constructs.get(c.on), true);
    app.hands.setTool(c.tool ? { t: 'part', kind: c.tool } : c.brush ? { t: 'brush', what: c.brush } : { t: 'none' });
    app.hands.paint = 5;
    let ok = 0;
    let byR = 0;
    const missed = {};
    for (let i = 0; i < tries; i++) {
      // Animals walk about.
      if (c.item) { const q = s.world.itemBody(c.item).translation(); Object.assign(c, { x: q.x, y: q.y, z: q.z }); }
      const a = c.yaw !== undefined ? c.yaw + (rnd() - 0.5) * 1.8 : rnd() * Math.PI * 2;
      const d = c.r + 0.55 + rnd() * 1.2;
      const x = c.x + Math.sin(a) * d;
      const z = c.z + Math.cos(a) * d;
      body.setTranslation({ x, y: Math.max(app.terrain.ground(x, c.y + 1.5, z), 0) + 0.6, z }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      if (c.carry) {
        s.command(meId, { c: 'drop' });
        const b = s.world.itemBody(c.carry);
        b.setTranslation({ x: x + Math.sin(a) * 0.5, y: body.translation().y + 0.2, z: z + Math.cos(a) * 0.5 }, true);
        b.setLinvel({ x: 0, y: 0, z: 0 }, true);
        s.command(meId, { c: 'grab', item: c.carry });
        for (let k = 0; k < 18; k++) app.frame(1 / 60);
      }
      app.eye.yaw = Math.atan2(c.x - x, c.z - z) + (rnd() - 0.5) * 0.9;
      app.eye.pitch = -0.02 - rnd() * 0.4;
      // Frames run by hand, so a hundred tries take seconds.
      for (let k = 0; k < 12; k++) app.frame(1 / 60);
      if (i % 8 === 7) await nap(0);
      const h = app.hands;
      const what = () => {
        const hit = h.hit;
        const act = h.action;
        if (c.brush) return h.cmd?.c === c.brush && h.cmd.con === c.on;
        if (c.tool) return h.ghosts.length > 0 && !h.tip?.bad && (!c.on || h.cmd?.con === c.on);
        if (c.carry && !app.mirror.players.get(app.mirror.you).carry) return false;
        if (c.bed) return (act?.c === 'drop' && act.yaw !== undefined) || (act?.c === 'use' && act.con === c.bed);
        if (c.item) return act?.c === 'grab' && act.item === c.item;
        if (c.con) return (act?.c === 'use' && act.con === c.con) || (hit?.t === 'part' && hit.con.id === c.con);
        if (c.building) return hit?.t === 'building' && hit.b.kind === c.building;
        if (c.person) return hit?.t === 'person';
        return act?.c === 'mine' && act.node === c.node;
      };
      if (what()) ok++;
      // Several things side by side: R goes through them.
      else if ([1, 2, 3].some(() => { h.turn(false); app.frame(1 / 60); return what(); })) byR++;
      else {
        if (c.bed) globalThis.bad = { x, z, yaw: app.eye.yaw, pitch: app.eye.pitch, tip: h.tip, land: h.land, carry: app.mirror.players.get(app.mirror.you).carry };
        if (c.tool) globalThis.bad = { x, z, yaw: app.eye.yaw, pitch: app.eye.pitch, tip: h.tip };
        const k = c.tool ? h.tip?.bad ?? (h.cmd ? 'elsewhere' : 'no ghost') : h.hit ? `${h.hit.t}${h.hit.t === 'building' ? ` ${h.hit.b.kind}` : ''}` : 'nothing';
        missed[k] = (missed[k] ?? 0) + 1;
      }
    }
    return { ok, byR, of: tries, missed };
  }, [c, TRIES]);
  rows.push(r);
  console.log(c.name.padEnd(18), `${Math.round((r.ok / r.of) * 100)}%`.padStart(5), r.byR ? `+${Math.round((r.byR / r.of) * 100)}% with R` : '', JSON.stringify(r.missed));
}
console.log('all'.padEnd(18), `${Math.round((rows.reduce((a, r) => a + r.ok + (r.byR ?? 0), 0) / rows.reduce((a, r) => a + r.of, 0)) * 100)}%`.padStart(5));
if (process.env.WHY) console.log(JSON.stringify(await g.ev(() => globalThis.bad ?? null)));
await g.shot('reach');
await g.browser.close();
