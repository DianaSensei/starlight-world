/**
 * Dev page for the Babylon world: the real village, free camera. WASD move, Q/E turn the view, wheel zoom,
 * N night, R rain. Query: ?renderer=webgl|webgpu, ?x=&y= start tile.
 */
import { setZoom } from '@starlight/sim/world/iso';
import { buildVillage } from '@starlight/sim/world/world';
import { World3D } from '@starlight/runtime/r3/scene';

const host = document.getElementById('host') as HTMLDivElement;
const hud = document.getElementById('hud') as HTMLDivElement;
const q = new URLSearchParams(location.search);

async function main(): Promise<void> {
  const world = buildVillage();
  const t0 = performance.now();
  const sc = await World3D.create(host, world);
  const built = performance.now() - t0;
  let tx = Number(q.get('x') ?? world.width / 2);
  let ty = Number(q.get('y') ?? world.height / 2);
  let turn = Number(q.get('turn') ?? 0);
  let zoom = Number(q.get('zoom') ?? 1);
  let night = Number(q.get('night') ?? 0);
  let rain = Number(q.get('rain') ?? 0);
  const keys = new Set<string>();
  addEventListener('keydown', (e) => {
    keys.add(e.key.toLowerCase());
    if (e.key === 'n') night = night ? 0 : 1;
    if (e.key === 'r') rain = rain ? 0 : 1;
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('wheel', (e) => (zoom = Math.max(0.4, Math.min(3, zoom * (e.deltaY > 0 ? 0.9 : 1.1)))));
  addEventListener('resize', () => sc.resize());
  let last = performance.now();
  const frame = (): void => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const v = 8 * dt;
    // screen-relative: W goes up the screen
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const fx = -(c + s) * 0.7071;
    const fz = -(c - s) * 0.7071;
    if (keys.has('w')) { tx += fx * v; ty += fz * v; }
    if (keys.has('s')) { tx -= fx * v; ty -= fz * v; }
    if (keys.has('a')) { tx += fz * v; ty -= fx * v; }
    if (keys.has('d')) { tx -= fz * v; ty += fx * v; }
    if (keys.has('q')) turn -= dt;
    if (keys.has('e')) turn += dt;
    setZoom(zoom);
    sc.update(undefined);
    sc.render(tx, ty, host.clientWidth, host.clientHeight, night, rain, now / 1000, turn);
    const st = sc.stage.stats();
    hud.textContent = `${sc.backend}  built ${(built / 1000).toFixed(1)}s\nfps ${st.fps.toFixed(0)}  draw ${st.drawCalls}  meshes ${st.activeMeshes}\ntile ${tx.toFixed(1)},${ty.toFixed(1)} turn ${turn.toFixed(2)} zoom ${zoom.toFixed(2)}\nnight ${night} rain ${rain}   WASD QE wheel N R`;
    requestAnimationFrame(frame);
  };
  frame();
  (window as unknown as { __w: unknown }).__w = { sc, world };
}
main().catch((e) => {
  hud.textContent = `error: ${e instanceof Error ? e.stack : e}`;
});
