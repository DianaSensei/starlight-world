import { Effect } from '@babylonjs/core/Materials/effect';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Quaternion } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { Quat, Vec } from '@starlight/sim';
import type { Model } from './kit';

/** What the lids are called, for the order in which things are painted: after all that is solid, before the sea. */
export const DRY = 'dry';
Effect.ShadersStore.pdDryVertexShader = 'precision highp float;attribute vec3 position;uniform mat4 worldViewProjection;void main(){gl_Position=worldViewProjection*vec4(position,1.);}';
Effect.ShadersStore.pdDryFragmentShader = 'precision highp float;void main(){gl_FragColor=vec4(0.);}';

/** Lids nobody sees over the open hulls of boats. They leave only their distance behind, so the sea is not painted into the boat. */
export class Dry {
  private readonly mat: ShaderMaterial;
  private readonly lids: Mesh[] = [];
  constructor(private readonly scene: Scene, private readonly kit: Map<string, Model>) {
    const m = (this.mat = new ShaderMaterial(DRY, scene, 'pdDry', { attributes: ['position'], uniforms: ['worldViewProjection'] }));
    m.backFaceCulling = false;
    m.disableColorWrite = true;
  }
  /** Puts lid `no`, made for the model `name`, over the boat. */
  over(no: number, name: string, at: Vec, q: Quat, size: number): void {
    const shape = this.kit.get(name);
    if (!shape) return;
    let m = this.lids[no];
    if (!m) {
      m = this.lids[no] = new Mesh(DRY, this.scene);
      m.setVerticesData(VertexBuffer.PositionKind, shape.pos);
      m.setIndices(shape.idx);
      m.material = this.mat;
      m.isPickable = false;
      m.scaling.setAll(size);
      m.rotationQuaternion = new Quaternion();
    }
    m.position.set(at.x, at.y, at.z);
    m.rotationQuaternion!.set(q.x, q.y, q.z, q.w);
  }
}
