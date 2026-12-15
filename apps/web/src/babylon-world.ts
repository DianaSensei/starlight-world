/**
 * Dev page for the Babylon world: the real village, free camera. WASD move, Q/E turn the view, wheel zoom,
 * N night, R rain. Query: ?renderer=webgl|webgpu, ?gfx=high, ?x=&y= start tile.
 */
import { setElevation, setZoom } from '@starlight/sim/world/iso';
import { elevationAt, hasHills } from '@starlight/sim/world/terrain';
import { buildVillage } from '@starlight/sim/world/world';
import { Scene3D } from '@starlight/runtime/world3d/scene';
import type { Anim } from '@starlight/runtime/anim';
import type { Palette } from '@starlight/runtime/sprites';
import { qualityTierFrom, setQualityTier } from '@starlight/runtime/quality';
import { AIR } from '@starlight/render-babylon/shafts';

const host = document.getElementById('host') as HTMLDivElement;
const hud = document.getElementById('hud') as HTMLDivElement;
const q = new URLSearchParams(location.search);

async function main(): Promise<void> {
  setElevation(hasHills ? elevationAt : null); // the game does this before it builds the 3D world
  const world = buildVillage();
  setQualityTier(qualityTierFrom(location.search, null)); // ?quality=high or legacy ?gfx=high
  // ?air=height,density,extinction,glow,haze tunes the sunbeams' air (high tier)
  const air = (q.get('air') ?? '').split(',');
  (['height', 'density', 'extinction', 'glow', 'haze'] as const).forEach((k, i) => {
    if (air[i]) AIR[k] = Number(air[i]);
  });
  const t0 = performance.now();
  const sc = await Scene3D.create(host, world);
  const built = performance.now() - t0;
  let tx = Number(q.get('x') ?? world.width / 2);
  let ty = Number(q.get('y') ?? world.height / 2);
  const tx0 = tx;
  const ty0 = ty;
  let turn = Number(q.get('turn') ?? 0);
  let zoom = Number(q.get('zoom') ?? 1);
  let night = Number(q.get('night') ?? 0);
  let rain = Number(q.get('rain') ?? 0);
  let snow = Number(q.get('snow') ?? 0);
  let sun = Number(q.get('sun') ?? 0);
  let season = Number(q.get('season') ?? 0);
  const keys = new Set<string>();
  addEventListener('keydown', (e) => {
    keys.add(e.key.toLowerCase());
    if (e.key === 'n') night = night ? 0 : 1;
    if (e.key === 'r') rain = rain ? 0 : 1;
    if (e.key === 't') snow = snow ? 0 : 1;
    if (e.key === 'g') sun = sun ? 0 : 1;
    if (e.key === 'z') season = (season + 1) % 4;
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('wheel', (e) => (zoom = Math.max(0.4, Math.min(3, zoom * (e.deltaY > 0 ? 0.9 : 1.1)))));
  addEventListener('resize', () => sc.resize());
  // A row of figures near the start tile: people, then monsters. Keys 1-4 set what they do.
  const who = ['player', 'healer', 'guard', 'lira', 'smith', 'farmer', 'zeph', 'hen', 'merchant', 'valdor'];
  const mons: [string, string, number][] = [['slime', 'slime', 1], ['wolf', 'wolf', 1], ['ember_eater', 'ember_eater', 1], ['skeleton', 'skeleton', 1], ['golem', 'golem', 1], ['bat', 'bat', 1], ['ember_drake', 'wolf', 1], ['frost_queen', 'wraith', 1]];
  const palette: Palette = { skin: '#e8b890', hair: '#4a3020', tunic: '#3f7a5a', pants: '#5a4a3a', boots: '#3a2a1c', sword: true };
  let doing = 'idle';
  addEventListener('keydown', (e) => {
    if (e.key === '1') doing = 'idle';
    if (e.key === '2') doing = 'walk';
    if (e.key === '3') doing = 'run';
    if (e.key === '4') doing = 'swing';
    if (e.key === '5') doing = 'hurt';
    if (e.key === '8') sc.forceExtras(0);
    if (e.key === '9') sc.forceExtras(1);
    if (e.key === '0') sc.forceExtras(2);
  });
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
    sc.setGroundWeather({ wet: rain, snow, sun });
    sc.setSky(rain ? 0.8 : 0.3, () => rain * 0.8);
    sc.setSeason(season);
    sc.begin();
    const t = now / 1000;
    const anim = (): Anim => {
      const moving = doing === 'walk' || doing === 'run';
      const a: Anim = { time: t, moving, phase: (t * (doing === 'run' ? 1.6 : 0.9)) % 1, speed: doing === 'run' ? 5 : doing === 'walk' ? 2 : 0 };
      if (doing === 'swing' || doing === 'hurt') a.pose = { kind: doing, k: (t * 1.2) % 1, ang: 0, flip: 1, weapon: 'sword', dur: 0.6 };
      return a;
    };
    who.forEach((w, i) => sc.character(`p:${w}`, `${sc.styleKey(w)}`, sc.human({ pal: palette, who: w, weapon: 'sword' }), tx0 + i * 1.6, ty0, anim(), { heading: 0.8 }));
    mons.forEach(([id, sprite, m], i) => sc.character(`m:${id}`, sc.monsterSig(id), sc.monster(id, sprite, m), tx0 + i * 2.4, ty0 + 3, { ...anim(), state: doing === 'swing' ? 'act' : undefined }, { heading: 0.8 }));
    sc.render(tx, ty, host.clientWidth, host.clientHeight, night, rain, now / 1000, turn);
    const st = sc.stage.stats();
    hud.textContent = `${sc.backend}  built ${(built / 1000).toFixed(1)}s\nfps ${st.fps.toFixed(0)}  draw ${st.drawCalls}  meshes ${st.activeMeshes}\ntile ${tx.toFixed(1)},${ty.toFixed(1)} turn ${turn.toFixed(2)} zoom ${zoom.toFixed(2)}\nnight ${night} rain ${rain}   WASD QE wheel N R T G Z 1-5 ${doing}  snow ${snow} sun ${sun} season ${season}`;
    requestAnimationFrame(frame);
  };
  frame();
  (window as unknown as { __w: unknown }).__w = { sc, world };
}
main().catch((e) => {
  hud.textContent = `error: ${e instanceof Error ? e.stack : e}`;
});
