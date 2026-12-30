import { Constants } from '@babylonjs/core/Engines/constants';
import { Effect } from '@babylonjs/core/Materials/effect';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import type { Air, LampSpot } from './air';
import { TOPS } from './tops';
import { showSquares } from './quads';

/** So many in front of the camera at once: the whole archipelago has more lanterns than that at night. */
const MOST = 320;
Effect.ShadersStore.pdHaloVertexShader = 'precision highp float;attribute vec3 position;attribute vec4 color;attribute vec2 uv;uniform mat4 viewProjection;uniform vec3 right;uniform vec3 up;varying vec2 q;varying vec3 k;varying vec4 w;void main(){q=uv;k=color.rgb;w=vec4(position+(right*uv.x+up*uv.y)*color.a,color.a);gl_Position=viewProjection*vec4(w.xyz,1.);}';
Effect.ShadersStore.pdHaloFragmentShader = `precision highp float;varying vec2 q;varying vec3 k;varying vec4 w;${TOPS}
void main(){float d=length(q);if(d>=1.)discard;float e=1.-d;float f=e*e*(.16+.84*exp(-d*7.));if(w.w>2.5)f*=airSoft(w.xyz,w.w*.3);vec3 c=k*f;float h=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c,h/(h+.2));}`;

/** Light that hangs in the evening air around every lantern. One draw call for all of them. */
export class Halos {
  private readonly mesh: Mesh;
  private readonly mat: ShaderMaterial;
  private readonly pos = new Float32Array(MOST * 12);
  private readonly col = new Float32Array(MOST * 16);
  private readonly lists = [['position', this.pos, 3], ['color', this.col, 4]] as const;
  /** How many are drawn. */
  used = 0;

  constructor(scene: Scene, private readonly air: Air) {
    const m = (this.mesh = new Mesh('halos', scene));
    const idx: number[] = [];
    const uv = new Float32Array(MOST * 8);
    for (let i = 0; i < MOST; i++) {
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
      uv.set([-1, -1, 1, -1, 1, 1, -1, 1], i * 8);
    }
    const d = new VertexData();
    d.positions = this.pos;
    d.colors = this.col;
    d.uvs = uv;
    d.indices = idx;
    d.applyToMesh(m, true);
    this.mat = new ShaderMaterial('halos', scene, 'pdHalo', { attributes: ['position', 'color', 'uv'], uniforms: ['viewProjection', 'right', 'up'], samplers: ['topMap'], needAlphaBlending: true });
    // Its light also counts as cover, see crease.ts.
    this.mat.alphaMode = Constants.ALPHA_ONEONE_ONEONE;
    this.mat.backFaceCulling = false;
    this.mat.disableDepthWrite = true;
    m.material = this.mat;
    m.hasVertexAlpha = true;
    m.isPickable = false;
    m.alwaysSelectAsActiveMesh = true;
    m.alphaIndex = 20;
  }

  /** `k` is how much of it shows: nothing by day. */
  update(spots: readonly LampSpot[], eye: Vector3, right: Vector3, up: Vector3, k: number): void {
    const { pos, col } = this;
    let n = 0;
    // Where the camera looks, in a right-handed scene. What hangs behind it takes no place from what can be seen.
    const [fx, fy, fz] = [up.y * right.z - up.z * right.y, up.z * right.x - up.x * right.z, up.x * right.y - up.y * right.x];
    if (k > 0.02)
      for (const s of spots) {
        if (!s.halo || n >= MOST) continue;
        const x = s.x - eye.x;
        const y = s.y + (s.up ?? 0) - eye.y;
        const z = s.z - eye.z;
        const d = Math.hypot(x, y, z);
        if (d > 210) continue;
        // In front of the paper, not cut in half by it; far ones keep a size that can be seen.
        const pull = Math.min(0.42 * s.halo, d * 0.3) / Math.max(d, 0.01);
        const size = s.halo * (1.5 + d * 0.012);
        if (x * fx + y * fy + z * fz < -size) continue;
        const c = s.c ?? [1, 0.55, 0.22];
        const f = k * Math.min(1.6, 0.35 + s.k * 0.5) * Math.min(1, Math.max(0, d - 0.8) / Math.max(3, size * 0.9)) * Math.min(1, (210 - d) / 60);
        for (let i = n * 4; i < n * 4 + 4; i++) {
          pos[i * 3] = eye.x + x * (1 - pull);
          pos[i * 3 + 1] = eye.y + y * (1 - pull);
          pos[i * 3 + 2] = eye.z + z * (1 - pull);
          col[i * 4] = c[0] * f;
          col[i * 4 + 1] = c[1] * f;
          col[i * 4 + 2] = c[2] * f;
          col[i * 4 + 3] = size;
        }
        n++;
      }
    this.used = n;
    showSquares(this.mesh, n, this.lists);
    if (!n) return;
    if (this.air.tops) this.mat.setTexture('topMap', this.air.tops.map);
    this.mat.setVector3('right', right);
    this.mat.setVector3('up', up);
  }
}
