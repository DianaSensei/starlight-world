/**
 * Fills the regions east and south of the village from content/world.json:
 * paints their ground, lays the trails and ponds, and scatters trees, rocks,
 * ore, herbs and dead trees in groves (smooth noise, so they clump instead of
 * sprinkling). The same map for every player: the seed is fixed.
 */
import type { Prop, PropKind } from './world';
import { mulberry32 } from '../rng';
import type { Ground } from './world';
import { CONTENT } from '@starlight/content/content';
import type { RegionDef, WorldRules } from '@starlight/content/content';
import { decorTiles } from './decorData';
import { SCENES } from './scenes';

const SEED = 20240611;
const mulberry = mulberry32;

/** Smooth 2-D value noise in [0, 1]. */
function noise(seed: number) {
  const h = (x: number, y: number) => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + seed;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const sm = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = sm(x - xi);
    const fy = sm(y - yi);
    const a = h(xi, yi);
    const b = h(xi + 1, yi);
    const c = h(xi, yi + 1);
    const d = h(xi + 1, yi + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

const inRect = (x: number, y: number, r: [number, number, number, number]) => x >= r[0] && y >= r[1] && x <= r[2] && y <= r[3];

/**
 * The corners a pond loses so it does not read as a rectangle. The top-left one stays: it is the pond's
 * node spot (where its fish stock is kept).
 */
export function roundedOff(p: { x0: number; y0: number; w: number; h: number }, x: number, y: number): boolean {
  if (p.w < 4 || p.h < 3) return false;
  const dx = Math.min(x - p.x0, p.x0 + p.w - 1 - x);
  const dy = Math.min(y - p.y0, p.y0 + p.h - 1 - y);
  if (x === p.x0 && y === p.y0) return false;
  return dx + dy < (p.w >= 7 && p.h >= 6 ? 2 : 1);
}

export interface Generated {
  /** Region id per tile (index y * width + x), or '' outside any region. */
  regionAt: string[];
  ponds: { id: string; x0: number; y0: number; w: number; h: number }[];
}

/** A smooth sideways push, `amp` tiles at most on each axis: what turns ruled lines into natural ones. */
function bender(seed: number, amp: number, wave: number) {
  const nx = noise(seed);
  const ny = noise(seed ^ 0x5bd1e995);
  return (x: number, y: number): [number, number] => [(nx(x / wave, y / wave) - 0.5) * 2 * amp, (ny(x / wave, y / wave) - 0.5) * 2 * amp];
}

/** Steps from the nearest anchor tile (8 ways), for letting the trails bend only well away from placed things. */
function distanceFrom(width: number, height: number, anchors: Set<string>): Int16Array {
  const dist = new Int16Array(width * height).fill(999);
  let front: number[] = [];
  for (const k of anchors) {
    const [x, y] = k.split(',').map(Number);
    if (x >= 0 && y >= 0 && x < width && y < height) (dist[y * width + x] = 0, front.push(y * width + x));
  }
  for (let d = 1; front.length; d++) {
    const next: number[] = [];
    for (const i of front) {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = (i % width) + dx;
        const y = Math.floor(i / width) + dy;
        if (x < 0 || y < 0 || x >= width || y >= height || dist[y * width + x] <= d) continue;
        dist[y * width + x] = d;
        next.push(y * width + x);
      }
    }
    front = next;
  }
  return dist;
}

export function generateRegions(ground: Ground[][], props: Prop[], rules: WorldRules): Generated {
  const clear = [...(rules.landmarks ?? []).map((l) => ({ x: l.center[0], y: l.center[1], r: l.clear })), ...SCENES.map((s) => ({ x: s.x, y: s.y, r: s.clear }))];
  const { width, height } = rules;
  const rnd = mulberry(SEED);
  const n1 = noise(SEED);
  const regionAt: string[] = new Array(width * height).fill('');
  /** Dirt that is only a patch of a region's mix: it must not count as a trail when checking reachability. */
  const dirtPatch = new Set<string>();
  /** The ground each region paints inside its own rectangle, before its borders are bent. */
  const own: (Ground | undefined)[] = new Array(width * height);
  for (const r of rules.regions) {
    for (let y = r.area[1]; y <= r.area[3]; y++) for (let x = r.area[0]; x <= r.area[2]; x++) {
      own[y * width + x] = r.ground as Ground;
      regionAt[y * width + x] = r.id;
    }
    // Patches of other ground make the region read as a landscape, not one flat colour.
    (r.mix ?? []).forEach((m, i) => {
      for (let y = r.area[1]; y <= r.area[3]; y++) for (let x = r.area[0]; x <= r.area[2]; x++) {
        if (own[y * width + x] === r.ground && n1(x / m.scale + i * 17.3, y / m.scale + i * 31.7) > 1 - m.share) own[y * width + x] = m.ground as Ground;
      }
    });
  }
  // The empty meadow south of the village takes part too, so the orchard's top edge is not ruled.
  for (let y = 40; y < 72; y++) for (let x = 0; x < 26; x++) own[y * width + x] ??= 'grass';
  // Where two regions meet, the line between their grounds wanders. Only the look bends: `regionAt` keeps the rectangles the rules use.
  const coast = bender(SEED ^ 0x1234, 6, 11);
  const ragged = bender(SEED ^ 0x4321, 2, 3.5);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!own[y * width + x]) continue;
    const [ax, ay] = coast(x, y);
    const [bx, by] = ragged(x, y);
    const sx = Math.max(0, Math.min(width - 1, Math.round(x + ax + bx)));
    const sy = Math.max(0, Math.min(height - 1, Math.round(y + ay + by)));
    const g = own[sy * width + sx] ?? own[y * width + x]!;
    ground[y][x] = g;
    if (g === 'dirt') dirtPatch.add(`${x},${y}`);
  }
  // Stepped rock massifs: each is one blocking prop; stacked ones make terraces.
  for (const [x, y, w, h, tier] of rules.cliffs ?? []) props.push({ kind: 'cliff', x, y, w, h, tier });
  // The scenes' own trees (the orchard rows): fellable like any other, under ids of their own.
  let planted = 0;
  for (const s of SCENES) for (const [dx, dy] of s.trees ?? []) props.push({ kind: 'tree', x: s.x + dx, y: s.y + dy, w: 1, h: 1, id: `scene-tree-${++planted}` });
  /** Tiles something placed by hand stands on: neither a bent trail nor new water may take them. */
  const kept = new Set<string>();
  const keep = (x0: number, y0: number, w: number, h: number) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) kept.add(`${x},${y}`);
  };
  for (const p of props) keep(p.x, p.y, p.w, p.h);
  for (const t of decorTiles()) keep(t.x, t.y, 1, 1);
  for (const c of clear) keep(Math.round(c.x) - 2, Math.round(c.y) - 2, 5, 5);
  /** New water never comes up to a placed thing: there must stay room to stand beside it. */
  const crowds = (x: number, y: number) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (kept.has(`${x + dx},${y + dy}`)) return true;
    return false;
  };
  /** What holds a trail straight: the placed things, the ponds, the gates, the river and the village. */
  const anchors = new Set(kept);
  const hold = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) anchors.add(`${x},${y}`);
  };
  for (const [x, y, w, h] of rules.ponds) hold(x - 1, y - 1, x + w, y + h);
  for (const g of rules.gates) hold(g.x0, g.y0, g.x1, g.y1);
  hold(26, 0, 29, height - 1);
  hold(0, 0, 29, 35);
  const far = distanceFrom(width, height, anchors);
  // Trails: dirt, one tile wide, meandering where nothing holds them. The push is one field over the whole
  // map, so two trails that crossed still cross.
  const meander = bender(SEED ^ 0x7777, 3.5, 8);
  const trail = new Set<string>();
  const step = (x: number, y: number) => {
    ground[y][x] = 'dirt';
    trail.add(`${x},${y}`);
  };
  for (const [x0, y0, x1, y1] of rules.trails) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 5;
    let last: [number, number] | null = null;
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / (n || 1);
      const y = y0 + ((y1 - y0) * i) / (n || 1);
      const slack = Math.max(0, Math.min(1, (far[Math.round(y) * width + Math.round(x)] - 1) / 4));
      const [ax, ay] = meander(x, y);
      let tx = Math.max(0, Math.min(width - 1, Math.round(x + ax * slack)));
      let ty = Math.max(0, Math.min(height - 1, Math.round(y + ay * slack)));
      if (kept.has(`${tx},${ty}`)) (tx = Math.round(x), ty = Math.round(y));
      // Walkers and the eye both need tiles that share a side, so fill the corner of every diagonal step.
      while (last && (last[0] !== tx || last[1] !== ty)) {
        if (last[0] !== tx) last = [last[0] + Math.sign(tx - last[0]), last[1]];
        else last = [last[0], last[1] + Math.sign(ty - last[1])];
        step(last[0], last[1]);
      }
      if (!last) (last = [tx, ty], step(tx, ty));
    }
  }
  // The main river (x 26-29) runs the whole height and is not painted over by regions or trails;
  // the southern bridge (rows 95-97, behind its own gate) is the one way across down there.
  for (let y = 0; y < height; y++) for (let x = 26; x <= 29; x++) if (ground[y][x] !== 'bridge') ground[y][x] = y >= 95 && y <= 97 ? 'bridge' : 'water';
  /** Water other than the main bed: generated props keep a bank's width from it. */
  const water = new Set<string>();
  const flood = (x: number, y: number) => {
    ground[y][x] = 'water';
    water.add(`${x},${y}`);
  };
  // A pond's fishing spot is its top-left tile: a stream or the river's bank that runs past the pond leaves dry land up-left of it.
  const landing = (x: number, y: number) => rules.ponds.some(([px, py]) => x >= px - 2 && x <= px && y >= py - 2 && y <= py);
  // Its banks wander a few tiles (the east one into the wilds, the west one south of the village), away from both bridges.
  const bank = noise(SEED ^ 0x2468);
  for (let y = 0; y < height; y++) {
    if ((y >= 8 && y <= 16) || (y >= 93 && y <= 99)) continue;
    const east = bank(y / 6, 0.5);
    for (let x = 30; x <= (east > 0.68 ? 31 : east > 0.42 ? 30 : 29); x++) {
      if (crowds(x, y) || landing(x, y) || trail.has(`${x},${y}`)) break;
      flood(x, y);
    }
    const west = bank(y / 5, 9.5);
    if (y >= 40) for (let x = 25; x >= (west > 0.68 ? 23 : west > 0.45 ? 24 : west > 0.3 ? 25 : 26); x--) {
      if (crowds(x, y) || landing(x, y) || trail.has(`${x},${y}`)) break;
      flood(x, y);
    }
  }
  // Streams: each follows its line, swaying and swelling, and fills what is not taken. Where a trail or the south road
  // meets one there is a plank bridge, two tiles wide.
  const sway = bender(SEED ^ 0x5151, 2.2, 7);
  const swell = noise(SEED ^ 0x6262);
  const road = (x: number, y: number) => x >= 11 && x <= 13 && y > 30;
  const crossed = (x: number, y: number) =>
    road(x, y) || trail.has(`${x},${y}`) || trail.has(`${x},${y - 1}`) || trail.has(`${x - 1},${y}`) || (rules.crossings ?? []).some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
  // A stream runs up to the black thorns and under them (nobody needs room to stand beside a thorn).
  const thorn = (x: number, y: number) => x === 39 && y < 40;
  const crowdsStream = (x: number, y: number) => {
    if (kept.has(`${x},${y}`)) return true;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (kept.has(`${x + dx},${y + dy}`) && !thorn(x + dx, y + dy)) return true;
    return false;
  };
  for (const r of rules.rivers ?? []) {
    for (let k = 1; k < r.path.length; k++) {
      const [ax, ay] = r.path[k - 1];
      const [bx, by] = r.path[k];
      const n = Math.ceil(Math.hypot(bx - ax, by - ay) * 3);
      for (let i = 0; i <= n; i++) {
        const lx = ax + ((bx - ax) * i) / n;
        const ly = ay + ((by - ay) * i) / n;
        const [dx, dy] = sway(lx, ly);
        const cx = lx + dx;
        const cy = ly + dy;
        const half = r.width / 2 + (swell(lx / 4, ly / 4) - 0.5) * 1.6;
        for (let y = Math.floor(cy - half); y <= Math.ceil(cy + half); y++) {
          for (let x = Math.floor(cx - half); x <= Math.ceil(cx + half); x++) {
            if (x < 0 || y < 0 || x >= width || y >= height || Math.hypot(x - cx, y - cy) > half) continue;
            if ((x <= 25 && y <= 35) || ground[y][x] === 'bridge' || crowdsStream(x, y) || landing(x, y)) continue;
            if (crossed(x, y)) ground[y][x] = 'bridge';
            else flood(x, y);
          }
        }
      }
    }
  }
  // Ponds.
  const ponds: Generated['ponds'] = [];
  const shore = noise(SEED ^ 0x1357);
  rules.ponds.forEach(([x, y, w, h], i) => {
    const pour = (tx: number, ty: number) => {
      if (ground[ty][tx] !== 'bridge') flood(tx, ty);
    };
    for (let ty = y; ty < y + h; ty++) for (let tx = x; tx < x + w; tx++) if (!roundedOff({ x0: x, y0: y, w, h }, tx, ty)) pour(tx, ty);
    // Bulges into the ring around it, so the shore is not a ruled line.
    for (let ty = y - 1; ty <= y + h; ty++) for (let tx = x - 1; tx <= x + w; tx++) {
      const side = tx >= x && tx < x + w;
      const end = ty >= y && ty < y + h;
      if (side === end || tx < 0 || ty < 0 || tx >= width || ty >= height) continue; // inside, or a diagonal corner
      if (shore(tx / 2.2, ty / 2.2) > 0.56 && !crowds(tx, ty) && !landing(tx, ty) && !trail.has(`${tx},${ty}`)) pour(tx, ty);
    }
    ponds.push({ id: `pond-${i + 2}`, x0: x, y0: y, w, h });
  });
  // Keep trails and their shoulders, water and its bank, and existing props clear.
  const occupied = new Set<string>();
  for (const p of props) for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) occupied.add(`${x},${y}`);
  // Where a resident stands (home, work, market) and the tiles around it stay clear: a generated tree or rock there would wall them in.
  for (const r of CONTENT.residents) {
    for (const [px, py] of [r.places.home, r.places.work, r.places.market]) {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) occupied.add(`${Math.round(px) + dx},${Math.round(py) + dy}`);
    }
  }
  const nearTrail = (x: number, y: number) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (trail.has(`${x + dx},${y + dy}`)) return true;
    return false;
  };
  const nearWater = (x: number, y: number) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (water.has(`${x + dx},${y + dy}`)) return true;
    return false;
  };
  const counters: Record<string, number> = {};
  const add = (kind: PropKind, x: number, y: number, ids: string | null) => {
    const id = ids ? `${ids}-g${(counters[ids] = (counters[ids] ?? 0) + 1)}` : undefined;
    props.push({ kind, x, y, w: 1, h: 1, ...(id ? { id } : {}) });
    occupied.add(`${x},${y}`);
  };
  const GATE_ROW = (x: number, y: number) => y >= 10 && y <= 14 && x >= 26 && x <= 40;
  // Resources come in stands, outcrops and patches with open ground between them. Each kind has its own
  // smooth field; a region's `density` is still its share of tiles, only gathered where the field is high.
  const KINDS = ['tree', 'rock', 'ore', 'herb', 'wheat', 'dead'] as const;
  const WAVE = { tree: 7, rock: 5, ore: 4, herb: 5, wheat: 6, dead: 6 };
  const fields = KINDS.map((k, i) => {
    const n = noise(SEED + 101 * (i + 1));
    return (x: number, y: number) => {
      const t = Math.max(0, Math.min(1, (n(x / WAVE[k], y / WAVE[k]) - 0.52) / 0.22));
      return 0.06 + t * t * (3 - 2 * t);
    };
  });
  const free = (x: number, y: number) =>
    !(ground[y][x] === 'water' || ground[y][x] === 'bridge' || occupied.has(`${x},${y}`) || trail.has(`${x},${y}`) || water.has(`${x},${y}`) || nearTrail(x, y) || nearWater(x, y) || GATE_ROW(x, y))
    && x !== 39 // the thorn wall's line
    && !clear.some((c) => Math.hypot(x - c.x, y - c.y) <= c.r); // around a landmark or a scene
  for (const r of rules.regions as RegionDef[]) {
    const d = r.density;
    // Stands lose more to the walled-in check below than an even sprinkle would; these make up for it,
    // so the map holds about as much wood, stone and ore as the densities say.
    const share = [(d.tree + d.decor) * 1.62, d.rock * 1.4, d.ore * 0.85, d.herb * 1.32, (d.wheat ?? 0) * 4, d.dead * 1.25];
    const spots: [number, number][] = [];
    for (let y = r.area[1]; y <= r.area[3]; y++) for (let x = r.area[0]; x <= r.area[2]; x++) {
      if (!(r.skip && inRect(x, y, r.skip)) && free(x, y)) spots.push([x, y]);
    }
    const mean = fields.map((f) => spots.reduce((a, [x, y]) => a + f(x, y), 0) / Math.max(1, spots.length));
    for (const [x, y] of spots) {
      const roll = rnd();
      let acc = 0;
      // Never more than about two tiles in three, so a stand can still be walked through.
      const k = KINDS.findIndex((_, i) => roll < (acc += Math.min(0.65, (share[i] * fields[i](x, y)) / mean[i])));
      if (k === 0) add('tree', x, y, 'tree'); // every tree can be felled
      else if (k === 1) add('rock', x, y, 'rock');
      else if (k === 2) add('ore', x, y, 'ore');
      else if (k === 3) add('bush', x, y, 'herb');
      else if (k === 4) add('grain', x, y, 'wheat'); // wild wheat: gather it for grain
      else if (k === 5) add('deadtree', x, y, 'ash');
    }
  }
  // Nothing may be walled in: flood outwards from the trails over free tiles, and drop any
  // generated prop that has no reachable neighbour (a gatherable node nobody could stand next to).
  /** Set dressing is solid too: it can close a pocket as well as any rock. */
  const dressed = new Set(decorTiles().map((t) => `${t.x},${t.y}`));
  // What is dropped frees its tile, which may itself be a pocket: look again until nothing changes.
  for (let dropped = true; dropped; ) {
    dropped = false;
    const seen = new Set<string>();
    const queue: [number, number][] = [];
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (ground[y][x] === 'dirt' && !dirtPatch.has(`${x},${y}`) && !occupied.has(`${x},${y}`)) (queue.push([x, y]), seen.add(`${x},${y}`));
    while (queue.length) {
      const [x, y] = queue.pop()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        const k = `${nx},${ny}`;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height || seen.has(k) || occupied.has(k) || dressed.has(k) || water.has(k) || ground[ny][nx] === 'water') continue; // the river is no way across
        seen.add(k);
        queue.push([nx, ny]);
      }
    }
    for (let i = props.length - 1; i >= 0; i--) {
      const p = props[i];
      const generated = !!p.id && /-g\d+$/.test(p.id);
      const decor = !p.id && (p.kind === 'tree' || p.kind === 'deadtree') && p.x >= 40;
      if (!generated && !decor) continue;
      let reach = false;
      let pocket = false;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const k = `${p.x + dx},${p.y + dy}`;
          if (seen.has(k)) reach = true;
          else if (!occupied.has(k) && !dressed.has(k) && !water.has(k) && p.x + dx >= 0 && p.x + dx < width && p.y + dy >= 0 && p.y + dy < height) pocket = true; // a free tile next to it that nobody can reach
        }
      }
      if ((!reach || pocket) && !trail.has(`${p.x},${p.y}`)) {
        props.splice(i, 1);
        occupied.delete(`${p.x},${p.y}`);
        dropped = true;
      }
    }
  }
  return { regionAt, ponds };
}
