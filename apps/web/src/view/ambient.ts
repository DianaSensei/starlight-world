import { BUILDINGS, coldness, FALLS, fireness, qAxis, qMul, qYaw, SKY, v3, type Terrain, type Vec } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import type { SkyState } from '../gfx/sky';
import type { Smoke } from '../gfx/smoke';
import type { Batches } from './batches';

const X = v3(1, 0, 0);
const Z = v3(0, 0, 1);
const TREES = BUILDINGS.filter((b) => b.kind === 'blossom' || b.kind === 'banyan').map((b) => ({ x: b.x, y: b.y, z: b.z, r: b.kind === 'banyan' ? 5 : 2.4, h: b.kind === 'banyan' ? 4.6 : 2.4, paint: b.paint || 4 }));
const CRATER = { x: 146, z: -86 };
/** White cloud and spray, which the sun shines through. */
const WHITE = [1.3, 1.3, 1.3] as const;
/** Chimneys and pots that steam. */
const POTS = BUILDINGS.flatMap((b) => (b.kind === 'house' ? [[b, 1.35, 4.6, -0.7, 0.5]] : b.kind === 'cart' ? [[b, -0.45, 1.7, 0, 0.22], [b, 0.3, 1.7, 0, 0.22]] : b.kind === 'smithy' ? [[b, 1.2, 4.2, -1.2, 0.75]] : []) as [typeof b, number, number, number, number][]).map(([b, x, y, z, s]) => ({ x: b.x + Math.cos(b.yaw) * x + Math.sin(b.yaw) * z, y: b.y + y, z: b.z - Math.sin(b.yaw) * x + Math.cos(b.yaw) * z, s }));

/** A steady random number for thing `i`, so that nothing has to be remembered between frames. */
const rnd = (i: number, k: number): number => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
/** Repeats a point every `2 * r` metres and picks the copy nearest to the eye. */
const near = (p: number, eye: number, r: number): number => eye + ((((p - eye + r) % (2 * r)) + 2 * r) % (2 * r)) - r;

/** Things flying right past the lens would cover half the picture, so they shrink away there. */
const clear = (at: Vec, eye: Vec): number => Math.min(1, Math.max(0, Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z) - 0.9) / 1.1);

/** Small life in the air: fireflies, petals, butterflies, snow, embers, gulls and the smoke of the volcano. */
export class Ambient {
  private readonly smokeY: number;
  /** Where the five streams of lava light up what stands beside them; the shader of the ground draws the streams. */
  private readonly lava: LampSpot[] = [];
  constructor(private readonly t: Terrain) {
    this.smokeY = t.at(CRATER.x, CRATER.z);
    for (let arm = -2; arm <= 2; arm++)
      for (const d of [14, 25, 36]) {
        const x = CRATER.x + Math.cos(arm / 0.796) * d;
        const z = CRATER.z + Math.sin(arm / 0.796) * d;
        const y = t.at(x, z);
        if (y > 1) this.lava.push({ x, y: y + 1.6, z, k: 0, c: [1, 0.3, 0.07], r: 21 });
      }
  }

  draw(b: Batches, soft: Smoke, eye: Vec, time: number, sky: SkyState, spots: LampSpot[]): void {
    const cold = coldness(eye.x, eye.z);
    const hot = fireness(eye.x, eye.z);
    const mild = 1 - Math.max(cold, hot);
    if (sky.night > 0.05 && mild > 0.3) this.fireflies(b, eye, time, sky.night * mild);
    if (sky.night < 0.6 && mild > 0.5) this.butterflies(b, eye, time);
    this.petals(b, eye, time);
    if (cold > 0.15) this.snow(b, eye, time, cold);
    if (hot > 0.15) this.embers(b, eye, time, hot);
    for (const l of this.lava) spots.push(Object.assign(l, { k: 2.6 * (0.85 + 0.15 * Math.sin(time * 0.7 + l.x * 0.2)) }));
    if (sky.night < 0.8) this.gulls(b, time);
    this.smoke(soft, eye, time, sky.night);
    this.clouds(soft, time);
  }

  private fireflies(b: Batches, eye: Vec, time: number, k: number): void {
    const spark = b.get('fx_spark');
    for (let i = 0; i < 60; i++) {
      const x = near(rnd(i, 1) * 90 + Math.sin(time * 0.23 + i) * 2.2, eye.x, 17);
      const z = near(rnd(i, 2) * 90 + Math.cos(time * 0.19 + i * 1.7) * 2.2, eye.z, 17);
      const y = this.t.at(x, z);
      if (y < 0.7) continue;
      const blink = Math.max(0, Math.sin(time * (0.8 + rnd(i, 3)) + i * 2.1));
      const edge = Math.min(1, (17 - Math.hypot(x - eye.x, z - eye.z)) / 4);
      const s = 0.055 * blink * k * edge;
      if (s > 0.006) spark.add(v3(x, y + 0.5 + rnd(i, 4) * 1.8 + Math.sin(time * 0.7 + i) * 0.3, z), qYaw(0), s, s, s, i % 4 ? 3 : 4, 2.6);
    }
  }

  private butterflies(b: Batches, eye: Vec, time: number): void {
    const wing = b.get('fx_wing');
    for (let i = 0; i < 9; i++) {
      const a = time * (0.35 + rnd(i, 3) * 0.3) + i;
      const x = near(rnd(i, 5) * 70 + Math.sin(a) * 2.5 + Math.sin(a * 2.7) * 0.6, eye.x, 15);
      const z = near(rnd(i, 6) * 70 + Math.cos(a * 0.8) * 2.5, eye.z, 15);
      const y = this.t.at(x, z);
      if (y < 1.5) continue;
      const q = qYaw(Math.atan2(Math.cos(a), -Math.sin(a * 0.8)));
      const flap = Math.sin(time * 17 + i * 3) * 0.95;
      const at = v3(x, y + 0.75 + rnd(i, 7) * 0.8 + Math.sin(time * 2.3 + i) * 0.16, z);
      const s = 0.11 * Math.min(1, (15 - Math.hypot(x - eye.x, z - eye.z)) / 3) * clear(at, eye);
      if (s < 0.02) continue;
      const paint = [3, 8, 7, 9, 6][i % 5];
      wing.add(at, qMul(q, qAxis(Z, flap)), s, s, s * 1.5, paint);
      wing.add(at, qMul(q, qMul(qYaw(Math.PI), qAxis(Z, flap))), s, s, s * 1.5, paint);
    }
  }

  private petals(b: Batches, eye: Vec, time: number): void {
    const petal = b.get('fx_petal');
    for (const [k, t] of TREES.entries()) {
      if (Math.hypot(t.x - eye.x, t.z - eye.z) > 34) continue;
      const n = t.r > 4 ? 26 : 11;
      for (let i = 0; i < n; i++) {
        const id = k * 31 + i;
        const life = 7 + rnd(id, 1) * 5;
        const u = (time / life + rnd(id, 2)) % 1;
        const a = rnd(id, 3) * 6.28;
        const r = Math.sqrt(rnd(id, 4)) * t.r;
        const fall = Math.min(1, u * 1.25);
        const sway = Math.sin(time * 1.7 + id) * 0.35 * (1 - Math.max(0, u - 0.8) * 5);
        const lying = u > 0.8;
        const at = v3(t.x + Math.cos(a) * r + fall * 1.1 + sway, t.y + t.h * (1 - fall) + 0.02, t.z + Math.sin(a) * r + fall * 0.5);
        const s = Math.min(1, u * 12, (1 - u) * 9) * 1.05 * clear(at, eye);
        if (s > 0.02) petal.add(at, lying ? qYaw(id) : qMul(qYaw(time * 0.9 + id), qMul(qAxis(X, time * 2.1 + id), qAxis(Z, time * 1.6))), s, s, s, t.paint);
      }
    }
  }

  private snow(b: Batches, eye: Vec, time: number, k: number): void {
    const flake = b.get('fx_spark');
    for (let i = 0; i < 260; i++) {
      const speed = 0.7 + rnd(i, 1) * 0.7;
      const x = near(rnd(i, 2) * 80 + time * 0.55 + Math.sin(time * 0.8 + i) * 0.4, eye.x, 13);
      const z = near(rnd(i, 3) * 80 + time * 0.25, eye.z, 13);
      const y = near(rnd(i, 4) * 60 - time * speed, eye.y + 2, 6);
      if (y < this.t.at(x, z)) continue;
      const s = (0.022 + rnd(i, 5) * 0.03) * k * Math.min(1, (13 - Math.hypot(x - eye.x, z - eye.z)) / 3) * clear(v3(x, y, z), eye);
      if (s > 0.004) flake.add(v3(x, y, z), qYaw(0), s, s, s, 0, 0.9);
    }
  }

  private embers(b: Batches, eye: Vec, time: number, k: number): void {
    const spark = b.get('fx_spark');
    for (let i = 0; i < 80; i++) {
      const x = near(rnd(i, 2) * 80 + Math.sin(time * 0.9 + i) * 0.8 + time * 0.3, eye.x, 16);
      const z = near(rnd(i, 3) * 80 + Math.cos(time * 0.7 + i) * 0.8, eye.z, 16);
      const y = near(rnd(i, 4) * 50 + time * (0.5 + rnd(i, 1) * 0.9), eye.y + 3, 6);
      if (y < this.t.at(x, z)) continue;
      const s = (0.018 + rnd(i, 5) * 0.03) * k * (0.6 + 0.4 * Math.sin(time * 6 + i)) * Math.min(1, (16 - Math.hypot(x - eye.x, z - eye.z)) / 3) * clear(v3(x, y, z), eye);
      if (s > 0.004) spark.add(v3(x, y, z), qYaw(0), s, s, s, i % 3 ? 6 : 1, 3);
    }
  }

  private gulls(b: Batches, time: number): void {
    for (let i = 0; i < 9; i++) {
      const group = i % 3;
      const cx = [30, -40, 95][group];
      const cz = [95, 85, 20][group];
      const r = 16 + rnd(i, 1) * 26;
      const a = (time * (0.16 + rnd(i, 2) * 0.05) + i * 2.1) * (group === 1 ? -1 : 1);
      const at = v3(cx + Math.cos(a) * r, 11 + rnd(i, 3) * 9 + Math.sin(time * 0.4 + i) * 1.5, cz + Math.sin(a) * r);
      const way = group === 1 ? -1 : 1;
      const q = qMul(qYaw(Math.atan2(-Math.sin(a) * way, Math.cos(a) * way)), qAxis(Z, -0.28 * way));
      const glide = Math.sin(time * 0.6 + i * 2) > 0.1;
      const flap = glide ? 0.12 : Math.sin(time * 9 + i) * 0.55;
      b.get('fx_gull').add(at, q, 0.9, 0.9, 0.9);
      b.get('fx_wing').add(at, qMul(q, qAxis(Z, flap)), 0.9, 0.9, 0.9, 0);
      b.get('fx_wing').add(at, qMul(q, qMul(qYaw(Math.PI), qAxis(Z, flap))), 0.9, 0.9, -0.9, 0);
    }
  }

  /** The island in the sky rests on a bank of cloud, and spray stands where its water meets the sea. */
  private clouds(soft: Smoke, time: number): void {
    for (let i = 0; i < 20; i++) {
      const a = i * 2.399 + time * (0.006 + rnd(i, 1) * 0.006);
      const r = 17 + rnd(i, 2) * 8;
      const s = 4.5 + rnd(i, 3) * 4.5;
      soft.add(v3(SKY.x + Math.cos(a) * r, SKY.h - 7 - rnd(i, 4) * 8 + Math.sin(time * 0.2 + i) * 0.5, SKY.z + Math.sin(a) * r), s, WHITE, 0.72, i * 5 + 2);
    }
    FALLS.forEach((f, k) => {
      for (let i = 0; i < 14; i++) {
        const u = (time * 0.22 + i / 14) % 1;
        const a = i * 2.399;
        soft.add(v3(f.x + f.side * 4.9 + Math.cos(a) * (0.7 + u * 3.4), 0.3 + u * (1.4 + 3 * rnd(i, 5)), f.z + Math.sin(a) * (0.7 + u * 3.4)), 0.9 + u * 2.3, WHITE, Math.min(1, u * 7) * (1 - u) * 0.6, i * 3 + k * 50);
      }
    });
  }

  private smoke(soft: Smoke, eye: Vec, time: number, night: number): void {
    for (let i = 0; i < 34; i++) {
      const u = (time * 0.017 + i / 34) % 1;
      const id = i * 3 + 1;
      const grow = 3.4 + u * 17;
      const c = 0.42 + u * 0.4;
      // The underside of young smoke glows from the lava.
      const fire = (1 - Math.min(1, u * 5)) * (0.5 + night * 1.5);
      soft.add(v3(CRATER.x + u * u * 46 + Math.sin(i * 2.3 + u * 2) * (0.8 + u * 5), this.smokeY + 1.5 + u * 44, CRATER.z + u * u * 17 + Math.cos(i * 1.7 + u * 2) * (0.8 + u * 5)), grow, [c + fire * 1.4, c * 0.95 + fire * 0.4, c * 0.95 + fire * 0.08], Math.min(1, u * 14) * Math.pow(1 - u, 1.3) * 0.85, id);
    }
    POTS.forEach((p, k) => {
      const far = Math.hypot(p.x - eye.x, p.z - eye.z);
      if (far > 70) return;
      for (let i = 0; i < 7; i++) {
        const u = (time * 0.16 + i / 7 + k * 0.31) % 1;
        soft.add(v3(p.x + Math.sin(u * 4 + i) * 0.16 * p.s + u * u * 1.3 * p.s, p.y + u * 3.4 * p.s, p.z + Math.cos(u * 3 + i * 2) * 0.14 * p.s), p.s * (0.3 + u * 1.1), [0.85, 0.85, 0.87], Math.min(1, u * 8) * (1 - u) * 0.42, k * 11 + i);
      }
    });
  }
}
