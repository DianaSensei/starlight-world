/**
 * The look of every combat skill: each has its own sequence of flashes, rings, streaks and sparks, so no two skills read
 * alike. The rules (damage, range, cooldown) live in the sim and GameCanvas; this only draws. A sequence may play over
 * a few tenths of a second through the queue (a flurry of punches, a rain of arrows).
 */
import type { Vec2 } from '@starlight/sim/data/model';
import type { CombatFx } from './combatFx';
import { screenAngle } from './combatFx';

/** Things to do a little later (seconds), driven by the game step. */
export class FxQueue {
  private list: { t: number; fn: () => void }[] = [];
  at(delay: number, fn: () => void): void {
    if (delay <= 0) fn();
    else this.list.push({ t: delay, fn });
  }
  update(dt: number): void {
    for (const e of this.list) e.t -= dt;
    const due = this.list.filter((e) => e.t <= 0);
    this.list = this.list.filter((e) => e.t > 0);
    for (const e of due) e.fn();
  }
  clear(): void {
    this.list = [];
  }
}

export interface FxCtx {
  fx: CombatFx;
  q: FxQueue;
  /** The hero and the target (null for skills with none), in tiles. */
  p: Vec2;
  t: Vec2 | null;
  /** The way the hero faces (unit, tile space) and its screen angle. */
  u: Vec2;
  ang: number;
  /** The skill's radius or length at its level. */
  r: number;
}

const at = (c: FxCtx, d: number, side = 0): Vec2 => ({ x: c.p.x + c.u.x * d - c.u.y * side, y: c.p.y + c.u.y * d + c.u.x * side });
const tgt = (c: FxCtx): Vec2 => c.t ?? at(c, 1.6);
const rnd = (a: number) => (Math.random() - 0.5) * 2 * a;

type Play = (c: FxCtx) => void;

export const SKILL_FX: Record<string, Play> = {
  // ── bare hands: quick, small, close
  punch_combo: (c) => {
    const t = tgt(c);
    [0, 0.11, 0.22].forEach((d, i) =>
      c.q.at(d, () => {
        c.fx.pop({ x: t.x + rnd(0.25), y: t.y + rnd(0.25) }, i === 2 ? '#fff3c4' : '#ffe9a3', 0.8 + i * 0.35);
        c.fx.arc(c.p, c.ang + (i % 2 ? 0.35 : -0.35), 22 + i * 4, '#ffe9a3', 0.14, 1.6, 4 + i);
        if (i === 2) {
          c.fx.ring(t, 1.3, '#ffd166', 0.3);
          c.fx.burst(t, '#ffe9a3', 8, 90, 40, 0.35);
          c.fx.kick(3);
        }
      }),
    );
  },
  sweep_kick: (c) => {
    c.fx.arc(c.p, c.ang, 26, '#e8dcc0', 0.3, Math.PI * 2, 5);
    c.fx.ring(c.p, c.r + 0.3, '#fff0cf', 0.35, 0.4, false);
    c.fx.burst(c.p, '#f2dfb8', 10, 90, 15, 0.45, 2.4); // dust kicked up
  },
  guard: (c) => {
    c.fx.ring(c.p, 1.5, '#9fd3f0', 0.35, 1.9, false); // closes in around the hero
    c.fx.pop(c.p, '#cfeaff', 1.0);
  },
  second_wind: (c) => {
    c.fx.burst(c.p, '#9be38a', 12, 30, 90, 0.9, 2.4);
    c.q.at(0.25, () => c.fx.burst(c.p, '#d4ffc9', 8, 25, 80, 0.8, 2));
    c.fx.ring(c.p, 1.1, '#9be38a', 0.7, 0.4, false);
  },

  // ── sword
  power_strike: (c) => {
    const t = tgt(c);
    c.fx.arc(c.p, c.ang, 44, '#ffb347', 0.34, 3.8, 11);
    c.q.at(0.1, () => {
      c.fx.ring(t, 1.6, '#ff9f43', 0.4);
      c.fx.pop(t, '#fff0cf', 1.6);
      c.fx.burst(t, '#ffb347', 12, 120, 50, 0.45, 2.6);
      c.fx.kick(5);
    });
  },
  whirl: (c) => {
    [0, 0.12, 0.24].forEach((d, i) => c.q.at(d, () => c.fx.arc(c.p, c.ang + i * 2.1, 30 + i * 8, i === 1 ? '#fff0cf' : '#ffd166', 0.26, 3.2, 8 - i * 2)));
    c.fx.ring(c.p, c.r + 0.4, '#ffd166', 0.5, 0.4);
    c.fx.kick(4);
  },
  moon_wave: (c) => {
    c.fx.arc(c.p, c.ang, 38, '#cfdcff', 0.28, 3.4, 8);
    c.fx.wave(at(c, 0.6), c.u.x, c.u.y, c.r + 0.5, '#9ab8ff', 0.45);
    for (let i = 1; i <= c.r; i++) c.q.at(i * 0.05, () => c.fx.burst(at(c, i), '#e6efff', 3, 40, 40, 0.55, 2));
    c.fx.kick(3);
  },
  parry: (c) => {
    c.fx.ring(c.p, 1.2, '#ffe9a3', 0.3, 0.2);
    c.fx.pop(at(c, 0.8), '#ffffff', 1.5); // the clang
    c.fx.burst(at(c, 0.8), '#fff0cf', 10, 130, 20, 0.3, 2.2);
  },
  war_cry: (c) => {
    [0, 0.18, 0.36].forEach((d, i) => c.q.at(d, () => c.fx.ring(c.p, 2.2 + i * 0.9, '#ff6b5b', 0.5, 0.5, false)));
    c.fx.burst(c.p, '#ffb09c', 14, 70, 90, 0.7, 2.6);
    c.fx.kick(6);
  },

  // ── blade
  ember_slash: (c) => {
    const t = tgt(c);
    c.fx.arc(c.p, c.ang, 42, '#ff7a2a', 0.34, 3.6, 10);
    c.fx.arc(c.p, c.ang, 36, '#ffd18a', 0.26, 3.2, 4);
    c.q.at(0.1, () => {
      c.fx.ring(t, 1.5, '#ff5a1f', 0.45);
      c.fx.burst(t, '#ff7a2a', 14, 70, 110, 0.7, 2.6); // embers rise
      c.fx.kick(4);
    });
  },
  rend: (c) => {
    const t = tgt(c);
    for (let i = 0; i < 3; i++) c.q.at(i * 0.07, () => c.fx.streak({ x: t.x - 0.9 + i * 0.1, y: t.y - 0.5 + i * 0.5 }, { x: t.x + 0.9 - i * 0.1, y: t.y + 0.5 - i * 0.5 }, '#ff4d4d', 0.22));
    c.q.at(0.15, () => c.fx.burst(t, '#b3262a', 12, 100, 40, 0.5, 2.4));
  },
  execute: (c) => {
    const t = tgt(c);
    c.fx.white = Math.max(c.fx.white, 0.45);
    c.fx.streak({ x: t.x - 0.2, y: t.y - 2.6 }, t, '#ffffff', 0.18); // one straight cut from above
    c.q.at(0.1, () => {
      c.fx.ring(t, 0.5, '#2a0a0a', 0.35, 1.8, true);
      c.fx.ring(t, 1.8, '#ff3b3b', 0.4);
      c.fx.pop(t, '#ffffff', 2);
      c.fx.kick(6);
    });
  },
  verdict: (c) => {
    const t = tgt(c);
    c.fx.streak({ x: t.x, y: t.y - 3.2 }, t, '#ffe9a3', 0.3);
    c.q.at(0.18, () => {
      c.fx.ring(t, 2, '#ffd166', 0.55, 0.3, false);
      c.fx.ring(t, 1.1, '#fff3c4', 0.5);
      c.fx.streak({ x: t.x - 1.3, y: t.y }, { x: t.x + 1.3, y: t.y }, '#ffe9a3', 0.3); // a cross of light
      c.fx.streak({ x: t.x, y: t.y - 1.3 }, { x: t.x, y: t.y + 1.3 }, '#ffe9a3', 0.3);
      c.fx.white = Math.max(c.fx.white, 0.5);
      c.fx.kick(6);
    });
  },

  // ── hammer
  quake: (c) => {
    c.fx.shock(c.p, c.r + 0.8, '#ffb347', 0.75);
    c.fx.ring(c.p, c.r + 0.4, '#ffd99a', 0.5, 0.3);
    c.q.at(0.12, () => c.fx.ring(c.p, c.r * 0.6, '#f0d9b0', 0.4, 0.3, false));
    c.fx.burst(c.p, '#e8cf9c', 16, 130, 60, 0.6, 3);
    c.fx.kick(9);
  },
  stun: (c) => {
    const t = tgt(c);
    c.fx.pop(t, '#ffffff', 1.5);
    c.fx.ring(t, 1.8, '#7fb4ff', 0.5);
    for (let i = 0; i < 5; i++) c.q.at(i * 0.06, () => c.fx.burst({ x: t.x + rnd(0.5), y: t.y + rnd(0.5) }, '#ffe9a3', 2, 20, 70, 0.8, 2.6)); // stars around the head
    c.fx.kick(5);
  },
  forge_slam: (c) => {
    const t = c.t ?? at(c, c.r * 0.6);
    c.fx.arc(c.p, c.ang, 40, '#ff8a3a', 0.4, 3.4, 12);
    c.q.at(0.14, () => {
      c.fx.ring(c.p, c.r + 0.4, '#ff6b2a', 0.5);
      c.fx.burst(t, '#ffb347', 18, 140, 140, 0.8, 2.4); // sparks off the anvil
      c.fx.burst(c.p, '#ffd18a', 10, 90, 100, 0.6, 2);
      c.fx.kick(8);
    });
  },
  hammer_beat: (c) => {
    [0, 0.2, 0.4].forEach((d, i) => c.q.at(d, () => {
      c.fx.ring(c.p, 1.4 + i * 0.4, '#ffd166', 0.28, 0.3, false);
      c.fx.pop(c.p, '#fff0cf', 0.9 + i * 0.2);
      c.fx.kick(3);
    }));
  },

  // ── dagger
  dash: (c) => {
    for (let i = 0; i < 4; i++) c.fx.streak(at(c, -0.2 - i * 0.5, rnd(0.35)), at(c, -1.2 - i * 0.5, rnd(0.35)), '#d6e6ff', 0.25);
    c.fx.burst(c.p, '#c9d8ee', 6, 50, 15, 0.3, 2);
  },
  frenzy: (c) => {
    for (let i = 0; i < 5; i++) c.q.at(i * 0.1, () => {
      c.fx.pop({ x: c.p.x + rnd(0.7), y: c.p.y + rnd(0.7) }, i % 2 ? '#ff8a5b' : '#ffd166', 1 + i * 0.1);
      c.fx.arc(c.p, c.ang + i * 1.3, 22, '#ff8a5b', 0.14, 2.2, 4);
    });
    c.fx.ring(c.p, 1.6, '#ff6b5b', 0.5, 0.4, false);
  },
  shadow_stab: (c) => {
    const t = tgt(c);
    c.fx.burst(c.p, '#3a2a55', 8, 50, 30, 0.4, 3); // it vanishes
    c.fx.streak(c.p, t, '#a98cff', 0.16);
    c.q.at(0.08, () => {
      c.fx.pop(t, '#e2d6ff', 1.4);
      c.fx.burst(t, '#6b4fb0', 8, 100, 30, 0.35, 2.4);
      c.fx.kick(3);
    });
  },
  night_step: (c) => {
    c.fx.burst(c.p, '#2d1f4a', 14, 60, 50, 0.6, 3.4);
    c.fx.ring(c.p, 1.2, '#7a5fc0', 0.45, 0.3, false);
    c.q.at(0.18, () => {
      const e = at(c, 3);
      c.fx.burst(e, '#2d1f4a', 12, 60, 50, 0.6, 3.2);
      c.fx.pop(e, '#b9a3ff', 1.0);
    });
  },

  // ── spear
  pierce: (c) => {
    const t = tgt(c);
    c.fx.streak(at(c, 0.4), at(c, Math.max(2.4, Math.hypot(t.x - c.p.x, t.y - c.p.y) + 0.4)), '#e8f4ff', 0.2);
    c.q.at(0.1, () => {
      c.fx.pop(t, '#ffffff', 1.4);
      c.fx.ring(t, 0.9, '#bcd8ff', 0.3);
      c.fx.kick(3);
    });
  },
  seal_strike: (c) => {
    const t = tgt(c);
    c.fx.streak(at(c, 0.4), t, '#d8ecff', 0.2);
    c.q.at(0.12, () => {
      c.fx.ring(t, 1.5, '#8fc4ff', 0.6, 0.3, false);
      c.fx.ring(t, 0.9, '#ffffff', 0.5, 0.2, false);
      c.fx.streak({ x: t.x - 1, y: t.y - 1 }, { x: t.x + 1, y: t.y + 1 }, '#bcd8ff', 0.4); // the seal's marks
      c.fx.streak({ x: t.x + 1, y: t.y - 1 }, { x: t.x - 1, y: t.y + 1 }, '#bcd8ff', 0.4);
      c.fx.kick(4);
    });
  },
  spear_sweep: (c) => {
    c.fx.arc(c.p, c.ang, 48, '#e8f4ff', 0.34, Math.PI * 1.6, 7);
    c.fx.ring(c.p, c.r + 0.3, '#bcd8ff', 0.4, 0.5, false);
    c.fx.burst(c.p, '#cdbf9e', 8, 100, 20, 0.4, 2.2);
    c.fx.kick(4);
  },
  spear_throw: (c) => {
    c.fx.streak(at(c, 0.5), at(c, c.r + 0.5), '#ffffff', 0.35);
    c.fx.wave(at(c, 0.5), c.u.x, c.u.y, c.r, '#bcd8ff', 0.4);
    c.q.at(0.25, () => {
      const e = at(c, c.r);
      c.fx.pop(e, '#ffffff', 1.4);
      c.fx.burst(e, '#d8ecff', 8, 90, 40, 0.4, 2.2);
    });
  },

  // ── bow
  quick_shot: (c) => {
    const t = tgt(c);
    c.fx.streak(at(c, 0.5), t, '#d9f0b0', 0.16);
    c.q.at(0.1, () => {
      c.fx.pop(t, '#f4ffd6', 1.1);
      c.fx.burst(t, '#b6d77a', 6, 80, 30, 0.3, 2);
    });
  },
  arrow_rain: (c) => {
    const t = tgt(c);
    c.fx.ring(t, c.r + 0.3, '#9bd37a', 0.9, 0.4, false);
    for (let i = 0; i < 12; i++)
      c.q.at(0.1 + i * 0.05, () => {
        const x = t.x + rnd(c.r);
        const y = t.y + rnd(c.r);
        c.fx.streak({ x: x - 0.4, y: y - 3 }, { x, y }, '#d9f0b0', 0.2);
        c.fx.burst({ x, y }, '#9bd37a', 2, 40, 20, 0.25, 1.8);
      });
    c.q.at(0.45, () => c.fx.kick(3));
  },
  pin_shot: (c) => {
    const t = tgt(c);
    c.fx.streak(at(c, 0.5), t, '#ffe9a3', 0.16);
    c.q.at(0.1, () => {
      c.fx.pop(t, '#ffffff', 1.2);
      c.fx.ring(t, 0.8, '#ffd166', 0.7, 0.2, false); // the pin holds it down
      for (let i = 0; i < 3; i++) c.fx.burst(t, '#ffe9a3', 2, 20, 60, 0.8, 2.6);
    });
  },
  snipe: (c) => {
    const t = tgt(c);
    c.fx.ring(t, 0.5, '#ff4d4d', 0.5, 2.2, false); // the crosshair closes
    c.fx.streak({ x: t.x - 1.2, y: t.y }, { x: t.x + 1.2, y: t.y }, '#ff4d4d', 0.5);
    c.fx.streak({ x: t.x, y: t.y - 1.2 }, { x: t.x, y: t.y + 1.2 }, '#ff4d4d', 0.5);
    c.q.at(0.5, () => {
      c.fx.streak(at(c, 0.5), t, '#ffffff', 0.18);
      c.fx.pop(t, '#ffffff', 2.2);
      c.fx.ring(t, 1.6, '#ff6b5b', 0.4);
      c.fx.white = Math.max(c.fx.white, 0.35);
      c.fx.kick(6);
    });
  },

  // ── staff
  fire_bolt: (c) => {
    const t = tgt(c);
    c.fx.burst(at(c, 0.6), '#ffb347', 6, 40, 40, 0.3, 2.6);
    c.fx.streak(at(c, 0.6), t, '#ff7a2a', 0.22);
    c.fx.streak(at(c, 0.6, 0.12), t, '#ffd18a', 0.2);
    c.q.at(0.14, () => {
      c.fx.ring(t, 1.4, '#ff5a1f', 0.45);
      c.fx.pop(t, '#fff0cf', 1.5);
      c.fx.burst(t, '#ff7a2a', 14, 80, 120, 0.8, 2.6);
      c.fx.kick(4);
    });
  },
  frost_nova: (c) => {
    c.fx.ring(c.p, c.r + 0.4, '#8fd8ff', 0.55, 0.3);
    c.q.at(0.1, () => c.fx.ring(c.p, c.r * 0.7, '#e6f7ff', 0.4, 0.3, false));
    c.fx.burst(c.p, '#e6f7ff', 18, 130, 70, 0.7, 2.2); // ice shards
    c.fx.burst(c.p, '#8fd8ff', 10, 100, 40, 0.6, 3);
    c.fx.kick(5);
  },
  arcane_ward: (c) => {
    c.fx.ring(c.p, 1.3, '#b48cff', 0.5, 2.2, false);
    c.q.at(0.15, () => c.fx.ring(c.p, 1.7, '#e0ccff', 0.7, 0.5, false));
    c.fx.burst(c.p, '#c9a8ff', 10, 45, 70, 0.8, 2.2);
  },
  mend: (c) => {
    for (let i = 0; i < 4; i++) c.q.at(i * 0.12, () => c.fx.pop({ x: c.p.x + rnd(0.6), y: c.p.y + rnd(0.6) }, '#8fffb0', 1.1)); // little crosses of light
    c.fx.burst(c.p, '#8fffb0', 12, 25, 100, 1.0, 2.4);
    c.fx.ring(c.p, 1.4, '#c9ffd6', 0.8, 0.3, false);
  },

  // ── faction skills
  village_warmth: (c) => {
    c.fx.burst(c.p, '#ffb347', 14, 30, 90, 1.0, 2.6);
    c.fx.ring(c.p, 1.6, '#ffd18a', 0.9, 0.3, false);
    c.q.at(0.3, () => c.fx.pop(c.p, '#fff0cf', 1.2));
  },
  village_shield: (c) => {
    c.fx.ring(c.p, 1.4, '#7fd8c8', 0.45, 2.1, false);
    c.q.at(0.12, () => c.fx.ring(c.p, 1.9, '#c9f5ec', 0.7, 0.5, false));
    c.fx.pop(c.p, '#e6fff9', 1.0);
  },
};

/** Stands in for the combat effects when a skill draws its own: every call does nothing. */
export const NO_FX = new Proxy({} as CombatFx, { get: () => () => undefined, set: () => true });

/** Plays a skill's own effects; returns false when it has none (the caller keeps its generic ones). */
export function playSkillFx(id: string, c: Omit<FxCtx, 'ang'> & { ang?: number }): boolean {
  const play = SKILL_FX[id];
  if (!play) return false;
  play({ ...c, ang: c.ang ?? screenAngle(c.u.x, c.u.y) });
  return true;
}
