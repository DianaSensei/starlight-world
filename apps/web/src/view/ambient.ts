import { BUILDINGS, coldness, CRATER, FALLS, fireness, qAxis, qMul, qYaw, reach, shoreOf, SKY, STREAMS, streamAt, v3, type Terrain, type Vec } from '@starlight/sim';
import { derived } from './standing';
import type { LampSpot } from '../gfx/air';
import type { SkyState } from '../gfx/sky';
import type { Weather } from '../gfx/weather';
import type { Smoke } from '../gfx/smoke';
import type { Batches } from './batches';

/** Gold, orange, red. */
export const AMBER = [3, 6, 6, 1] as const;
const X = v3(1, 0, 0);
const Z = v3(0, 0, 1);
const TREES = BUILDINGS.filter((b) => b.kind === 'blossom' || b.kind === 'banyan').map((b) => ({ x: b.x, y: b.y, z: b.z, r: b.kind === 'banyan' ? 5 : 2.4, h: b.kind === 'banyan' ? 4.6 : 2.4, paint: b.paint || 4 }));
/** White cloud and spray, which the sun shines through. */
const WHITE = [1.3, 1.3, 1.3] as const;
/** Chimneys and pots that steam. */
const POTS = derived((list) => list.flatMap((b) => (b.kind === 'house' ? [[b, 1.35, 4.6, -0.7, 0.5]] : b.kind === 'cart' ? [[b, -0.45, 1.7, 0, 0.22], [b, 0.3, 1.7, 0, 0.22]] : b.kind === 'smithy' ? [[b, 1.2, 4.2, -1.2, 0.75]] : []) as [typeof b, number, number, number, number][]).map(([b, x, y, z, s]) => ({ x: b.x + Math.cos(b.yaw) * x + Math.sin(b.yaw) * z, y: b.y + y, z: b.z - Math.sin(b.yaw) * x + Math.cos(b.yaw) * z, s })));

/** A steady random number for thing `i`, so that nothing has to be remembered between frames. */
export const rnd = (i: number, k: number): number => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
/** Repeats a point every `2 * r` metres and picks the copy nearest to the eye. */
export const near = (p: number, eye: number, r: number): number => eye + ((((p - eye + r) % (2 * r)) + 2 * r) % (2 * r)) - r;

/** Things flying right past the lens would cover half the picture, so they shrink away there. */
const clear = (at: Vec, eye: Vec): number => Math.min(1, Math.max(0, Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z) - 0.9) / 1.1);

/** A gull that banks `way`, 1 or -1, now gliding and now beating its wings. */
export function gull(b: Batches, at: Vec, yaw: number, way: number, time: number, i: number, s = 0.9): void {
  const q = qMul(qYaw(yaw), qAxis(Z, -0.28 * way));
  const flap = Math.sin(time * 0.6 + i * 2) > 0.1 ? 0.12 : Math.sin(time * 9 + i) * 0.55;
  b.get('fx_gull').add(at, q, s, s, s);
  b.get('fx_wing').add(at, qMul(q, qAxis(Z, flap)), s, s, s, 0);
  b.get('fx_wing').add(at, qMul(q, qMul(qYaw(Math.PI), qAxis(Z, flap))), s, s, -s, 0);
}

/** Small life in the air: fireflies, petals, butterflies, snow, embers, gulls and the smoke of the volcano. */
export class Ambient {
  private readonly smokeY: number;
  /** Where the five streams of lava light up what stands beside them; the shader of the ground draws the streams. */
  private readonly lava: LampSpot[] = [];
  /** Where two of them run into the sea. */
  private readonly mouths: { x: number; z: number }[] = [];
  constructor(private readonly t: Terrain) {
    this.smokeY = t.at(CRATER.x, CRATER.z);
    for (let i = 0; i < STREAMS; i++) {
      const sea = shoreOf(i, t);
      if (sea) this.mouths.push(streamAt(i, sea + 0.4));
      for (const d of [13, 22, 31]) {
        const { x, z } = streamAt(i, Math.min(d, reach(i) - 5, sea ?? 99));
        this.lava.push({ x, y: t.at(x, z) + 1.6, z, k: 0, c: [1, 0.3, 0.07], r: 21 });
      }
    }
  }

  draw(b: Batches, soft: Smoke, eye: Vec, time: number, sky: SkyState, w: Weather, spots: LampSpot[]): void {
    const cold = coldness(eye.x, eye.z);
    const hot = fireness(eye.x, eye.z);
    const [spring, summer, fall] = w.season;
    // Nothing small flies in bad weather.
    const calm = (1 - Math.min(1, w.rain * 3 + w.snow * 3)) * (1 - 0.8 * w.gale);
    const mild = (1 - Math.max(cold, hot)) * calm;
    if (sky.night > 0.05 && mild * (summer + spring + 0.4 * fall) > 0.3) this.fireflies(b, eye, time, sky.night * mild * Math.min(1, summer * 1.2 + spring * 0.8 + fall * 0.4));
    if (sky.night < 0.6 && mild * (spring + summer + 0.3 * fall) > 0.5) this.butterflies(b, eye, time);
    this.shed(b, eye, time, w);
    if (hot > 0.15) this.embers(b, eye, time, hot);
    for (const l of this.lava) spots.push(Object.assign(l, { k: 2.6 * (0.85 + 0.15 * Math.sin(time * 0.7 + l.x * 0.2)) }));
    if (sky.night < 0.8 && w.thunder < 0.3 && w.snow * w.gale < 0.3) this.gulls(b, time);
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

  /** Petals in spring and leaves in autumn sail down from the trees; a strong wind tears off more and carries them away. */
  private shed(b: Batches, eye: Vec, time: number, w: Weather): void {
    const [spring, summer, fall] = w.season;
    const much = spring + 0.18 * summer + 1.25 * fall + 0.9 * w.gale * (spring + summer + fall);
    const [petal, leaf] = [b.get('fx_petal'), b.get('fx_leaf')];
    const away = 1.1 + 5 * w.gale;
    for (const [k, t] of TREES.entries()) {
      if (Math.hypot(t.x - eye.x, t.z - eye.z) > 38) continue;
      const n = Math.round((t.r > 4 ? 26 : 13) * Math.min(1.8, much));
      for (let i = 0; i < n; i++) {
        const id = k * 53 + i;
        const life = (7 + rnd(id, 1) * 5) / (1 + 0.6 * w.gale);
        const u = (time / life + rnd(id, 2)) % 1;
        const a = rnd(id, 3) * 6.28;
        const r = Math.sqrt(rnd(id, 4)) * t.r;
        const fallen = Math.min(1, u * 1.25);
        const sway = Math.sin(time * 1.7 + id) * 0.35 * (1 - Math.max(0, u - 0.8) * 5);
        const lying = u > 0.8;
        const [x, z] = [t.x + Math.cos(a) * r + fallen * away + sway, t.z + Math.sin(a) * r + fallen * away * 0.45];
        const low = lying || w.gale > 0.2 ? Math.max(0, this.t.at(x, z)) : t.y;
        const at = v3(x, low + (t.y + t.h - low) * (1 - fallen) + 0.02, z);
        // The big evergreen in the market never flowers; in autumn it drops gold among the green.
        const old = t.r > 4;
        const amber = old || rnd(id, 7) < fall / Math.max(0.01, fall + spring);
        const s = Math.min(1, u * 12, (1 - u) * 9) * (amber ? 1.5 : 1.05) * clear(at, eye);
        if (s > 0.02) (amber ? leaf : petal).add(at, lying ? qYaw(id) : qMul(qYaw(time * 0.9 + id), qMul(qAxis(X, time * 2.1 + id), qAxis(Z, time * 1.6))), s, s, s, !amber ? t.paint : (old ? rnd(id, 8) > fall * 0.8 : summer > 0.5) ? 4 : AMBER[id % 4]);
      }
    }
    // Leaves that tumble along the ground with an autumn wind.
    const run = fall * w.gale;
    if (run < 0.1) return;
    for (let i = 0; i < 70; i++) {
      const x = near(rnd(i, 12) * 90 + time * (2.2 + rnd(i, 13) * 2), eye.x, 17);
      const z = near(rnd(i, 14) * 90 + time * (0.9 + rnd(i, 15)) + Math.sin(time * 1.3 + i), eye.z, 17);
      const y = this.t.at(x, z);
      if (y < 0.6) continue;
      const at = v3(x, y + 0.06 + 0.9 * Math.max(0, Math.sin(time * (1.1 + rnd(i, 16)) + i)) ** 3 * (0.4 + rnd(i, 17)), z);
      const s = 1.45 * run * Math.min(1, (17 - Math.hypot(x - eye.x, z - eye.z)) / 4) * clear(at, eye);
      if (s > 0.05) leaf.add(at, qMul(qYaw(time * 2 + i), qMul(qAxis(X, time * 5 + i), qAxis(Z, time * 3.4))), s, s, s, AMBER[i % 4]);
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
      gull(b, at, Math.atan2(-Math.sin(a) * way, Math.cos(a) * way), way, time, i);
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
    // Where lava runs into the sea the water goes up in white clouds, again and again.
    this.mouths.forEach((p, k) => {
      if (Math.hypot(p.x - eye.x, p.z - eye.z) > 150) return;
      for (let i = 0; i < 16; i++) {
        const u = (time * 0.085 + i / 16 + k * 0.37) % 1;
        const puff = 0.75 + 0.25 * Math.sin(time * 0.6 + k * 2 + i);
        soft.add(v3(p.x + Math.sin(i * 2.4) * (0.7 + u * 2.4) + u * u * 9, 0.2 + u * 13 * puff, p.z + Math.cos(i * 2.4) * (0.7 + u * 2.4) + u * u * 3.5), 1.1 + u * 4.8, [0.97 + 0.6 * night * (1 - u) ** 3, 0.95, 0.96], Math.min(1, u * 9) * (1 - u) ** 1.2 * 0.85 * puff, 400 + k * 20 + i);
      }
    });
    POTS().forEach((p, k) => {
      const far = Math.hypot(p.x - eye.x, p.z - eye.z);
      if (far > 70) return;
      for (let i = 0; i < 7; i++) {
        const u = (time * 0.16 + i / 7 + k * 0.31) % 1;
        soft.add(v3(p.x + Math.sin(u * 4 + i) * 0.16 * p.s + u * u * 1.3 * p.s, p.y + u * 3.4 * p.s, p.z + Math.cos(u * 3 + i * 2) * 0.14 * p.s), p.s * (0.3 + u * 1.1), [0.85, 0.85, 0.87], Math.min(1, u * 8) * (1 - u) * 0.42, k * 11 + i);
      }
    });
  }
}
