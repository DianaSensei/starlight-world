import { Mesh } from '@babylonjs/core/Meshes/mesh';
import RAPIER from '@dimforge/rapier3d-compat';
import '@fontsource/baloo-2/500.css';
import '@fontsource/baloo-2/600.css';
import '@fontsource/baloo-2/700.css';
import { faultLog } from '@starlight/net';
import { Terrain } from '@starlight/sim';
import { skyIsland } from './gfx/isle';
import { isFree, Land, Plants, taken } from './gfx/land';
import { readKit } from './gfx/pack';
import { Falls } from './gfx/falls';
import { Sea } from './gfx/sea';
import { Lawn } from './gfx/lawn';
import { refresh } from './gfx/pace';
import { Stage, TIERS, type Tier } from './gfx/stage';
import { fairWeather } from './gfx/weather';
import { App } from './play/app';
import { regain } from './play/regain';
import { loadSettings, loadSize, loadTop, saveSize, saveTop } from './play/store';
import './ui/style.css';
import './ui/touch.css';
import './ui/chart.css';
import './ui/chat.css';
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

/** The ground, whose shaders take the longest: the card builds them while the models are still on their way. */
async function lay(canvas: HTMLCanvasElement, tier: Tier): Promise<{ stage: Stage; terrain: Terrain; land: Land }> {
  // The screen tells its pace only to a page that has nothing else to do.
  const beat = await refresh();
  const stage = new Stage(canvas, tier, loadSize(tier), loadSize(tier, true), [loadTop(tier), loadTop(tier, true)]);
  stage.pace.beat = beat;
  stage.onSize = (r, heavy, swift) => void (saveSize(tier, r, swift), saveTop(tier, heavy, swift));
  const terrain = new Terrain();
  const land = new Land(stage.scene, terrain, stage.land.mat);
  skyIsland(stage.scene, stage.land.mat);
  // Without the light of some sky and a thing that casts a shadow they would be other shaders.
  stage.sky.update(18, 0, fairWeather());
  const thing = new Mesh('thing', stage.scene);
  stage.shadow.addShadowCaster(thing);
  await land.prepare();
  thing.dispose();
  return { stage, terrain, land };
}

async function boot(): Promise<void> {
  const canvas = document.getElementById('c') as HTMLCanvasElement;
  regain(canvas);
  const tier = loadSettings().tier;
  const [{ stage, terrain, land }, file] = await Promise.all([lay(canvas, tier), fetchKit(), RAPIER.init(), document.fonts.load('600 16px "Baloo 2"', 'Phố Đậu ộ').catch(() => null)]);
  const kit = await readKit(file);
  await light(0.8);
  const falls = new Falls(stage.scene, stage.air);
  const sea = new Sea(stage.scene, terrain, stage.air);
  const q = TIERS[tier];
  const free = isFree(taken);
  const plants = new Plants(stage.scene, terrain, kit, stage.kit.mat, q.density, stage.shadow, stage.sight, free);
  const lawn = q.lawn > 0 ? new Lawn(stage.scene, stage.sight, terrain, q.lawn, q.lawnFill, stage.air, stage.surfaces, isFree(taken, 0.6)) : null;
  await light(0.9);
  const view = new WorldView(stage, kit, terrain, plants, lawn, sea.wake);
  const app = new App(RAPIER, stage, view, sea, terrain, canvas, document.getElementById('ui')!);
  if (import.meta.env.DEV) Object.assign(window, { pd: { stage, view, app } });
  await light(1);
  // So can those of all the things, while the first picture is worked out.
  stage.scene.isReady();
  let cover = 3;
  const drawn = performance.now();
  const fault = faultLog('a frame failed');
  stage.engine.runRenderLoop(() => {
    const from = performance.now();
    // The engine asks for the next frame only after a good one: without these the picture would stand still for ever.
    try {
      stage.begin();
      app.frame(Math.min(0.1, stage.pace.step / 1000));
      falls.update(stage.camera.position, stage.sky.state);
      land.fit(stage.sight);
    } catch (e) {
      fault(e);
    }
    // Trouble on the way that comes back with every frame must not keep the picture from being drawn.
    try {
      app.render();
      stage.pace.took = performance.now() - from;
    } catch (e) {
      fault(e);
    }
    // The first frames lack whatever the graphics card is still translating, so the page keeps its cover until all is there.
    if (cover > 0 && (stage.scene.isReady() || performance.now() - drawn > 9000) && --cover === 0) {
      bootBox.classList.add('gone');
      view.covered = false;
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
