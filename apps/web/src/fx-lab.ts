/** Dev page for skill FX on a bare ground. Space or click fires a shockwave at the centre. ?dur=6 plays it in slow motion. Query: ?renderer=webgl|webgpu */
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { createEngine, createStage, spawnShockwave, wishFromQuery } from '@starlight/render-babylon/index';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const { engine } = await createEngine(canvas, wishFromQuery(location.search));
const stage = createStage(engine);
const ground = MeshBuilder.CreateGround('ground', { width: 60, height: 60 }, stage.scene);
const gm = new StandardMaterial('ground', stage.scene);
gm.diffuseColor = new Color3(0.28, 0.32, 0.22);
gm.specularColor = Color3.Black();
ground.material = gm;
ground.receiveShadows = true;
stage.setView(0, 0, { zoom: 2 });
const colors = [new Color3(1, 0.72, 0.3), new Color3(0.4, 0.8, 1), new Color3(0.8, 0.4, 1)];
let n = 0;
const fire = (): void => void spawnShockwave(stage.scene, { position: new Vector3(0, 0.05, 0), radius: 5, duration: Number(new URLSearchParams(location.search).get('dur') ?? 0.7), color: colors[n++ % colors.length] });
addEventListener('keydown', (e) => e.code === 'Space' && fire());
addEventListener('pointerdown', fire);
addEventListener('resize', () => engine.resize());
engine.runRenderLoop(() => stage.scene.render());
setTimeout(fire, 400);
