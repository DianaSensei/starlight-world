import RAPIER from '@dimforge/rapier3d-compat';
import { toBlueprint } from './blueprint';
import type { Construct } from './construct';
import { CELL } from './grid';
import { MAT_IDS } from './materials';
import { clamp, rotate, v3, type Vec } from './math';
import { Game, type Command } from './game';
import { STORY } from './orders';
import { buildPreset, PRESETS, type PresetId } from './presets';
import { drive, find, makeWorld } from './testkit';

/** Test helper: a player that finishes story orders with the ready-made drawings. */
export class Bot {
  readonly g: Game;
  readonly log: string[] = [];
  private constructor(g: Game) {
    this.g = g;
  }
  static async at(id: string): Promise<Bot> {
    await makeWorld();
    const g = new Game(RAPIER);
    const i = STORY.findIndex((s) => s.id === id);
    g.done = STORY.slice(0, i).map((s) => s.id);
    // Only parts unlocked by then may be used; material is not what these tests are about.
    g.level = STORY[i].level;
    for (const m of MAT_IDS) g.bag[m] = 999;
    g.world.addPlayer(1, 'Đậu', 1);
    const b = new Bot(g);
    b.cmd({ c: 'accept', id });
    if (g.active.length !== 1) throw new Error(`cannot take ${id}`);
    b.run(0.5);
    return b;
  }
  get me() {
    return this.g.world.players.get(1)!;
  }
  /** Sends a command and fails loudly when the rules refuse it. */
  cmd(c: Command): void {
    this.g.notes = [];
    this.g.command(1, c);
    const bad = this.g.notes.find((n) => n.kind === 'bad');
    if (bad) throw new Error(`${c.c}: ${bad.text}`);
  }
  run(s: number, each?: (t: number) => boolean | void): number {
    const n = Math.round(s * 60);
    for (let i = 0; i < n; i++) {
      if (each?.(i / 60)) return i / 60;
      this.g.tick();
      for (const e of this.g.world.events) if (e.t === 'break' || e.t === 'spoil' || e.t === 'boom') this.log.push(`${this.g.world.time.toFixed(1)} ${e.t} ${JSON.stringify(e)}`);
      this.g.world.events = [];
    }
    return s;
  }
  go(x: number, y: number, z: number): void {
    this.me.body.setTranslation({ x, y, z }, true);
    this.run(0.2);
  }
  stamp(id: PresetId, x: number, y: number, z: number, yaw = 0): Construct {
    const plan = toBlueprint(buildPreset(id), PRESETS[id].name);
    const cell = (v: number): number => Math.floor(v / CELL + 1e-6);
    this.cmd({ c: 'stamp', plan, x: cell(x), y: cell(y), z: cell(z), yaw });
    return [...this.g.world.constructs.values()].at(-1)!;
  }
  sit(c: Construct): void {
    const s = find(c, 'seat');
    const at = this.g.world.machines.get(c.id)!.posOf(s);
    this.go(at.x, at.y + 1, at.z);
    this.cmd({ c: 'use', con: c.id, part: s.id });
    this.run(0.3);
  }
  pos(c: Construct): Vec {
    return this.g.world.machines.get(c.id)!.posOf(find(c, 'seat'));
  }
  /** Drives through points on the ground or water; returns the seconds used. */
  steer(c: Construct, pts: [number, number][], o: { near?: number; slow?: number; limit?: number; top?: number; wide?: number } = {}): number {
    const s = find(c, 'seat');
    let i = 0;
    return this.run(o.limit ?? 60, () => {
      // Looked up each step: a break compiles the machine again.
      const m = this.g.world.machines.get(c.id)!;
      const at = m.posOf(s);
      const [x, z] = pts[i];
      const dx = x - at.x;
      const dz = z - at.z;
      const l = Math.hypot(dx, dz);
      if (l < (i === pts.length - 1 ? o.near ?? 1.5 : o.wide ?? 2.5)) {
        if (i === pts.length - 1) {
          drive(this.me, {});
          return true;
        }
        i++;
        return;
      }
      const f = rotate(m.rotOf(s), v3(0, 0, 1));
      let err = Math.atan2(dx, dz) - Math.atan2(f.x, f.z);
      err = Math.atan2(Math.sin(err), Math.cos(err));
      const v = this.g.world.speedOf(c.id);
      const top = i === pts.length - 1 && l < 8 ? Math.max(1.6, l * 0.8) : o.top ?? 7;
      drive(this.me, { fwd: v > top ? -0.3 : Math.abs(err) > 0.9 ? (o.wide ? 0 : o.slow ?? 0.35) : o.slow ?? 1, turn: clamp(-err * 2.4, -1, 1) });
    });
  }
  /** Flies to a point over the ground, then sinks until it stands. */
  fly(c: Construct, x: number, z: number, height: number, o: { limit?: number; land?: boolean } = {}): number {
    const w = this.g.world;
    const s = find(c, 'seat');
    let low = 0;
    const t = this.run(o.limit ?? 60, () => {
      const m = w.machines.get(c.id)!;
      const at = m.posOf(s);
      const dx = x - at.x;
      const dz = z - at.z;
      const l = Math.hypot(dx, dz);
      const v = m.bodyOf(s).linvel();
      const f = rotate(m.rotOf(s), v3(0, 0, 1));
      let err = Math.atan2(dx, dz) - Math.atan2(f.x, f.z);
      err = l < 1 ? 0 : Math.atan2(Math.sin(err), Math.cos(err));
      const along = l > 0.01 ? (v.x * dx + v.z * dz) / l : 0;
      const over = l < 0.7 && Math.hypot(v.x, v.z) < 0.7;
      if (over && low === 0 && o.land !== false) low = 1;
      if (low) {
        const still = Math.abs(v.y) < 0.12 && at.y - w.terrain.ground(at.x, at.y, at.z) < 2.6;
        low = still ? low + 1 : 1;
        // A careful pilot eases off close to the ground.
        const near = at.y - w.terrain.ground(at.x, at.y, at.z) < 6;
        drive(this.me, { down: near && v.y < -1.1 ? 0 : 1 });
        if (low > 50) {
          drive(this.me, {});
          return true;
        }
        return;
      }
      if (over && o.land === false && Math.abs(at.y - height) < 1.5) return true;
      const climb = at.y < height - 1 ? 1 : 0;
      const sink = at.y > height + 1.5 ? 1 : 0;
      const wait = at.y < height - 6 && l > 4;
      drive(this.me, { act: climb, down: sink, turn: clamp(-err * 1.6, -1, 1), fwd: wait || Math.abs(err) > 0.8 ? 0 : clamp((l * 0.35 - along) * 0.5, -1, 1) * Math.cos(err) });
    });
    return t;
  }
  /** Puts goods where hands would: only for things a bean can lift. */
  load(item: number, at: Vec): void {
    const b = this.g.world.itemBody(item)!;
    b.setTranslation(at, true);
    b.setLinvel(v3(), true);
    this.run(0.25);
  }
  items(): number[] {
    return [...(this.g.active[0]?.items ?? [])];
  }
  /** A deck across the canal, wide enough for a machine. */
  bridge(z0 = 78, z1 = 84): void {
    this.go(-34, 3.8, 41);
    this.g.sandbox = true;
    for (let z = z0; z <= z1; z++) for (let x = -67; x <= -54; x++) if ([-67, -62, -58, -54].includes(x)) this.cmd({ c: 'place', kind: 'foundation', con: 0, x, y: 5, z, dir: 2, yaw: 0, paint: 0 });
    for (let z = z0; z <= z1; z++) for (let x = -67; x <= -54; x++) if (![-67, -62, -58, -54].includes(x)) this.cmd({ c: 'place', kind: 'wood', con: 0, x, y: 5, z, dir: 2, yaw: 0, paint: 0 });
    this.g.sandbox = false;
  }
}
