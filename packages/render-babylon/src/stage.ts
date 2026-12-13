/**
 * The Babylon scene the game draws into: right-handed (+Y up, like glTF and the Pixi 3D layer, so tile data, yaw and
 * model files need no conversion), an orthographic isometric camera, a sun with shadows and a sky fill.
 */
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent.js';
import '@babylonjs/core/Materials/standardMaterial.js';
import '@babylonjs/core/Meshes/Builders/groundBuilder.js';
import '@babylonjs/core/Instrumentation/sceneInstrumentation.js';
import { Camera } from '@babylonjs/core/Cameras/camera.js';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import { Scene } from '@babylonjs/core/scene.js';
import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation.js';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine.js';
import { isoFrustum, isoHalfWidth, isoPose } from './isoCamera.js';

export interface Stage {
  engine: AbstractEngine;
  scene: Scene;
  camera: FreeCamera;
  sun: DirectionalLight;
  sky: HemisphericLight;
  shadows: ShadowGenerator;
  /** Aims the camera at ground point (tx, ty) in tiles; `cssWidth` is the canvas width in CSS px. */
  setView(tx: number, ty: number, o?: { turn?: number; zoom?: number; groundHeight?: number; cssWidth?: number }): void;
  /** Draw calls and frame time of the last frame. */
  stats(): { fps: number; drawCalls: number; activeMeshes: number; frameMs: number };
  dispose(): void;
}

export function createStage(engine: AbstractEngine): Stage {
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.clearColor = new Color4(0.55, 0.62, 0.7, 1);

  const camera = new FreeCamera('iso', new Vector3(0, 100, 100), scene);
  camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
  camera.minZ = 0.5;
  camera.maxZ = 400;

  const sky = new HemisphericLight('sky', new Vector3(0, 1, 0), scene);
  sky.intensity = 0.55;
  sky.diffuse = new Color3(0.81, 0.86, 1);
  sky.groundColor = new Color3(0.54, 0.49, 1).scale(0.5);

  const sun = new DirectionalLight('sun', new Vector3(-0.5, -1, -0.4).normalize(), scene);
  sun.intensity = 2.4;
  sun.diffuse = new Color3(1, 0.9, 0.75);
  sun.position = new Vector3(40, 80, 40);

  const shadows = new ShadowGenerator(2048, sun);
  shadows.usePercentageCloserFiltering = true;
  shadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
  shadows.bias = 0.0008;
  shadows.normalBias = 0.02;
  shadows.darkness = 0.45; // 0 is solid black: a shadow keeps part of the sun so it reads soft

  const instr = new SceneInstrumentation(scene);
  instr.captureFrameTime = true;
  let lastView = { tx: 0, ty: 0, turn: 0, zoom: 1, gh: 0, w: 0 };

  const apply = () => {
    const v = lastView;
    const p = isoPose(v.tx, v.ty, v.gh, v.turn);
    camera.position.set(p.position.x, p.position.y, p.position.z);
    camera.setTarget(new Vector3(p.target.x, p.target.y, p.target.z));
    const cssW = v.w || engine.getRenderWidth() / (engine.getHardwareScalingLevel() ? 1 / engine.getHardwareScalingLevel() : 1);
    const half = isoHalfWidth(cssW, v.zoom);
    const f = isoFrustum(half, engine.getRenderWidth() / engine.getRenderHeight());
    camera.orthoLeft = f.left;
    camera.orthoRight = f.right;
    camera.orthoTop = f.top;
    camera.orthoBottom = f.bottom;
  };

  scene.onBeforeRenderObservable.add(apply);

  return {
    engine,
    scene,
    camera,
    sun,
    sky,
    shadows,
    setView(tx, ty, o = {}) {
      lastView = { tx, ty, turn: o.turn ?? lastView.turn, zoom: o.zoom ?? lastView.zoom, gh: o.groundHeight ?? 0, w: o.cssWidth ?? lastView.w };
    },
    stats: () => ({ fps: engine.getFps(), drawCalls: instr.drawCallsCounter.current, activeMeshes: scene.getActiveMeshes().length, frameMs: instr.frameTimeCounter.current * 1e-6 }),
    dispose() {
      instr.dispose();
      scene.dispose();
    },
  };
}
