/**
 * Small life over the world: smoke curling from the houses' chimneys, butterflies over the meadow and a few birds
 * crossing the sky. All of it is flat cards that always face the camera, drawn from small pools (no per-frame
 * allocation), switched off beyond the camera's reach, and softened away at night and in rain.
 */
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { canvasTexture } from '@starlight/render-babylon/world/index';
import { groundHeight } from '@starlight/sim/world/iso';
import { add, group } from './build';
import { K } from './ctx';

const h01 = (a: number, b: number, c: number) => {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** A chimney: the house it is on and where its mouth is in that house's own frame (tiles). */
export interface Chimney {
  node: TransformNode;
  x: number;
  y: number;
  z: number;
}

const PUFFS = 7; // per chimney
const MAX_CHIMNEYS = 6;
const SMOKE_REACH = 46;
const SMOKE_LIFE = 7; // seconds a puff lives
const WIND_X = 0.15;
const BUTTERFLIES = 16;
const BUTTERFLY_REACH = 15;
const BIRDS = 5;

function puffCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  grad.addColorStop(0, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return c;
}

function wingCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  // two wings, a small body between
  g.beginPath();
  g.ellipse(9, 12, 8, 10, -0.5, 0, Math.PI * 2);
  g.ellipse(23, 12, 8, 10, 0.5, 0, Math.PI * 2);
  g.ellipse(10, 23, 5, 6, 0.4, 0, Math.PI * 2);
  g.ellipse(22, 23, 5, 6, -0.4, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#3a2a1a';
  g.fillRect(15, 6, 2, 20);
  return c;
}

function birdCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 32;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#fff';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(4, 8);
  g.quadraticCurveTo(18, 6, 32, 20);
  g.quadraticCurveTo(46, 6, 60, 8);
  g.stroke();
  return c;
}

function cardMat(name: string, canvas: HTMLCanvasElement, colour?: [number, number, number]): PBRMaterial {
  const kit = K();
  const mat = new PBRMaterial(name, kit.scene);
  const tex = canvasTexture(kit.scene, canvas);
  tex.hasAlpha = true;
  mat.albedoTexture = tex;
  mat.useAlphaFromAlbedoTexture = true;
  mat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  mat.roughness = 1;
  mat.metallic = 0;
  mat.backFaceCulling = false;
  mat.unlit = true;
  mat.disableDepthWrite = true;
  if (colour) mat.albedoColor.set(colour[0], colour[1], colour[2]);
  return mat;
}

interface Puff {
  mesh: AbstractMesh;
  seed: number;
}

interface Fly {
  mesh: AbstractMesh;
  mat: PBRMaterial;
  ax: number;
  az: number;
  seed: number;
}

export class Life3D {
  private readonly root: TransformNode;
  private readonly smokeMat: PBRMaterial;
  private readonly puffs: Puff[] = [];
  private readonly flies: Fly[] = [];
  private readonly birds: AbstractMesh[] = [];
  private readonly birdMat: PBRMaterial;
  private chimneys: Chimney[] = [];
  private readonly mouths: Vector3[] = [];
  private readonly tmp = new Vector3();
  private t = 0;
  private night = 0;
  private rain = 0;

  constructor(parent: TransformNode) {
    const kit = K();
    this.root = group(parent);
    const card = CreatePlane('lifecard', { size: 1, sideOrientation: Mesh.DOUBLESIDE }, kit.scene);
    card.isVisible = false;
    const make = (name: string, mat: PBRMaterial): AbstractMesh => {
      const m = card.clone(name);
      m.isVisible = true;
      m.material = mat;
      m.billboardMode = Mesh.BILLBOARDMODE_ALL;
      m.isPickable = false;
      m.receiveShadows = false;
      m.setEnabled(false);
      add(this.root, m);
      return m;
    };
    this.smokeMat = cardMat('smoke', puffCanvas(), [0.82, 0.83, 0.86]);
    for (let i = 0; i < MAX_CHIMNEYS * PUFFS; i++) this.puffs.push({ mesh: make(`puff${i}`, this.smokeMat), seed: i });
    const wing = wingCanvas();
    const palette: [number, number, number][] = [
      [1, 0.82, 0.25],
      [0.98, 0.98, 0.95],
      [0.95, 0.55, 0.2],
      [0.55, 0.7, 1],
    ];
    for (let i = 0; i < BUTTERFLIES; i++) {
      const mat = cardMat(`bf${i}`, wing, palette[i % palette.length]);
      this.flies.push({ mesh: make(`bf${i}`, mat), mat, ax: 0, az: 0, seed: i });
    }
    this.birdMat = cardMat('bird', birdCanvas(), [0.1, 0.12, 0.16]);
    for (let i = 0; i < BIRDS; i++) this.birds.push(make(`bird${i}`, this.birdMat));
  }

  setChimneys(list: Chimney[]): void {
    this.chimneys = list;
  }

  setLight(night: number, rain: number): void {
    this.night = night;
    this.rain = rain;
    this.smokeMat.alpha = 0.85 * (1 - night * 0.55);
    this.birdMat.alpha = 0.8 * (1 - night) * (1 - rain);
  }

  update(dt: number, fx: number, fz: number): void {
    this.t += dt;
    this.smoke(fx, fz);
    this.butterflies(fx, fz);
    this.sky(fx, fz);
  }

  private smoke(fx: number, fz: number): void {
    const live: Vector3[] = [];
    for (const c of this.chimneys) {
      if (!c.node.isEnabled(false)) continue;
      const m = this.mouths[live.length] ?? (this.mouths[live.length] = new Vector3());
      c.node.computeWorldMatrix(false);
      Vector3.TransformCoordinatesFromFloatsToRef(c.x, c.y, c.z, c.node.getWorldMatrix(), m);
      if ((m.x - fx) ** 2 + (m.z - fz) ** 2 < SMOKE_REACH ** 2) live.push(m);
    }
    live.sort((a, b) => (a.x - fx) ** 2 + (a.z - fz) ** 2 - ((b.x - fx) ** 2 + (b.z - fz) ** 2));
    for (let i = 0; i < MAX_CHIMNEYS; i++) {
      const c = live[i];
      for (let j = 0; j < PUFFS; j++) {
        const p = this.puffs[i * PUFFS + j];
        if (!c) {
          if (p.mesh.isEnabled(false)) p.mesh.setEnabled(false);
          continue;
        }
        // each puff loops through its life: it rises, widens, drifts downwind and fades out
        const phase = (this.t / SMOKE_LIFE + j / PUFFS + h01(Math.round(c.x), Math.round(c.z), 5)) % 1;
        const wob = Math.sin(this.t * 0.8 + j * 1.7 + c.x) * 0.12 * phase;
        p.mesh.setEnabled(true);
        p.mesh.position.set(c.x + WIND_X * phase * 3 + wob, c.y + phase * 3.2, c.z + wob * 0.6);
        const s = 0.45 + phase * 1.7;
        p.mesh.scaling.set(s, s, 1);
        p.mesh.visibility = Math.min(1, phase * 12) * (1 - phase) * (1 - phase) * 2.2 * (1 - this.rain * 0.4);
      }
    }
  }

  private butterflies(fx: number, fz: number): void {
    const on = (1 - this.night) * (1 - this.rain) > 0.1;
    for (const f of this.flies) {
      if (!on) {
        if (f.mesh.isEnabled(false)) f.mesh.setEnabled(false);
        continue;
      }
      // anchored to a spot of the meadow around the camera, re-picked when it leaves the reach
      if ((f.ax - fx) ** 2 + (f.az - fz) ** 2 > BUTTERFLY_REACH ** 2 || f.ax === 0) {
        const k = Math.floor(this.t * 3) + f.seed * 17;
        const a = h01(k, f.seed, 1) * Math.PI * 2;
        const r = 3 + h01(k, f.seed, 2) * (BUTTERFLY_REACH - 5);
        f.ax = fx + Math.cos(a) * r;
        f.az = fz + Math.sin(a) * r;
      }
      const t = this.t * (0.5 + 0.15 * h01(f.seed, 3, 3)) + f.seed * 3.1;
      const x = f.ax + Math.sin(t) * 1.6 + Math.sin(t * 2.3) * 0.4;
      const z = f.az + Math.sin(t * 2) * 0.9 + Math.cos(t * 0.7) * 0.8;
      const y = groundHeight(x, z) + 0.9 + Math.sin(t * 1.7) * 0.35;
      f.mesh.setEnabled(true);
      f.mesh.position.set(x, y, z);
      const flap = 0.3 + 0.7 * Math.abs(Math.sin(this.t * 14 + f.seed * 2));
      f.mesh.scaling.set(0.32 * flap, 0.26, 1);
      f.mesh.visibility = 1 - this.night;
    }
  }

  private sky(fx: number, fz: number): void {
    const on = (1 - this.night) * (1 - this.rain) > 0.15;
    for (let i = 0; i < BIRDS; i++) {
      const b = this.birds[i];
      if (!on) {
        if (b.isEnabled(false)) b.setEnabled(false);
        continue;
      }
      // a loose flock crossing the sky from west to east, then coming round again
      const span = 120;
      const speed = 2.2 + h01(i, 1, 9) * 0.6;
      const u = (this.t * speed + i * 6 + h01(i, 2, 9) * 40) % span;
      const x = fx - span / 2 + u + Math.sin(i * 2.3) * 3;
      const z = fz - 13 + Math.sin(this.t * 0.2 + i) * 3 + i * 1.8;
      const y = 9 + Math.sin(this.t * 0.5 + i * 1.3) * 0.8 + i * 0.6;
      b.setEnabled(true);
      b.position.set(x, y, z);
      const flap = 0.35 + 0.65 * Math.abs(Math.sin(this.t * 6 + i * 1.9));
      b.scaling.set(1.5, 0.75 * flap, 1);
      b.visibility = Math.min(1, u / 8, (span - u) / 8);
    }
  }
}
