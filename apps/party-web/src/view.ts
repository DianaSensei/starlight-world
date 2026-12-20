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
import { CreatePolyhedron } from '@babylonjs/core/Meshes/Builders/polyhedronBuilder.js';
import { CreateCapsule } from '@babylonjs/core/Meshes/Builders/capsuleBuilder.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { Scene } from '@babylonjs/core/scene.js';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine.js';
import { BODY_RADIUS, ELIMINATION_Y, GRAVITY, SWEEP_HALF_WIDTH, SWEEP_HUB, SWEEP_REACH, sweepBars, TILE_DWELL_TICKS, TILE_SHAKE_TICKS, TILE_SIZE, tileCenterX, tileCenterZ, wrapAngle, type RoundEvent } from '@starlight/party-sim';
import { BEAN_HEX } from './palette';
import type { Playable } from './playable';

/** Half the width of the ground the camera frames at the middle of the arena, m. */
const VIEW_HALF_WIDTH = 15;
const CAMERA_FOV = 0.66;
const CAMERA_PITCH = (55 * Math.PI) / 180;

/** One colour per player (the first is the local player). */
const BEAN_COLORS = BEAN_HEX.map((h) => Color3.FromHexString(h));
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
  aura: Mesh;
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
  render(game: Playable, frameSec: number): void;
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
  let starMeshes: Mesh[] = [];
  let barMeshes: Mesh[] = [];
  const starMat = new StandardMaterial('starMat', scene);
  starMat.diffuseColor = new Color3(1, 0.82, 0.2);
  starMat.emissiveColor = new Color3(0.55, 0.4, 0.05);
  starMat.specularColor = Color3.Black();
  // Power-ups: a gem on the floor per kind, and an aura on the bean that holds one.
  const POWER_RGB = [new Color3(1, 1, 1), new Color3(0.2, 0.9, 1), new Color3(0.55, 0.75, 1), new Color3(1, 0.5, 0.15)];
  const itemMats = POWER_RGB.map((c, i) => {
    const m = new StandardMaterial(`itemMat${i}`, scene);
    m.diffuseColor = c;
    m.emissiveColor = c.scale(0.7);
    m.specularColor = Color3.Black();
    return m;
  });
  const auraMat = new StandardMaterial('auraMat', scene);
  auraMat.alpha = 0.28;
  auraMat.specularColor = Color3.Black();
  auraMat.backFaceCulling = false;
  let itemMeshes: Mesh[] = [];
  // Compile the materials that only show up mid-round now, so the first power-up does not hitch a frame.
  const warm = CreateBox('warm', { size: 0.01 }, scene);
  warm.position.y = -100;
  for (const m of [...itemMats, auraMat]) void m.forceCompilationAsync(warm).catch(() => {});
  scene.skipPointerMovePicking = true;
  const barMat = new StandardMaterial('barMat', scene);
  barMat.diffuseColor = new Color3(0.95, 0.4, 0.25);
  barMat.specularColor = Color3.Black();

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
    for (const m of starMeshes) m.dispose();
    for (const m of itemMeshes) m.dispose();
    for (const m of barMeshes) m.dispose();
    marks = [];
    starMeshes = [];
    itemMeshes = [];
    barMeshes = [];
    tiles = [];
    beans = [];
  };

  const build = (game: Playable) => {
    clear();
    tiles = game.tiles.map((t, k) => {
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
    beans = game.bodies.map((b, k) => {
      const root = new TransformNode(`bean${k}`, scene);
      const mat = new StandardMaterial(`beanMat${k}`, scene);
      mat.diffuseColor = BEAN_COLORS[b.color % BEAN_COLORS.length];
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
      if (b.mine) {
        // A small cone above the head, point down, so you can find yourself in a crowd.
        const mark = CreateCylinder('you', { height: 0.45, diameterTop: 0.5, diameterBottom: 0, tessellation: 4 }, scene);
        mark.material = eyeWhite;
        mark.parent = root;
        mark.position.y = 1.95;
        marks.push(mark);
      }
      const aura = CreateSphere(`aura${k}`, { diameter: 1.9, segments: 14 }, scene);
      aura.material = auraMat;
      aura.parent = root;
      aura.position.y = 0.7;
      aura.isPickable = false;
      aura.setEnabled(false);
      return { aura, root, body, mat, phase: 0, shove: 0, facing: b.facing, spin: 0 };
    });
    if (game.game === 'sweep') {
      barMeshes = [0, 1].map((k) => {
        const len = SWEEP_REACH - SWEEP_HUB;
        const m = CreateBox(`bar${k}`, { width: SWEEP_HALF_WIDTH * 2, height: 0.5, depth: len }, scene);
        m.material = barMat;
        shadows.addShadowCaster(m);
        return m;
      });
    }
    built = game.generation;
  };

  const startFall = (t: TileView) => {
    t.falling = true;
    t.fallY = 0;
    t.fallV = 0;
  };

  const onEvent = (game: Playable, e: RoundEvent) => {
    if (e.t === 'shove') {
      const k = game.bodies.findIndex((b) => b.id === e.id);
      if (k >= 0 && beans[k]) beans[k].shove = 1;
    }
  };

  const render = (game: Playable, frameSec: number) => {
    if (built !== game.generation) build(game);
    const dt = Math.min(0.1, Math.max(0, frameSec));
    for (const e of game.takeEvents()) onEvent(game, e);
    const now = performance.now() / 1000;

    game.tiles.forEach((t, k) => {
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

    // Stars turn and bob; the set follows what the server says is on the floor.
    while (starMeshes.length < game.stars.length) {
      const m = CreatePolyhedron(`star${starMeshes.length}`, { type: 1, size: 0.38 }, scene);
      m.material = starMat;
      m.scaling.y = 1.5;
      shadows.addShadowCaster(m);
      starMeshes.push(m);
    }
    starMeshes.forEach((m, k) => {
      const st = game.stars[k];
      m.setEnabled(!!st);
      if (!st) return;
      m.position.set(st.x, 0.75 + Math.sin(now * 3 + k) * 0.12, st.z);
      m.rotation.y = now * 2 + k;
    });
    // Power-ups hover and turn, each kind in its own colour and shape.
    while (itemMeshes.length < game.items.length) {
      const m = CreateBox(`item${itemMeshes.length}`, { size: 0.55 }, scene);
      shadows.addShadowCaster(m);
      itemMeshes.push(m);
    }
    itemMeshes.forEach((m, k) => {
      const it = game.items[k];
      m.setEnabled(!!it);
      if (!it) return;
      m.material = itemMats[it.kind] ?? itemMats[0];
      m.position.set(it.x, 0.8 + Math.sin(now * 3.2 + k) * 0.14, it.z);
      m.rotation.set(now * 1.4, now * 2.1 + k, now * 0.9);
      m.scaling.setAll(it.kind === 2 ? 1.25 : it.kind === 3 ? 1.1 : 0.95);
    });
    if (barMeshes.length > 0) {
      const bars = sweepBars(Math.max(0, game.roundTick));
      barMeshes.forEach((m, k) => {
        const bar = bars[k];
        m.position.set((bar.x0 + bar.x1) / 2, 0.25, (bar.z0 + bar.z1) / 2);
        m.rotation.y = bar.angle;
      });
    }

    game.bodies.forEach((b, k) => {
      const v = beans[k];
      if (!v) return;
      const f = b.facing;
      v.root.position.set(b.x, b.y, b.z);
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
      // A bean that has fallen out stops at the elimination depth: hide it there, or it hangs at the edge of the screen for the rest of the round.
      v.root.setEnabled(b.alive ? b.y > -14 : b.y > ELIMINATION_Y);
      // The aura shows the power held, and blinks when it is about to run out.
      const has = b.alive && b.power > 0;
      v.aura.setEnabled(has);
      if (has) {
        const c = POWER_RGB[b.power] ?? POWER_RGB[0];
        auraMat.diffuseColor = c;
        auraMat.emissiveColor = c.scale(0.8);
        const ending = b.powerLeft < 45;
        v.aura.visibility = ending ? 0.4 + 0.6 * Math.abs(Math.sin(now * 14)) : 1;
        v.aura.scaling.setAll(1 + Math.sin(now * 6) * 0.05 + (b.power === 3 ? 0.15 : 0));
      }
      if (b.mine && marks[0]) {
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
