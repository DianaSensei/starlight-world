import { Container3D, Model3D, type Scene3DSource } from '@pixi/3d';
import { Character3D } from './chars3d';

/** A figure with no skeleton (Zeph the seed has no limbs): a still model that breathes and sways in code. */
export function buildStatic(source: Scene3DSource, scale: number): Character3D {
  const model = new Model3D({ source, autoUpdate: false, castShadow: true, receiveShadow: true });
  model.scale.set(scale, scale, scale);
  const holder = new Container3D();
  holder.addChild(model);
  const c = new Character3D((a) => {
    const t = a.time;
    const k = a.moving ? 2.2 : 1;
    const squash = 1 + 0.03 * Math.sin(t * 2.4 * k);
    holder.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
    holder.rotation.z = 0.05 * Math.sin(t * 1.3 * k);
    holder.position.y = a.moving ? Math.abs(Math.sin(t * 6)) * 0.06 : 0;
  });
  c.yaw.addChild(holder);
  c.collect();
  return c;
}
