import type RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { floatHull } from './afloat';
import type { Part } from './construct';
import { CELL } from './grid';
import { clamp, cross, dot, len, rotate, sub, v3, type Vec } from './math';
import { buildPreset } from './presets';
import { drive, drop, makeWorld, pilot, run } from './testkit';

type Hull = Parameters<typeof floatHull>[0];
type Boxes = Parameters<typeof floatHull>[1];
const KG = 1025;

/** The same water, told to the engine word by word: slow, and easy to read. */
function byTheBook(h: Hull, boxes: Boxes, dt: number): void {
  const wet = new Map<RAPIER.RigidBody, number>();
  const cells: { b: RAPIER.RigidBody; at: Vec; under: number; vol: number; area: number; s: number }[] = [];
  const gives = (b: RAPIER.RigidBody, at: Vec): number => {
    const arm = cross(sub(at, b.worldCom()), v3(0, 1, 0));
    const i = b.effectiveWorldInvInertia();
    return b.invMass() + dot(arm, v3(i.m11 * arm.x + i.m12 * arm.y + i.m13 * arm.z, i.m12 * arm.x + i.m22 * arm.y + i.m23 * arm.z, i.m13 * arm.x + i.m23 * arm.y + i.m33 * arm.z));
  };
  for (const { part, vol } of boxes) {
    const [b, at] = [h.bodyOf(part), h.posOf(part)];
    if (!b.isDynamic() || at.y > CELL / 2) continue;
    const under = clamp(0.5 - at.y / CELL, 0, 1);
    wet.set(b, (wet.get(b) ?? 0) + under);
    cells.push({ b, at, under, vol, area: part.kind === 'float' || part.kind === 'icebox' ? 0.25 : 0.07, s: len(b.velocityAtPoint(at)) });
  }
  for (const { b, at, under, vol } of cells) b.applyImpulseAtPoint(v3(0, KG * vol * 9.81 * under * dt, 0), at, true);
  for (const { b, at, under, area, s } of cells) {
    const v = b.velocityAtPoint(at);
    const drag = KG * 0.5 * area * under * dt;
    const up = drag * 0.9 * (s + 0.4);
    const side = drag * 0.022 * (s + 0.8);
    const k = side / (1 + side * b.invMass());
    b.applyImpulseAtPoint(v3(-k * v.x, (-up * (v.y - 9.81 * dt)) / (1 + up * gives(b, at)), -k * v.z), at, false);
  }
  for (const [b, n] of wet) {
    const w = b.angvel();
    const k = clamp(1 - 1.2 * dt * Math.min(1, n / 3), 0, 1);
    b.setAngvel(v3(w.x * k, w.y * clamp(1 - 2.4 * dt * Math.min(1, n / 6), 0, 1), w.z * k), false);
    if (!h.con.parts.some((p) => p.kind === 'seat' || p.kind === 'autopilot')) continue;
    const f = rotate(b.rotation(), h.seatForward);
    const l = Math.hypot(f.x, f.z) || 1;
    const v = b.linvel();
    const slip = -((v.x * f.z - v.z * f.x) / l) * Math.min(1, 1.5 * dt * Math.min(1, n / 6));
    b.setLinvel(v3(v.x + (slip * f.z) / l, v.y, v.z - (slip * f.x) / l), false);
  }
}

test('the water pushes a hull just as hard when it is worked out in one go', async () => {
  for (const [name, at] of [['junk', [150, 0, 0]], ['boat', [150, 0, 0]]] as const) {
    const w = await makeWorld();
    const c = drop(w, buildPreset(name), ...at);
    const m = w.machines.get(c.id)! as unknown as Hull & { floats: Boxes; bodies: Map<number, RAPIER.RigidBody> };
    drive(pilot(w, c), { fwd: 1, turn: 0.6 });
    const boxes: Boxes = c.parts.map((part: Part) => ({ part, vol: part.kind === 'float' ? 0.12 : 0.02 }));
    let wet = 0;
    for (let i = 0; i < 40; i++) {
      run(w, 0.15);
      const all = [...m.bodies.values()];
      // Not only a hull that lies still: thrown up, rolling, turning.
      const was = all.map((b) => ({ b, v: v3(b.linvel().x + Math.sin(i) * 2, b.linvel().y - Math.cos(i * 3) * 3, b.linvel().z), w: v3(Math.sin(i * 2), Math.cos(i), Math.sin(i * 5) * 0.7) }));
      const back = (): void => was.forEach((x) => (x.b.setLinvel(x.v, true), x.b.setAngvel(x.w, true)));
      const now = (): Vec[] => all.flatMap((b) => [{ ...b.linvel() }, { ...b.angvel() }]);
      back();
      byTheBook(m, boxes, 1 / 60);
      const book = now();
      back();
      const before = now();
      floatHull(m, boxes, 1 / 60);
      now().forEach((v, k) => {
        expect(len(sub(v, book[k]))).toBeLessThan(2e-4);
        if (len(sub(v, before[k])) > 0.01) wet++;
      });
    }
    expect(wet).toBeGreaterThan(20);
    w.dispose();
  }
});
