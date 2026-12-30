import type { Mirror } from '@starlight/net';
import { add, blueprintCost, blueprintLevel, CELL, dist, footing, gridCentre, localRot, PRESETS, turnBlueprint, v3, type Blueprint, type Cell, type Command, type Part, type ResourceNode, type Terrain, type Vec } from '@starlight/sim';
import type { Ghost } from '../view/world';
import type { Foot } from './bridge';
import { lacking, offer } from './cost';
import type { Tip } from './hands';
import { bumps, clutterAt, type Clutter, type Hit } from './pick';
import { Slowly } from './pull';

/** So many cells beside the place that is pointed at a drawing looks for room. */
const ASIDE = 9;
const AROUND = Array.from({ length: (2 * ASIDE + 1) ** 2 }, (_, i) => [(i % (2 * ASIDE + 1)) - ASIDE, Math.floor(i / (2 * ASIDE + 1)) - ASIDE] as const)
  .filter(([x, z]) => (x || z) && Math.hypot(x, z) <= ASIDE);
/** Room further away is as good as room this much nearer to the bean: there it is in sight, and nobody stands in it. */
const AHEAD = 0.35;
/** Ground beside may lie this much lower or higher, and be this uneven below the drawing, m. */
const DROP = 1.5;
const ROUGH = 1;

/** A place for the middle of a drawing, and how much higher the ground is at one end of it than at the other, m. */
interface Site extends Cell {
  rough: number;
}

/** What the hands show and do with a drawing. */
interface Aimed {
  tip: Tip;
  cmd: Command | null;
  ghosts: Ghost[];
}

/** Whether the drawing of that name is what that place is asked for. */
export const meant = (foot: Foot | null, name: string): boolean => !!foot?.plan && PRESETS[foot.plan].name === name;
/** Within so many metres of a place where only the very spot will do, that drawing goes up there or not at all. */
const ROUND = 20;
/** Why the drawing that is asked for may not go up where it is pointed at: it would be of no use there, and nobody would know why. */
export function astray(foot: Foot | null, name: string, hit: Hit | null, me: Vec, reach: number): string | undefined {
  if (!foot || !hit || !meant(foot, name)) return;
  const fine = foot.wet ? hit.t === 'ground' && hit.water : !foot.exact || dist(hit.at, foot) > ROUND;
  if (fine) return;
  if (dist(me, foot) > reach) return 'Còn xa nhãn vàng, lại gần rồi dựng';
  return foot.wet ? 'Phải dựng dưới nước, chỗ có nhãn vàng' : 'Phải dựng đúng chỗ có nhãn vàng';
}
/** A drawing in the hands. It goes up where it is pointed at, or as near to that as there is room for it; where only the very place will do, it waits until that is free. */
export class Planning {
  private turned: { plan: Blueprint; yaw: number; out: Blueprint; r: number } | null = null;
  private readonly room = new Slowly<Cell | null>();
  /** Where it had room a moment ago. */
  private last: Cell | null = null;
  /** Goes up whenever what was found is of no use any more. */
  private round = 0;

  constructor(private readonly m: Mirror, private readonly nodes: () => readonly ResourceNode[], private readonly terrain: Terrain) {}

  aim(plan: Blueprint, yaw: number, hit: Hit | null, lift: number, exact = false, stray?: string): Aimed {
    const { m, terrain } = this;
    const tip: Tip = { title: plan.name, lines: [], keys: [['Chuột trái', 'Dựng'], ...(exact ? [] : [['R', 'Xoay'] as [string, string]]), ['Lăn chuột', 'Nâng, hạ'], ['Chuột phải', 'Thôi']] };
    if (!hit) {
      tip.lines.push('Nhìn xuống chỗ trống để dựng.');
      return { tip, cmd: null, ghosts: [] };
    }
    if (this.turned?.plan !== plan || this.turned.yaw !== yaw) {
      const out = turnBlueprint(plan, yaw);
      this.turned = { plan, yaw, out, r: Math.max(...out.parts.map((p) => Math.hypot(p.x, p.z) + 1)) * CELL };
      this.last = null;
      this.round++;
    }
    const { out: b, r } = this.turned;
    const [gx, gz] = [Math.floor(hit.at.x / CELL), Math.floor(hit.at.z / CELL)];
    const clutter = clutterAt(m, this.nodes(), hit.at, r + ASIDE * CELL);
    const stops = (at: Cell): string | undefined => this.stops(b, clutter, at);
    const here = this.site(b, hit, lift, gx, gz);
    let at: Cell = here;
    if (!stops(here)) this.last = here;
    else if (!exact) {
      const key = `${gx},${Math.round(hit.at.y / CELL)},${gz}:${hit.t}:${lift}:${m.cons.size}:${this.round}`;
      const found = this.room.ask(key, () => this.look(b, clutter, hit, lift, here));
      const free = (c: Cell | null | undefined): c is Cell => !!c && Math.hypot(c.x - gx, c.z - gz) <= ASIDE + 1 && !stops(c);
      if (free(found)) at = this.last = found;
      else {
        // While it looks, what it had before will do; and what somebody has walked into since has to be found again.
        if (found) this.round++;
        if (found !== null && free(this.last)) at = this.last;
      }
    }
    const cost = blueprintCost(b);
    const lvl = blueprintLevel(b);
    // Said before what it costs: nobody buys the parts of a boat and then finds it on the square.
    let bad = stray ?? (!m.town?.sandbox && lvl > (m.town?.level ?? 1) ? `Cần cấp ${lvl}` : lacking(m, cost));
    const o = gridCentre(at.x, at.y, at.z);
    bad ??= footing(terrain, b, o);
    const all = !bad;
    const ghosts = b.parts.map((p): Ghost => {
      const c = add(o, v3(p.x * CELL, p.y * CELL, p.z * CELL));
      // Only the parts in the way turn red, so one sees which side to move.
      const stop = all ? bumps(clutter, c) : undefined;
      bad ??= stop;
      return { model: p.kind, p: c, q: localRot(p as Part), ok: all && !stop, paint: p.paint };
    });
    tip.bad = bad;
    if (bad?.startsWith('Thiếu')) offer(m, tip, cost);
    if (at !== here && !bad) tip.lines.push('Dời sang chỗ trống gần nhất');
    return { tip, ghosts, cmd: bad ? null : { c: 'stamp', plan, x: at.x, y: at.y, z: at.z, yaw } };
  }

  /** Where the drawing would stand with its middle over that cell. `aside`: next to the part that is pointed at and not on top of it. */
  private site(b: Blueprint, hit: Hit, lift: number, x: number, z: number, aside = false): Site {
    const { terrain } = this;
    const on = hit.t === 'part' && !aside;
    const top = hit.at.y + 1;
    const wet = hit.t === 'ground' && hit.water;
    let [lo, hi] = [Infinity, -Infinity];
    for (const p of b.parts) if (p.y === 0) {
      const y = terrain.ground((x + p.x + 0.5) * CELL, top, (z + p.z + 0.5) * CELL);
      [lo, hi] = [Math.min(lo, y), Math.max(hi, y)];
    }
    const h = Math.max(hi, wet ? 0 : on ? hit.at.y : terrain.ground((x + 0.5) * CELL, top, (z + 0.5) * CELL));
    const flush = b.parts.some((p) => p.y === 0 && p.kind === 'foundation');
    return { x, y: Math.ceil((h - 0.12) / CELL) - (flush ? 1 : 0) + lift + (on ? 1 : 0), z, rough: h - lo };
  }
  /** Why it cannot stand there. */
  private stops(b: Blueprint, clutter: Clutter, at: Cell): string | undefined {
    const o = gridCentre(at.x, at.y, at.z);
    const sunk = footing(this.terrain, b, o);
    if (sunk) return sunk;
    for (const p of b.parts) {
      const stop = bumps(clutter, add(o, v3(p.x * CELL, p.y * CELL, p.z * CELL)));
      if (stop) return stop;
    }
  }
  /** The nearest place with room for it, a few each picture. */
  private *look(b: Blueprint, clutter: Clutter, hit: Hit, lift: number, here: Site): Generator<void, Cell | null> {
    const wet = hit.t === 'ground' && hit.water;
    const me = this.m.players.get(this.m.you)?.track.p ?? hit.at;
    const [dx, dz] = [hit.at.x - me.x, hit.at.z - me.z];
    const far = Math.hypot(dx, dz) || 1;
    // On top of a part or of goods, what counts is the ground they stand on.
    const under = this.terrain.ground(hit.at.x, hit.at.y + 1, hit.at.z);
    const cost = ([x, z]: readonly [number, number]): number => Math.hypot(x, z) - (AHEAD * (x * dx + z * dz)) / far;
    for (const [x, z] of [...AROUND].sort((p, q) => cost(p) - cost(q))) {
      yield;
      const c = this.site(b, hit, lift, here.x + x, here.z + z, true);
      // Not down in the water, up on a roof or half over an edge, unless that is where it is pointed at.
      const level = this.terrain.ground((c.x + 0.5) * CELL, hit.at.y + 1, (c.z + 0.5) * CELL);
      if (!wet && (level < 0 || Math.min(Math.abs(level - hit.at.y), Math.abs(level - under)) > DROP || c.rough > Math.max(ROUGH, here.rough))) continue;
      if (!this.stops(b, clutter, c)) return { x: c.x, y: c.y, z: c.z };
    }
    return null;
  }
}
