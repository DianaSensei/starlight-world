import { add, BUILDINGS, clamp, FOLKS, GROWTH, HOMES, HULLS, MOORED, RESIDENTS, qAxis, qMul, qYaw, rotate, SKY, smoothstep, STRINGS, v3, ZONES, type Building, type Vec } from '@starlight/sim';
import type { LampSpot } from '../gfx/air';
import { PAINT_RGB } from '../gfx/kit';
import { topOf } from '../gfx/material';
import type { Dry } from '../gfx/dry';
import type { Ripples } from '../gfx/ripple';
import { aim } from './aim';
import { band } from './band';
import type { Batches } from './batches';
import { drawBean, room } from './beans';
import { stringKey } from './growth';
import { standing } from './standing';
import type { Street } from './street';
import { outfit, passer } from './wear';

interface Hang {
  at: Vec;
  size: number;
  paint: number;
  /** Story order that lights it. */
  by: string;
  sway: number;
  /** Glow it has before that. */
  ember: number;
  /** Stands on a pole of its own, and only once it is lit. */
  pole?: Vec;
  /** Hangs on a string that is not there before it is lit. */
  late?: boolean;
  /** Hangs below the top of this gate, and is gone together with it. */
  gate?: Building;
  /** Shape of the paper. */
  shape?: number;
  /** How far it is lit, 0..1, once it has been drawn, and the wait before it catches fire. */
  k?: number;
  wait?: number;
}
interface Rope {
  a: Vec;
  b: Vec;
  /** Is there only once this is. */
  by?: string;
}
/** Paper tints the flame inside it. */
export function lampColor(paint: number): [number, number, number] {
  const c = PAINT_RGB[paint] ?? PAINT_RGB[0];
  return [0.35 + 0.65 * c[0], 0.14 + 0.66 * c[1], 0.05 + 0.6 * c[2]];
}
/** Posts are drawn this much taller than their model, so that lanterns hang over heads and out of the view ahead. */
const TALL = 1.32;
/** From so near to the lens on, m, a slender thing gives way to it: a pole gets thinner, a potted tree smaller. Nothing ever stands right before the picture. */
const SLIM: Readonly<Record<string, number>> = { post: 1.1, banner: 1.2, toro: 1.3, scale: 1.1, crane: 1.2, obsidian: 1.5, icecrystal: 1.5, dango: 1.6 };
const SHY: Readonly<Record<string, number>> = { kumquat: 2.7, barrel: 2.1, snowbean: 2.4 };
const SHAPES = ['t_lantern', 't_lantern2', 't_lantern3', 't_lantern4'] as const;
const X = v3(1, 0, 0);
const Y = v3(0, 1, 0);

export function rod(b: Batches, a: Vec, c: Vec, r: number, paint: number, lit: number): void {
  const d = v3(c.x - a.x, c.y - a.y, c.z - a.z);
  const l = Math.hypot(d.x, d.y, d.z);
  if (l < 1e-4) return;
  b.get('fx_rod').add(a, aim(v3(d.x / l, d.y / l, d.z / l)), r, l, r, paint, lit);
}

const ZOETROPES = BUILDINGS.filter((b) => b.kind === 'zoetrope');
const SHADES = BUILDINGS.filter((b) => b.kind === 'table' || b.kind === 'parasol').map((b) => ({ b, at: v3(b.x, b.y + (b.kind === 'table' ? 2.25 : 2.1), b.z), k: 1 }));
const PAGODAS = BUILDINGS.filter((b) => b.kind === 'pagoda');
const DOCKS = BUILDINGS.filter((b) => b.kind === 'dock');
/** Between the two storm lamps on the derrick of the fishing village, where goods from the sea come ashore (`d_dock1`). */
const DERRICK = DOCKS.slice(1, 2).map((d) => add(v3(d.x, d.y, d.z), rotate(qYaw(d.yaw), v3(-2.05, 0.95, -1.6))));
/** Buildings, hanging lanterns and strollers. Lanterns come on as the story moves along. */
export class TownView {
  private readonly hangs: Hang[] = [];
  private readonly ropes: Rope[] = [];
  private wave = 0;
  /** Keeps the sea out of the moored boats. */
  dry: Dry | null = null;
  street: Street | null = null;
  /** Called when a lantern catches fire: where, its paint, and which one of the wave it is. */
  onLight: (at: Vec, paint: number, no: number) => void = () => {};

  constructor() {
    const post = (b: Building): Vec => v3(b.x + Math.cos(b.yaw) * 0.7, b.y + 3.36 * TALL - 0.64, b.z - Math.sin(b.yaw) * 0.7);
    const posts = (pad: string): Building[] => BUILDINGS.filter((b) => b.kind === 'post' && b.pad === pad);
    const single = (pad: string, by: string): void => posts(pad).forEach((b, i) => this.hangs.push({ at: post(b), size: 0.92, paint: b.paint || 3, by, sway: i, ember: 0.5 }));
    single('home', 'first');
    single('market', 'cart');
    single('road', 'pho');
    single('hill', 'wind');
    single('village', 'boat');
    single('forge', 'cream');
    single('frost', 'ghost');
    single('sky', 'eggs');
    const top = (b: Building): Vec => v3(b.x, b.y + 3.35 * TALL, b.z);
    const at = (pad: string, i: number): Vec => top(posts(pad)[i]);
    this.rope(at('home', 0), v3(-84, 6.4, 23), 9, 'first', 3);
    this.rope(at('home', 1), at('home', 3), 8, 'first', 1);
    this.rope(at('home', 2), v3(-90, 6.6, 35), 6, 'heavy', 8);
    this.rope(at('home', 2), at('home', 3), 8, 'heavy', 3);
    this.rope(at('market', 0), at('market', 1), 8, 'cart', 1);
    this.rope(at('market', 2), at('market', 3), 8, 'cart', 3);
    this.rope(at('market', 0), at('market', 3), 11, 'lamps', 6);
    this.rope(at('market', 1), at('market', 2), 11, 'lamps', 8);
    this.rope(at('market', 0), at('market', 2), 8, 'lamps', 3);
    this.rope(at('market', 1), at('market', 3), 8, 'lamps', 7);
    this.rope(at('market', 4), at('market', 5), 6, 'bridge', 3);
    this.rope(at('market', 4), at('market', 0), 7, 'cart', 8);
    this.rope(at('market', 5), at('market', 1), 7, 'cart', 6);
    this.rope(at('village', 0), at('village', 1), 8, 'boat', 2);
    this.rope(at('village', 0), v3(134, 4.9, 64), 8, 'boat', 3);
    this.rope(at('village', 1), v3(131, 4.9, 83), 7, 'boat', 8);
    this.rope(at('hill', 0), at('hill', 1), 7, 'wind', 9);
    this.rope(at('frost', 0), at('frost', 1), 7, 'ghost', 7);
    this.rope(at('forge', 0), at('forge', 1), 7, 'cream', 6);
    for (let i = 0; i < 6; i++) this.rope(at('sky', i), at('sky', (i + 1) % 6), 6, i % 2 ? 'eggs' : 'great', 1 + i);
    // Lanterns in the old tree: the first light of the market.
    const tree = BUILDINGS.find((b) => b.kind === 'banyan');
    if (tree)
      for (let i = 0; i < 12; i++) {
        const a = i * 2.4;
        const r = 1.7 + (i % 4) * 0.62;
        const y = 3.15 + (i % 3) * 0.5;
        const at = v3(tree.x + Math.cos(a) * r, tree.y + y, tree.z + Math.sin(a) * r);
        this.ropes.push({ a: v3(at.x, tree.y + 4.7, at.z), b: v3(at.x, at.y + 0.36, at.z) });
        this.hangs.push({ at, size: 0.72 + (i % 2) * 0.2, paint: [3, 1, 6, 8][i % 4], by: 'cart', sway: i, ember: 0.7, shape: i % 4 });
      }
    for (const b of BUILDINGS)
      if (b.kind === 'gate') {
        const by = b.pad === 'home' ? 'bridge' : b.x < 0 ? 'bridge' : 'pho';
        for (const s of [-1.35, 1.35]) this.hangs.push({ at: v3(b.x + Math.cos(b.yaw) * s, b.y + 2.62, b.z - Math.sin(b.yaw) * s), size: 0.9, paint: 1, by, sway: s, ember: 0.45, gate: b });
      } else if (b.kind === 'stall') for (const s of [-0.8, 0.8]) this.hangs.push({ at: v3(b.x + Math.cos(b.yaw) * s + Math.sin(b.yaw) * 1.1, b.y + 2.35, b.z - Math.sin(b.yaw) * s + Math.cos(b.yaw) * 1.1), size: 0.6, paint: b.paint, by: 'bridge', sway: s + b.x, ember: 0 });
    STRINGS.forEach((s, i) => this.rope(top(GROWTH[s.a]), top(GROWTH[s.b]), Math.round(Math.hypot(GROWTH[s.a].x - GROWTH[s.b].x, GROWTH[s.a].z - GROWTH[s.b].z) / 1.5), stringKey(i), 1 + (i % 8), true));
    this.pals();
  }

  /** A lantern that a best friend puts up: by their door, or beside the place where they always stand. */
  private pals(): void {
    const homes = [0, 0, 0, 0];
    FOLKS.forEach((p, no) => {
      const r = RESIDENTS.find((x) => x.name === p.name);
      const h = r && HOMES[r.home];
      const [o, x, z] = h ? [h, homes[r.home]++ ? -1.15 : 1.05, 3.1] : [p, -1.15, -0.35];
      const foot = v3(o.x + Math.cos(o.yaw) * x + Math.sin(o.yaw) * z, h ? 2.95 : p.y, o.z - Math.sin(o.yaw) * x + Math.cos(o.yaw) * z);
      this.hangs.push({ at: v3(foot.x, foot.y + 1.86, foot.z), size: 0.78, paint: p.color, by: `pal${no}`, sway: no, ember: 0, shape: no % 4, pole: foot });
    });
  }

  /** Parasols fold while they are in the way of the lens, and open again behind it. */
  private shades(b: Batches, dt: number, eye: Vec, me: Vec | undefined): void {
    for (const s of SHADES) {
      const e = v3(eye.x - s.at.x, (eye.y - s.at.y) * 2.4, eye.z - s.at.z);
      const w = me ? v3(me.x - eye.x, (me.y + 0.4 - eye.y) * 2.4, me.z - eye.z) : v3();
      // How near the view of the bean passes by the cloth, which is flat: heights count for more.
      const u = clamp(-(e.x * w.x + e.y * w.y + e.z * w.z) / (w.x * w.x + w.y * w.y + w.z * w.z || 1), 0, 1);
      const open = smoothstep(1.35, 1.9, Math.hypot(e.x + w.x * u, e.y + w.y * u, e.z + w.z * u));
      s.k += (open - s.k) * Math.min(1, dt * 9);
      const wide = 0.13 + 0.87 * s.k;
      b.lay(`t_${s.b.kind}_shade`, v3(s.b.x, s.b.y - 0.1 * (1 - s.k), s.b.z), qYaw(s.b.yaw), wide, 1, wide, s.b.paint, 1);
    }
  }

  /** Moored boats ride the waves, light ones livelier than heavy ones. A basket boat turns slowly on its line. */
  private boats(b: Batches, time: number, night: number, wake: Ripples | null, spots: LampSpot[]): void {
    MOORED.forEach((m, i) => {
      const t = time * (m.kind === 'thung' ? 1.25 : m.kind === 'sampan' ? 0.7 : 0.9) + i * 2;
      const k = m.kind === 'thung' ? 1.7 : m.kind === 'sampan' ? 0.6 : 1;
      const at = v3(m.x, -0.12 + 0.05 * Math.sin(t), m.z);
      const yaw = m.yaw + (m.kind === 'thung' ? 0.5 * Math.sin(t * 0.13) : 0.04 * Math.sin(t * 0.4));
      const q = qMul(qYaw(yaw), qMul(qAxis(X, 0.03 * k * Math.sin(t * 1.1)), qAxis(v3(0, 0, 1), 0.05 * k * Math.sin(t * 0.8))));
      b.lay(`t_${m.kind}`, at, q, 1.15, 1.15, 1.15, m.paint, 1);
      this.dry?.over(i, `t_${m.kind}_lid`, at, q, 1.15);
      // Two boxes, one longer and one wider, are near enough to a hull.
      const [w, l] = HULLS[m.kind];
      wake?.box(at, q, w * 0.55, 0.4, l * 0.75);
      wake?.box(at, q, w * 0.83, 0.4, l * 0.43);
      if (m.kind !== 'thung' && night > 0.1) {
        const o = rotate(q, m.kind === 'boat' ? v3(0, 1.18, 2.4) : v3(-0.34, 0.62, 1.56));
        spots.push({ x: at.x + o.x, y: at.y + o.y, z: at.z + o.z, k: 0.4 * night, r: 5, halo: 0.5 });
      }
    });
  }

  private rope(a: Vec, b: Vec, n: number, by: string, paint: number, late = false): void {
    const sag = Math.hypot(b.x - a.x, b.z - a.z) * 0.032 + 0.1;
    let last = a;
    for (let i = 1; i <= n + 1; i++) {
      const t = i / (n + 1);
      const p = v3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t), a.z + (b.z - a.z) * t);
      this.ropes.push({ a: last, b: p, by: late ? by : undefined });
      if (i <= n) this.hangs.push({ at: v3(p.x, p.y - 0.54, p.z), size: 0.82, paint: i % 2 ? paint : 3, by, sway: i * 0.7, ember: 0, shape: (i * 3 + n) % 4, late });
      last = p;
    }
  }

  /** Things that never move: filled once, and again when something has been put up. `lit`: the strings that hang. */
  still(b: Batches, lit: readonly string[], more: () => void): void {
    b.begin();
    for (const x of standing.list) {
      const n = `t_${x.kind}`;
      if (b.has(n) && (x.kind in SLIM || x.kind in SHY)) Object.assign(b.get(n), { shy: SLIM[x.kind] ?? SHY[x.kind], slim: x.kind in SLIM });
      if (b.has(n)) b.lay(n, v3(x.x, x.y, x.z), qYaw(x.yaw), 1, x.kind === 'post' ? TALL : 1, 1, x.kind === 'zoetrope' ? 3 : x.paint, x.kind === 'zoetrope' ? 1.9 : 1);
    }
    for (const r of this.ropes) if (!r.by || lit.includes(r.by)) rod(b, r.a, r.b, 0.012, 10, 0);
    more();
    b.end();
  }

  /** Paper lanterns that drift up all night once the great lantern burns. */
  private skyLanterns(b: Batches, time: number, night: number): void {
    const top = 85;
    for (let i = 0; i < 130; i++) {
      const r = (k: number): number => {
        const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
        return v - Math.floor(v);
      };
      const h = (time * (0.7 + r(1) * 0.6) + r(2) * top) % top;
      const size = (1 + r(3) * 0.7) * night * Math.min(1, h / 5) * Math.min(1, (top - h) / 14);
      if (size < 0.03) continue;
      const at = v3(-105 + r(4) * 240 + h * 0.22 + Math.sin(time * 0.3 + i) * 1.4, h + 1, -125 + r(5) * 215 + h * 0.16 + Math.cos(time * 0.27 + i) * 1.4);
      b.lay('t_lantern', at, qAxis(X, Math.sin(time * 0.8 + i) * 0.08), size, size * 1.15, size, i % 5 === 0 ? 1 : i % 7 === 0 ? 8 : 3, 0.95 + 0.1 * Math.sin(time * 5 + i));
    }
  }

  /** Another town is shown: its lanterns simply are as they are. */
  forget(): void {
    for (const h of this.hangs) h.k = undefined;
    this.street?.forget();
  }
  /** Lanterns of a finished order light up one after another, starting with the nearest. */
  private light(done: readonly string[], dt: number, eye: Vec): void {
    const great = done.includes('great');
    const next: Hang[] = [];
    for (const h of this.hangs) {
      const on = (great && !h.pole && !h.late) || done.includes(h.by);
      if (h.k === undefined || !on) {
        h.k = on ? 1 : 0;
        h.wait = undefined;
      } else if (h.k === 0 && h.wait === undefined) next.push(h);
    }
    const far = (h: Hang): number => Math.hypot(h.at.x - eye.x, h.at.z - eye.z);
    if (next.length) this.wave = 0;
    next.sort((a, b) => far(a) - far(b)).forEach((h, i) => (h.wait = 1.1 + i * Math.min(0.17, 7 / next.length)));
    for (const h of this.hangs) {
      if (h.wait === undefined || h.k === 1) continue;
      const was = h.wait;
      h.wait -= dt;
      if (h.wait > 0) continue;
      if (was > 0) this.onLight(h.at, h.paint, this.wave++);
      h.k = Math.min(1, h.k! + dt * 1.8);
    }
  }

  /** Hearts of the great lantern that have come up to it, 0..3. */
  hearts = 0;
  draw(b: Batches, done: readonly string[], dt: number, time: number, night: number, eye: Vec, me: Vec | undefined, spots: LampSpot[], wake: Ripples | null, cheer: (at: Vec) => boolean, wet: boolean, cold: boolean): void {
    if (done.includes('great') && night > 0.02) this.skyLanterns(b, time, night);
    this.boats(b, time, night, wake, spots);
    this.shades(b, dt, eye, me);
    this.light(done, dt, eye);
    this.street?.draw(b, done, dt, time, night, eye, me, spots);
    for (const h of this.hangs) {
      const k = h.k ?? 0;
      if (h.late && !k) continue;
      if (h.pole) {
        if (!k) continue;
        rod(b, h.pole, v3(h.pole.x, h.pole.y + 1.95 * Math.min(1, k * 3), h.pole.z), 0.03, 0, 0);
      }
      const a = Math.sin(time * 1.3 + h.sway * 2.1) * 0.09;
      const q = qMul(qAxis(X, a), qAxis(v3(0, 0, 1), Math.cos(time * 1.1 + h.sway) * 0.07));
      const on = Math.max(h.ember, k);
      // It flares and swells for a moment when it catches fire.
      const flare = k > 0 && k < 1 ? Math.sin(k * Math.PI) : 0;
      const drum = band.glow(h.at, time);
      const lit = 0.03 + on * (0.95 + 0.05 * Math.sin(time * 9 + h.sway * 5)) + flare * 0.9 + drum * (0.45 + 0.55 * on);
      const s = h.size * (1 + flare * 0.16 + drum * 0.09) * room(v3(h.at.x, h.at.y - 0.3, h.at.z), eye, me) * (h.gate ? topOf(h.gate, eye) : 1);
      if (s > 0.02) b.lay(SHAPES[h.shape ?? 0], h.at, q, s, s, s, h.paint, lit);
      if (on > 0.05) spots.push({ x: h.at.x, y: h.at.y - 0.3, z: h.at.z, k: on * h.size * h.size * (1 + drum * 0.8), c: lampColor(h.paint), r: 6 + 6 * h.size, halo: 0.9 * h.size * on, up: 0.3 });
    }
    // Each heart that has come up warms it a little.
    const great = done.includes('great') ? 1 : 0.02 + 0.1 * this.hearts;
    b.lay('t_greatlamp.paper', v3(SKY.x, SKY.h, SKY.z - 6), qAxis(Y, great > 0.5 ? time * 0.12 : 0), 1, 1, 1, 3, great * (1.35 + night * 0.9));
    if (great > 0.5) spots.push({ x: SKY.x, y: SKY.h + 4, z: SKY.z - 6, k: 2 + night * 2, r: 26, halo: 4.6 });
    for (const z of ZOETROPES) {
      const near = Math.hypot(z.x - eye.x, z.z - eye.z);
      if (near < 120) b.get('t_shadows').add(v3(z.x, z.y, z.z), qYaw(z.yaw + time * 0.35), 1, 1, 1);
      spots.push({ x: z.x, y: z.y + 1.4, z: z.z, k: 1.5, r: 13, halo: 1.9 });
    }
    for (const p of PAGODAS) spots.push({ x: p.x, y: p.y + 1.6, z: p.z, k: 0.9, r: 9, halo: 1.6 });
    for (const d of DOCKS) {
      if (Math.hypot(d.x - eye.x, d.z - eye.z) > 130) continue;
      // The two small lamps at the ends of a landing stage never go out.
      for (const s of [-6.1, 6.1]) spots.push({ x: d.x + 0.4 * Math.cos(d.yaw), y: d.y + 1.15, z: d.z + s, k: 0.55, r: 6, halo: 0.55 });
    }
    for (const p of DERRICK) if (Math.hypot(p.x - eye.x, p.z - eye.z) < 130) spots.push({ ...p, k: 0.75, r: 7, halo: 0.6 });
    // The square fills up as lanterns return.
    const crowd = Math.min(16, Math.max(0, done.length - 1) * 2);
    for (let i = 0; i < crowd; i++) {
      const lane = 12.5 + (i % 4) * 1.35;
      const dir = i % 2 ? 1 : -1;
      const happy = cheer(ZONES.market) && i % 4 !== 3;
      const stop = (time * 0.05 + i * 0.37) % 1 > 0.72;
      const run = time * 0.9 + i * 11;
      const walked = dir * ((stop ? Math.floor(run / 20) * 20 : run) * 0.09);
      const a = i * 2.4 + (stop ? dir * i : 0) + walked;
      const at = v3(ZONES.market.x + 16 + Math.sin(a) * lane, 3.62, ZONES.market.z - 2 + Math.cos(a) * lane);
      const k = room(at, eye, me);
      if (k < 0.05) continue;
      drawBean(b, { at: v3(at.x, at.y - 0.62 * (1 - k), at.z), face: stop ? a : a + (dir * Math.PI) / 2, speed: stop ? 0 : 1.2, phase: time * 6 + i, grounded: true, color: 1 + (i % 9), hat: wet ? 'h_leaf' : ['h_cone', 'h_cap', 'h_band', 'h_wool'][i % 4], wears: outfit(passer(i), i, wet, cold), time: time + i, emote: happy ? 2 + (i % 2) : stop && i % 3 === 0 ? 3 : 0, glow: 0.8, size: (0.9 + (i % 3) * 0.12) * k });
    }
  }
}
