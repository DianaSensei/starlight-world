import { Constants } from '@babylonjs/core/Engines/constants';
import { Effect } from '@babylonjs/core/Materials/effect';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import type { Vec } from '@starlight/sim';
import { AIR_ALL, AIR_UNIFORMS, bindAir, type Air } from './air';
import { LAYER, type Surfaces } from './bake';
import { showSquares } from './quads';

const MOST = 96;
const UPRIGHT = new Vector3(0, 1.4, 0);
Effect.ShadersStore.pdFireVertexShader = `precision highp float;attribute vec3 position;attribute vec2 uv;attribute vec4 color;attribute vec2 uv2;uniform mat4 viewProjection;uniform vec3 right;uniform vec3 up;varying vec2 q;varying vec2 k;varying vec3 w;
void main(){q=uv;k=vec2(color.a,uv2.y);w=position+right*uv.x*uv2.x+up*uv.y*color.b+vec3(color.r,0.,color.g)*uv.y*uv.y;gl_Position=viewProjection*vec4(w,1.);}`;
/*
 * One flame is one picture that turns with the eye. Two layers of noise climb it, the fine one twice as fast: they bend the body more
 * the higher it gets, and eat into its top until tongues come loose. How deep a point lies inside gives its colour.
 */
Effect.ShadersStore.pdFireFragmentShader = `precision highp float;precision highp sampler2DArray;varying vec2 q;varying vec2 k;varying vec3 w;uniform sampler2DArray surfA;uniform vec3 eye;${AIR_ALL}
void main(){float y=q.y;float t=airDir.w;float id=k.y;
vec4 a=texture(surfA,vec3(vec2(q.x*.13,y*.12)+vec2(id*3.7,id*1.9-t*.15),${LAYER.noise}.));
vec4 b=texture(surfA,vec3(vec2(q.x*.3,y*.22)+(a.rg-.5)*.12+vec2(id*5.1,id*2.3-t*.36),${LAYER.noise}.));
float x=q.x+((a.r-.5)*1.5+(b.g-.5)*.8)*y*1.15;
float wide=.8*sqrt(clamp(y*4.+.3,0.,1.))*pow(max(0.,1.-y),.8);
float f=1.-abs(x)/max(wide,.001)-y*(.1+max(0.,(b.b-.42)*2.6)+max(0.,(a.g-.5)*1.4));
float c=smoothstep(0.,.16,f)*smoothstep(-.04,.1,y);if(c<.01)discard;
float h=f*(1.15-.55*y);
vec3 col=mix(vec3(1.15,.17,.01),vec3(1.5,.52,.02),smoothstep(.05,.3,h));col=mix(col,vec3(1.75,1.05,.12),smoothstep(.3,.62,h));col=mix(col,vec3(2.,1.7,.62),smoothstep(.66,1.,h));
// Thin and see-through at the foot and the tips, thick in the middle.
float o=c*mix(.62,.96,smoothstep(.05,.5,h))*k.x;vec4 hz=airHaze(w,eye);gl_FragColor=vec4(mix(col,hz.rgb,hz.a)*o,o*.85);}`;

/** Open fire: braziers, camp fires, hearths. One draw call for all of them. */
export class Fire {
  private readonly mesh: Mesh;
  private readonly mat: ShaderMaterial;
  private readonly pos = new Float32Array(MOST * 12);
  private readonly col = new Float32Array(MOST * 16);
  private readonly ext = new Float32Array(MOST * 8);
  private readonly lists = [['position', this.pos, 3], ['color', this.col, 4], ['uv2', this.ext, 2]] as const;
  private readonly list: { p: Vec; wide: number; tall: number; x: number; z: number; id: number; d: number }[] = [];

  constructor(scene: Scene, private readonly air: Air, surf: Surfaces) {
    const m = (this.mesh = new Mesh('fire', scene));
    const idx: number[] = [];
    const uv = new Float32Array(MOST * 8);
    for (let i = 0; i < MOST; i++) {
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
      uv.set([-1, -0.05, 1, -0.05, 1, 1, -1, 1], i * 8);
    }
    const d = new VertexData();
    d.positions = this.pos;
    d.colors = this.col;
    d.uvs = uv;
    d.uvs2 = this.ext;
    d.indices = idx;
    d.applyToMesh(m, true);
    this.mat = new ShaderMaterial('fire', scene, 'pdFire', { attributes: ['position', 'color', 'uv', 'uv2'], uniforms: ['viewProjection', 'right', 'up', 'eye', ...AIR_UNIFORMS], samplers: ['surfA'], needAlphaBlending: true });
    this.mat.setTexture('surfA', surf.a);
    this.mat.alphaMode = Constants.ALPHA_PREMULTIPLIED;
    this.mat.backFaceCulling = false;
    this.mat.disableDepthWrite = true;
    m.material = this.mat;
    m.hasVertexAlpha = true;
    m.isPickable = false;
    m.alwaysSelectAsActiveMesh = true;
    // Its smoke hangs behind and above it.
    m.alphaIndex = 12;
  }

  /** `p`: the middle of its foot; `lean`: how far the tip is blown away, m; `id` sets it apart from its neighbours. */
  add(p: Vec, wide: number, tall: number, lean: { x: number; z: number }, id: number): void {
    this.list.push({ p, wide, tall, x: lean.x, z: lean.z, id, d: 0 });
  }

  /** Draws everything added since the last call. */
  flush(eye: Vector3, right: Vector3, up: Vector3): void {
    const { list, pos, col, ext } = this;
    for (const x of list) x.d = Math.hypot(x.p.x - eye.x, x.p.y - eye.y, x.p.z - eye.z);
    list.sort((a, b) => b.d - a.d);
    const n = Math.min(MOST, list.length);
    for (let i = 0; i < n; i++) {
      const x = list[list.length - n + i];
      const a = Math.min(1, Math.max(0, x.d / 0.9 - 0.35));
      const { p } = x;
      const own = (x.id * 0.137) % 1;
      for (let k = i * 4; k < i * 4 + 4; k++) {
        pos[k * 3] = p.x;
        pos[k * 3 + 1] = p.y;
        pos[k * 3 + 2] = p.z;
        col[k * 4] = x.x;
        col[k * 4 + 1] = x.z;
        col[k * 4 + 2] = x.tall;
        col[k * 4 + 3] = a;
        ext[k * 2] = x.wide;
        ext[k * 2 + 1] = own;
      }
    }
    list.length = 0;
    showSquares(this.mesh, n, this.lists);
    if (!n) return;
    this.mat.setVector3('eye', eye);
    this.mat.setVector3('right', right);
    // Seen from above a flame would shrink to nothing if it stood quite upright.
    this.mat.setVector3('up', up.add(UPRIGHT).normalize());
    bindAir(this.mat, this.air);
  }
}
