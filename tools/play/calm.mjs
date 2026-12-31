// Does the view stay calm? Walks, runs, jumps, falls, swims, drives, sails, flies, swings and watches the ending in the real page, and tells how
// suddenly the lens changed its speed from one picture to the next and how fast it turned by itself. Nobody touches the mouse here, and what the
// script turns is taken off. Three pages side by side, about 50 s.   URL=http://localhost:5188/ node tools/play/calm.mjs [feet,wheels,air]
// ONLY=dive for scenes with that in their name, TRACE=1 to see the pictures around the worst one, OUT=<folder> for a photograph at the end of each page.
import path from 'node:path';
import { open } from './drive.mjs';

/** What is allowed: a change of speed between two pictures, m/s, and a turn that nobody asked for, rad/s. */
const JOLT = 16;
const TURN = 1.5;
process.env.LIMIT ??= '110';
/** The rules as the page has them; ROOT: the folder that the page is served from, when it is not this one. */
const sim = `/@fs${path.join(process.env.ROOT ?? path.resolve(import.meta.dirname, '../..'), 'packages/sim/src')}`;

async function page() {
  const g = await open({ width: 960, height: 540, dpr: 1, settings: { name: 'Thử', color: 3, tier: 'low', mouse: 1, music: 0, sound: 0 } });
  await g.page.click('text=Vào phố');
  await g.wait(1500);
  await g.ev(async (sim) => {
    const { app, stage } = window.pd;
    const G = app.link.host.game;
    const w = G.world;
    const me = [...w.players.values()][0];
    Object.assign(window, { S: await import(`${sim}/index.ts`), rope: await import(`${sim}/rope.ts`), G, W: w, me, R: [], asked: [0, 0], steer: null, scene: 0 });
    G.sandbox = true;
    G.changed = true;
    w.wish = { season: 0, kind: 'clear' };
    w.time = 1440 * 5 + (10 - 17.2 + 24) * 60;
    window.put = (x, z, up = 0.7, y = app.terrain.ground(x, 60, z)) => {
      me.body.setTranslation({ x, y: y + up, z }, true);
      me.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    };
    // As a hand does it: it gathers speed and slows down again.
    const goes = [0, 0];
    window.turn = (yaw, pitch, dt) => {
      const { eye } = app;
      const left = [Math.atan2(Math.sin(yaw - eye.yaw), Math.cos(yaw - eye.yaw)), pitch - eye.pitch];
      left.forEach((d, i) => {
        const want = Math.sign(d) * Math.min(2.5, Math.sqrt(16 * Math.abs(d)), Math.abs(d) / dt);
        goes[i] += Math.max(-10 * dt, Math.min(10 * dt, want - goes[i]));
        eye[i ? 'pitch' : 'yaw'] += goes[i] * dt;
        asked[i] += goes[i] * dt;
      });
    };
    const own = app.frame.bind(app);
    app.frame = (dt) => {
      const p = app.mirror.players.get(app.mirror.you)?.track.p;
      if (window.steer && p) steer(p, dt);
      const { yaw, pitch } = { yaw: asked[0], pitch: asked[1] };
      asked[0] = asked[1] = 0;
      own(dt);
      const c = stage.camera;
      R.push({ dt, me: p?.y ?? 0, x: c.position.x, y: c.position.y, z: c.position.z, up: c.rotation.x, to: c.rotation.y, roll: c.rotation.z, yaw, pitch, dark: document.getElementById('ui').classList.contains('dark') });
    };
  }, sim);
  /** Runs a scene and measures from `lead` seconds after its start on. `least`: so far the lens has to come, m, or nothing was tried. */
  g.scene = async (name, start, act, lead = 0.6, least = 0) => {
    if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) return;
    if (start) await start();
    await g.wait(lead * 1000);
    await g.ev(() => void (R.length = 0));
    await act();
    const r = await g.ev(() => {
      const r = R.splice(0);
      const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
      let [jolt, turn, roll, way, late, at] = [0, 0, 0, 0, 0, ''];
      let v = null;
      let worst = 0;
      const js = [0];
      for (let i = 1; i < r.length; i++) {
        const [a, b] = [r[i - 1], r[i]];
        if (b.dt > 0.04) late++;
        // In the dark the lens may be anywhere.
        if (b.dark || a.dark) {
          v = null;
          js.push(0);
          continue;
        }
        const n = [b.x - a.x, b.y - a.y, b.z - a.z].map((d) => d / b.dt);
        way += Math.hypot(...n) * b.dt;
        const j = v ? Math.hypot(n[0] - v[0], n[1] - v[1], n[2] - v[2]) : 0;
        js.push(j);
        if (j > jolt) [jolt, worst, at] = [j, i, `${b.x.toFixed(0)} ${b.y.toFixed(0)} ${b.z.toFixed(0)}`];
        v = n;
        // To the side it counts less the more the lens looks up or down.
        turn = Math.max(turn, Math.hypot(wrap(b.to - a.to - b.yaw) * Math.cos(b.up), wrap(b.up - a.up + b.pitch)) / b.dt);
        roll = Math.max(roll, Math.abs(b.roll));
      }
      const trace = r.slice(Math.max(0, worst - 8), worst + 9).map((q, i) => `${(q.dt * 1000).toFixed(1).padStart(6)} ms  lens ${q.x.toFixed(2)} ${q.y.toFixed(2)} ${q.z.toFixed(2)}  bean ${q.me.toFixed(2)}  ${js[Math.max(0, worst - 8) + i]?.toFixed(1)}`);
      return { n: r.length, jolt, turn, roll, way, late, at, trace };
    });
    const bad = r.jolt > JOLT || r.turn > TURN;
    g.lines.push(`${bad ? 'NOT CALM' : 'calm    '} ${name.padEnd(26)} speed changes by ${r.jolt.toFixed(1).padStart(5)} m/s, turns by itself ${r.turn.toFixed(2)} rad/s, leans ${((r.roll * 180) / Math.PI).toFixed(1)}°, lens went ${r.way.toFixed(0)} m in ${r.n} pictures${r.late ? `, ${r.late} late` : ''}${bad ? ` (at ${r.at})` : ''}`);
    if (process.env.TRACE) g.lines.push(...r.trace.map((t) => `          ${t}`));
    g.bad += bad ? 1 : 0;
    if (r.way < least) g.lines.push(`NOT DONE  ${name}: ${least} m were expected`), g.bad++;
  };
  /** Goes along these points on the ground until the time is up. */
  g.along = (pts) => g.ev((pts) => {
    let i = 0;
    window.steer = (p, dt) => {
      if (i < pts.length - 1 && Math.hypot(pts[i][0] - p.x, pts[i][1] - p.z) < 2) i++;
      turn(Math.atan2(pts[i][0] - p.x, pts[i][1] - p.z), -0.12, dt);
    };
  }, pts);
  g.free = () => g.ev(() => void (window.steer = null));
  /** Puts up a ready-made machine at a place, m, and sits down in it. */
  g.sit = async (id, x, y, z) => {
    const fail = (why) => void (g.lines.push(`NOT DONE  ${id}: ${why}`), g.bad++);
    await g.ev(([id, x, y, z]) => {
      G.command(me.id, { c: 'stand' });
      put(x + 2, z, 2, Math.max(y, 0));
      // The rules count in blocks of half a metre.
      G.command(me.id, { c: 'stamp', plan: S.toBlueprint(S.buildPreset(id), id), x: x * 2, y: y * 2, z: z * 2, yaw: 0 });
    }, [id, x, y, z]);
    await g.wait(900);
    const seat = await g.ev((id) => {
      // Not one from an earlier scene: a drawing that did not fit would go unnoticed.
      const m = [...W.machines.values()].filter((o) => o.con.name === id).at(-1);
      const s = m?.con.parts.find((p) => p.kind === 'seat');
      if (!s) return null;
      const a = m.posOf(s);
      put(a.x, a.z, 0.9, a.y);
      return { c: 'use', con: m.con.id, part: s.id };
    }, id);
    if (!seat) return fail('it could not be put up there');
    await g.wait(500);
    await g.scene(`sit down in the ${id}`, null, async () => { await g.ev((u) => void G.command(me.id, u), seat); await g.wait(900); }, 0);
    if ((await g.ev(() => me.seat?.c)) !== seat.con) fail('nobody sits in it');
  };
  g.stand = (id) => g.scene(`get up from the ${id}`, null, async () => { await g.ev(() => G.command(me.id, { c: 'stand' })); await g.wait(900); }, 0);
  g.hold = async (keys, ms) => {
    for (const k of keys) await g.down(k);
    await g.wait(ms);
    for (const k of keys) await g.up(k);
  };
  Object.assign(g, { lines: [], bad: 0 });
  return g;
}

const PAGES = {
  feet: async (g) => {
    await g.scene('walk past the stalls', async () => { await g.ev(() => put(14, 38)); await g.along([[4, 38], [-8, 38], [-22, 36]]); await g.down('w'); }, () => g.wait(4000));
    await g.scene('run and jump', () => g.down('Shift'), async () => { for (let i = 0; i < 5; i++) { await g.hold(['Space'], 120); await g.wait(780); } });
    await g.scene('run through the wood', async () => { await g.ev(() => put(-84, 14)); await g.along([[-70, 4], [-60, 14], [-74, 22], [-90, 12]]); }, () => g.wait(5000));
    await g.scene('run around the workshop', async () => { await g.ev(() => put(-60, 50)); await g.along([[-72, 47], [-84, 44], [-86, 34], [-74, 30], [-60, 36]]); }, () => g.wait(5500));
    await g.up('Shift');
    await g.up('w');
    await g.free();
    await g.scene('fall from 14 m', () => g.ev(() => put(14, 38, 14)), () => g.wait(2400), 0.05);
    await g.scene('fall into the sea', () => g.ev(() => put(-30, 40, 14)), () => g.wait(2600), 0.05);
    await g.scene('swim and dive', async () => { await g.ev(() => { put(6, 92, 0.2, 0); window.pd.app.eye.yaw = 0.3; }); await g.down('w'); await g.wait(900); }, async () => { await g.wait(1500); await g.hold(['c'], 1800); await g.hold(['Space'], 1500); });
    await g.up('w');
    // Up the stairs that wind round the lighthouse, and once around on its gallery, with the tower between the lens and the bean.
    await g.scene('climb the lighthouse', async () => {
      await g.ev(() => {
        const { x, y, z } = S.LIGHTHOUSE;
        const a0 = -0.5;
        put(x + Math.sin(a0) * 2.1, z + Math.cos(a0) * 2.1, 0.7, y);
        window.pd.app.eye.yaw = a0 + Math.PI / 2;
        window.steer = (p, dt) => {
          const a = Math.atan2(p.x - x, p.z - z) + 0.45;
          turn(Math.atan2(x + Math.sin(a) * 2.1 - p.x, z + Math.cos(a) * 2.1 - p.z), -0.12, dt);
        };
      });
    }, () => g.hold(['w'], 5600));
    if (!process.env.ONLY && !(await g.ev(() => me.body.translation().y > S.LIGHTHOUSE.y + S.LIGHTHOUSE.floor))) g.lines.push('NOT DONE  nobody came up the lighthouse'), g.bad++;
    await g.scene('look around up there', () => g.ev(() => {
      let to = window.pd.app.eye.yaw;
      window.steer = (p, dt) => turn((to += 1.4 * dt), -0.12, dt);
    }), () => g.wait(5000));
    await g.free();
  },
  wheels: async (g) => {
    await g.sit('cart', -75, 3, 52);
    await g.scene('drive and turn', () => g.down('w'), async () => { await g.wait(1800); await g.hold(['a'], 1500); await g.wait(600); await g.hold(['d'], 1500); await g.wait(500); }, 0.6, 20);
    await g.up('w');
    await g.scene('brake', null, () => g.hold(['s'], 1300), 0);
    await g.stand('cart');
    await g.sit('boat', 6, 0.5, 92);
    await g.scene('sail and turn', () => g.down('w'), async () => { await g.wait(2200); await g.hold(['a'], 2000); await g.wait(800); }, 0.6, 12);
    await g.up('w');
    await g.stand('boat');
    await g.sit('drone', -75, 3, 52);
    await g.scene('fly up, on and round', null, async () => { await g.hold(['Space'], 2200); await g.down('w'); await g.wait(1600); await g.hold(['a'], 1500); await g.wait(500); await g.up('w'); await g.wait(1200); }, 0.6, 15);
    await g.scene('fly down', null, () => g.hold(['c'], 2200), 0);
    await g.stand('drone');
  },
  air: async (g) => {
    await g.scene('swing on a rope', async () => {
      await g.ev(() => {
        put(-57.2, 50, 0, 13);
        window.pd.app.eye.yaw = Math.PI / 2;
        const r = { id: W.id(), len: 6, goal: 6, a: { k: 'still', at: { x: -60, y: 16, z: 50 } }, b: undefined, hands: new Map(), pull: 0, load: 0, slip: 0 };
        W.ropes.set(r.id, r);
        rope.holdRope(W, me, r, 4.1);
        window.line = r;
      });
    }, async () => { for (let i = 0; i < 3; i++) { await g.hold(['w'], 700); await g.hold(['s'], 700); } });
    await g.scene('let go of it', null, async () => { await g.ev(() => { me.rope = 0; line.hands.delete(me.id); }); await g.wait(1800); }, 0);
    await g.scene('the ending', async () => {
      await g.ev(() => { put(S.SKY.x + 7, S.SKY.z + 4, 0.7, S.SKY.h); window.pd.app.eye.yaw = 2; });
      await g.wait(900);
    }, async () => { await g.ev(() => window.pd.app.finale.start({ ...window.pd.app.mirror.players.get(window.pd.app.mirror.you).track.p })); await g.wait(14500); await g.key('Escape'); await g.wait(1200); });
    await g.scene('ride the dragon', async () => {
      await g.ev(() => {
        W.time = 1440 * 6 + (19.2 - 17.2) * 60;
        G.dragon = W.time - S.RISING - 12;
        G.changed = true;
      });
      await g.wait(700);
      await g.ev(() => {
        const f = S.dragonAt(G.dragon, W.time);
        const q = S.spine(f.s - 7, f.end);
        put(q.x, q.z, S.SEAT + 0.4, q.y);
      });
    }, () => g.wait(5000), 0.3);
    if (!(await g.ev(() => !!window.pd.app.mirror.players.get(window.pd.app.mirror.you).flies))) g.lines.push('NOT DONE  the dragon went without its rider'), g.bad++;
  },
};
const names = (process.argv[2] ?? Object.keys(PAGES).join()).split(',');
const all = await Promise.all(names.map(async (n) => {
  const g = await page();
  await PAGES[n](g).catch((e) => { g.lines.push(`NOT DONE  ${n}: ${String(e).slice(0, 200)}`); g.bad++; });
  if (process.env.OUT) await g.shot(`calm-${n}`);
  const errors = g.errors.filter((e) => !/403/.test(e));
  await g.browser.close();
  return { n, lines: g.lines, bad: g.bad + (errors.length ? 1 : 0), errors };
}));
for (const { n, lines, errors } of all) console.log(`== ${n}\n${lines.join('\n')}${errors.length ? `\nerrors ${errors.length}: ${errors[0]}` : ''}`);
const bad = all.reduce((a, x) => a + x.bad, 0);
console.log(bad ? `${bad} not calm` : 'all calm');
process.exit(bad ? 1 : 0);
