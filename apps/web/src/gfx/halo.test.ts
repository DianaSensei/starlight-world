import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { expect, test } from 'vitest';
import type { Air, LampSpot } from './air';
import { Halos } from './halo';

test('lanterns in the picture have their glow, however many hang behind the camera', () => {
  const scene = new Scene(new NullEngine());
  scene.useRightHandedSystem = true;
  const cam = new FreeCamera('eye', new Vector3(3, 2, -5), scene);
  const halos = new Halos(scene, {} as Air);
  const drawn = (spots: LampSpot[]): number => {
    halos.update(spots, cam.position, cam.getDirection(new Vector3(1, 0, 0)), cam.getDirection(new Vector3(0, 1, 0)), 1);
    return halos.used;
  };
  for (const [x, z] of [[40, 3], [-30, 20], [1, -60], [-9, -14]]) {
    cam.setTarget(new Vector3(x, 1, z));
    cam.getViewMatrix(true);
    const at = (far: number): LampSpot => ({ x: 3 + ((x - 3) * far) / Math.hypot(x - 3, z + 5), y: 1, z: -5 + ((z + 5) * far) / Math.hypot(x - 3, z + 5), k: 1, halo: 0.8 });
    expect(drawn([at(20)])).toBe(1);
    expect(drawn([at(-20)])).toBe(0);
    // Right beside the ear some of it still reaches into the picture.
    expect(drawn([at(-1)])).toBe(1);
    expect(drawn([...Array.from({ length: 900 }, () => at(-30)), at(20)])).toBe(1);
  }
});
