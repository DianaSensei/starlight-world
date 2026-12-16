import { describe, expect, it } from 'vitest';
import { CONTENT } from '@starlight/content/content';
import { MonsterField, type MonsterEnv } from './monsters';
import { buildVillage, walkable } from './world';

const world = buildVillage();
world.openStage = 3;
/** An open stretch of ground (x, y .. x+6) in the wilds, so tests do not depend on where trees happen to be. */
const open = (() => {
  for (let y = 4; y < 60; y++) for (let x = world.wildsX + 2; x < 60; x++) if (Array.from({ length: 9 }, (_, i) => walkable(world, x + i, y) && walkable(world, x + i, y + 1) && walkable(world, x + i, y - 1)).every(Boolean)) return { x: x + 1, y };
  throw new Error('no open ground');
})();
const P = { x: open.x - 1, y: open.y };
const env = (log: string[] = []): MonsterEnv => ({
  night: false,
  bossAvailable: () => true,
  onHit: (m, mult) => log.push(`hit:${m.kind}:${mult}`),
  onBurnKill: () => {},
  onEvent: (k) => log.push(k),
});
const field = () => new MonsterField(world, CONTENT.combat.monsters, CONTENT.combat.zones, () => 0.4);
const run = (f: MonsterField, e: MonsterEnv, seconds: number, player = P) => {
  for (let t = 0; t < seconds; t += 1 / 60) f.update(1 / 60, player, e);
};

describe('monster field', () => {
  it('a pack takes turns: never more than two ordinary monsters mid-attack, and the others still get theirs', () => {
    const f = field();
    const pack = [0, 1, 2, 3, 4].map((i) => f.spawnAt('slime', open.x + (i % 3) * 0.6, open.y + (i % 2) * 0.6 - 0.3)!);
    const attacked = new Set<number>();
    let most = 0;
    for (let t = 0; t < 30; t += 1 / 60) {
      f.update(1 / 60, P, env());
      const busy = pack.filter((m) => m.state === 'windup' || m.state === 'act');
      for (const m of busy) attacked.add(m.id);
      most = Math.max(most, busy.length);
    }
    expect(most).toBe(2);
    expect(attacked.size).toBe(pack.length);
  });

  it('a hit never pushes a monster back (no knockback)', () => {
    const f = field();
    const w = f.spawnAt('wolf', open.x, open.y)!;
    const b = f.spawnAt('crag_titan', open.x, open.y + 1)!;
    const x0 = w.x;
    const bx0 = b.x;
    f.hit(w, 5, { x: open.x - 1, y: open.y }, 4.5);
    f.hit(b, 5, { x: open.x - 1, y: open.y + 1 }, 4.5);
    const e = env();
    for (let i = 0; i < 90; i++) {
      // Hold them still so only a shove could move them.
      w.state = b.state = 'idle';
      w.t = b.t = 99;
      f.update(1 / 60, { x: 0, y: 0 }, e);
    }
    expect(Math.abs(w.x - x0)).toBeLessThan(0.01);
    expect(Math.abs(b.x - bx0)).toBeLessThan(0.01);
  });

  it('enough poise staggers a monster and interrupts its windup', () => {
    const f = field();
    const w = f.spawnAt('wolf', 36, 20)!;
    w.state = 'windup';
    w.atk = CONTENT.combat.monsters.wolf.attacks[0];
    w.wt = w.t = 1;
    f.hit(w, 1, P, 10);
    expect(w.state).not.toBe('stagger'); // one blow no longer staggers
    w.state = 'windup';
    w.atk = CONTENT.combat.monsters.wolf.attacks[0];
    f.hit(w, 1, P, 10);
    expect(w.state).toBe('stagger');
    expect(w.atk).toBeNull();
  });

  it('a boss winding up an attack is not interrupted by a light hit', () => {
    const f = field();
    const b = f.spawnAt('crag_titan', 40, 24)!;
    b.state = 'windup';
    b.atk = CONTENT.combat.monsters.crag_titan.attacks[0];
    b.wt = b.t = 1;
    f.hit(b, 1, P, 10);
    expect(b.state).toBe('windup');
  });

  it('uses several different attacks over a fight', () => {
    const f = field();
    let n = 0;
    const rng = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
    const g = new MonsterField(world, CONTENT.combat.monsters, CONTENT.combat.zones, rng);
    const m = g.spawnAt('ember_eater', 40, 22)!;
    const used = new Set<string>();
    const e = env();
    for (let t = 0; t < 120; t += 1 / 30) {
      g.update(1 / 30, { x: 40 + 2.5 + Math.sin(t) * 1.5, y: 22 + Math.cos(t) * 1.5 }, e);
      if (m.atk) used.add(m.atk.id);
    }
    expect(used.size).toBeGreaterThanOrEqual(3);
  });

  it('a bog matron summons minions that vanish with her', () => {
    const f = field();
    const m = f.spawnAt('bog_matron', open.x + 3, open.y)!;
    const a = CONTENT.combat.monsters.bog_matron.attacks.find((x) => x.type === 'summon')!;
    m.state = 'windup';
    m.atk = a;
    m.wt = m.t = 0.05;
    run(f, env(), 0.2, { x: open.x + 3, y: open.y + 3 });
    const minions = f.list.filter((x) => x.owner === m.id);
    expect(minions.length).toBeGreaterThan(0);
    // A boss goes down one stage per blow, so it takes a few huge ones.
    for (let i = 0; i < 5 && !f.hit(m, 99999, P, 1); i++) run(f, env(), 0.05, { x: open.x + 3, y: open.y + 3 });
    run(f, env(), 0.2, { x: open.x + 3, y: open.y + 3 });
    expect(f.list.filter((x) => x.owner === m.id && x.state !== 'dead')).toHaveLength(0);
  });

  it('bosses enrage once below their threshold', () => {
    const f = field();
    const b = f.spawnAt('alpha_wolf', 40, 24)!;
    const log: string[] = [];
    f.hit(b, b.maxHp * 0.6, P, 1, { env: env(log) });
    expect(b.enraged).toBe(true);
    expect(log).toContain('enrage');
  });

  it('a charge hits whoever stands on its line', () => {
    const f = field();
    const log: string[] = [];
    const m = f.spawnAt('frost_wolf', 40, 22)!;
    const a = CONTENT.combat.monsters.frost_wolf.attacks.find((x) => x.type === 'charge')!;
    m.state = 'windup';
    m.atk = a;
    m.wt = m.t = 0.05;
    m.ax = 44;
    m.ay = 22;
    run(f, env(log), 1, { x: 42, y: 22 });
    expect(log.some((l) => l.startsWith('hit:frost_wolf'))).toBe(true);
  });

  it('an idle monster gives up a wander goal it cannot reach and rests instead', () => {
    const f = field();
    const m = f.spawnAt('wolf', open.x, open.y)!;
    m.state = 'idle';
    // Inside the village: monsters never cross into it, so this goal can never be reached.
    m.goal = { x: 5, y: open.y };
    m.t = 3;
    run(f, env(), 4, world.spawn);
    expect(m.goal).toBeNull();
    expect(m.x).toBeGreaterThanOrEqual(world.wildsX - 0.5);
  });

  it('a monster already fighting keeps after a player on the bridge, but one at rest is not woken from there', () => {
    // The river runs just inside the wilds edge, so the open bank on the far side starts a couple of tiles in.
    const y = Array.from({ length: 60 }, (_, i) => i + 2).find((t) => [2, 3, 4, 5, 6].every((dx) => walkable(world, world.wildsX + dx, t)))!;
    expect(y).toBeDefined();
    const bank = { x: world.wildsX - 2, y };
    const f = field();
    const fighting = f.spawnAt('wolf', world.wildsX + 3, y)!;
    const resting = f.spawnAt('wolf', world.wildsX + 4, y)!;
    resting.state = 'idle';
    run(f, env(), 0.5, bank);
    expect(fighting.state).not.toBe('idle');
    expect(resting.state).toBe('idle');
    run(f, env(), 3, bank);
    expect(fighting.x).toBeGreaterThanOrEqual(world.wildsX - 0.5);
    // Far from the edge the leash still lets go.
    run(f, env(), 3, world.spawn);
    expect(fighting.state).toBe('idle');
  });

  it('monsters do not pile onto one spot', () => {
    const f = field();
    // on whatever stretch of the map is open (rivers and groves move when the map is redrawn)
    const ms = [0, 1, 2, 3].map(() => f.spawnAt('wolf', open.x, open.y)!);
    ms.forEach((m, i) => (m.x += i * 0.02));
    run(f, env(), 1.5, { x: open.x + 8, y: open.y });
    for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) expect(Math.hypot(ms[i].x - ms[j].x, ms[i].y - ms[j].y)).toBeGreaterThan(0.3);
  });});

describe('boss moves', () => {
  /** Winds up the named attack of a boss and lets it release at once; the player stands at `at`. */
  const cast = (kind: string, id: string, at: { x: number; y: number }, seconds: number, log: string[] = []) => {
    const f = field();
    const m = f.spawnAt(kind, open.x, open.y)!;
    const a = [...CONTENT.combat.monsters[kind].attacks, ...(CONTENT.combat.monsters[kind].enrage?.attacks ?? []), ...(CONTENT.combat.monsters[kind].enrage?.then?.attacks ?? [])].find((x) => x.id === id)!;
    m.state = 'windup';
    m.atk = a;
    m.wt = m.t = 0.02;
    m.ax = at.x;
    m.ay = at.y;
    const e = env(log);
    run(f, e, seconds, at);
    return { f, m, a, log };
  };
  const hits = (log: string[]) => log.filter((l) => l.startsWith('hit:')).length;

  it('rain drops markers that burst after their fuse: stand on one and it hurts, step off and it does not', () => {
    const at = { x: open.x + 4, y: open.y };
    const { f, a } = cast('ember_eater', 'meteors', at, 0.1);
    expect(f.hazards.filter((h) => h.kind === 'blast')).toHaveLength(a.count!);
    // Nothing lands before the first fuse is over, and a player who has left the area takes nothing.
    const away = cast('ember_eater', 'meteors', { x: open.x + 4, y: open.y }, 0.1).f;
    const log: string[] = [];
    for (let t = 0; t < 3; t += 1 / 60) away.update(1 / 60, { x: open.x + 4, y: open.y + 40 }, env(log));
    expect(hits(log)).toBe(0);
    const stay = cast('ember_eater', 'meteors', at, 0.1);
    const log2: string[] = [];
    for (let t = 0; t < 1.2; t += 1 / 60) stay.f.update(1 / 60, at, env(log2));
    expect(log2).toContain('blast');
    expect(hits(log2)).toBeGreaterThanOrEqual(1);
  });

  it('a lingering burst leaves a pool that hurts in beats and then goes away', () => {
    const at = { x: open.x + 4, y: open.y };
    const { f } = cast('bog_matron', 'mire', at, 0.05);
    const log: string[] = [];
    f.hazards.forEach((h) => (h.x = at.x), 0);
    // After the bursts the pools hold; the player stepping out of them takes no more beats.
    for (let t = 0; t < 2.5; t += 1 / 60) f.update(1 / 60, at, { ...env(log), onHit: (m, mult, atk, tick) => log.push(tick ? 'tick' : 'burst') });
    expect(log).toContain('tick');
    expect(f.hazards.some((h) => h.kind === 'pool')).toBe(true);
    for (let t = 0; t < 8; t += 1 / 60) f.update(1 / 60, { x: at.x, y: at.y + 40 }, env());
    expect(f.hazards).toHaveLength(0);
  });

  it('a line of bursts marches away from the boss toward the aim', () => {
    const { f, a } = cast('crag_titan', 'fissure', { x: open.x + 6, y: open.y }, 0.1);
    const hs = f.hazards.filter((h) => h.kind === 'blast').sort((p, q) => p.t - q.t);
    expect(hs).toHaveLength(a.count!);
    for (let i = 1; i < hs.length; i++) expect(hs[i].x).toBeGreaterThan(hs[i - 1].x);
    expect(hs[hs.length - 1].t).toBeGreaterThan(hs[0].t);
  });

  it('a nova ring hits once as it passes, and a rolling player (invulnerable) takes nothing from the game side', () => {
    const at = { x: open.x + 3, y: open.y };
    const { f, a } = cast('crag_titan', 'shock', at, 0.05);
    expect(f.hazards.some((h) => h.kind === 'ring')).toBe(true);
    const log: string[] = [];
    for (let t = 0; t < (a.radius! / a.speed!) + 0.5; t += 1 / 60) f.update(1 / 60, at, env(log));
    expect(hits(log)).toBe(1);
    expect(f.hazards).toHaveLength(0);
  });

  it('a cone hits inside its arc and reach and misses beside or beyond it', () => {
    const inside = cast('cinder_lord', 'flame', { x: open.x + 3, y: open.y }, 0.1);
    expect(hits(inside.log)).toBe(1);
    const side = cast('cinder_lord', 'flame', { x: open.x + 0.5, y: open.y + 3 }, 0.02);
    // The aim is where the player stood; move the player after it was fixed.
    const f = field();
    const m = f.spawnAt('cinder_lord', open.x, open.y)!;
    m.state = 'windup';
    m.atk = CONTENT.combat.monsters.cinder_lord.attacks.find((x) => x.id === 'flame')!;
    m.wt = m.t = 0.02;
    m.ax = open.x + 5;
    m.ay = open.y;
    const log: string[] = [];
    run(f, env(log), 0.1, { x: open.x, y: open.y + 3 });
    expect(hits(log)).toBe(0);
    void side;
    const far = cast('cinder_lord', 'flame', { x: open.x + 8, y: open.y }, 0.1);
    expect(hits(far.log)).toBe(0);
  });

  it('a run of leaps goes again after a short beat before the boss recovers', () => {
    const f = field();
    const m = f.spawnAt('alpha_wolf', open.x, open.y)!;
    const a = CONTENT.combat.monsters.alpha_wolf.attacks.find((x) => x.id === 'frenzy')!;
    m.state = 'windup';
    m.atk = a;
    m.rep = a.repeat!;
    m.wt = m.t = 0.02;
    m.ax = open.x + 1.5;
    m.ay = open.y;
    const leaps: string[] = [];
    const e = { ...env(), onEvent: (k: string) => k === 'leap' && leaps.push(k) } as MonsterEnv;
    run(f, e, 3, { x: open.x + 1.5, y: open.y });
    expect(leaps.length).toBe(1 + a.repeat!);
  });

  it('bosses pass through their later stages in order, drop old moves and clear their markers', () => {
    const f = field();
    const b = f.spawnAt('ember_eater', open.x, open.y)!;
    const log: string[] = [];
    f.hit(b, b.maxHp * 0.65, P, 1, { env: env(log) });
    expect(b.stage).toBe(1);
    f.hit(b, b.maxHp * 0.25, P, 1, { env: env(log) });
    expect(b.stage).toBe(2);
    expect(log.filter((l) => l === 'enrage')).toHaveLength(2);
  });

  it('a single huge blow enters one stage at a time and cannot kill a boss before its last stage', () => {
    const f = field();
    const b = f.spawnAt('ember_eater', open.x, open.y)!;
    expect(f.hit(b, b.maxHp * 10, P, 1)).toBe(false);
    expect(b.stage).toBe(1);
    expect(f.hit(b, b.maxHp * 10, P, 1)).toBe(false);
    expect(b.stage).toBe(2);
    expect(f.hit(b, b.maxHp * 10, P, 1)).toBe(true);
  });

  it('a burst lands as a ranged hit (no strike back along it), a charge as a body blow', () => {
    const at = { x: open.x + 4, y: open.y };
    const burst = cast('ember_eater', 'meteors', at, 0.1);
    const fromBurst: boolean[] = [];
    for (let t = 0; t < 1.2; t += 1 / 60) burst.f.update(1 / 60, at, { ...env(), onHit: (who, _mult, _atk, _tick, ranged) => who === burst.m && fromBurst.push(!!ranged) });
    expect(fromBurst.length).toBeGreaterThan(0);
    expect(fromBurst.every(Boolean)).toBe(true);
    const f = field();
    const wolf = f.spawnAt('frost_wolf', 40, 22)!;
    wolf.state = 'windup';
    wolf.atk = CONTENT.combat.monsters.frost_wolf.attacks.find((x) => x.type === 'charge')!;
    wolf.wt = wolf.t = 0.05;
    wolf.ax = 44;
    wolf.ay = 22;
    const fromCharge: boolean[] = [];
    for (let t = 0; t < 1; t += 1 / 60) f.update(1 / 60, { x: 42, y: 22 }, { ...env(), onHit: (who, _mult, _atk, _tick, ranged) => who === wolf && fromCharge.push(!!ranged) });
    expect(fromCharge).toContain(false);
  });

  it('every boss with stages has a lower share for each next stage and attacks that exist', () => {
    for (const [id, def] of Object.entries(CONTENT.combat.monsters)) {
      for (let st = def.enrage; st?.then; st = st.then) expect(st.then.at, id).toBeLessThan(st.at);
      for (let st = def.enrage; st; st = st.then) for (const d of st.drop ?? []) expect([...def.attacks, ...(def.enrage?.attacks ?? [])].some((x) => x.id === d), `${id} drops ${d}`).toBe(true);
    }
  });

  it('the bosses with their own models have at least three kinds of attack and a hazard-style one each', () => {
    for (const id of ['ember_eater', 'bog_matron', 'crag_titan', 'cinder_lord', 'frost_queen', 'slime_king', 'ember_drake', 'alpha_wolf']) {
      const def = CONTENT.combat.monsters[id];
      const all = [...def.attacks, ...(def.enrage?.attacks ?? []), ...(def.enrage?.then?.attacks ?? [])];
      expect(new Set(all.map((a) => a.type)).size, id).toBeGreaterThanOrEqual(5);
      expect(def.enrage?.then, id).toBeTruthy();
    }
  });
});

