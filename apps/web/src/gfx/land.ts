import { Constants } from '@babylonjs/core/Engines/constants';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { Effect } from '@babylonjs/core/Materials/effect';
import type { Material } from '@babylonjs/core/Materials/material';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { coldness, CRAGS, fireness, MAP, MAP_D, MAP_W, noise2, PADS, qYaw, qAxis, qMul, SKY, Terrain, v3, type Vec } from '@starlight/sim';
import { AIR_ALL, AIR_UNIFORMS, bindAir, type Air } from './air';
import { Batch, type Model } from './kit';
import type { Sight } from './sight';
import type { SkyState } from './sky';

/** Terrain skirt goes down to hide the end of the map under water. */
export function landMesh(scene: Scene, t: Terrain, mat: Material): Mesh {
  const pos = new Float32Array(t.w * t.d * 3);
  const nor = new Float32Array(t.w * t.d * 3);
  const idx = new Uint32Array((t.w - 1) * (t.d - 1) * 6);
  const h = (i: number, j: number): number => t.heights[Math.min(t.d - 1, Math.max(0, j)) * t.w + Math.min(t.w - 1, Math.max(0, i))];
  let o = 0;
  for (let j = 0; j < t.d; j++)
    for (let i = 0; i < t.w; i++) {
      const k = (j * t.w + i) * 3;
      pos[k] = MAP.x0 + i;
      pos[k + 1] = h(i, j);
      pos[k + 2] = MAP.z0 + j;
      const dx = h(i - 1, j) - h(i + 1, j);
      const dz = h(i, j - 1) - h(i, j + 1);
      const l = Math.hypot(dx, 2, dz);
      nor[k] = dx / l;
      nor[k + 1] = 2 / l;
      nor[k + 2] = dz / l;
      if (i < t.w - 1 && j < t.d - 1) {
        const a = j * t.w + i;
        // Winding for a right-handed scene; the diagonal matches the physics height field.
        idx.set([a, a + 1, a + t.w, a + 1, a + t.w + 1, a + t.w], o);
        o += 6;
      }
    }
  const d = new VertexData();
  d.positions = pos;
  d.normals = nor;
  d.indices = idx;
  const m = new Mesh('land', scene);
  d.applyToMesh(m);
  m.material = mat;
  m.receiveShadows = true;
  m.isPickable = false;
  m.freezeWorldMatrix();
  return m;
}

/** The island in the sky: a flat top on an upside-down mountain. */
export function skyIsland(scene: Scene, mat: Material): Mesh {
  const seg = 48;
  const rings: [number, number][] = [[0, 0], [8, 0], [SKY.r - 1, 0], [SKY.r, -0.3], [SKY.r * 0.98, -2.4], [SKY.r * 0.8, -6], [SKY.r * 0.52, -11], [SKY.r * 0.25, -17], [0.4, -23]];
  const pos: number[] = [];
  const idx: number[] = [];
  rings.forEach(([r, y], k) => {
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const n = k > 3 ? 1 + 0.22 * noise2(Math.cos(a) * 2 + k, Math.sin(a) * 2, 4) : 1;
      pos.push(SKY.x + Math.cos(a) * r * n, SKY.h + y * (k > 3 ? 1 + 0.18 * noise2(Math.cos(a) * 1.3 + k, Math.sin(a) * 1.3, 8) : 1), SKY.z + Math.sin(a) * r * n);
    }
  });
  for (let k = 0; k < rings.length - 1; k++)
    for (let i = 0; i < seg; i++) {
      const a = k * seg + i;
      const b = k * seg + ((i + 1) % seg);
      idx.push(a, a + seg, b, b, a + seg, b + seg);
    }
  const nor: number[] = [];
  VertexData.ComputeNormals(pos, idx, nor, { useRightHandedSystem: true });
  if (nor[1] < 0) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  VertexData.ComputeNormals(pos, idx, nor, { useRightHandedSystem: true });
  // Front faces run the other way round in a right-handed scene.
  for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  for (let i = 0; i < seg * 3; i++) {
    nor[i * 3] = 0;
    nor[i * 3 + 1] = 1;
    nor[i * 3 + 2] = 0;
  }
  const d = new VertexData();
  d.positions = pos;
  d.normals = nor;
  d.indices = idx;
  const m = new Mesh('skyisland', scene);
  d.applyToMesh(m);
  m.material = mat;
  m.receiveShadows = true;
  m.isPickable = false;
  return m;
}

const LAMPS = 8;
Effect.ShadersStore.pdSeaVertexShader = 'precision highp float;attribute vec3 position;uniform mat4 viewProjection;uniform vec3 eye;varying vec3 vW;void main(){vec3 w=position;w.xz+=floor(eye.xz/8.)*8.;vW=w;gl_Position=viewProjection*vec4(w,1.);}';
Effect.ShadersStore.pdSeaFragmentShader = `precision highp float;varying vec3 vW;uniform sampler2D bed;uniform vec3 eye;uniform vec4 p;uniform vec4 area;uniform vec4 lamps[${LAMPS}];uniform sampler2D lampMap;${AIR_ALL}
float h2(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
float n2(vec2 q){vec2 i=floor(q);vec2 f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float wv(vec2 q){return n2(q*.33+vec2(p.x*.32,p.x*.14))+.5*n2(q*.9-vec2(p.x*.42,p.x*.3))+.22*n2(q*2.4+vec2(-p.x*.8,p.x*.6));}
void main(){vec3 sunDir=airDir.xyz;vec3 sunCol=airSun.rgb*p.z;vec2 uv=(vW.xz-area.xy)/area.zw;float inside=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
float bedh=mix(-12.,texture2D(bed,uv).r*10.-8.,inside);float depth=max(0.,-bedh);
vec3 v=eye-vW;float dist=length(v);v/=dist;float fade=1./(1.+dist*.035);
float e=.12;float a=wv(vW.xz);vec3 n=normalize(vec3((a-wv(vW.xz+vec2(e,0.)))*.55*fade/e*.28,1.,(a-wv(vW.xz+vec2(0.,e)))*.55*fade/e*.28));
float fr=.03+.97*pow(1.-max(dot(n,v),0.),5.);vec3 r=reflect(-v,n);r.y=abs(r.y);
float day=1.-p.y;vec3 amb=airMid.rgb*.8+airTop.rgb*.6+vec3(.012,.016,.02);
vec3 shal=vec3(.10,.55,.52);vec3 deep=vec3(.012,.085,.16);vec3 body=mix(shal,deep,1.-exp(-depth*.42))*(amb*1.15+sunCol*.35*day);
body+=body*texture2D(lampMap,uv).rgb*inside*.9;
vec3 c=mix(body,airSky(r),fr);
float g=max(dot(r,sunDir),0.);c+=sunCol*(pow(g,420.)*7.+pow(g,60.)*.35)*mix(1.,.55,p.y);
for(int i=0;i<${LAMPS};i++){vec4 l=lamps[i];if(l.w<=0.)continue;vec3 t=l.xyz-vW;float d=length(t);t/=d;vec3 rr=normalize(vec3(r.x,r.y*.55,r.z));float k=max(dot(rr,normalize(vec3(t.x,t.y*.55,t.z))),0.);c+=vec3(1.,.55,.2)*l.w*(pow(k,90.)*1.4+.10/(1.+d*d*.06));}
float line=sin(depth*7.5-p.x*1.4+n2(vW.xz*.7)*4.)*.5+.5;float foam=smoothstep(.75,.05,depth)*smoothstep(.45,.9,line*.7+n2(vW.xz*3.+p.x*.4)*.5);foam=max(foam,smoothstep(.16,.02,depth)*.8);
c=mix(c,vec3(.95)*(amb+sunCol*.4*day+.05),foam*.75*inside);
float alpha=mix(.55,.97,smoothstep(0.,2.2,depth));alpha=max(alpha,max(fr,foam));
vec4 hz=airHaze(vW,eye);float f=max(hz.a,smoothstep(260.,800.,dist));c=mix(c,hz.rgb,f);alpha=mix(alpha,1.,f);
gl_FragColor=vec4(c,alpha);}`;

export class Sea {
  private readonly mat: ShaderMaterial;
  constructor(scene: Scene, t: Terrain, private readonly air: Air) {
    const m = CreateGround('sea', { width: 1700, height: 1700, subdivisions: 1 }, scene);
    m.isPickable = false;
    m.alwaysSelectAsActiveMesh = true;
    const bed = new Uint8Array(t.heights.length);
    for (let i = 0; i < bed.length; i++) bed[i] = Math.max(0, Math.min(255, ((t.heights[i] + 8) / 10) * 255));
    const tex = new RawTexture(bed, t.w, t.d, Constants.TEXTUREFORMAT_R, scene, false, false, Constants.TEXTURE_BILINEAR_SAMPLINGMODE);
    tex.wrapU = tex.wrapV = 0;
    this.mat = new ShaderMaterial('sea', scene, 'pdSea', { attributes: ['position'], uniforms: ['viewProjection', 'eye', 'p', 'area', 'lamps', ...AIR_UNIFORMS], samplers: ['bed', 'lampMap'], needAlphaBlending: true });
    this.mat.backFaceCulling = false;
    this.mat.setTexture('bed', tex);
    if (air.lamps) this.mat.setTexture('lampMap', air.lamps.map);
    this.mat.setVector4('area', { x: MAP.x0, y: MAP.z0, z: MAP_W, w: MAP_D } as never);
    m.material = this.mat;
  }
  update(s: SkyState, eye: Vector3, time: number, lamps: readonly { x: number; y: number; z: number; k: number }[]): void {
    const m = this.mat;
    m.setVector3('eye', eye);
    bindAir(m, this.air);
    m.setVector4('p', { x: time, y: s.night, z: s.power * 0.4, w: 0 } as never);
    const a: number[] = [];
    for (let i = 0; i < LAMPS; i++) {
      const l = lamps[i];
      a.push(l?.x ?? 0, l?.y ?? 0, l?.z ?? 0, l ? l.k * (0.25 + s.glow * 0.5) : 0);
    }
    m.setArray4('lamps', a);
  }
}

/** The four lawns of the home yard, between the paved court, the paths and the ring walk; the ground shader draws the same shape. */
function yardLawn(x: number, z: number): boolean {
  const dx = Math.abs(x + 72);
  const dz = Math.abs(z - 40);
  const r = Math.hypot(dx, dz);
  return r > 9.1 && r < 17.2 && Math.min(dx, dz) > 2;
}

/** Open meadow: not a pad, a road or a building. */
export const isFree = (avoid: (x: number, z: number) => boolean) => (x: number, z: number, m = 0): boolean =>
  (PADS.every((p) => Math.hypot(x - p.x, z - p.z) > p.r - (p.id === 'market' ? 0 : 2) + m) || (m === 0 && yardLawn(x, z))) &&
  !(Math.abs(x - 22 - 2 * Math.sin(z * 0.08)) < 2.8 + m && z > -62 && z < 15) &&
  !(Math.abs(z - 40) < 2.6 + m && x > -56 && x < -8) &&
  !avoid(x, z);

interface Sprig {
  batch: Batch;
  at: Vec;
  yaw: number;
  size: number;
  paint: number;
}

/** Grass, flowers, bushes, palms and pines, scattered the same way every time. */
export class Plants {
  /** Low plants make room when something is built over them. */
  private readonly low: Sprig[] = [];
  private readonly lowBatches: Batch[];
  private readonly all: Batch[] = [];

  constructor(scene: Scene, t: Terrain, kit: Map<string, Model>, mat: Material, density: number, shadow: ShadowGenerator | null, sight: Sight, free: (x: number, z: number, m?: number) => boolean) {
    const make = (n: string, cast = false, far?: number): Batch => {
      const b = new Batch(scene, kit.get(n)!, mat, !cast);
      if (cast && shadow) shadow.addShadowCaster(b.mesh);
      b.within(sight, cast && !!shadow, true, far).begin();
      this.all.push(b);
      return b;
    };
    const tall = { bush: make('p_bush', true), pine: make('p_pine', true), palm: make('p_palm', true), rock: make('p_rock', true), lily: make('p_lily'), moss: make('p_cliff', true), bare: make('p_cliff2', true), dark: make('p_cliffdark', true), snow: make('p_cliffsnow', true) };
    for (const c of CRAGS) tall[c.kind].add(v3(c.x, c.y - 0.1 * c.s, c.z), qMul(qYaw(c.yaw), qAxis(v3(1, 0, 0), c.tilt)), c.s);
    const low = { grass: make('p_grass', false, 90), flower: make('p_flower', false, 80), shroom: make('p_mushroom', false, 80) };
    this.lowBatches = Object.values(low);
    const sprig = (batch: Batch, at: Vec, yaw: number, size: number, paint = 0): void => void this.low.push({ batch, at, yaw, size, paint });
    let s = 7;
    const r = (): number => {
      s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
      return s / 0x7fffffff;
    };
    const n = Math.floor(15000 * density);
    for (let i = 0; i < n; i++) {
      const x = MAP.x0 + r() * MAP_W;
      const z = MAP.z0 + r() * MAP_D;
      const y = t.at(x, z);
      const k = r();
      const yaw = r() * 6.28;
      const q = qYaw(yaw);
      const size = 0.7 + r() * 0.7;
      if (y < -0.4) {
        if (y > -2.2 && k < 0.05 && Math.hypot(x - 14, z - 38) < 70) tall.lily.add(v3(x, 0.02, z), q, size);
        continue;
      }
      if (y < 0.9 || t.slope(x, z) > 0.75) continue;
      const cold = coldness(x, z);
      const fire = fireness(x, z);
      const at = v3(x, y - 0.03, z);
      if (cold > 0.5) {
        if (k < 0.045 && free(x, z, 1.5)) tall.pine.add(at, q, size * 1.1);
        else if (k < 0.08 && free(x, z, 1)) tall.rock.add(at, q, size);
      } else if (fire > 0.5) {
        if (k < 0.05 && free(x, z, 1)) tall.rock.add(at, q, size * 1.2);
      } else if (Math.hypot(x - 128, z - 72) < 42) {
        if (k < 0.05 && free(x, z, 0.5)) tall.palm.add(at, q, 0.8 + r() * 0.4);
        else if (k < 0.1 && free(x, z)) sprig(low.grass, at, yaw, size);
      } else if (y > 1.4) {
        const thick = noise2(x * 0.07, z * 0.07, 2);
        if (!free(x, z)) continue;
        if (k < 0.62) sprig(low.grass, at, yaw, size * (1 + thick * 0.3));
        else if (k < 0.72 && thick > 0) sprig(low.flower, at, yaw, size, 1 + Math.floor(r() * 8));
        else if (k < 0.745 && free(x, z, 1)) tall.bush.add(at, q, size);
        else if (k < 0.755 && free(x, z, 1)) tall.rock.add(at, q, size * 0.8);
        else if (k < 0.775 && thick < 0) sprig(low.shroom, at, yaw, size);
      }
    }
    for (let i = 0; i < 90 * density; i++) {
      const a = r() * 6.28;
      const d = Math.sqrt(r()) * (SKY.r - 2);
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (Math.hypot(x, z - 7) < 5 || Math.hypot(x, z + 6) < 4) continue;
      const at = v3(SKY.x + x, SKY.h - 0.02, SKY.z + z);
      if (r() < 0.7) sprig(low.grass, at, a * 3, 0.8 + r() * 0.6);
      else sprig(low.flower, at, a * 3, 1, 1 + Math.floor(r() * 8));
    }
    for (const x of Object.values(tall)) x.end();
    this.clear(() => false);
  }

  /** Hands over what is in view now. */
  sort(): void {
    for (const b of this.all) b.sort();
  }

  /** Draws the low plants again, leaving out covered ground. */
  clear(covered: (x: number, z: number) => boolean): void {
    for (const b of this.lowBatches) b.begin();
    for (const p of this.low) if (!covered(p.at.x, p.at.z)) p.batch.add(p.at, qYaw(p.yaw), p.size, p.size, p.size, p.paint);
    for (const b of this.lowBatches) b.end();
  }
}
