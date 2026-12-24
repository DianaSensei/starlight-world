import RAPIER from '@dimforge/rapier3d-compat';
import '@fontsource/baloo-2/500.css';
import '@fontsource/baloo-2/600.css';
import '@fontsource/baloo-2/700.css';
import { faultLog } from '@starlight/net';
import { BUILDINGS, DEPOTS, Terrain, ZONES } from '@starlight/sim';
import { isFree, landMesh, Plants, skyIsland } from './gfx/land';
import { readKit } from './gfx/pack';
import { Falls } from './gfx/falls';
import { Sea } from './gfx/sea';
import { Lawn } from './gfx/lawn';
import { Stage, TIERS } from './gfx/stage';
import { App } from './play/app';
import { loadSettings } from './play/store';
import './ui/style.css';
import { WorldView } from './view/world';

const bootBox = document.getElementById('boot')!;
/** Lights the lanterns of the loading page up to this share and lets the browser draw them. */
function light(share: number): Promise<void> {
  const all = bootBox.querySelectorAll('i');
  all.forEach((x, i) => x.classList.toggle('on', i < Math.round(share * all.length)));
  return new Promise((done) => setTimeout(done));
}

/** The models, telling how much of them has arrived. */
async function fetchKit(): Promise<ArrayBuffer> {
  const r = await fetch('./kit.bin');
  if (!r.ok || !r.body) throw new Error(`không tải được mô hình (${r.status})`);
  // Without a length, or with one that counts packed bytes, the lanterns only come on a little early or late.
  const all = Number(r.headers.get('content-length')) || 3e6;
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let got = 0;
  for (const from = r.body.getReader(); ; ) {
    const { done, value } = await from.read();
    if (done) return new Blob(parts).arrayBuffer();
    parts.push(value);
    got += value.length;
    void light(0.1 + 0.6 * Math.min(1, got / all));
  }
}

async function boot(): Promise<void> {
  const [, file] = await Promise.all([RAPIER.init(), fetchKit(), document.fonts.load('600 16px "Baloo 2"', 'Phố Đậu ộ').catch(() => null)]);
  const canvas = document.getElementById('c') as HTMLCanvasElement;
  const tier = loadSettings().tier;
  const stage = new Stage(canvas, tier);
  const kit = await readKit(file);
  await light(0.8);
  const terrain = new Terrain();
  landMesh(stage.scene, terrain, stage.land.mat);
  skyIsland(stage.scene, stage.land.mat);
  const falls = new Falls(stage.scene, stage.air);
  const sea = new Sea(stage.scene, terrain, stage.air);
  const keepOff = [...BUILDINGS.map((b) => ({ x: b.x, z: b.z, r: b.half ? Math.max(b.half[0], b.half[2]) + 0.8 : 1 })), ...Object.values(DEPOTS), ...Object.values(ZONES).map((z) => ({ ...z, r: z.r + 0.4 }))];
  const q = TIERS[tier];
  const free = isFree((x, z) => keepOff.some((b) => Math.hypot(b.x - x, b.z - z) < b.r));
  const plants = new Plants(stage.scene, terrain, kit, stage.kit.mat, q.density, stage.shadow, stage.sight, free);
  const lawn = q.lawn > 0 ? new Lawn(stage.scene, terrain, q.lawn, q.lawnFill, stage.air, stage.surfaces, free) : null;
  await light(0.9);
  const view = new WorldView(stage, kit, terrain, plants, lawn, sea.wake);
  const app = new App(RAPIER, stage, view, sea, terrain, canvas, document.getElementById('ui')!);
  if (import.meta.env.DEV) Object.assign(window, { pd: { stage, view, app } });
  await light(1);
  let cover = 3;
  const drawn = performance.now();
  const fault = faultLog('a frame failed');
  stage.engine.runRenderLoop(() => {
    try {
      stage.keepPace(stage.engine.getDeltaTime());
      app.frame(Math.min(0.1, stage.engine.getDeltaTime() / 1000));
      falls.update(stage.camera.position, stage.sky.state);
      app.render();
    } catch (e) {
      // The engine asks for the next frame only after a good one: without this the picture would stand still for ever.
      fault(e);
    }
    // The first frames lack whatever the graphics card is still translating, so the page keeps its cover until all is there.
    if (cover > 0 && (stage.scene.isReady() || performance.now() - drawn > 9000) && --cover === 0) {
      bootBox.classList.add('gone');
      setTimeout(() => bootBox.remove(), 500);
      // The town is whole without it, so a file that does not come is no reason to stop.
      view.dress.load().catch(fault);
    }
  });
}
boot().catch((e: unknown) => {
  // 3D only: say why it failed instead of showing something else.
  bootBox.textContent = `Không mở được 3D: ${e instanceof Error ? e.message : String(e)}`;
  console.error(e);
});
