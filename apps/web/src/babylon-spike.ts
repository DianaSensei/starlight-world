/**
 * Phase 0 of the Babylon.js migration (docs/BABYLON_MIGRATION.md): proves the renderer can show what the game needs
 * before anything is ported. Hero, a villager and a boss from assets/runtime, meshopt-compressed GLB with the
 * decoder served by the app, baked clips, the game's isometric camera maths, a sun with shadows.
 *
 * Keys: 1-5 hero clips, Q/E turn the view, mouse wheel zoom. Query: ?renderer=webgl|webgpu.
 */
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { createEngine, createStage, loadRigCharacter, wishFromQuery, type RigCharacter } from '@starlight/render-babylon/index';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const hud = document.getElementById('hud') as HTMLDivElement;

function checker(scene: Parameters<typeof CreateGround>[2]) {
  const size = 512;
  const tex = new DynamicTexture('checker', { width: size, height: size }, scene ?? undefined, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    ctx.fillStyle = (x + y) % 2 ? '#5f7d43' : '#86a561';
    ctx.fillRect((x * size) / 8, (y * size) / 8, size / 8, size / 8);
  }
  tex.update();
  return tex;
}

async function main() {
  const choice = await createEngine(canvas, wishFromQuery(location.search));
  const stage = createStage(choice.engine);
  const { scene } = stage;

  const ground = CreateGround('ground', { width: 64, height: 64 }, scene);
  const gm = new StandardMaterial('ground', scene);
  gm.diffuseTexture = checker(scene);
  (gm.diffuseTexture as DynamicTexture).uScale = 4;
  (gm.diffuseTexture as DynamicTexture).vScale = 4;
  gm.specularColor = new Color3(0, 0, 0);
  gm.backFaceCulling = false; // meshes built in code wind the other way in a right-handed scene
  ground.material = gm;
  ground.receiveShadows = true;

  const t0 = performance.now();
  const base = '/characters/';
  const [hero, lira, drake] = await Promise.all([
    loadRigCharacter(scene, `${base}Hero_m.glb`, { scale: 1.55 }),
    loadRigCharacter(scene, `${base}Lira.glb`, { scale: 1.45 }),
    loadRigCharacter(scene, `${base}EmberDrake.glb`, { scale: 2.2 }),
  ]);
  const loadMs = performance.now() - t0;

  const place = (c: RigCharacter, x: number, z: number, yaw: number) => {
    c.root.position.set(x, 0, z);
    c.root.rotationQuaternion = null;
    c.root.rotation.y = yaw;
    for (const m of c.meshes) {
      stage.shadows.addShadowCaster(m);
      m.receiveShadows = true;
    }
  };
  place(hero, 0, 0, 0);
  place(lira, 3, 1, Math.PI * 0.8);
  place(drake, -4, -2, Math.PI * 0.3);

  const heroClips = ['idle', 'walk', 'run', 'attack', 'swordSlash'];
  hero.play(heroClips[0]);
  lira.play(lira.clips.has('walk') ? 'walk' : [...lira.clips.keys()][0] ?? '');

  let turn = 0;
  let zoom = 1;
  window.addEventListener('keydown', (e) => {
    const n = Number(e.key);
    if (n >= 1 && n <= heroClips.length) hero.play(heroClips[n - 1]);
    if (e.key.toLowerCase() === 'q') turn -= Math.PI / 2;
    if (e.key.toLowerCase() === 'e') turn += Math.PI / 2;
  });
  window.addEventListener('wheel', (e) => (zoom = Math.min(4, Math.max(0.4, zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)))), { passive: true });
  window.addEventListener('resize', () => choice.engine.resize());

  let shownTurn = 0;
  choice.engine.runRenderLoop(() => {
    shownTurn += (turn - shownTurn) * 0.15;
    stage.setView(0, 0, { turn: shownTurn, zoom, cssWidth: canvas.clientWidth });
    scene.render();
  });

  setInterval(() => {
    const s = stage.stats();
    hud.textContent =
      `backend   ${choice.backend}${choice.fallbackReason ? `  (fallback: ${choice.fallbackReason})` : ''}\n` +
      `fps       ${s.fps.toFixed(0)}   frame ${s.frameMs.toFixed(2)} ms   draw calls ${s.drawCalls}   meshes ${s.activeMeshes}\n` +
      `loaded    3 models in ${loadMs.toFixed(0)} ms (meshopt decoder from the app, not a CDN)\n` +
      `hero clip ${hero.current}   clips in file: ${hero.clips.size}   villager ${lira.current}\n` +
      `keys      1-${heroClips.length} clips   Q/E turn   wheel zoom`;
  }, 250);

  (window as unknown as { __spike: unknown }).__spike = { ready: true, backend: choice.backend, fallbackReason: choice.fallbackReason, hero, lira, drake, stage, loadMs };
}

main().catch((e) => {
  hud.textContent = `FAILED: ${e instanceof Error ? e.stack : String(e)}`;
  (window as unknown as { __spike: unknown }).__spike = { ready: false, error: String(e) };
});
