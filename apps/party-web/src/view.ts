import '@babylonjs/core/Materials/standardMaterial.js';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent.js';
import { Camera } from '@babylonjs/core/Cameras/camera.js';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import { CreateCapsule } from '@babylonjs/core/Meshes/Builders/capsuleBuilder.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { Scene } from '@babylonjs/core/scene.js';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine.js';
import { BODY_RADIUS, GRAVITY, TILE_DWELL_TICKS, TILE_SHAKE_TICKS, TILE_SIZE, tileCenterX, tileCenterZ, wrapAngle, type RoundEvent } from '@starlight/party-sim';
import type { LocalGame } from './game';

/** Half the width of the ground the camera frames at the middle of the arena, m. */
const VIEW_HALF_WIDTH = 15;
const CAMERA_FOV = 0.66;
const CAMERA_PITCH = (55 * Math.PI) / 180;

/** One colour per player (the first is the local player). */
const BEAN_COLORS = ['#ff5a5f', '#3da5ff', '#ffc233', '#4cd964', '#b06bff', '#ff8a3d', '#2fd4c8', '#ff6fb5'].map((h) => Color3.FromHexString(h));
/** Floor tiles take three colours in a repeating pattern. */
const TILE_COLORS = ['#7fd6c2', '#5fbfae', '#98e0cf'].map((h) => Color3.FromHexString(h));
const TILE_WARN = new Color3(1, 0.42, 0.22);
const TILE_GAP = 0.06;
const TILE_THICK = 0.6;

interface TileView {
  mesh: Mesh;
  mat: StandardMaterial;
  base: Color3;
  /** Falling after the tile is gone: cosmetic only. */
  fallY: number;
  fallV: number;
  falling: boolean;
}

interface BeanView {
  root: TransformNode;
  body: Mesh;
  mat: StandardMaterial;
  phase: number;
  shove: number;
  /** Smoothed visual facing, rad. */
  facing: number;
  spin: number;
}

export interface View {
  render(game: LocalGame, frameSec: number): void;
  dispose(): void;
  scene: Scene;
}

export function createView(engine: AbstractEngine): View {
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.56, 0.72, 0.93, 1);

  const camera = new FreeCamera('cam', new Vector3(0, 0, 0), scene);
  camera.fov = CAMERA_FOV;
  camera.fovMode = Camera.FOVMODE_HORIZONTAL_FIXED;
  camera.minZ = 1;
  camera.maxZ = 250;
  const dist = VIEW_HALF_WIDTH / Math.tan(CAMERA_FOV / 2);
  camera.position.set(0, dist * Math.sin(CAMERA_PITCH), -dist * Math.cos(CAMERA_PITCH));
  camera.setTarget(Vector3.Zero());

  const sky = new HemisphericLight('sky', new Vector3(0, 1, 0), scene);
  sky.intensity = 0.55;
  sky.diffuse = new Color3(0.95, 0.97, 1);
  sky.groundColor = new Color3(0.55, 0.5, 0.45);
  const sun = new DirectionalLight('sun', new Vector3(-0.45, -1, 0.35).normalize(), scene);
  sun.position = new Vector3(18, 40, -14);
  sun.intensity = 0.85;
  const shadows = new ShadowGenerator(1024, sun);
  shadows.usePercentageCloserFiltering = true;
  shadows.bias = 0.001;
  shadows.darkness = 0.35;

  const eyeWhite = new StandardMaterial('eyeWhite', scene);
  eyeWhite.diffuseColor = new Color3(1, 1, 1);
  eyeWhite.specularColor = Color3.Black();
  const eyeDark = new StandardMaterial('eyeDark', scene);
  eyeDark.diffuseColor = new Color3(0.08, 0.08, 0.12);
  eyeDark.specularColor = Color3.Black();

  let tiles: TileView[] = [];
  let beans: BeanView[] = [];
  let built = -1;
  let marks: Mesh[] = [];

  const clear = () => {
    for (const t of tiles) {
      t.mesh.dispose();
      t.mat.dispose();
    }
    for (const b of beans) {
      b.root.dispose(false, true);
      b.mat.dispose();
    }
    for (const m of marks) m.dispose();
    marks = [];
    tiles = [];
    beans = [];
  };

  const build = (game: LocalGame) => {
    clear();
    tiles = game.round.tiles.map((t, k) => {
      const mesh = CreateBox(`tile${k}`, { width: TILE_SIZE - TILE_GAP, depth: TILE_SIZE - TILE_GAP, height: TILE_THICK }, scene);
      mesh.position.set(tileCenterX(t.i), -TILE_THICK / 2, tileCenterZ(t.j));
      const mat = new StandardMaterial(`tileMat${k}`, scene);
      const base = TILE_COLORS[(t.i + 2 * t.j) % TILE_COLORS.length];
      mat.diffuseColor = base.clone();
      mat.specularColor = Color3.Black();
      mesh.material = mat;
      mesh.receiveShadows = true;
      return { mesh, mat, base, fallY: 0, fallV: 0, falling: false };
    });
    beans = game.round.bodies.map((b, k) => {
      const root = new TransformNode(`bean${k}`, scene);
      const mat = new StandardMaterial(`beanMat${k}`, scene);
      mat.diffuseColor = BEAN_COLORS[k % BEAN_COLORS.length];
      mat.specularColor = new Color3(0.25, 0.25, 0.25);
      mat.specularPower = 48;
      const body = CreateCapsule(`beanBody${k}`, { radius: BODY_RADIUS, height: 1.3, tessellation: 20, subdivisions: 4 }, scene);
      body.material = mat;
      body.parent = root;
      body.position.y = 0.65;
      shadows.addShadowCaster(body);
      for (const side of [-1, 1]) {
        const white = CreateSphere(`eye${k}${side}`, { diameter: 0.24, segments: 10 }, scene);
        white.material = eyeWhite;
        white.parent = body;
        white.position.set(side * 0.16, 0.22, 0.34);
        const pupil = CreateSphere(`pupil${k}${side}`, { diameter: 0.12, segments: 8 }, scene);
        pupil.material = eyeDark;
        pupil.parent = body;
        pupil.position.set(side * 0.16, 0.22, 0.44);
      }
      if (b.id === 'you') {
        // A small cone above the head, point down, so you can find yourself in a crowd.
        const mark = CreateCylinder('you', { height: 0.45, diameterTop: 0.5, diameterBottom: 0, tessellation: 4 }, scene);
        mark.material = eyeWhite;
        mark.parent = root;
        mark.position.y = 1.95;
        marks.push(mark);
      }
      return { root, body, mat, phase: 0, shove: 0, facing: b.facing, spin: 0 };
    });
    built = game.generation;
  };

  const startFall = (t: TileView) => {
    t.falling = true;
    t.fallY = 0;
    t.fallV = 0;
  };

  const onEvent = (game: LocalGame, e: RoundEvent) => {
    if (e.t === 'shove') {
      const k = game.round.bodies.findIndex((b) => b.id === e.id);
      if (k >= 0 && beans[k]) beans[k].shove = 1;
    }
  };

  const render = (game: LocalGame, frameSec: number) => {
    if (built !== game.generation) build(game);
    const dt = Math.min(0.1, Math.max(0, frameSec));
    for (const e of game.takeEvents()) onEvent(game, e);
    const now = performance.now() / 1000;
    const alpha = game.alpha;

    game.round.tiles.forEach((t, k) => {
      const v = tiles[k];
      if (t.state === 'solid') {
        // Lingering warms the tile a little, before it starts to shake.
        Color3.LerpToRef(v.base, TILE_WARN, Math.min(1, t.dwell / TILE_DWELL_TICKS) * 0.35, v.mat.diffuseColor);
        v.mesh.position.set(tileCenterX(t.i), -TILE_THICK / 2, tileCenterZ(t.j));
      } else if (t.state === 'shaking') {
        const p = 1 - t.timer / TILE_SHAKE_TICKS;
        const amp = 0.015 + 0.07 * p;
        Color3.LerpToRef(v.base, TILE_WARN, Math.min(1, p * 1.2), v.mat.diffuseColor);
        v.mesh.position.set(tileCenterX(t.i) + Math.sin(now * 70 + k) * amp, -TILE_THICK / 2 - p * 0.05, tileCenterZ(t.j) + Math.cos(now * 61 + k * 2) * amp);
      } else {
        if (!v.falling) startFall(v);
        v.fallV -= GRAVITY * dt;
        v.fallY += v.fallV * dt;
        v.mesh.position.y = -TILE_THICK / 2 + v.fallY;
        v.mesh.rotation.x += dt * 1.6;
        v.mesh.rotation.z += dt * 1.1;
        if (v.fallY < -25) v.mesh.setEnabled(false);
      }
    });

    game.round.bodies.forEach((b, k) => {
      const v = beans[k];
      const p = game.prev[k];
      const x = p.x + (b.x - p.x) * alpha;
      const y = p.y + (b.y - p.y) * alpha;
      const z = p.z + (b.z - p.z) * alpha;
      const f = wrapAngle(p.facing + wrapAngle(b.facing - p.facing) * alpha);
      v.root.position.set(x, y, z);
      // Ease the drawn facing so a sharp turn reads as a turn, not a snap.
      v.facing = wrapAngle(v.facing + wrapAngle(f - v.facing) * Math.min(1, dt * 18));
      v.root.rotation.y = v.facing;

      const speed = Math.hypot(b.vx, b.vz);
      const run = b.grounded ? Math.min(1, speed / 3) : 0;
      v.phase += speed * dt * 1.7;
      v.shove = Math.max(0, v.shove - dt / 0.25);
      const bob = Math.abs(Math.sin(v.phase)) * 0.07 * run;
      v.body.position.y = 0.65 + bob;
      v.body.rotation.x = Math.min(speed, 7) * 0.045;
      v.body.scaling.set(1 - 0.12 * v.shove + 0.04 * Math.sin(v.phase * 2) * run, 1 - 0.04 * run, 1 + 0.35 * v.shove);
      if (!b.grounded) {
        v.spin += dt * 5;
        v.body.rotation.z = Math.sin(v.spin) * 0.5;
        v.body.rotation.x = 0.4 + v.spin * 0.6;
      } else {
        v.spin = 0;
        v.body.rotation.z = 0;
      }
      v.root.setEnabled(b.y > -14);
      if (b.id === 'you' && marks[0]) {
        marks[0].position.y = 1.95 + Math.sin(now * 5) * 0.08;
        marks[0].rotation.y = now * 2;
        marks[0].setEnabled(b.alive);
      }
    });
  };

  return {
    scene,
    render,
    dispose() {
      clear();
      scene.dispose();
    },
  };
}
