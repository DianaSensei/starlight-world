import { blocked, gridOwner } from './building';
import { addPart, gridCentre, type Construct, type Part } from './construct';
import type { Game } from './game';
import { CELL, DIRS } from './grid';
import { drawLookout, HOME, HOOKS, inFrame, raiseLookout } from './lookout';
import { bagNames } from './materials';
import { QID, sub, type Vec } from './math';
import { partDef } from './parts';

/** So much of the lookout has to stand for it to be mended, as a share of its blocks. Less than that is somebody else's building by now. */
const LEFT = 0.3;

interface Cell {
  x: number;
  y: number;
  z: number;
}
/** Middle of a cell of the lookout's drawing, and that cell in the grid of the building it is a part of now. */
const middle = (p: Cell): Vec => gridCentre(HOME.x + p.x, HOME.y + p.y, HOME.z + p.z);
function cellIn(c: Construct, p: Cell): Cell {
  const at = sub(middle(p), c.pos);
  return { x: Math.round(at.x / CELL), y: Math.round(at.y / CELL), z: Math.round(at.z / CELL) };
}
const there = (g: Game, p: Cell): { c: Construct; p: Part } | undefined => gridOwner(g, HOME.x + p.x, HOME.y + p.y, HOME.z + p.z);
const free = (g: Game, p: Cell): boolean => !there(g, p) && !blocked(g, middle(p), QID, 0);

/** The lookout as it stands today, whatever has been joined to it. */
function standing(g: Game, plan: readonly Part[]): Construct | undefined {
  const n = new Map<Construct, number>();
  for (const p of plan) {
    const o = there(g, p);
    if (o && (o.p.kind === p.kind || o.p.kind === 'iron')) n.set(o.c, (n.get(o.c) ?? 0) + 1);
  }
  const best = [...n].sort((a, b) => b[1] - a[1])[0];
  return best && best[1] > plan.length * LEFT ? best[0] : undefined;
}

/** Mộc shores the lookout up before anybody pulls sixty kilos to its top: what is missing is put back, and the frame becomes iron. */
export function shoreLookout(g: Game): void {
  const w = g.world;
  const plan = drawLookout().con.parts;
  // Gone altogether: a new one, unless something else has been built there.
  if (!standing(g, plan) && plan.every((p) => free(g, p))) raiseLookout(g);
  const con = standing(g, plan);
  const base = con?.parts.find((p) => p.kind === 'foundation')?.g;
  if (!con || base === undefined) return g.note(0, 'info', 'Chỗ chòi gác cũ đang vướng công trình khác nên bác Mộc chưa dựng lại được.', 'Dọn chỗ rồi nhận lại đơn, hoặc tự dựng một cái sàn cao năm mét đúng chỗ đó.');
  let todo = plan.filter((p) => free(g, p));
  for (let left = -1; todo.length !== left; ) {
    left = todo.length;
    todo = todo.filter((p) => {
      const near = DIRS.map((v) => there(g, { x: p.x + v.x, y: p.y + v.y, z: p.z + v.z })).find((o) => o?.c === con && o.p.g === base);
      return !near || typeof addPart(con, { ...p, ...cellIn(con, p), on: near.p.id }, w.id()) === 'string';
    });
  }
  let n = 0;
  for (const p of plan) {
    const o = inFrame(p.x, p.y, p.z) ? there(g, p) : undefined;
    if (o?.c !== con || (o.p.kind !== 'wood' && o.p.kind !== 'bamboo')) continue;
    o.p.kind = 'iron';
    w.emit({ t: 'place', at: middle(p), n: ++n });
  }
  w.rebuild(con);
}

/** The bell that was brought up is hung under the roof. Without a roof there it goes into the store, as bronze. */
export function hangBell(g: Game): void {
  const w = g.world;
  for (const [x, y, z] of HOOKS) {
    const cell = { x, y, z };
    const roof = there(g, { x, y: y + 1, z });
    if (!roof?.c.live || !free(g, cell)) continue;
    const r = addPart(roof.c, { kind: 'bell', ...cellIn(roof.c, cell), dir: 2, yaw: 1, paint: 1, on: roof.p.id }, w.id());
    if (typeof r === 'string') continue;
    r.cfg = 0;
    w.rebuild(roof.c);
    w.emit({ t: 'place', at: middle(cell) });
    w.machines.get(roof.c.id)!.bells.toll(r, 'hand');
    return;
  }
  const { cost } = partDef('bell');
  g.give(cost);
  g.note(0, 'info', 'Trên chòi không còn mái để treo chuông.', `Bác Mộc gửi lại ${bagNames(cost)}.`);
}
