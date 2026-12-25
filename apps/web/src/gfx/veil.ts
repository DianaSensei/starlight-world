import { Constants } from '@babylonjs/core/Engines/constants';
import { Effect } from '@babylonjs/core/Materials/effect';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { Spot } from '@starlight/sim';
import { AIR_ALL, AIR_UNIFORMS, bindAir, type Air } from './air';

/** Height of the light when it has to be found from far away, metres. */
const TALL = 26;
Effect.ShadersStore.pdVeilVertexShader = 'precision highp float;attribute vec3 position;uniform mat4 world;uniform mat4 viewProjection;varying vec3 w;varying float tall;varying float a;varying vec2 o;void main(){vec4 p=world*vec4(position,1.);w=p.xyz;o=position.xz;tall=(position.y+.5)*length(world[1].xyz);a=atan(position.x,position.z);gl_Position=viewProjection*p;}';
Effect.ShadersStore.pdVeilFragmentShader = `precision highp float;varying vec3 w;varying float tall;varying float a;varying vec2 o;uniform vec3 eye;uniform vec4 tone;${AIR_ALL}
void main(){float t=airDir.w;float d=length(eye-w);float h=max(tall,0.);// At an edge seen from above the height runs on below nothing, and the light of it would have no end.
// Seen edge-on the curtain would end in a hard line. The pillar is as bright as it is deep there.
float face=abs(dot(normalize(o),normalize(eye.xz-w.xz)));float side=smoothstep(.02,.5,face);
float slow=.5+.5*sin(a*3.+t*.7)*sin(a*5.-t*.43+1.);
float rim=exp(-h*13.)*.95+exp(-max(0.,h-.02)*48.)*.5;
float low=exp(-h*2.3)*(.2+.24*slow)*smoothstep(.3,2.4,d)*side;
float far=smoothstep(14.,46.,d);float high=pow(max(0.,1.-h/${TALL}.),1.7)*.46*far*pow(face,2.6);
float k=(rim+low+high)*tone.w;if(k<.004)discard;
vec4 hz=airHaze(w,eye);k*=1.-hz.a*.6;vec3 c=tone.rgb*(1.+rim*1.6);
gl_FragColor=vec4(c*k,k*.55);}`;

/** Curtains of light around the places where goods are awaited: a bright line on the ground nearby, a pillar from afar. */
export class Veils {
  private readonly mat: ShaderMaterial;
  private readonly pool: Mesh[] = [];

  constructor(private readonly scene: Scene, private readonly air: Air) {
    this.mat = new ShaderMaterial('veil', scene, 'pdVeil', { attributes: ['position'], uniforms: ['world', 'viewProjection', 'eye', 'tone', ...AIR_UNIFORMS], needAlphaBlending: true });
    this.mat.alphaMode = Constants.ALPHA_PREMULTIPLIED;
    this.mat.backFaceCulling = false;
    this.mat.disableDepthWrite = true;
  }

  update(at: readonly Spot[], eye: Vector3, night: number, time: number): void {
    at.forEach((z, i) => {
      let m = this.pool[i];
      if (!m) {
        m = CreateCylinder('veil', { diameter: 2, height: 1, tessellation: 64, cap: 0 }, this.scene);
        m.material = this.mat;
        m.isPickable = false;
        // After the sea, which is see-through as well.
        m.alphaIndex = 5;
        this.pool.push(m);
      }
      m.setEnabled(true);
      m.position.set(z.x, z.y + 0.03 + TALL / 2, z.z);
      m.scaling.set(z.r, TALL, z.r);
    });
    for (let i = at.length; i < this.pool.length; i++) this.pool[i].setEnabled(false);
    if (!at.length) return;
    this.mat.setVector3('eye', eye);
    this.mat.setVector4('tone', { x: 1, y: 0.62, z: 0.2, w: (0.8 + 0.12 * Math.sin(time * 2.4)) * (1 - 0.25 * night) } as never);
    bindAir(this.mat, this.air);
  }
}
