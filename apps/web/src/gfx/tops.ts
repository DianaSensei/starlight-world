import { Constants } from '@babylonjs/core/Engines/constants';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import type { Engine } from '@babylonjs/core/Engines/engine';
import type { Scene } from '@babylonjs/core/scene';
import { MAP, MAP_D, MAP_W, rotate, SKY, type Quat, type Terrain, type Vec } from '@starlight/sim';
import type { Model } from './kit';

/** Cells per metre. */
const FINE = 4;
const W = MAP_W * FINE;
const D = MAP_D * FINE;

/** GLSL: 1 where the sky is open above a point, 0 under a roof. Reads four cells, so edges are soft. */
export const TOPS = `uniform highp sampler2D topMap;
float airOpen(vec3 w){vec2 q=(w.xz-vec2(${MAP.x0.toFixed(1)},${MAP.z0.toFixed(1)}))*${FINE.toFixed(1)}-.5;vec2 i=floor(q);vec2 f=q-i;ivec2 p=ivec2(i);if(p.x<0||p.y<0||p.x>${W - 2}||p.y>${D - 2})return 1.;
vec4 h=vec4(texelFetch(topMap,p,0).r,texelFetch(topMap,p+ivec2(1,0),0).r,texelFetch(topMap,p+ivec2(0,1),0).r,texelFetch(topMap,p+ivec2(1,1),0).r);
vec4 o=1.-smoothstep(vec4(.42),vec4(.85),h-w.y);return mix(mix(o.x,o.y,f.x),mix(o.z,o.w,f.x),f.y);}
/** Soft things that face the eye thin out over r metres above the ground instead of being cut off by it. */
float airSoft(vec3 w,float r){vec2 q=(w.xz-vec2(${MAP.x0.toFixed(1)},${MAP.z0.toFixed(1)}))*${FINE.toFixed(1)}-.5;vec2 i=floor(q);vec2 f=q-i;ivec2 p=ivec2(i);if(p.x<0||p.y<0||p.x>${W - 2}||p.y>${D - 2})return smoothstep(0.,r,w.y);
vec4 h=w.y-vec4(texelFetch(topMap,p,0).r,texelFetch(topMap,p+ivec2(1,0),0).r,texelFetch(topMap,p+ivec2(0,1),0).r,texelFetch(topMap,p+ivec2(1,1),0).r);
// Cell by cell: halfway between a roof and the ground beside it there is nothing to be cut off by.
vec4 o=max(smoothstep(0.,r,h),1.-smoothstep(-1.3,-.3,h));return mix(mix(o.x,o.y,f.x),mix(o.z,o.w,f.x),f.y);}`;

interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/** Height of whatever stands highest over every spot of the map: where rain and snow come to rest. */
export class Tops {
  readonly map: RawTexture;
  /** Ground and town, which never change, and the same with what players built. */
  private readonly base = new Float32Array(W * D);
  private readonly now: Float32Array;
  private readonly built = new Map<number, { sign: string; at: Rect; cubes: readonly Vec[] }>();

  constructor(private readonly scene: Scene, t: Terrain) {
    for (let j = 0; j < D; j++)
      for (let i = 0; i < W; i++) {
        const x = MAP.x0 + (i + 0.5) / FINE;
        const z = MAP.z0 + (j + 0.5) / FINE;
        this.base[j * W + i] = Math.hypot(x - SKY.x, z - SKY.z) < SKY.r ? SKY.h : Math.max(0, t.at(x, z));
      }
    this.now = this.base.slice();
    this.map = new RawTexture(this.now, W, D, Constants.TEXTUREFORMAT_R, scene, false, false, Constants.TEXTURE_NEAREST_SAMPLINGMODE, Constants.TEXTURETYPE_FLOAT);
    this.map.wrapU = this.map.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE;
  }

  at(x: number, z: number): number {
    const i = Math.floor((x - MAP.x0) * FINE);
    const j = Math.floor((z - MAP.z0) * FINE);
    return i < 0 || j < 0 || i >= W || j >= D ? 0 : this.now[j * W + i];
  }

  /** Adds a building of the town; call `seal` after the last one. */
  add(m: Model, p: Vec, q: Quat, sx: number, sy: number, sz: number): void {
    const n = m.pos.length / 3;
    const v = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const o = rotate(q, { x: m.pos[i * 3] * sx, y: m.pos[i * 3 + 1] * sy, z: m.pos[i * 3 + 2] * sz });
      v[i * 3] = (p.x + o.x - MAP.x0) * FINE - 0.5;
      v[i * 3 + 1] = p.y + o.y;
      v[i * 3 + 2] = (p.z + o.z - MAP.z0) * FINE - 0.5;
    }
    for (let t = 0; t < m.idx.length; t += 3) this.face(v, m.idx[t] * 3, m.idx[t + 1] * 3, m.idx[t + 2] * 3);
  }
  private face(v: Float32Array, a: number, b: number, c: number): void {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = [v[a], v[a + 1], v[a + 2], v[b], v[b + 1], v[b + 2], v[c], v[c + 1], v[c + 2]];
    const put = (i: number, j: number, y: number): void => {
      if (i >= 0 && j >= 0 && i < W && j < D && this.base[j * W + i] < y) this.base[j * W + i] = y;
    };
    put(Math.round((ax + bx + cx) / 3), Math.round((az + bz + cz) / 3), (ay + by + cy) / 3);
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(area) < 0.2) return;
    for (let j = Math.ceil(Math.min(az, bz, cz)); j <= Math.max(az, bz, cz); j++)
      for (let i = Math.ceil(Math.min(ax, bx, cx)); i <= Math.max(ax, bx, cx); i++) {
        const u = ((bx - i) * (cz - j) - (cx - i) * (bz - j)) / area;
        const w = ((cx - i) * (az - j) - (ax - i) * (cz - j)) / area;
        if (u >= -0.02 && w >= -0.02 && u + w <= 1.02) put(i, j, u * ay + w * by + (1 - u - w) * cy);
      }
  }
  seal(): void {
    this.now.set(this.base);
    this.map.update(this.now);
  }

  /** What players built: `cubes` are the middles of half-metre blocks. Only the ground under what changed is drawn again. */
  build(all: ReadonlyMap<number, { sign: string; cubes(): readonly Vec[] }>): void {
    const redo: Rect[] = [];
    for (const [id, b] of this.built) if (all.get(id)?.sign !== b.sign) redo.push(b.at), this.built.delete(id);
    for (const [id, c] of all) {
      if (this.built.has(id)) continue;
      const cubes = c.cubes();
      const at: Rect = { x0: W, z0: D, x1: 0, z1: 0 };
      for (const p of cubes) {
        at.x0 = Math.min(at.x0, Math.max(0, Math.floor((p.x - 0.3 - MAP.x0) * FINE)));
        at.z0 = Math.min(at.z0, Math.max(0, Math.floor((p.z - 0.3 - MAP.z0) * FINE)));
        at.x1 = Math.max(at.x1, Math.min(W, Math.ceil((p.x + 0.3 - MAP.x0) * FINE)));
        at.z1 = Math.max(at.z1, Math.min(D, Math.ceil((p.z + 0.3 - MAP.z0) * FINE)));
      }
      this.built.set(id, { sign: c.sign, at, cubes });
      redo.push(at);
    }
    for (const r of redo) if (r.x1 > r.x0 && r.z1 > r.z0) this.patch(r);
  }
  private patch(r: Rect): void {
    for (let j = r.z0; j < r.z1; j++) this.now.set(this.base.subarray(j * W + r.x0, j * W + r.x1), j * W + r.x0);
    for (const b of this.built.values()) {
      if (b.at.x0 >= r.x1 || b.at.x1 <= r.x0 || b.at.z0 >= r.z1 || b.at.z1 <= r.z0) continue;
      for (const p of b.cubes)
        for (let j = Math.max(r.z0, Math.round((p.z - 0.25 - MAP.z0) * FINE)); j < Math.min(r.z1, Math.round((p.z + 0.25 - MAP.z0) * FINE)); j++)
          for (let i = Math.max(r.x0, Math.round((p.x - 0.25 - MAP.x0) * FINE)); i < Math.min(r.x1, Math.round((p.x + 0.25 - MAP.x0) * FINE)); i++) this.now[j * W + i] = Math.max(this.now[j * W + i], p.y + 0.25);
    }
    const w = r.x1 - r.x0;
    const d = r.z1 - r.z0;
    const cut = new Float32Array(w * d);
    for (let j = 0; j < d; j++) cut.set(this.now.subarray((r.z0 + j) * W + r.x0, (r.z0 + j) * W + r.x1), j * w);
    (this.scene.getEngine() as Engine).updateTextureData(this.map.getInternalTexture()!, cut, r.x0, r.z0, w, d);
  }
}
