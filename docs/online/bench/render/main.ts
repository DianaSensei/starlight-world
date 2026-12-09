/**
 * Render stress for the online plan: draws the real village (real Renderer + 3D scene) with N extra
 * "remote players" (same 3D Kay characters the game uses for NPCs, walking around the camera).
 * Query: ?counts=0,20,40,80,150&secs=4   Results: window.__result and the <pre>.
 * Per frame we time (a) the JS cost of Renderer.render (CPU) and (b) the frame interval (includes GPU/raster).
 */
import { buildVillage } from '@starlight/sim/world/world';
import { Renderer, type FrameState } from '@starlight/runtime/renderer';
import { Scene3D } from '@starlight/runtime/scene3d';

const q = new URLSearchParams(location.search);
const COUNTS = (q.get('counts') ?? '0,20,40,80,150').split(',').map(Number);
const SECS = Number(q.get('secs') ?? 4);
const out = document.getElementById('out')!;
const log = (s: string) => (out.textContent += '\n' + s);

const LOOKS = ['player', 'smith', 'healer', 'farmer', 'merchant', 'guard', 'herbalist', 'hermit', 'builder', 'hunter', 'fisher', 'miner'];

async function main() {
  const world = buildVillage();
  const canvas = document.getElementById('c2d') as HTMLCanvasElement;
  const ctx = canvas.getContext('2d')!;
  const renderer = new Renderer(world);
  renderer.build(1);
  const sc3 = await Scene3D.create(document.getElementById('host3d')!, world);
  renderer.scene3d = sc3;

  const cx = world.npcs[0]?.x ?? 40;
  const cy = world.npcs[0]?.y ?? 40;
  type Bot = { x: number; y: number; vx: number; vy: number; ph: number; look: string };
  let bots: Bot[] = [];
  let t = 0;
  const mk = (n: number) => {
    bots = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * 9; // ~ on screen around the player
      bots.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, vx: 0, vy: 0, ph: Math.random(), look: LOOKS[i % LOOKS.length] });
    }
  };
  // Draw bots through the scene's own begin(), the way a remote player would be drawn each frame.
  const begin = sc3.begin.bind(sc3);
  sc3.begin = () => {
    begin();
    for (let i = 0; i < bots.length; i++) {
      const b = bots[i];
      const moving = (i + Math.floor(t * 0.3)) % 3 !== 0; // two thirds walk
      if (moving) {
        const a = i * 1.7 + t * 0.4;
        b.x += Math.cos(a) * 1.7 * 0.016;
        b.y += Math.sin(a) * 1.7 * 0.016;
        b.ph = (b.ph + 0.016 * 1.7 * 0.6) % 1;
      }
      sc3.character(`remote:${i}`, b.look, sc3.human({ who: b.look }), b.x, b.y, { time: t + i, moving, phase: b.ph, speed: moving ? 1.7 : 0 }, {});
    }
  };

  const player = { x: cx, y: cy, moving: false, speed: 0, phase: 0, facing: 1 as const };
  const frame = (dt: number): FrameState => ({
    world, player, lootTaken: new Set(), hover: null, target: null, time: t, dt, timers: false,
  });

  const results: Record<string, unknown>[] = [];
  const gl = (() => {
    const c = document.createElement('canvas').getContext('webgl2') as WebGL2RenderingContext | null;
    const e = c?.getExtension('WEBGL_debug_renderer_info');
    return e && c ? String(c.getParameter(e.UNMASKED_RENDERER_WEBGL)) : 'unknown';
  })();
  log(`GPU/renderer: ${gl}\nuserAgent: ${navigator.userAgent}\ndpr: ${devicePixelRatio}`);

  for (const n of COUNTS) {
    mk(n);
    const cpu: number[] = [];
    const gaps: number[] = [];
    let last = performance.now();
    const t0 = last;
    await new Promise<void>((done) => {
      const step = (now: number) => {
        const dt = Math.min(0.05, (now - last) / 1000);
        gaps.push(now - last);
        last = now;
        t += dt;
        const a = performance.now();
        renderer.render(ctx, frame(dt), 960, 600);
        cpu.push(performance.now() - a);
        if (now - t0 < SECS * 1000) requestAnimationFrame(step);
        else done();
      };
      requestAnimationFrame(step);
    });
    const warm = (xs: number[]) => xs.slice(Math.floor(xs.length * 0.25)).sort((p, q2) => p - q2);
    const c = warm(cpu), g = warm(gaps);
    const pct = (xs: number[], p: number) => xs[Math.min(xs.length - 1, Math.floor(xs.length * p))];
    const r = { players: n, frames: c.length, cpuMedianMs: +pct(c, 0.5).toFixed(2), cpuP95Ms: +pct(c, 0.95).toFixed(2), frameMedianMs: +pct(g, 0.5).toFixed(1), frameP95Ms: +pct(g, 0.95).toFixed(1), fps: +(1000 / pct(g, 0.5)).toFixed(1) };
    results.push(r);
    log(JSON.stringify(r));
  }
  (window as unknown as { __result: unknown }).__result = { gl, results };
  log('DONE');
}
main().catch((e) => log('ERROR ' + (e?.stack ?? e)));
