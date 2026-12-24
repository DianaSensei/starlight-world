import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, it } from 'vitest';
import { Game } from './game';
import { v3 } from './math';
import type { Player } from './players';

beforeAll(() => RAPIER.init());
const rnd = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** Two crude walkers take the bell up the stairs, each with waypoints, delays and errors of its own. */
function trial(seed: number, form: 'line' | 'side' | 'same' | 'cross', wild: number): { ok: boolean; t: number; why: string; up?: number; gap?: number } {
  const r = rnd(seed * 7919 + 13);
  const g = new Game(RAPIER);
  g.done = ['first', 'bridge', 'cart', 'pho'];
  g.level = 2;
  const w = g.world;
  const ps = [1, 2].map((i) => w.addPlayer(i, `Đậu ${i}`, i));
  g.command(1, { c: 'accept', id: 'bell' });
  const bell = [...w.items.values()].find((i) => i.kind === 'bell')!;
  const run = (s: number, each?: () => boolean | void) => { for (let i = 0; i < s * 60; i++) { if (each?.()) return true; g.tick(); } return false; };
  const at = form === 'line' ? [[-48.1, 29.35], [-48.1, 31.15]] : form === 'side' ? [[-48.5, 31.2], [-47.9, 31.2]] : form === 'cross' ? [[-48.1, 29.35], [-49.0, 30.3]] : [[-49.0, 30.0], [-49.0, 30.7]];
  ps.forEach((p, i) => { p.body.setTranslation(v3(at[i][0], w.terrain.at(at[i][0], at[i][1]) + 0.7, at[i][1]), true); p.input.pitch = 0; });
  run(0.4);
  for (const p of ps) g.command(p.id, { c: 'haul', item: bell.id });
  run(0.8);
  if (ps.some((p) => !p.haul)) return { ok: false, t: 0, why: 'no hold' };
  const d = form === 'line' ? [-0.95, 0.95] : [0.5, 0.9];
  const ways = [0, 1].map((i): [number, number][] => [[-49.5, 30.2 + d[i]], [-49.5, 39.4 + d[i]], [-46.5, 39.4 + d[i]], [-46.5, 30.25 + (form === 'line' ? d[i] : 1.1 + i * 0.5)]]);
  const st = ps.map(() => ({ k: 0, wait: r() * 0.3, err: 0, next: 0 }));
  let t = 0;
  const starts = ps.map((p) => ({ ...p.body.translation() }));
  const fell: string[] = [];
  let up = 0;
  let gap = 0;
  const ok = run(24, () => {
    t += 1 / 60;
    ps.forEach((p: Player, i) => {
      const s = st[i];
      if ((s.next -= 1 / 60) < 0) { s.next = 0.4; s.err = (r() - 0.5) * 2 * wild; }
      const q = p.body.translation();
      const [to, from] = [ways[i][s.k], s.k ? ways[i][s.k - 1] : [starts[i].x, starts[i].z]];
      if (Math.hypot(to[0] - q.x, to[1] - q.z) < 0.3) { if (s.k < 3) { s.k++; s.wait = r() * 0.3; } else s.wait = 9; }
      s.wait -= 1 / 60;
      // Looks a step ahead on the line it means to walk
      const [lx, lz] = [to[0] - from[0], to[1] - from[1]];
      const long = Math.hypot(lx, lz) || 1;
      const u = Math.min(long, Math.max(0, ((q.x - from[0]) * lx + (q.z - from[1]) * lz) / long) + 1.1);
      const a = Math.atan2(from[0] + (lx / long) * u - q.x, from[1] + (lz / long) * u - q.z) + s.err;
      Object.assign(p.input, s.wait > 0 ? { mx: 0, mz: 0 } : { mx: Math.sin(a), mz: Math.cos(a) });
      if (process.env.TRACE && i === 1 && ps[0].body.translation().z < 38.5 && Math.floor(t * 60) % 9 === 0) { const [A, B, C] = [ps[0].body.translation(), q, w.items.get(bell.id) ? w.itemPos(bell.id) : v3()]; const f = (v: { x: number; y: number; z: number }) => `${v.x.toFixed(2)} ${v.y.toFixed(2)} ${v.z.toFixed(2)}`; process.stdout.write(`@@ ${t.toFixed(2)} 1:${f(A)}${ps[0].haul ? '' : '-'} 2:${f(B)}${p.haul ? '' : '-'} bell ${f(C)} k ${st[0].k}${st[1].k}\n`); }
      if (!up && w.items.get(bell.id) && w.itemPos(bell.id).y > 7.95) { up = t; const [A, B, C] = [ps[0].body.translation(), ps[1].body.translation(), w.itemPos(bell.id)]; gap = (C.z - A.z) * (B.z - C.z) > 0 ? 1 : 0; }
      if (!p.haul && !fell[i]) fell[i] = `${i + 1} let go at ${q.x.toFixed(1)} ${q.y.toFixed(1)} ${q.z.toFixed(1)}`;
    });
    return g.done.includes('bell') || ps.every((p) => !p.haul);
  });
  // At the top both let go when it is over the ring
  const q = w.items.get(bell.id) ? w.itemPos(bell.id) : undefined;
  if (!q) return { ok: true, t, why: '', up, gap };
  if (ps.some((p) => p.haul) && q.y > 7.9) { for (const p of ps) g.command(p.id, { c: 'drop' }); run(2.5, () => g.done.includes('bell')); }
  return { ok: g.done.includes('bell'), t, up, gap, why: ok ? `${fell.filter(Boolean).join(', ')}, bell ${q.x.toFixed(1)} ${q.y.toFixed(1)} ${q.z.toFixed(1)}` : `ends at ${q.x.toFixed(2)} ${q.y.toFixed(1)} ${q.z.toFixed(2)}` };
}
const [name, tail] = (process.env.V ?? 'all,0').split(',');
it(name, () => {
  (globalThis as unknown as { K: unknown }).K = { tail: Number(tail) };
  if (process.env.TRACE) { const [f, w, s] = process.env.TRACE.split(','); const x = trial(Number(s), f as 'line', Number(w)); process.stdout.write(`@@ ${JSON.stringify(x)}\n`); return; }
  for (const form of ['line', 'side', 'same', 'cross'] as const) for (const wild of [0.05, 0.25]) {
    const rs = Array.from({ length: 6 }, (_, i) => trial(i + 1, form, wild));
    const top = rs.filter((x) => x.up).length;
    process.stdout.write(`@@ ${name} ${form} ${wild} done ${rs.filter((x) => x.ok).length}/6, between ${rs.filter((x) => x.gap).length}/6, up ${top}/6, after ${rs.map((x) => (x.up ? x.up.toFixed(0) : '-')).join(' ')} s ${rs.filter((x) => !x.ok).map((x) => x.why).slice(0, 4).join(' | ')}\n`);
  }
}, 100000);
