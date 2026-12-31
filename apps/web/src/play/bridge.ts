import type { ConView, Mirror } from '@starlight/net';
import { BUILDINGS, CANAL, CELL, CRAGS, DIRS, isPlank, partDef, v3, type Dir, type Part, type PartKind, type PresetId, type Vec } from '@starlight/sim';
import type { Tag } from '../ui/hud';
import { partPose } from '../view/machines';
import { BUILD_REACH } from './hands';
import { bumps } from './pick';

/** Words, and keys in brackets of their own. */
export type Line = (string | [string])[];
/** A row or a floor that is asked for: it begins at this side of a part that stands, and goes to there. */
export interface Lead {
  con: number;
  on: number;
  face: Dir;
  from: Vec;
  to: Vec;
}
/** A cart or a machine that is asked to be driven: what lies on it, and what else there is to use on it, gives way to its seat. */
export interface Board {
  con: number;
  load: ReadonlySet<number>;
}
/** A part that is to be turned to another channel: it is meant from any side of its machine, whatever is built round it. */
export interface Knob {
  con: number;
  part: number;
}
/** A place on the ground where something is to be built: the drawing that is meant, or the part, none for a foundation, and how many quarters it is turned there, for a way out. `exact`: half a metre beside it, or turned another way, it would be of no use. `wet`: on dry land it would be of no use. */
export type Foot = Vec & { plan?: PresetId; part?: PartKind; yaw?: number; exact?: true; wet?: true };
/** The part that has to be in the hand for what is asked for, if it is one. */
export const partFor = ({ lead, foot }: { lead?: Lead | null; foot?: Foot | null }): PartKind | undefined => (foot ? (foot.plan ? undefined : (foot.part ?? 'foundation')) : lead ? 'wood' : undefined);
/** What to do next, where, and the pull that does it. */
export interface Aid {
  line: Line;
  sign?: Tag;
  lead?: Lead;
  /** Ground that a foundation, or a drawing, is asked for. */
  foot?: Foot;
  board?: Board;
  knob?: Knob;
}
export const signAt = (text: string, x: number, y: number, z: number): Tag => ({ cls: 'goal', text, p: v3(x, y, z), edge: true });

/** The old bridge stood in the middle of the path, m. */
const PATH = 40;
/** So high over a block its sign leaves it free to aim at, m. */
export const HIGH = 1.1;
/** A row of blocks from bank to bank takes so many. */
export const ROW = 12;

/**
 * What stands at the canal: a foot on this bank and on the other one, the front of the deck that starts here, whether it has come across
 * and what it is part of, and how many blocks lie loose in there.
 */
export interface Crossing {
  near?: Vec;
  far?: Vec;
  tip?: Vec;
  over: boolean;
  con?: ConView;
  loose: number;
}
const afloat = (c: ConView): boolean => {
  if (!c.live || !isPlank(c.parts)) return false;
  const { p } = partPose(c, c.parts[0]);
  return p.x > CANAL.x0 - 1 && p.x < CANAL.x1 + 1 && p.z > CANAL.z0 && p.z < CANAL.z1 && p.y < 3.4;
};
export function crossing(m: Mirror): Crossing {
  const now: Crossing = { over: false, loose: 0 };
  for (const c of m.cons.values()) {
    if (!c.anchored) {
      if (afloat(c)) now.loose += c.parts.length;
      continue;
    }
    let here = false;
    let tip: Vec | undefined;
    for (const part of c.parts) {
      const { p } = partPose(c, part);
      if (p.x < CANAL.x0 - 9 || p.x > CANAL.x1 + 9) break;
      if (p.y < 1.8 || p.y > 5 || p.z < CANAL.z0 || p.z > CANAL.z1) continue;
      if (p.x > CANAL.x0 - 3 && p.x < CANAL.x0 + 1.2) (here = true), (now.near ??= p);
      if (p.x > CANAL.x1 - 1.2 && p.x < CANAL.x1 + 3) now.far ??= p;
      if (!tip || p.x > tip.x) tip = p;
    }
    if (here && tip && (!now.tip || tip.x > now.tip.x)) [now.tip, now.con] = [tip, c];
  }
  now.over = !!now.tip && now.tip.x > CANAL.x1 - 0.9;
  return now;
}

/** What the words depend on: where the player stands, which key takes a part, which one is in the hand, and what a pull is called. */
export interface Asked {
  me?: Vec;
  key: (k: PartKind) => string;
  held?: PartKind;
  touch: boolean;
}
const TAKES = { wood: 'khối gỗ', foundation: 'móng đá', beacon: 'cờ hiệu' } as const;
/** How to get it into the hand. Not a word when it is there already: the same key puts it away again. */
export const take = ({ key, held }: Asked, k: keyof typeof TAKES): Line => (held === k ? [] : ['Bấm ', [key(k)], ` cầm ${TAKES[k]}. `]);
export const dragOf = (touch: boolean): string => (touch ? 'giữ nút Đặt rồi kéo' : 'giữ chuột trái rồi kéo');

/** Where a foundation goes for that sign: on the ground at the edge of the bank. */
export const footAt = (x: number, z: number): Vec => v3(x, 3, z);
/** The way to a first bridge: a foot on either bank, and a floor from one to the other. */
export function span({ near, far, tip }: Crossing, asked: Asked): Aid {
  const { me, touch } = asked;
  /** Too far off, a click would put the stone wherever the arm ends. */
  const reaches = (x: number, z: number): boolean => !me || Math.hypot(x - me.x, z - me.z) < BUILD_REACH - 0.4;
  const drag = dragOf(touch);
  if (tip && tip.x >= CANAL.x0 + 1.3) return { sign: signAt('Kéo tiếp từ đây', tip.x, tip.y + HIGH, tip.z), line: ['Sàn chưa tới bờ. Ngắm đầu sàn, ', `${drag} cho chạm bờ bên kia.`] };
  if (!near) {
    const sign = signAt('Đặt móng ở đây', CANAL.x0 - 0.3, 3.5, PATH);
    if (!reaches(CANAL.x0, PATH)) return { sign, line: ['Kênh mất cầu rồi. Đi tới mép nước, chỗ có nhãn vàng.'] };
    return { sign, foot: footAt(sign.p.x, PATH), line: [...take(asked, 'foundation'), 'Nhìn xuống mép kênh chỗ có nhãn vàng rồi ', ...(touch ? ['chạm Đặt.'] : ['bấm chuột trái.'])] };
  }
  if (!far) {
    if (!reaches(CANAL.x1 + 0.3, near.z)) return { sign: signAt('Đứng sát mép kênh', CANAL.x0 - 0.8, 3.9, near.z), line: ['Lại sát mép kênh đã, từ đây với chưa tới bờ bên kia.'] };
    return { sign: signAt('Móng bờ bên kia', CANAL.x1 + 0.3, 3.5, near.z), foot: footAt(CANAL.x1 + 0.3, near.z), line: ['Đặt thêm một móng ở mép bên kia, chỗ có nhãn vàng. Hai đầu có móng thì cầu mới vững.'] };
  }
  const foot = me && me.x > (CANAL.x0 + CANAL.x1) / 2 ? far : near;
  return { sign: signAt('Kéo gỗ từ đây', foot.x, foot.y + HIGH, foot.z), line: [...take(asked, 'wood'), `Ngắm cạnh móng, ${drag} sang bờ bên kia. Kéo chéo thì cầu rộng ra.`] };
}

// ------------------------------------------------------------- wide enough for wheels

/** Wheels roll from the bank onto blocks whose middle is this high, m: their top is level with it. */
const LEVEL = 2.75;
const X0 = Math.round(CANAL.x0 / CELL);
const X1 = X0 + ROW - 1;
/** Rows it may lie in, so far from the path, cells. */
const MIDDLE = PATH / CELL;
const AWAY = 28;
/** What it costs, counted in blocks: floor to be laid on both sides of what there is, a row that ends at something of the town, one with a wall on it, and each row further from the path. */
const SPLIT = 12;
const SHUT = 40;
const WALLED = 15;
const FAR = 0.4;
/** Another way has to be so much better before it is asked for instead. */
const STAY = 8;
/** The label only goes to another cell as good as its own when the bean is 1.5 m nearer to that one: not with every step aside. */
const KEEPS = 0.015;

/** Whether wheels get from bank to bank along a row without running into anything of the town. That never changes. */
const shut = new Map<number, boolean>();
function isShut(z: number): boolean {
  let s = shut.get(z);
  if (s === undefined) {
    const at = (z + 0.5) * CELL;
    const near = BUILDINGS.filter((b) => b.half && b.x > CANAL.x0 - 9 && b.x < CANAL.x1 + 7 && Math.abs(b.z - at) < 4);
    s = false;
    for (let x = CANAL.x0 - 6; !s && x < CANAL.x1 + 5; x += CELL) for (const y of [3.3, 3.9]) s ||= !!bumps({ cons: [], buildings: near, crags: CRAGS, nodes: [], items: [], players: [] }, v3(x, y, at));
    shut.set(z, s);
  }
  return s;
}

interface Held {
  con: ConView;
  part: Part;
}
/** The floor a cart is to cross on: its middle line, what it is part of, and the pull that is still missing. */
export interface Way {
  z: number;
  /** Rows from bank to bank that lie there already. */
  rows: number;
  missing: number;
  /** One of its parts. */
  on?: Held;
  lead?: Lead;
}
export class Widening {
  private z0 = NaN;
  /** The cell the label was at last. */
  private from = '';

  /** The best place for a floor of so many rows, and how to go on there for somebody who stands at `me`. */
  find(m: Mirror, rows: number, me: Vec): Way {
    const floor = new Map<string, Held>();
    const walls = new Set<number>();
    for (const con of m.cons.values()) {
      if (!con.anchored) continue;
      for (const part of con.parts) {
        const { p } = partPose(con, part);
        if (p.x < CANAL.x0 - 9 || p.x > CANAL.x1 + 9) break;
        const [x, z] = [Math.floor(p.x / CELL), Math.floor(p.z / CELL)];
        if (x < X0 - 1 || x > X1 + 1) continue;
        if (p.y > LEVEL + 0.3 && p.y < LEVEL + 2) walls.add(z);
        else if (Math.abs(p.y - LEVEL) < 0.1 && Math.abs(p.x / CELL - x - 0.5) + Math.abs(p.z / CELL - z - 0.5) < 0.1 && partDef(part.kind).cat === 'frame') floor.set(`${x},${z}`, { con, part });
      }
    }
    const lacks = (z: number): number[] => Array.from({ length: ROW }, (_, i) => X0 + i).filter((x) => !floor.has(`${x},${z}`));
    const list = (z0: number): number[] => Array.from({ length: rows }, (_, i) => z0 + i);
    const costs = (z0: number): number => {
      const l = list(z0);
      const open = l.map((z) => lacks(z).length > 0);
      const split = open[0] && open[rows - 1] && open.includes(false);
      return l.reduce((n, z) => n + lacks(z).length + (isShut(z) ? SHUT : 0) + (walls.has(z) ? WALLED : 0), 0) + (split ? SPLIT : 0) + FAR * Math.abs(z0 + rows / 2 - MIDDLE);
    };
    let [best, least] = [this.z0, Number.isNaN(this.z0) ? Infinity : costs(this.z0) - STAY];
    for (let z = MIDDLE - AWAY; z <= MIDDLE + AWAY - rows; z++) {
      const c = costs(z);
      if (c < least) [best, least] = [z, c];
    }
    this.z0 = best;
    const l = list(best);
    const some = l.flatMap((z) => Array.from({ length: ROW }, (_, i) => floor.get(`${X0 + i},${z}`))).filter((h): h is Held => !!h && h.part.kind !== 'foundation');
    const missing = l.flatMap((z) => lacks(z).map((x) => ({ x, z })));
    return { z: (best + rows / 2) * CELL, rows: l.filter((z) => !lacks(z).length).length, missing: missing.length, on: some[some.length >> 1], lead: this.lead(floor, missing, me) };
  }
  /** Starts on the bank of the player beside something that stands, and goes to the opposite corner. */
  private lead(floor: ReadonlyMap<string, Held>, missing: readonly { x: number; z: number }[], me: Vec): Lead | undefined {
    const bank = me.x < (CANAL.x0 + CANAL.x1) / 2 ? X0 : X1;
    let from: { x: number; z: number; at: Held; face: Dir } | undefined;
    let least = Infinity;
    for (const { x, z } of missing) for (const face of [4, 5, 0, 1] as Dir[]) {
      // `face`: the side of what stands that the new block goes to.
      const at = floor.get(`${x - DIRS[face].x},${z - DIRS[face].z}`);
      const cost = Math.abs(x - bank) + (face < 2 ? 0.5 : 0) + Math.abs((z + 0.5) * CELL - me.z) * 0.01 - (`${x},${z}` === this.from ? KEEPS : 0);
      if (at && cost < least) [from, least] = [{ x, z, at, face }, cost];
    }
    if (!from) return undefined;
    this.from = `${from.x},${from.z}`;
    // Only the rows on this side of the floor that is there.
    const open = new Set(missing.map((c) => c.z));
    let [a, b] = [from.z, from.z];
    while (open.has(a - 1)) a--;
    while (open.has(b + 1)) b++;
    const xs = missing.filter((c) => c.z >= a && c.z <= b).map((c) => c.x);
    const far = (v: number, lo: number, hi: number): number => (v - lo < hi - v ? hi : lo);
    const place = (x: number, z: number): Vec => v3((x + 0.5) * CELL, LEVEL, (z + 0.5) * CELL);
    return { con: from.at.con.id, on: from.at.part.id, face: from.face, from: place(from.x, from.z), to: place(far(from.x, Math.min(...xs), Math.max(...xs)), far(from.z, a, b)) };
  }
}
