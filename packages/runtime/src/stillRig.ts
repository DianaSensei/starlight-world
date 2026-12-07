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

/**
 * A skeleton-less beast (the ember drake, the alpha wolf) that fights in code: it rocks as it walks, rears back in the
 * wind-up, lunges on the strike, recoils when hit and tips over when it dies. The feet are at the origin, the model faces +Z.
 */
export function buildBeast(source: Scene3DSource, scale: number): Character3D {
  const model = new Model3D({ source, autoUpdate: false, castShadow: true, receiveShadow: true });
  model.scale.set(scale, scale, scale);
  const holder = new Container3D();
  holder.addChild(model);
  let pitch = 0;
  let lunge = 0;
  let sink = 0;
  let roll = 0;
  let last = -1;
  const c = new Character3D((a) => {
    const dt = last < 0 ? 1 / 60 : Math.min(0.1, Math.max(0, a.time - last));
    last = a.time;
    const ease = Math.min(1, dt * 10);
    const wantPitch = a.state === 'windup' ? -0.3 : a.state === 'act' ? 0.32 : a.state === 'stagger' ? -0.4 : a.state === 'dead' ? 0 : 0;
    const wantLunge = a.state === 'act' ? 0.3 * scale : a.state === 'windup' ? -0.1 * scale : 0;
    const wantRoll = a.state === 'dead' ? Math.PI / 2.3 : 0;
    const wantSink = a.state === 'dead' ? -0.15 * scale : 0;
    pitch += (wantPitch - pitch) * ease;
    lunge += (wantLunge - lunge) * ease;
    roll += (wantRoll - roll) * Math.min(1, dt * 5);
    sink += (wantSink - sink) * ease;
    const t = a.time;
    const walk = a.moving ? 1 : 0;
    const breathe = 1 + 0.018 * Math.sin(t * 2.2);
    holder.scale.set(1 / Math.sqrt(breathe), breathe, 1 / Math.sqrt(breathe));
    holder.rotation.set(pitch + walk * 0.04 * Math.sin(t * 9), 0, roll + walk * 0.05 * Math.sin(t * 4.5));
    holder.position.set(0, sink + walk * Math.abs(Math.sin(t * 9)) * 0.035 * scale, lunge);
  });
  c.yaw.addChild(holder);
  c.collect();
  return c;
}
