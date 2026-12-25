import type { Mirror } from '@starlight/net';
import { airTemp, BUILDINGS, hourAt, qAxis, qMul, qYaw, v3, wind, type Terrain, type Vec } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import { Fall } from '../gfx/fall';
import type { Model } from '../gfx/kit';
import type { Smoke } from '../gfx/smoke';
import { TIERS, type Stage } from '../gfx/stage';
import { Tops } from '../gfx/tops';
import { Weather } from '../gfx/weather';
import { AMBER, near, rnd } from './ambient';
import { Batches } from './batches';
import { partPose } from './machines';
import { rod } from './town';

const X = v3(1, 0, 0);
const Z = v3(0, 0, 1);
/** Trees that flower in spring, turn in autumn and stand bare in winter. */
const TREES = BUILDINGS.filter((b) => b.kind === 'blossom');
/** Leaves and petals lying under each of them. */
const LITTER = 46;
/** What stands in the town but keeps no rain off. */
const THIN = /^(fx_|p_|t_lantern|t_mat|t_curb|t_fence|t_post|t_net|t_banner)/;
const WISP = [1.25, 1.28, 1.34] as const;

interface Bolt {
  pts: Vec[];
  forks: Vec[][];
  at: number;
}

/** Everything that comes and goes with the calendar and the weather: leaves on trees, rain, snow, mist, lightning. */
export class Seasons {
  readonly weather = new Weather();
  private readonly tops: Tops;
  private readonly grove: Batches;
  private readonly fall: Fall;
  private groveSign = '';
  private bolts: Bolt[] = [];
  private look = 0;
  private flicker = 6;
  /** Far thunder without a stroke, for the ears. */
  onRumble: (far: number) => void = () => {};

  constructor(private readonly stage: Stage, kit: Map<string, Model>, private readonly t: Terrain, still: Batches) {
    this.tops = stage.air.tops = new Tops(stage.scene, t);
    still.each((m, b) => {
      if (!THIN.test(m.name)) for (const c of b.copies) this.tops.add(m, c.p, c.q, c.sx, c.sy, c.sz);
    });
    this.tops.seal();
    this.grove = new Batches(stage.scene, kit, stage.kit.mat, stage.shadow, stage.sight, true, (n) => n.startsWith('fx_'));
    this.fall = new Fall(stage.scene, stage.air, TIERS[stage.tier].density);
  }

  /** Before the sky is drawn. */
  step(m: Mirror, eye: Vec, dt: number): void {
    const w = this.weather;
    w.step(m.sky, eye, dt);
    if (w.thunder > 0.3 && (this.flicker -= dt * w.thunder) < 0) {
      this.flicker = 4 + Math.random() * 7;
      w.flash = Math.max(w.flash, 0.35 + Math.random() * 0.3);
      this.onRumble(600 + Math.random() * 1400);
    }
    if (++this.look % 20 === 1) this.roofs(m);
  }
  /** Machines that stand still keep the rain off as houses do. */
  private roofs(m: Mirror): void {
    const all = new Map<number, { sign: string; cubes(): readonly Vec[] }>();
    for (const c of m.cons.values()) {
      if (!c.anchored && c.live) continue;
      const p = c.anchored ? undefined : [...c.bodies.values()][0]?.p;
      all.set(c.id, { sign: `${c.rev}${p ? `:${p.x.toFixed(1)}:${p.y.toFixed(1)}:${p.z.toFixed(1)}` : ''}`, cubes: () => c.parts.filter((x) => x.kind !== 'lamp').map((x) => partPose(c, x).p) });
    }
    this.tops.build(all);
  }

  /** What of the weather reaches ears at `p`. */
  heard(p: Vec): { skies: { rain: number; snow: number; gale: number; roof: boolean }; warm: number } {
    const { rain, snow, gale, season } = this.weather;
    return { skies: { rain, snow, gale, roof: this.tops.at(p.x, p.z) > p.y + 0.4 }, warm: season[0] + season[1] + 0.5 * season[2] };
  }

  private dress(): void {
    const [spring, , fall, winter] = this.weather.season;
    const state = TREES.map((_, i) => (spring > 0.06 + 0.88 * rnd(i, 21) ? 'p_blossom' : winter > 0.06 + 0.88 * rnd(i, 21) ? 'p_bare' : fall > 0.06 + 0.88 * rnd(i, 21) ? 'fall' : 'p_green'));
    const sign = state.join();
    if (sign === this.groveSign) return;
    this.groveSign = sign;
    const b = this.grove;
    b.begin();
    TREES.forEach((x, i) => {
      const s = state[i];
      const model = s === 'fall' ? 'p_green' : s;
      for (const n of [model, `${model}2`, `${model}2.far`]) b.get(n).add(v3(x.x, x.y, x.z), qYaw(x.yaw), 1, 1, 1, x.paint);
      if (s !== 'fall' && s !== 'p_blossom') return;
      for (let k = 0; k < LITTER; k++) {
        const id = i * 97 + k;
        const a = rnd(id, 1) * 6.28;
        const r = 0.35 + 2.7 * rnd(id, 2) ** 0.7;
        const [px, pz] = [x.x + Math.cos(a) * r, x.z + Math.sin(a) * r];
        const y = this.t.ground(px, x.y + 0.8, pz);
        if (Math.abs(y - x.y) > 0.7) continue;
        const q = qMul(qYaw(rnd(id, 3) * 6.28), qMul(qAxis(X, (rnd(id, 4) - 0.5) * 0.5), qAxis(Z, (rnd(id, 5) - 0.5) * 0.5)));
        const k0 = s === 'fall' ? 1.15 + rnd(id, 6) * 0.7 : 0.75 + rnd(id, 6) * 0.4;
        b.get(s === 'fall' ? 'fx_leaf' : 'fx_petal').add(v3(px, y + 0.025, pz), q, k0, k0, k0, s === 'fall' ? AMBER[id % 4] : x.paint);
      }
    });
    b.end();
  }

  /** Lightning from the clouds down to a point. */
  strike(at: Vec, time: number): void {
    const from = v3(at.x + 14 * (Math.random() - 0.5), 95, at.z + 14 * (Math.random() - 0.5));
    const pts = crooked(from, at, 15, 5.5);
    const forks = [4, 7, 10].map((i) => crooked(pts[i], v3(pts[i].x + 26 * (Math.random() - 0.5), pts[i].y - 12 - Math.random() * 14, pts[i].z + 26 * (Math.random() - 0.5)), 6, 2.6));
    this.bolts.push({ pts, forks, at: time });
    this.weather.flash = 1;
  }

  draw(b: Batches, soft: Smoke, m: Mirror, eye: Vec, time: number, dt: number, spots: LampSpot[]): void {
    const { weather: w, stage } = this;
    this.dress();
    this.grove.sort();
    const air = wind(eye.x, Math.max(2, eye.y), eye.z, m.shown, m.sky);
    const c = stage.camera;
    this.fall.update(c.position, w, air, dt, (2 * Math.tan(c.fov / 2)) / stage.engine.getRenderHeight());
    this.bolts = this.bolts.filter((x) => time - x.at < 0.42);
    for (const x of this.bolts) {
      const u = time - x.at;
      // The same channel lights up twice or three times.
      const lit = u < 0.09 ? 1 : u < 0.15 ? 0.15 : u < 0.24 ? 0.9 : 1 - (u - 0.24) / 0.18;
      const line = (pts: readonly Vec[], r: number): void => {
        for (let i = 1; i < pts.length; i++) rod(b, pts[i - 1], pts[i], r * lit, 9, 26 * lit);
      };
      line(x.pts, 0.11);
      for (const f of x.forks) line(f, 0.045);
      const at = x.pts[x.pts.length - 1];
      spots.push({ x: at.x, y: at.y + 2, z: at.z, k: 9 * lit, c: [0.7, 0.8, 1], r: 42 });
    }
    this.mist(soft, eye, air, time);
    this.breath(soft, m, eye, time);
  }

  /** Banks of mist over the ground, and snow that a gale drives along it. */
  private mist(soft: Smoke, eye: Vec, air: { x: number; z: number }, time: number): void {
    const w = this.weather;
    const bank = w.fog * (1 - Math.min(1, w.rain * 2 + w.snow * 2));
    if (bank > 0.05)
      for (let i = 0; i < 34; i++) {
        const x = near(rnd(i, 31) * 200 + time * 0.35, eye.x, 46);
        const z = near(rnd(i, 32) * 200 + time * 0.16, eye.z, 46);
        const y = Math.max(0, this.t.at(x, z));
        const edge = Math.min(1, (46 - Math.hypot(x - eye.x, z - eye.z)) / 12);
        soft.add(v3(x, y + 0.7 + rnd(i, 33) * 0.9, z), 4.5 + rnd(i, 34) * 4.5, WISP, 0.3 * bank * edge * (0.7 + 0.3 * Math.sin(time * 0.2 + i)), i * 5 + 1);
      }
    const drift = w.snow * w.gale;
    if (drift > 0.05)
      for (let i = 0; i < 30; i++) {
        const x = near(rnd(i, 41) * 90 + time * air.x * 1.5, eye.x, 21);
        const z = near(rnd(i, 42) * 90 + time * air.z * 1.5, eye.z, 21);
        const y = this.tops.at(x, z);
        if (y > eye.y + 2) continue;
        const edge = Math.min(1, (21 - Math.hypot(x - eye.x, z - eye.z)) / 7);
        soft.add(v3(x, y + 0.35 + rnd(i, 43) * 0.7, z), 1.4 + rnd(i, 44) * 1.9, WISP, 0.36 * drift * edge, i * 7 + 3);
      }
  }
  /** In the cold everyone's breath shows. */
  private breath(soft: Smoke, m: Mirror, eye: Vec, time: number): void {
    const hour = hourAt(m.shown);
    for (const p of m.players.values()) {
      const at = p.track.p;
      if (p.swim || Math.hypot(at.x - eye.x, at.z - eye.z) > 22) continue;
      const cold = Math.min(1, (9 - airTemp(at.x, at.y, at.z, hour, m.sky)) / 6);
      if (cold <= 0) continue;
      const u = ((time * 0.42 + p.id * 0.37) % 1) * 1.9;
      if (u > 1) continue;
      const [dx, dz] = [Math.sin(p.faceNow), Math.cos(p.faceNow)];
      soft.add(v3(at.x + dx * (0.34 + u * 0.42), at.y + 0.2 + u * 0.14, at.z + dz * (0.34 + u * 0.42)), 0.07 + u * 0.17, WISP, 0.34 * cold * Math.min(1, u * 8) * (1 - u), p.id);
    }
  }
}

/** A line of `n` pieces between two points that jumps `wide` metres to either side. */
function crooked(a: Vec, b: Vec, n: number, wide: number): Vec[] {
  const out: Vec[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const k = i === 0 || i === n ? 0 : wide * (0.4 + 0.6 * Math.sin(u * Math.PI));
    out.push(v3(a.x + (b.x - a.x) * u + (Math.random() - 0.5) * k, a.y + (b.y - a.y) * u + (Math.random() - 0.5) * k * 0.4, a.z + (b.z - a.z) * u + (Math.random() - 0.5) * k));
  }
  return out;
}
