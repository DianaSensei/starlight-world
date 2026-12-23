import RAPIER from '@dimforge/rapier3d-compat';
import '@fontsource/baloo-2/500.css';
import '@fontsource/baloo-2/600.css';
import '@fontsource/baloo-2/700.css';
import { BUILDINGS, DEPOTS, Terrain, ZONES } from '@starlight/sim';
import { readKit } from './gfx/kit';
import { isFree, landMesh, Plants, skyIsland } from './gfx/land';
import { Falls } from './gfx/falls';
import { Sea } from './gfx/sea';
import { Lawn } from './gfx/lawn';
import { Stage, TIERS } from './gfx/stage';
import { App } from './play/app';
import { loadSettings } from './play/store';
import './ui/style.css';
import { WorldView } from './view/world';

const bootBox = document.getElementById('boot')!;

async function boot(): Promise<void> {
  const [, kitBuf] = await Promise.all([
    RAPIER.init(),
    fetch('./kit.bin').then((r) => {
      if (!r.ok) throw new Error(`không tải được mô hình (${r.status})`);
      return r.arrayBuffer();
    }),
    document.fonts.load('600 16px "Baloo 2"', 'Phố Đậu ộ').catch(() => null),
  ]);
  const canvas = document.getElementById('c') as HTMLCanvasElement;
  const tier = loadSettings().tier;
  const stage = new Stage(canvas, tier);
  const kit = readKit(kitBuf);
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
  const view = new WorldView(stage, kit, terrain, plants, lawn, sea.wake);
  const app = new App(RAPIER, stage, view, sea, terrain, canvas, document.getElementById('ui')!);
  if (import.meta.env.DEV) Object.assign(window, { pd: { stage, view, app } });
  stage.engine.runRenderLoop(() => {
    stage.keepPace(stage.engine.getDeltaTime());
    app.frame(Math.min(0.1, stage.engine.getDeltaTime() / 1000));
    falls.update(stage.camera.position, stage.sky.state);
    app.render();
  });
  bootBox.remove();
}
boot().catch((e: unknown) => {
  // 3D only: say why it failed instead of showing something else.
  bootBox.textContent = `Không mở được 3D: ${e instanceof Error ? e.message : String(e)}`;
  console.error(e);
});
