import type { Mirror } from '@starlight/net';
import { clamOpen, CLAMS, clamp, coldness, CRAGS, fireness, FLAMES, JELLIES, jellyAt, MAP, MAP_D, MAP_W, noise2, onWreck, qAxis, QID, qMul, qYaw, REEFS, rotate, SKY_LAMPS, skyLamp, smoothstep, SPRINGS, STAIR, v3, type Quat, type Reef, type Terrain, type Vec } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import type { Ripples } from '../gfx/ripple';
import { TWINS, type Batches } from './batches';
import type { Fx } from './fx';

const X = v3(1, 0, 0);
const Z = v3(0, 0, 1);
/** What grows on the bed: share, model, smallest and largest size, paints, how far it keeps from others, metres. */
type Growth = readonly [share: number, model: string, from: number, to: number, paints: readonly number[], room: number];
const GROWS: Record<Reef['id'] | 'shallows', readonly Growth[]> = {
  coral: [
    [0.17, 'r_staghorn', 0.8, 1.7, [8, 6, 2, 5, 3], 0.6], [0.14, 'r_brain', 0.7, 1.9, [4, 3, 6, 7], 0.8], [0.12, 'r_finger', 0.8, 1.6, [3, 8, 6, 5], 0.5], [0.13, 'r_table', 0.8, 1.7, [7, 5, 6, 2], 0.9],
    [0.12, 'r_fan', 0.9, 1.9, [5, 1, 8, 6], 0.5], [0.09, 'r_sponge', 0.7, 1.3, [3, 6, 5, 1], 0.5], [0.09, 'r_anemone', 0.8, 1.5, [8, 4, 7, 5], 0.6], [0.08, 'r_seagrass', 0.7, 1.1, [0], 0.2], [0.04, 'r_star', 0.8, 1.4, [6, 1, 2], 0.1], [0.02, 'r_urchin', 0.9, 1.5, [0], 0.2],
  ],
  kelp: [
    [0.36, 'r_kelp', 0.75, 1.15, [0], 0.8], [0.18, 'r_kelp2', 0.7, 1.2, [0], 0.6], [0.16, 'r_seagrass', 0.8, 1.6, [0], 0.2], [0.1, 'r_sargass', 0.8, 1.6, [1, 5, 8], 0.4],
    [0.06, 'r_brain', 0.5, 1, [4, 7], 0.6], [0.05, 'r_urchin', 1, 1.8, [0], 0.3], [0.05, 'r_star', 0.9, 1.7, [1, 6, 5], 0.2], [0.04, 'r_conch', 1, 1.6, [0], 0.2],
  ],
  vents: [
    [0.13, 'r_chimney', 0.5, 1.1, [0], 1.4], [0.24, 'r_sponge', 0.6, 1.5, [9, 1, 5], 0.5], [0.14, 'r_anemone', 0.8, 1.7, [1, 9, 8], 0.6], [0.14, 'r_fan', 0.7, 1.4, [1, 6], 0.5],
    [0.12, 'r_finger', 0.6, 1.2, [9, 7], 0.5], [0.12, 'r_sargass', 0.7, 1.3, [1, 5], 0.4], [0.06, 'r_urchin', 1, 1.8, [0], 0.3], [0.05, 'r_star', 0.9, 1.5, [9, 3], 0.2],
  ],
  wreck: [
    [0.3, 'r_seagrass', 0.7, 1.5, [0], 0.2], [0.14, 'r_kelp2', 0.5, 0.9, [0], 0.7], [0.12, 'r_sargass', 0.6, 1.2, [1, 4], 0.4], [0.12, 'r_sponge', 0.5, 1.1, [6, 8, 3], 0.5],
    [0.1, 'r_anemone', 0.7, 1.2, [7, 8], 0.5], [0.08, 'r_star', 0.9, 1.6, [6, 1, 8], 0.2], [0.07, 'r_conch', 1, 1.7, [0], 0.2], [0.07, 'r_urchin', 0.9, 1.5, [0], 0.3],
  ],
  shallows: [[0.62, 'r_seagrass', 0.6, 1.2, [0], 0.2], [0.09, 'r_star', 0.8, 1.5, [6, 1, 8], 0.2], [0.07, 'r_conch', 0.9, 1.6, [0], 0.2], [0.08, 'r_sargass', 0.5, 1, [1, 4], 0.3], [0.06, 'r_brain', 0.4, 0.9, [4, 0], 0.6], [0.05, 'r_finger', 0.5, 0.9, [0, 8], 0.4], [0.03, 'r_urchin', 0.8, 1.2, [0], 0.2]],
};

/** A school of fish: how many, what they look like, where they go round and how. */
interface School {
  model: string;
  paints: readonly number[];
  n: number;
  at: Vec;
  /** Half the way across their round, metres, and how long one takes, s. */
  wide: number;
  lap: number;
  /** Half the size of the school. */
  loose: number;
  size: number;
}
const ON_ROCK = new Set(['r_staghorn', 'r_finger', 'r_table', 'r_fan', 'r_sponge', 'r_anemone', 'r_sargass', 'r_brain']);
const FAR = 46;
/** Below the waves, but not on the bed. */
const TOP = -0.9;
/** The boat stands between them: a round piece of the bed where nothing grows. */
const HULL = 3.1;

/** Everything below the sea that is not ground: corals, weed, fish, clams, springs and what drifts in the water. */
export class ReefView {
  private readonly schools: School[] = [];
  /** Anemones with a pair of clownfish at home. */
  private readonly homes: Vec[] = [];
  private readonly spots = new Map<Reef['id'], Vec>();
  /** Jellyfish that somebody came off a moment ago. */
  private readonly struck = new Map<number, { at: number; k: number }>();
  /** When each sky lantern was touched last. */
  private readonly rung = new Map<number, number>();

  constructor(private readonly t: Terrain) {
    for (const r of REEFS) this.spots.set(r.id, v3(r.x, r.top, r.z));
    const [coral, kelp, vents] = (['coral', 'kelp', 'vents'] as const).map((k) => this.spots.get(k)!);
    this.schools.push(
      { model: 'r_fish1', paints: [3], n: 34, at: coral, wide: 11, lap: 46, loose: 1.5, size: 1.15 },
      { model: 'r_fish1', paints: [2, 2, 7], n: 40, at: v3(coral.x + 5, coral.y, coral.z - 7), wide: 8, lap: 37, loose: 1.7, size: 0.95 },
      { model: 'r_angel', paints: [9, 3, 9], n: 9, at: v3(coral.x - 6, coral.y, coral.z + 5), wide: 6, lap: 58, loose: 1.6, size: 1.35 },
      { model: 'r_fish1', paints: [8, 5], n: 26, at: v3(coral.x - 9, coral.y, coral.z - 5), wide: 5, lap: 29, loose: 1.1, size: 0.85 },
      { model: 'r_tuna', paints: [2, 9], n: 9, at: v3(coral.x + 3, -6.5, coral.z + 4), wide: 31, lap: 44, loose: 2.6, size: 1.25 },
      { model: 'r_fish1', paints: [7, 4], n: 34, at: kelp, wide: 10, lap: 44, loose: 1.6, size: 1.05 },
      { model: 'r_tuna', paints: [9], n: 13, at: v3(kelp.x + 2, -7.5, kelp.z), wide: 24, lap: 35, loose: 2.7, size: 1 },
      { model: 'r_angel', paints: [6, 9], n: 7, at: v3(kelp.x + 5, kelp.y, kelp.z - 5), wide: 5, lap: 52, loose: 1.4, size: 1.2 },
      { model: 'r_fish1', paints: [1, 6], n: 32, at: vents, wide: 8, lap: 34, loose: 1.4, size: 1.05 },
      { model: 'r_fish1', paints: [9], n: 24, at: v3(vents.x - 7, vents.y, vents.z + 6), wide: 6, lap: 27, loose: 1.2, size: 0.9 },
    );
  }

  /** Lays what stands still. The same every time. */
  still(b: Batches): void {
    let s = 41;
    const r = (): number => {
      s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
      return s / 0x7fffffff;
    };
    const taken: { x: number; z: number; r: number }[] = [...CLAMS.map((c) => ({ x: c.x, z: c.z, r: 1.15 })), ...SPRINGS.map((c) => ({ x: c.x, z: c.z, r: 1 })), ...[-4.2, -1.4, 1.4, 4.2].map((z) => ({ ...onWreck(0, 0, z), r: HULL - Math.abs(z) * 0.25 })), ...FLAMES.filter((f) => f.y < 0).map((f) => ({ x: f.x, z: f.z, r: 0.5 }))];
    const cells = new Map<number, { x: number; z: number; r: number }[]>();
    const key = (x: number, z: number): number => Math.floor(x / 4) * 4096 + Math.floor(z / 4);
    const keep = (o: { x: number; z: number; r: number }): void => {
      const k = key(o.x, o.z);
      const list = cells.get(k);
      if (list) list.push(o);
      else cells.set(k, [o]);
    };
    taken.forEach(keep);
    const free = (x: number, z: number, m: number): boolean => {
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const o of cells.get(key(x + i * 4, z + j * 4)) ?? []) if (Math.hypot(o.x - x, o.z - z) < o.r + m) return false;
      return true;
    };
    const put = (model: string, p: Vec, q: Quat, size: number, paint: number): void => {
      for (const n of TWINS.has(model) ? [model, `${model}2`] : [model]) b.get(n).add(p, q, size, size, size, paint, 1);
    };
    // The rocks first: corals sit all over their upper half, leaning outwards.
    for (const c of CRAGS) {
      if (c.kind !== 'reef') continue;
      keep({ x: c.x, z: c.z, r: c.s * 0.8 });
      const id = REEFS.reduce((a, o) => (Math.hypot(o.x - c.x, o.z - c.z) < Math.hypot(a.x - c.x, a.z - c.z) ? o : a)).id;
      const kinds = GROWS[id].filter(([, n]) => ON_ROCK.has(n));
      for (let i = 0, n = Math.round(5 + c.s * 5); i < n; i++) {
        const h = 1 - (0.75 * (i + 0.5)) / n;
        const a = i * 2.399963 + c.yaw;
        const w = Math.sqrt(1 - h * h);
        const d = v3(Math.cos(a) * w, h, Math.sin(a) * w);
        const [, model, from, to, paints] = kinds[Math.floor(r() * kinds.length)];
        const lean = Math.acos(h) * 0.75;
        const size = (from + (to - from) * r() * 0.6) * Math.min(1, 0.5 + c.s * 0.3);
        put(model, v3(c.x + d.x * c.s * 0.93, c.y + d.y * c.s * 0.82, c.z + d.z * c.s * 0.93), qMul(qAxis(v3(Math.sin(a), 0, -Math.cos(a)), -lean), qYaw(r() * 6.28)), size, paints[Math.floor(r() * paints.length)]);
      }
    }
    const grow = (id: keyof typeof GROWS, x: number, z: number): void => {
      const y = this.t.at(x, z);
      let k = r();
      const g = GROWS[id].find((o) => (k -= o[0]) < 0);
      const [a, u, tone] = [r() * 6.28, r(), r()];
      if (!g || y > (id === 'shallows' ? -1.1 : -3) || this.t.slope(x, z) > 1.1) return;
      const [, model, from, to, paints, room] = g;
      const size = from + (to - from) * u * u;
      if (!free(x, z, room * size)) return;
      // Weed may not stick out of the water.
      const tall = model === 'r_kelp' ? 5.9 : model === 'r_kelp2' ? 3.8 : 1;
      const fit = Math.min(size, (-y - 0.7) / tall);
      if (fit < size * 0.45) return;
      keep({ x, z, r: room * size });
      // Corals of one kind come in patches of one colour.
      const patch = Math.floor((noise2(x * 0.11, z * 0.11, 17) * 0.5 + 0.5) * 2.2 * paints.length + tone * 0.8) % paints.length;
      const gx = this.t.at(x + 0.4, z) - this.t.at(x - 0.4, z);
      const gz = this.t.at(x, z + 0.4) - this.t.at(x, z - 0.4);
      const flat = model === 'r_star' || model === 'r_brain' || model === 'r_conch' ? 0.8 : 0.35;
      const q = qMul(qMul(qAxis(X, gz * flat), qAxis(Z, -gx * flat)), qYaw(a));
      put(model, v3(x, y - (model === 'r_star' ? 0 : 0.04), z), q, fit, paints[patch]);
      if (model === 'r_anemone' && this.homes.length < 9) this.homes.push(v3(x, y + 0.45 * fit, z));
    };
    for (const reef of REEFS) for (let i = 0; i < 2600; i++) {
      const [d, a] = [Math.sqrt(r()) * reef.r * 1.12, r() * 6.28];
      const [x, z] = [reef.x + Math.cos(a) * d, reef.z + Math.sin(a) * d];
      // Sandy lanes stay open between the knolls.
      if (noise2(x * 0.16, z * 0.16, 11) < -0.25 && r() < 0.9) continue;
      grow(reef.id, x, z);
    }
    for (let i = 0; i < 9000; i++) {
      const [x, z] = [MAP.x0 + r() * MAP_W, MAP.z0 + r() * MAP_D];
      const y = this.t.at(x, z);
      if (y > -1.1 || y < -9 || coldness(x, z) > 0.4 || fireness(x, z) > 0.5 || (noise2(x * 0.06, z * 0.06, 23) < -0.05 && r() < 0.85)) continue;
      grow('shallows', x, z);
    }
  }

  draw(b: Batches, fx: Fx, m: Mirror, eye: Vec, time: number, dt: number, night: number, spots: LampSpot[], wake: Ripples | null): void {
    // From the air only what lies right under the surface shows.
    const far = eye.y < 0.3 ? FAR : Math.max(0, 34 - eye.y);
    const near = (x: number, z: number, more = 0): boolean => Math.hypot(x - eye.x, z - eye.z) < far + more;
    const now = m.shown;
    const divers = [...m.players.values()].filter((p) => p.track.p.y < 0.5).map((p) => p.track.p);
    // Nor does any fish swim right into the lens.
    if (eye.y < 0) divers.push(eye);
    if (REEFS.some((r) => near(r.x, r.z, r.r + 12))) {
      for (const [i, s] of this.schools.entries()) if (near(s.at.x, s.at.z, s.wide + s.loose)) this.swim(b, s, i, now, divers);
      this.pairs(b, now, divers, near);
      this.turtle(b, now);
      this.clams(b, m, now, night, near, spots, fx, dt);
      this.springs(b, eye, time, near, wake);
    }
    this.jellies(b, now, night, near, spots);
    if (Math.hypot(STAIR.x - eye.x, STAIR.z - eye.z) < 150) this.skyLamps(b, now, night, spots);
    if (night > 0.3) this.lanterns(b, now, near, spots);
    if (eye.y < 0) this.motes(b, eye, time);
  }

  /** Keeps a point in the water, and lets it slip away from divers. */
  private place(x: number, y: number, z: number, room: number, divers: readonly Vec[]): Vec {
    let [px, py, pz] = [x, y, z];
    for (const d of divers) {
      const [dx, dy, dz] = [px - d.x, py - d.y, pz - d.z];
      const l = Math.hypot(dx, dy, dz) || 1;
      if (l > 2.6) continue;
      const k = ((1 - l / 2.6) ** 2 * 2) / l;
      px += dx * k;
      py += dy * k * 0.6;
      pz += dz * k;
    }
    return v3(px, clamp(py, Math.min(TOP, this.t.at(px, pz) + room), TOP), pz);
  }
  /** Where the middle of a school is at a time: round and round, never quite the same way. */
  private path(s: School, i: number, t: number): Vec {
    const a = (t / s.lap) * Math.PI * 2 * (i % 2 ? 1 : -1) + i * 1.7;
    const x = s.at.x + Math.cos(a) * s.wide + Math.sin(a * 2.3 + i) * s.wide * 0.22;
    const z = s.at.z + Math.sin(a) * s.wide * 0.8 + Math.cos(a * 1.7 + i) * s.wide * 0.25;
    return v3(x, Math.max(s.at.y, this.t.at(x, z)) + 1.7 + 0.8 * Math.sin(a * 1.9 + i), z);
  }
  private swim(b: Batches, s: School, i: number, t: number, divers: readonly Vec[]): void {
    const batch = b.get(s.model);
    const [p, q] = [this.path(s, i, t), this.path(s, i, t + 0.6)];
    const yaw = Math.atan2(q.x - p.x, q.z - p.z);
    const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
    for (let k = 0; k < s.n; k++) {
      // Every fish has its own place in a long drop, and wanders about it.
      const a = k * 2.399963;
      const u = (k + 0.5) / s.n;
      const h = Math.sqrt(u) * s.loose;
      const along = (((k * 7.13) % 1) * 2 - 1) * s.loose * 1.7 + 0.35 * Math.sin(t * 0.9 + k * 1.9);
      const side = Math.cos(a) * h + 0.22 * Math.sin(t * 1.3 + k * 2.7);
      const up = Math.sin(a) * h * 0.6 + 0.16 * Math.sin(t * 1.1 + k * 4.1);
      const free = v3(p.x + fx * along + fz * side, p.y + up, p.z + fz * along - fx * side);
      const at = this.place(free.x, free.y, free.z, 0.35, divers);
      const turn = yaw + 0.25 * Math.sin(t * 0.8 + k * 2.1) + clamp((at.x - free.x) * fz - (at.z - free.z) * fx, -1.2, 1.2);
      const size = s.size * (0.8 + ((k * 0.37) % 1) * 0.45);
      batch.add(at, qMul(qYaw(turn), qAxis(X, -0.14 * Math.cos(t * 1.1 + k * 4.1))), size, size, size, s.paints[k % s.paints.length]);
    }
  }
  /** Two clownfish at each anemone; they hide among its arms when somebody comes. */
  private pairs(b: Batches, t: number, divers: readonly Vec[], near: (x: number, z: number) => boolean): void {
    for (const [i, h] of this.homes.entries()) {
      if (!near(h.x, h.z)) continue;
      const shy = divers.reduce((k, d) => Math.max(k, smoothstep(3, 1.4, Math.hypot(d.x - h.x, d.y - h.y, d.z - h.z))), 0);
      for (const k of [0, 1]) {
        const a = t * (0.7 + 0.13 * k) * (k ? 1 : -1) + i + k * 2.6;
        const d = (0.42 + 0.14 * Math.sin(t * 0.6 + i + k)) * (1 - 0.7 * shy);
        b.get('r_clown').add(v3(h.x + Math.cos(a) * d, h.y + 0.12 + 0.1 * Math.sin(t * 1.3 + k * 2 + i) - 0.16 * shy, h.z + Math.sin(a) * d), qYaw((k ? 0 : Math.PI) - a), k ? 1.05 : 0.85, k ? 1.05 : 0.85, k ? 1.05 : 0.85, 6);
      }
    }
  }
  private turtle(b: Batches, t: number): void {
    const c = this.spots.get('coral')!;
    const way = (s: number): Vec => {
      const a = (s / 95) * Math.PI * 2;
      const [x, z] = [c.x + Math.cos(a) * 15, c.z + Math.sin(a * 2) * 8];
      return v3(x, clamp(Math.max(c.y, this.t.at(x, z)) + 2 + Math.sin(a * 3) * 0.7, -9, -1.1), z);
    };
    const [p, n] = [way(t), way(t + 0.5)];
    const yaw = Math.atan2(n.x - p.x, n.z - p.z);
    const q = qMul(qYaw(yaw), qMul(qAxis(X, -Math.atan2(n.y - p.y, 0.5)), qAxis(Z, 0.1 * Math.sin(t * 0.7))));
    b.get('r_turtle').add(p, q, 1.25);
    const beat = Math.sin(t * 1.5);
    for (const k of [1, -1]) {
      const at = (x: number, z: number): Vec => {
        const o = rotate(q, v3(x * k * 1.25, 0, z * 1.25));
        return v3(p.x + o.x, p.y + o.y, p.z + o.z);
      };
      b.get('r_flipper').add(at(0.33, 0.33), qMul(q, qMul(qAxis(Z, k * (0.1 + 0.6 * beat)), qAxis(v3(0, 1, 0), k * (0.25 + 0.3 * Math.cos(t * 1.5))))), k * 1.35, 1.25, 1.25);
    }
  }
  private clams(b: Batches, m: Mirror, t: number, night: number, near: (x: number, z: number) => boolean, spots: LampSpot[], fx: Fx, dt: number): void {
    const got = m.town?.pearls ?? [];
    for (const [i, c] of CLAMS.entries()) {
      if (!near(c.x, c.z)) continue;
      const empty = got.includes(i);
      const open = empty ? 0.3 + 0.06 * Math.sin(t * 0.7 + i) : 0.06 + 0.94 * clamOpen(i, t);
      const q = qYaw(c.yaw);
      const at = (x: number, y: number, z: number): Vec => {
        const o = rotate(q, v3(x, y, z));
        return v3(c.x + o.x, c.y + 0.32 + o.y, c.z + o.z);
      };
      const paint = [7, 5, 2, 8, 4][i % 5];
      const seat = at(0, 0, -0.35);
      b.get('r_clam').add(seat, q, 1, 1, 1, paint);
      b.get('r_clamtop').add(seat, qMul(q, qAxis(X, -open)), 1, 1, 1, paint);
      if (empty || open < 0.12) continue;
      const p = at(0, 0.02, 0);
      b.get('r_pearl').add(p, QID, 1, 1, 1, 0, 1.3 + 0.4 * Math.sin(t * 3 + i));
      spots.push({ x: p.x, y: p.y + 0.5, z: p.z, k: 0.5 * open, c: [0.75, 0.85, 1], r: 3.5, halo: 0.6 + night * 0.4 });
      if (Math.random() < dt * 3 * open) fx.add({ model: 'fx_spark', p: v3(p.x + (Math.random() - 0.5) * 0.4, p.y, p.z + (Math.random() - 0.5) * 0.4), v: v3(0, 0.35, 0), size: 0.03, paint: 9, lit: 4, life: 1.3, drag: 0.3 });
    }
  }
  /** Columns of bubbles, all the way up: where they break the surface a swimmer sees what lies below. */
  private springs(b: Batches, eye: Vec, t: number, near: (x: number, z: number) => boolean, wake: Ripples | null): void {
    for (const s of SPRINGS) {
      if (!near(s.x, s.z)) continue;
      const tall = -s.y;
      for (let k = 0; k < 46; k++) {
        const u = (t * (0.9 + 0.35 * ((k * 0.618) % 1)) * (1.5 / tall) + k / 46 + ((k * 0.37) % 1)) % 1;
        const a = k * 2.4 + t * 0.8;
        const d = (0.12 + 0.62 * Math.sqrt(u)) * (0.25 + 0.75 * ((k * 0.73) % 1));
        const size = (0.028 + 0.075 * ((k * 0.29) % 1) ** 2) * (0.7 + 0.8 * u);
        b.get('fx_bubble').add(v3(s.x + Math.cos(a) * d + 0.1 * Math.sin(t * 2 + k), s.y + u * tall, s.z + Math.sin(a) * d + 0.1 * Math.cos(t * 1.7 + k)), QID, size, size * (0.8 + 0.15 * Math.sin(t * 9 + k)), size, 9, 1);
      }
      if (eye.y > 0 && Math.random() < 0.5) wake?.box(v3(s.x + (Math.random() - 0.5) * 1.2, -0.02, s.z + (Math.random() - 0.5) * 1.2), QID, 0.16, 0.12, 0.16, 0.4);
    }
  }
  /** Somebody was thrown off a jellyfish: its bell gives way and rings after. True if one of them is there. */
  strike(at: Vec, now: number, k: number): boolean {
    let best = -1;
    let far = 1;
    for (let i = 0; i < JELLIES; i++) {
      const p = jellyAt(i, now, (x, z) => this.t.at(x, z))?.p;
      const d = p ? Math.hypot(p.x - at.x, p.y - at.y, p.z - at.z) : 9;
      if (d < far) [best, far] = [i, d];
    }
    if (best >= 0) this.struck.set(best, { at: now, k: k % 1 ? 1.5 : 1 });
    return best >= 0;
  }
  /** Paper bells that beat and drift; at night they are the lamps of the deep. Eight stand as a winding stair. */
  private jellies(b: Batches, t: number, night: number, near: (x: number, z: number) => boolean, spots: LampSpot[]): void {
    const bed = (x: number, z: number): number => (near(x, z) ? this.t.at(x, z) : 0);
    for (let i = 0; i < JELLIES; i++) {
      const j = jellyAt(i, t, bed);
      if (!j || !near(j.p.x, j.p.z)) continue;
      const { p, q, size, beat, rung } = j;
      const hit = this.struck.get(i);
      const age = hit ? t - hit.at : 9;
      const ring = hit && age >= 0 && age < 1.6 ? hit.k * Math.exp(-age * 3.6) : 0;
      if (hit && !ring) this.struck.delete(i);
      const pump = j.pump * (1 - Math.min(1, ring)) + ring * 2.4 * Math.cos(age * 15);
      const step = rung !== undefined;
      const c = step ? [2, 0, 4][rung % 3] : i % 5;
      const paint = [8, 5, 7, 2, 9][c];
      const wide = size * (1 + 0.13 * pump);
      const lit = (step ? 0.75 : 0.5) + 1.1 * night + 1.3 * ring;
      b.get('r_jelly').add(p, q, wide, size * (1 - 0.14 * pump), wide, paint, lit);
      b.get('r_jellyarms').add(v3(p.x, p.y - 0.06 * size, p.z), q, wide * 0.95, size * (step ? 0.5 : 1) * (1 - 0.1 * Math.sin(beat - 0.9) + 0.3 * ring), wide * 0.95, paint, lit);
      const k = 0.55 * night * size + ring;
      if (k > 0.1) spots.push({ x: p.x, y: p.y, z: p.z, k, c: [[1, 0.42, 0.62], [0.66, 0.42, 1], [0.25, 0.85, 0.8], [0.3, 0.6, 1], [1, 0.85, 0.62]][c] as [number, number, number], r: 7, halo: (night + ring) * 1.1 * size });
    }
  }
  /** A flying bean touched sky lantern `k`. */
  chime(k: number, now: number): void {
    this.rung.set(k, now);
  }
  /** Three lanterns in the air over the stair. They tell from afar that there is something down there. */
  private skyLamps(b: Batches, t: number, night: number, spots: LampSpot[]): void {
    for (let k = 0; k < SKY_LAMPS; k++) {
      const p = skyLamp(k, t);
      const age = t - (this.rung.get(k) ?? -99);
      const hit = age >= 0 && age < 40 ? Math.exp(-age * 0.07) : 0;
      const sway = 0.08 * Math.sin(t * 1.1 + k) + (hit ? 0.5 * Math.exp(-age * 1.1) * Math.sin(age * 9) : 0);
      b.get('t_skylamp').add(p, qMul(qAxis(X, sway), qMul(qAxis(Z, 0.07 * Math.cos(t * 0.9 + k)), qYaw(t * 0.2 + k * 2 + (hit ? 6 * (1 - Math.exp(-age * 1.5)) : 0)))), 1.15, 1.15, 1.15, [3, 1, 8][k], 0.35 + 0.9 * night + 1.4 * hit);
      const l = 0.8 * night + 1.2 * hit;
      if (l > 0.1) spots.push({ x: p.x, y: p.y, z: p.z, k: l, c: [[1, 0.8, 0.4], [1, 0.45, 0.3], [1, 0.42, 0.62]][k] as [number, number, number], r: 9, halo: 1.6 * l });
    }
  }
  /** Three carp of paper and light that go from reef to reef at night: whoever follows them finds the next one. */
  private lanterns(b: Batches, t: number, near: (x: number, z: number) => boolean, spots: LampSpot[]): void {
    const stops = REEFS.slice(0, 3).map((r) => v3(r.x, Math.max(-5, r.top + 2.2), r.z));
    const way = (s: number): Vec => {
      const u = (((s / 150) % 1) + 1) % 1;
      const k = Math.floor(u * stops.length);
      const f = u * stops.length - k;
      const at = (i: number): Vec => stops[(i + stops.length) % stops.length];
      const [p0, p1, p2, p3] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
      const c = (a: number, b0: number, d: number, e: number): number => 0.5 * (2 * b0 + (d - a) * f + (2 * a - 5 * b0 + 4 * d - e) * f * f + (3 * b0 - a - 3 * d + e) * f ** 3);
      const [x, z] = [c(p0.x, p1.x, p2.x, p3.x), c(p0.z, p1.z, p2.z, p3.z)];
      return v3(x, clamp(c(p0.y, p1.y, p2.y, p3.y) + Math.sin(s * 0.4) * 0.5, this.t.at(x, z) + 1.6, -1.4), z);
    };
    for (let i = 0; i < 3; i++) {
      const s = t - i * 1.5;
      const p = way(s);
      if (!near(p.x, p.z)) continue;
      const n = way(s + 0.4);
      const yaw = Math.atan2(n.x - p.x, n.z - p.z);
      const off = [0, 0.9, -0.9][i];
      const at = v3(p.x + Math.cos(yaw) * off, p.y + [0, 0.35, -0.3][i], p.z - Math.sin(yaw) * off);
      b.get('r_koi').add(at, qMul(qYaw(yaw + 0.22 * Math.sin(t * 3.2 + i * 2)), qAxis(Z, 0.12 * Math.sin(t * 1.1 + i))), 1.5, 1.5, 1.5, [1, 6, 3][i], 1.5);
      spots.push({ x: at.x, y: at.y, z: at.z, k: 1.2, r: 10, halo: 2.2 });
    }
  }
  /** Specks that hang in the water: without them nobody sees that they move. */
  private motes(b: Batches, eye: Vec, t: number): void {
    const L = 13;
    const wrap = (v: number, c: number): number => c + ((((v - c) % L) + L * 1.5) % L) - L / 2;
    for (let k = 0; k < 110; k++) {
      const p = v3(wrap(k * 7.77 + t * 0.11, eye.x), wrap(k * 3.31 - t * 0.05 + 0.2 * Math.sin(t * 0.5 + k), eye.y), wrap(k * 5.19 + t * 0.07, eye.z));
      if (p.y > -0.1) continue;
      const s = 0.006 + 0.008 * ((k * 0.43) % 1);
      b.get('fx_spark').add(p, QID, s, s, s, 9, 0.35);
    }
  }
}
