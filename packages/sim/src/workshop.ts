import { hasFoundation, localRot, type CellMap, type Construct, type Part } from './construct';
import { opposite, type Dir } from './grid';
import { rotate } from './math';
import { isJoint, isRigging, isThruster, isWheel, type PartKind } from './parts';
import type { Cell } from './row';

/** Which way a machine is mirrored: cells `a` and `sum - a` along the axis are a pair. */
export interface Mirroring {
  axis: 'x' | 'z';
  sum: number;
}
const flat = (d: Dir): 'x' | 'z' | null => (d === 0 || d === 1 ? 'x' : d === 4 || d === 5 ? 'z' : null);
export const isDriver = (k: PartKind): boolean => k === 'seat' || k === 'autopilot';

/** The axis a machine without a driver would move along: as its wheels roll, or as its propellers push. */
export function headway(parts: readonly Part[]): 'x' | 'z' | null {
  const wheel = parts.find((p) => p.kind === 'motor' && flat(p.dir)) ?? parts.find((p) => p.kind === 'wheel' && flat(p.dir));
  if (wheel) return flat(wheel.dir) === 'x' ? 'z' : 'x';
  const prop = parts.find((p) => p.kind === 'prop' && flat(p.dir));
  return prop ? flat(prop.dir) : null;
}

/** Where a propeller hangs in the water: right under the lowest block of the column pointed at, or of the first column after it that has one. */
export function keel(parts: readonly Part[], g: number, columns: readonly { x: number; z: number }[]): (Cell & { on: number }) | null {
  for (const c of columns) {
    let low: Part | null = null;
    for (const p of parts) if (p.g === g && p.x === c.x && p.z === c.z && (!low || p.y < low.y)) low = p;
    if (low) return low.kind === 'prop' || isWheel(low.kind) ? null : { on: low.id, x: c.x, y: low.y - 1, z: c.z };
  }
  return null;
}

/** The side-to-side axis of a machine: across the way the driver looks, else along the axles, else its short side. */
function across(parts: readonly Part[]): 'x' | 'z' | null {
  const driver = parts.find((p) => isDriver(p.kind));
  if (driver) return Math.abs(rotate(localRot(driver), { x: 0, y: 0, z: 1 }).x) > 0.5 ? 'z' : 'x';
  const wheel = parts.find((p) => isWheel(p.kind) && flat(p.dir));
  if (wheel) return flat(wheel.dir);
  const long = (a: 'x' | 'z'): number => Math.max(...parts.map((p) => p[a])) - Math.min(...parts.map((p) => p[a]));
  return long('x') === long('z') ? null : long('x') < long('z') ? 'x' : 'z';
}

/** How a part put at `at` on `mount` is repeated on the other side: a wheel at the other end of its axle, anything else across the middle. */
export function mirroring(parts: readonly Part[], kind: PartKind, at: Cell, dir: Dir, mount: Part): Mirroring | null {
  const axis = isWheel(kind) ? flat(dir) : across(parts);
  if (!axis) return null;
  const body = parts.filter((p) => p.g === mount.g && !isWheel(p.kind));
  const row = isWheel(kind) ? body.filter((p) => p.y === mount.y && (axis === 'x' ? p.z === mount.z : p.x === mount.x)) : body;
  const sum = Math.min(...row.map((p) => p[axis])) + Math.max(...row.map((p) => p[axis]));
  return at[axis] * 2 === sum ? null : { axis, sum };
}
export const mirrorCell = (m: Mirroring, c: Cell): Cell => ({ x: c.x, y: c.y, z: c.z, [m.axis]: m.sum - c[m.axis] });
export const mirrorDir = (m: Mirroring, d: Dir): Dir => (flat(d) === m.axis ? opposite(d) : d);
/** Turns about the upright axis run the other way on the other side. */
export const mirrorYaw = (m: Mirroring, dir: Dir, yaw: number): number => (dir === 2 || dir === 3 ? ((m.axis === 'x' ? 4 : 2) - yaw) & 3 : yaw);

/** The same part, or the same row of them, on the other side of the machine. Null when nothing there could hold it. */
export function twin<T extends Cell & { kind: PartKind; dir: Dir; yaw: number; on?: number; to?: Cell }>(parts: readonly Part[], cells: CellMap, s: T): T | null {
  const mount = parts.find((p) => p.id === s.on);
  const m = mount && mirroring(parts, s.kind, s, s.dir, mount);
  if (!m) return null;
  const at = mirrorCell(m, s);
  const base = mirrorCell(m, mount);
  const on = cells.get(base.x, base.y, base.z);
  if (!on || on.g !== mount.g || isWheel(on.kind) || cells.get(at.x, at.y, at.z)) return null;
  return { ...s, ...at, dir: mirrorDir(m, s.dir), yaw: mirrorYaw(m, s.dir, s.yaw), on: on.id, ...(s.to && { to: mirrorCell(m, s.to) }) };
}

/** Whether a driver's keys move a part without anybody laying a wire. In a building only cranes are driven. */
function obeys(k: PartKind, driver: PartKind, free: boolean): boolean {
  if (isJoint(k) || k === 'winch') return driver === 'seat';
  return free && (k === 'motor' || isRigging(k) || (isThruster(k) && (driver === 'seat' || k !== 'rocket')));
}

/** Parts that get wires by themselves on a vehicle. */
export const selfWired = (k: PartKind): boolean => isDriver(k) || obeys(k, 'seat', true);

/** The parts that `kind` would be wired to as soon as it is put on: the driver, or everything that waits for one. */
export function hooked(con: Pick<Construct, 'parts' | 'wires'>, kind: PartKind): Part[] {
  const drivers = con.parts.filter((p) => isDriver(p.kind));
  const free = !con.parts.some((p) => p.kind === 'foundation');
  if (!isDriver(kind)) return drivers.length === 1 && obeys(kind, drivers[0].kind, free) ? drivers : [];
  return drivers.length ? [] : con.parts.filter((p) => obeys(p.kind, kind, free) && !con.wires.some((w) => w.b === p.id));
}

/** Lays the wires for parts that have just been put on. Wires somebody laid or took away before are left alone. */
export function hookUp(con: Construct, fresh: readonly Part[]): Part[] {
  const drivers = con.parts.filter((p) => isDriver(p.kind));
  if (drivers.length !== 1) return [];
  const [driver] = drivers;
  const free = !hasFoundation(con);
  const out = (fresh.includes(driver) ? con.parts : fresh).filter((p) => obeys(p.kind, driver.kind, free) && !con.wires.some((w) => w.b === p.id));
  for (const p of out) con.wires.push({ a: driver.id, b: p.id, s: 1 });
  return out;
}
