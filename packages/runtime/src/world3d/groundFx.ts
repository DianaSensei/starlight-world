/**
 * Flat combat shapes painted on the ground of the 3D world: danger areas a
 * monster is winding up, what bosses leave behind, the rings of skills and the
 * marker under the target. Being part of the scene, they pass under the figures
 * instead of covering them.
 *
 * Immediate mode: shapes are added every frame and uploaded as one mesh (one
 * draw call). Coordinates are tiles; angles are tile-space, atan2(dy, dx).
 */
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';

/** 0..255 per channel. */
export type Rgb = readonly [number, number, number];

/** How far above the ground the shapes float (tiles), enough not to flicker against it. */
const LIFT = 0.05;
/** Vertices a frame may hold; shapes past it are dropped. */
const CAPACITY = 24_000;

/** The triangles of one frame: fixed buffers filled from the start, the rest collapsed to nothing. */
export class GroundShapes {
  readonly positions = new Float32Array(CAPACITY * 3);
  readonly colors = new Float32Array(CAPACITY * 4);
  /** Vertices used this frame. */
  count = 0;

  constructor(private heightAt: (x: number, y: number) => number) {}

  clear(): void {
    this.count = 0;
  }

  private vertex(x: number, y: number, c: Rgb, a: number): void {
    const i = this.count++;
    this.positions[i * 3] = x;
    this.positions[i * 3 + 1] = this.heightAt(x, y) + LIFT;
    this.positions[i * 3 + 2] = y;
    this.colors[i * 4] = c[0] / 255;
    this.colors[i * 4 + 1] = c[1] / 255;
    this.colors[i * 4 + 2] = c[2] / 255;
    this.colors[i * 4 + 3] = a;
  }

  triangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: Rgb, a: number): void {
    if (a <= 0 || this.count + 3 > CAPACITY) return;
    this.vertex(x0, y0, c, a);
    this.vertex(x1, y1, c, a);
    this.vertex(x2, y2, c, a);
  }

  /** Four corners in order around the shape. */
  quad(p: readonly (readonly [number, number])[], c: Rgb, a: number): void {
    this.triangle(p[0][0], p[0][1], p[1][0], p[1][1], p[2][0], p[2][1], c, a);
    this.triangle(p[0][0], p[0][1], p[2][0], p[2][1], p[3][0], p[3][1], c, a);
  }

  /** A band between radius `inner` and `outer` over the angles `from`..`to` (a full circle by default). */
  ring(x: number, y: number, inner: number, outer: number, c: Rgb, a: number, from = 0, to = Math.PI * 2): void {
    if (outer <= 0) return;
    const r0 = Math.max(0, inner);
    const steps = Math.max(6, Math.ceil(((to - from) / (Math.PI * 2)) * Math.min(56, 20 + outer * 8)));
    let cx = Math.cos(from);
    let cy = Math.sin(from);
    for (let i = 1; i <= steps; i++) {
      const ang = from + ((to - from) * i) / steps;
      const nx = Math.cos(ang);
      const ny = Math.sin(ang);
      if (r0 === 0) this.triangle(x, y, x + cx * outer, y + cy * outer, x + nx * outer, y + ny * outer, c, a);
      else {
        this.quad([[x + cx * r0, y + cy * r0], [x + cx * outer, y + cy * outer], [x + nx * outer, y + ny * outer], [x + nx * r0, y + ny * r0]], c, a);
      }
      cx = nx;
      cy = ny;
    }
  }

  disc(x: number, y: number, r: number, c: Rgb, a: number): void {
    this.ring(x, y, 0, r, c, a);
  }

  /** A straight strip from one point to another, `width` tiles across. */
  line(x0: number, y0: number, x1: number, y1: number, width: number, c: Rgb, a: number): void {
    const l = Math.hypot(x1 - x0, y1 - y0);
    if (l < 1e-4) return;
    const px = (-(y1 - y0) / l) * (width / 2);
    const py = ((x1 - x0) / l) * (width / 2);
    this.quad([[x0 + px, y0 + py], [x1 + px, y1 + py], [x1 - px, y1 - py], [x0 - px, y0 - py]], c, a);
  }
}

/** The mesh that carries the shapes of a frame into the scene. */
export class GroundFx extends GroundShapes {
  private readonly mesh: Mesh;
  private readonly material: StandardMaterial;
  private drawn = 0;

  constructor(scene: Scene, parent: TransformNode, heightAt: (x: number, y: number) => number) {
    super(heightAt);
    const mesh = new Mesh('groundFx', scene);
    const data = new VertexData();
    data.positions = this.positions;
    data.colors = this.colors;
    const indices = new Uint32Array(CAPACITY);
    for (let i = 0; i < CAPACITY; i++) indices[i] = i;
    data.indices = indices;
    data.applyToMesh(mesh, true);
    const m = new StandardMaterial('groundFx', scene);
    m.disableLighting = true;
    m.emissiveColor = new Color3(1, 1, 1);
    m.backFaceCulling = false;
    m.disableDepthWrite = true;
    m.fogEnabled = false;
    m.zOffset = -2;
    m.metadata = { lift: true }; // kept out of the glow layer
    mesh.material = m;
    mesh.parent = parent;
    mesh.hasVertexAlpha = true;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true; // its bounds are whatever was drawn this frame
    mesh.setEnabled(false);
    this.mesh = mesh;
    this.material = m;
  }

  /** Sends this frame's shapes to the GPU. */
  flush(): void {
    const n = this.count;
    this.mesh.setEnabled(n > 0);
    if (!n && !this.drawn) return;
    // What was drawn last frame and not this one collapses to a point. Only the used part of the buffers is sent.
    if (this.drawn > n) this.positions.fill(0, n * 3, this.drawn * 3);
    const used = Math.max(n, this.drawn);
    this.drawn = n;
    this.mesh.getVertexBuffer('position')!.updateDirectly(this.positions.subarray(0, used * 3), 0);
    this.mesh.getVertexBuffer('color')!.updateDirectly(this.colors.subarray(0, used * 4), 0);
  }

  dispose(): void {
    this.mesh.dispose();
    this.material.dispose();
  }
}
