import { Constants } from '@babylonjs/core/Engines/constants';
import { Effect } from '@babylonjs/core/Materials/effect';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { FALLS } from '@starlight/sim';
import { AIR_ALL, AIR_UNIFORMS, bindAir, type Air } from './air';
import type { SkyState } from './sky';

/** Speed at which the water leaves the edge, m/s. */
const OUT = 1.6;
const G = 9.81;
const ROWS = 56;
const COLS = 6;
const LAYERS = 3;

// `position` is the middle of the stream, `uv` is across (-1..1) and seconds of fall, `uv2` is half the width and the layer.
Effect.ShadersStore.pdFallsVertexShader = 'precision highp float;attribute vec3 position;attribute vec2 uv;attribute vec2 uv2;uniform mat4 viewProjection;uniform vec3 eye;varying vec3 w;varying vec2 q;varying float id;void main(){vec3 d=eye-position;vec3 side=normalize(vec3(d.z,0.,-d.x)+vec3(1e-4,0.,0.));w=position+side*uv.x*uv2.x+normalize(vec3(d.x,0.,d.z)+vec3(1e-4,0.,0.))*(uv2.y-1.)*.28;q=uv;id=uv2.y;gl_Position=viewProjection*vec4(w,1.);}';
Effect.ShadersStore.pdFallsFragmentShader = `precision highp float;varying vec3 w;varying vec2 q;varying float id;uniform vec3 eye;uniform vec4 p;${AIR_ALL}
float h2(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
float n2(vec2 q){vec2 i=floor(q);vec2 f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
void main(){float t=q.y;float u=q.x;float now=t-airDir.w*(1.+.06*id);float seed=id*17.3;float far=length(eye-w);
// Drops that left the edge together fall together, so threads stretch as they speed up.
float wide=n2(vec2(u*2.6+seed,now*2.1));float s=wide*.55+n2(vec2(u*7.+seed,now*4.6))*.45;float fine=n2(vec2(u*21.+seed,now*9.));s=mix(s,s*.6+fine*.4,smoothstep(60.,12.,far));
float torn=t/p.x;float hold=mix(.1,.43,sqrt(torn));float edge=1.-pow(abs(u),mix(5.,1.6,torn));
float a=smoothstep(hold,hold+.3,s)*edge*mix(.86,.5,torn)*smoothstep(1.02,.93,torn);
if(a<.01)discard;
vec3 v=normalize(w-eye);float shade=airCloud(w.xz);vec3 sun=airSun.rgb*p.z*(1.-.7*shade);vec3 light=airMid.rgb*.8+airTop.rgb*.55+vec3(.015,.02,.03)+sun*(.62+.9*pow(max(dot(v,airDir.xyz),0.),6.));
vec3 c=mix(vec3(.55,.8,.9),vec3(.96,.98,1.),smoothstep(hold,hold+.55,s))*light;
// A rainbow stands 41 degrees from the point opposite the sun, wherever there is spray.
float deg=acos(clamp(dot(v,-airDir.xyz),-1.,1.))*57.2958;vec3 bow=exp(-pow((vec3(deg)-vec3(42.2,41.3,40.4))*.9,vec3(2.)));c+=bow*sun*.5*smoothstep(.15,.6,torn);
vec4 hz=airHaze(w,eye);gl_FragColor=vec4(mix(c,hz.rgb,hz.a),a);}`;

/** Water that runs over the edge of the island in the clouds and falls 46 m into the sea. */
export class Falls {
  private readonly mat: ShaderMaterial;
  private readonly time: number;

  constructor(scene: Scene, private readonly air: Air) {
    const pos: number[] = [];
    const uv: number[] = [];
    const ext: number[] = [];
    const idx: number[] = [];
    this.time = Math.sqrt((2 * FALLS[0].y) / G);
    for (const f of FALLS)
      for (let k = 0; k < LAYERS; k++) {
        const first = pos.length / 3;
        for (let j = 0; j <= ROWS; j++) {
          // Rows lie closer together where the stream bends.
          const t = this.time * (j / ROWS) ** 1.15;
          const half = 0.46 + 0.32 * t + (k - 1) * 0.12;
          for (let i = 0; i <= COLS; i++) {
            pos.push(f.x + f.side * OUT * t, f.y - (G * t * t) / 2, f.z);
            uv.push((i / COLS) * 2 - 1, t);
            ext.push(half, k);
          }
        }
        for (let j = 0; j < ROWS; j++)
          for (let i = 0; i < COLS; i++) {
            const a = first + j * (COLS + 1) + i;
            idx.push(a, a + 1, a + COLS + 2, a, a + COLS + 2, a + COLS + 1);
          }
      }
    const d = new VertexData();
    d.positions = pos;
    d.uvs = uv;
    d.uvs2 = ext;
    d.indices = idx;
    const m = new Mesh('falls', scene);
    d.applyToMesh(m);
    this.mat = new ShaderMaterial('falls', scene, 'pdFalls', { attributes: ['position', 'uv', 'uv2'], uniforms: ['viewProjection', 'eye', 'p', ...AIR_UNIFORMS], needAlphaBlending: true });
    this.mat.alphaMode = Constants.ALPHA_COMBINE;
    this.mat.backFaceCulling = false;
    this.mat.disableDepthWrite = true;
    m.material = this.mat;
    m.isPickable = false;
    m.alwaysSelectAsActiveMesh = true;
    // After the sea, before the spray.
    m.alphaIndex = 6;
  }

  update(eye: Vector3, s: SkyState): void {
    this.mat.setVector3('eye', eye);
    this.mat.setVector4('p', { x: this.time, y: s.night, z: s.power * 0.4, w: 0 } as never);
    bindAir(this.mat, this.air);
  }
}
