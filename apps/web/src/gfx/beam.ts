import { Constants } from '@babylonjs/core/Engines/constants';
import { Effect } from '@babylonjs/core/Materials/effect';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import type { Vec } from '@starlight/sim';
import type { Air } from './air';
import { TOPS } from './tops';

/** How far the light of the lamp can be seen in the air, m, and in how many pieces a beam is drawn. */
const LONG = 120;
const PIECES = 10;
/** Half its width where it leaves the lens, and by how much it opens on every metre. */
const [NARROW, OPENS] = [0.24, 0.05];

/*
 * A beam is a ribbon along its own middle that always turns its flat side to the eye. Whoever looks along it, or stands in it, sees it
 * fade: a ribbon has nothing to show there, and nobody wants a light in their face.
 */
Effect.ShadersStore.pdBeamVertexShader = `precision highp float;attribute vec3 position;uniform mat4 viewProjection;uniform vec3 lamp;uniform vec3 eye;uniform float turn;varying vec2 q;varying vec3 w;varying vec3 along;
void main(){float a=turn+position.z*3.14159265;along=normalize(vec3(cos(a),-.03,-sin(a)));float l=position.x*position.x*${LONG.toFixed(1)};vec3 p=lamp+along*(.3+l);
vec3 s=cross(along,eye-p);s/=max(length(s),1e-4);w=p+s*position.y*(${NARROW}+l*${OPENS});q=vec2(l,position.y);gl_Position=viewProjection*vec4(w,1.);}`;
Effect.ShadersStore.pdBeamFragmentShader = `precision highp float;uniform vec4 tint;uniform vec3 eye;varying vec2 q;varying vec3 w;varying vec3 along;${TOPS}
void main(){float e=1.-q.y*q.y;float f=e*e*(.35+.65*exp(-q.y*q.y*5.));float u=q.x/${LONG.toFixed(1)};
// Thinner the farther it has spread, and gone at its end.
f*=(1.-u)*(1.-u)*(.16+.84*exp(-q.x*.055));vec3 v=w-eye;float d=length(v);f*=smoothstep(1.5,11.,d)*smoothstep(.04,.4,length(cross(along,v/d)))*exp(-d*.004);
if(w.y<9.)f*=airSoft(w,1.6);vec3 c=tint.rgb*tint.a*f;float h=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c,h/(h+.2));}`;

/** The two beams of a lighthouse: one draw call, and none at all while its lamp is out. */
export class Beam {
  private readonly mesh: Mesh;
  private readonly mat: ShaderMaterial;
  private readonly lamp = new Vector3();
  private readonly eye = new Vector3();
  private readonly tint = new Vector4();

  constructor(scene: Scene, private readonly air: Air) {
    const m = (this.mesh = new Mesh('beam', scene));
    const pos: number[] = [];
    const idx: number[] = [];
    for (const way of [0, 1])
      for (let i = 0; i <= PIECES; i++) {
        const o = pos.length / 3;
        for (const side of [-1, 1]) pos.push(i / PIECES, side, way);
        if (i < PIECES) idx.push(o, o + 1, o + 3, o, o + 3, o + 2);
      }
    const d = new VertexData();
    d.positions = pos;
    d.indices = idx;
    d.applyToMesh(m);
    this.mat = new ShaderMaterial('beam', scene, 'pdBeam', { attributes: ['position'], uniforms: ['viewProjection', 'lamp', 'eye', 'turn', 'tint'], samplers: ['topMap'], needAlphaBlending: true });
    // As with halos, its light counts as cover, see crease.ts.
    this.mat.alphaMode = Constants.ALPHA_ONEONE_ONEONE;
    this.mat.backFaceCulling = false;
    this.mat.disableDepthWrite = true;
    m.material = this.mat;
    m.isPickable = false;
    m.alwaysSelectAsActiveMesh = true;
    m.alphaIndex = 21;
    m.setEnabled(false);
  }

  /** `turn`: angle about the vertical, as in `qYaw`. `k`: how bright, 0 hides it. */
  update(at: Vec, turn: number, k: number, eye: Vec): void {
    const on = k > 0.01 && !this.air.wet && !!this.air.tops;
    this.mesh.setEnabled(on);
    if (!on) return;
    this.mat.setTexture('topMap', this.air.tops!.map);
    this.mat.setVector3('lamp', this.lamp.set(at.x, at.y, at.z));
    this.mat.setVector3('eye', this.eye.set(eye.x, eye.y, eye.z));
    this.mat.setFloat('turn', turn);
    this.mat.setVector4('tint', this.tint.set(1, 0.8, 0.46, k));
  }
}
