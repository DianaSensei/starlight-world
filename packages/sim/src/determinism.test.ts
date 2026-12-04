/**
 * M0 safety net for the online plan (docs/online): the rules engine must be a
 * pure function of (state, input, content). A server and a client, or a server
 * and its own replay, can only agree if the same inputs give the same bytes.
 * These tests pin that down before the sim is split into WorldState/PlayerState.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CONTENT } from '@starlight/content/content';
import { checkIns, simulate } from './simulate';
import { buildVillage } from './world/world';
import { advance, catchUp, newVillage, parseVillage } from './village';

const C = CONTENT;
const PARCELS = [{ id: 'home', x0: 0, y0: 0, w: 4, h: 4, starter: true }];
const json = (v: unknown) => JSON.stringify(v);

afterEach(() => vi.restoreAllMocks());

/** Make any hidden use of ambient randomness or wall clock fail loudly. */
function forbidAmbient() {
  vi.spyOn(Math, 'random').mockImplementation(() => {
    throw new Error('Math.random used inside the rules engine');
  });
  vi.spyOn(Date, 'now').mockImplementation(() => {
    throw new Error('Date.now used inside the rules engine');
  });
}

describe('determinism (online M0)', () => {
  it('buildVillage (world + worldgen) returns identical output on every call', () => {
    forbidAmbient();
    const a = buildVillage();
    const b = buildVillage();
    expect(json(a)).toBe(json(b));
    expect(a.nodes.length).toBeGreaterThan(0);
  });

  it('newVillage + advance for 3 real hours gives identical state for identical input', () => {
    forbidAmbient();
    const nodes = buildVillage().nodes;
    const run = () => {
      let s = newVillage(C, PARCELS, 4242, 0, nodes);
      const events: unknown[] = [];
      // 3 real hours in 5 s steps (several game days at the game's clock speed).
      for (let t = 0; t < 3 * 3_600_000; t += 5_000) {
        const r = advance(s, 5_000, C);
        s = r.state;
        events.push(...r.events);
      }
      return json({ s, events });
    };
    expect(run()).toBe(run());
  });

  it('catchUp after a long absence is deterministic', () => {
    forbidAmbient();
    const nodes = buildVillage().nodes;
    const s0 = newVillage(C, PARCELS, 7, 1_000, nodes);
    const a = catchUp(s0, 1_000 + 6 * 3_600_000, C);
    const b = catchUp(s0, 1_000 + 6 * 3_600_000, C);
    expect(json(a)).toBe(json(b));
  });

  it('different world seeds give different worlds (the seed is actually used)', () => {
    const nodes = buildVillage().nodes;
    const a = newVillage(C, PARCELS, 1, 0, nodes);
    const b = newVillage(C, PARCELS, 2, 0, nodes);
    expect(json(a)).not.toBe(json(b));
  });

  it('the balance simulator (scripted player through act/advance) is deterministic', () => {
    forbidAmbient();
    const sched = checkIns('determinism', 30, 2, 8 * 60);
    expect(json(simulate(C, sched, { seed: 99 }))).toBe(json(simulate(C, sched, { seed: 99 })));
  });

  it('a state survives serialize -> parse -> serialize unchanged', () => {
    const nodes = buildVillage().nodes;
    const s = advance(newVillage(C, PARCELS, 5, 0, nodes), 3_600_000, C).state;
    const once = json(parseVillage(JSON.parse(json(s)), C));
    const twice = json(parseVillage(JSON.parse(once), C));
    expect(twice).toBe(once);
  });
});
