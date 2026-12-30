import { Constants } from '@babylonjs/core/Engines/constants';
import { Effect } from '@babylonjs/core/Materials/effect';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import type { Vec } from '@starlight/sim';
import { AIR_ALL, AIR_UNIFORMS, bindAir, type Air } from './air';
import { LAYER, type Surfaces } from './bake';
import { TOPS } from './tops';
import { showSquares } from './quads';

const MOST = 460;
Effect.ShadersStore.pdSmokeVertexShader = 'precision highp float;attribute vec3 position;attribute vec4 color;attribute vec2 uv;attribute vec2 uv2;uniform mat4 viewProjection;uniform vec3 right;uniform vec3 up;varying vec2 q;varying vec4 k;varying vec3 w;varying float id;varying float big;void main(){float s=uv2.x;big=s;id=uv2.y;q=uv;k=color;float a=id*6.28+id*3.;vec2 r=vec2(cos(a)*uv.x-sin(a)*uv.y,sin(a)*uv.x+cos(a)*uv.y);w=position+(right*uv.x+up*uv.y)*s;q=uv;gl_Position=viewProjection*vec4(w,1.);}';
Effect.ShadersStore.pdSmokeFragmentShader = `precision highp float;precision highp sampler2DArray;varying vec2 q;varying vec4 k;varying vec3 w;varying float id;varying float big;uniform sampler2DArray surfA;uniform vec3 eye;uniform vec3 right;uniform vec3 up;${AIR_ALL}${TOPS}
void main(){float d=dot(q,q);if(d>=1.)discard;vec4 n=texture(surfA,vec3(q*.21+vec2(id*7.3,id*3.1-airDir.w*.006),${LAYER.noise}.));vec4 n2=texture(surfA,vec3(q*.55+vec2(id*2.3+airDir.w*.004,id*5.1),${LAYER.noise}.));
float h=(1.-d)*1.25+(n.r-.5)*1.7+(n2.g-.5)*.7-.28;float a=smoothstep(.0,.75,h)*smoothstep(1.,.55,d)*k.a;if(a<.004)discard;a*=airSoft(w,min(1.2,big*.45));
float z=sqrt(max(0.,1.-d));vec3 nr=normalize(right*(q.x+(n.g-.5)*.9)+up*(q.y+(n.b-.5)*.9)+normalize(eye-w)*z);
float s=dot(nr,airDir.xyz)*.5+.5;vec3 sky=airMid.rgb*.75+airTop.rgb*.5+vec3(.02);// Colours above one stand for white cloud, which lets the sun through where smoke would hold it back, and far above one for powder that is white against any sky.
float thin=clamp((k.r-1.)*4.,0.,1.);vec3 c=min(k.rgb,vec3(1.))*mix(1.,.7,thin)*(1.+2.*max(0.,k.r-1.3))*(sky*(.55+.45*nr.y+.3*thin)*(1.-.35*airMood.x)+airSun.rgb*(s*s*mix(1.25,.28,airSun.w)+thin*mix(.34,.1,airSun.w))*(1.-.85*airMood.x));
vec4 hz=airHaze(w,eye);gl_FragColor=vec4(mix(c,hz.rgb,hz.a),a);}`;

/** Soft clouds of smoke and steam that always face the eye and catch the light of sun and sky. */
export class Smoke {
  private readonly mesh: Mesh;
  private readonly mat: ShaderMaterial;
  private readonly pos = new Float32Array(MOST * 12);
  private readonly col = new Float32Array(MOST * 16);
  private readonly ext = new Float32Array(MOST * 8);
  private readonly lists = [['position', this.pos, 3], ['color', this.col, 4], ['uv2', this.ext, 2]] as const;
  private readonly list: { p: Vec; s: number; c: readonly [number, number, number]; a: number; id: number; d: number }[] = [];

  constructor(scene: Scene, private readonly air: Air, surf: Surfaces) {
    const m = (this.mesh = new Mesh('smoke', scene));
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
    d.uvs2 = this.ext;
    d.indices = idx;
    d.applyToMesh(m, true);
    this.mat = new ShaderMaterial('smoke', scene, 'pdSmoke', { attributes: ['position', 'color', 'uv', 'uv2'], uniforms: ['viewProjection', 'right', 'up', 'eye', ...AIR_UNIFORMS], samplers: ['surfA', 'topMap'], needAlphaBlending: true });
    this.mat.setTexture('surfA', surf.a);
    this.mat.alphaMode = Constants.ALPHA_COMBINE;
    this.mat.backFaceCulling = false;
    this.mat.disableDepthWrite = true;
    m.material = this.mat;
    m.hasVertexAlpha = true;
    m.isPickable = false;
    m.alwaysSelectAsActiveMesh = true;
    // After the sea, which is see-through as well.
    m.alphaIndex = 10;
  }

  add(p: Vec, size: number, c: readonly [number, number, number], alpha: number, id: number): void {
    if (alpha > 0.004) this.list.push({ p, s: size, c, a: alpha, id, d: 0 });
  }

  /** Draws everything added since the last call. */
  flush(eye: Vector3, right: Vector3, up: Vector3): void {
    const { list, pos, col, ext } = this;
    for (const x of list) x.d = Math.hypot(x.p.x - eye.x, x.p.y - eye.y, x.p.z - eye.z);
    list.sort((a, b) => b.d - a.d);
    const n = Math.min(MOST, list.length);
    for (let i = 0; i < n; i++) {
      const x = list[list.length - n + i];
      // Thin out in front of the lens instead of filling it.
      const a = x.a * Math.min(1, Math.max(0, x.d / (x.s * 1.2) - 0.35));
      const { p, c } = x;
      const own = (x.id * 0.137) % 1;
      for (let k = i * 4; k < i * 4 + 4; k++) {
        pos[k * 3] = p.x;
        pos[k * 3 + 1] = p.y;
        pos[k * 3 + 2] = p.z;
        col[k * 4] = c[0];
        col[k * 4 + 1] = c[1];
        col[k * 4 + 2] = c[2];
        col[k * 4 + 3] = a;
        ext[k * 2] = x.s;
        ext[k * 2 + 1] = own;
      }
    }
    list.length = 0;
    showSquares(this.mesh, n, this.lists);
    if (!n) return;
    if (this.air.tops) this.mat.setTexture('topMap', this.air.tops.map);
    this.mat.setVector3('eye', eye);
    this.mat.setVector3('right', right);
    this.mat.setVector3('up', up);
    bindAir(this.mat, this.air);
  }
}
