import { describe, expect, it } from 'vitest';
import { CONTENT as C } from '@starlight/content/content';
import { dayMs } from './clock';
import { act, advance, catchUp, newVillage, RELIEF_SEEDS, tileAt, type VillageState } from './village';

const PARCELS = [{ id: 'home', x0: 0, y0: 0, w: 4, h: 4, starter: true }];
const fresh = (): VillageState => newVillage(C, PARCELS, 7, 0);
const season = dayMs(C.rules) * C.rules.time.daysPerSeason;
/** The start of a winter day. */
const winter = (): VillageState => ({ ...fresh(), gameMs: season * 3, stamina: 10 });

describe('weather and rest', () => {
  it('cold at home slows recovery but never reverses it', () => {
    const r = advance(winter(), dayMs(C.rules) / 4, C);
    expect(r.state.stamina).toBeGreaterThan(10 + C.rules.stamina.regenPerGameHour * 6 * 0.49);
  });

  it('a player who is away rests fully, cold or not', () => {
    const r = advance(winter(), dayMs(C.rules) / 4, C, { away: true });
    expect(r.state.stamina).toBeCloseTo(Math.min(100, 10 + C.rules.stamina.regenPerGameHour * 6));
  });
});

describe('time away', () => {
  it('asks for rent once at most, and never locks the plot', () => {
    const rich = catchUp({ ...fresh(), gold: 1000 }, C.rules.time.offlineCapHours * 3_600_000, C);
    expect(rich.state.gold).toBe(1000 - C.rules.land.starterRentPerSeason);
    const broke = catchUp({ ...fresh(), gold: 0 }, C.rules.time.offlineCapHours * 3_600_000, C);
    expect(broke.state.plots[0].locked).toBe(false);
  });
});

describe('nothing left', () => {
  it('can still bring in a ripe crop with no stamina', () => {
    const s = fresh();
    Object.assign(tileAt(s, 0, 0)!, { soil: 'tilled', crop: { id: 'turnip', growth: 1, regrowing: false } });
    const r = act({ ...s, stamina: 0 }, { kind: 'harvest', x: 0, y: 0 }, C);
    expect(r.ok && r.state.stamina).toBe(0);
  });

  it('gets a few seeds the next morning, and only then', () => {
    const broke = { ...fresh(), gold: 0, items: {} };
    const r = advance(broke, dayMs(C.rules), C);
    const help = r.events.find((e) => e.type === 'relief');
    expect(help).toMatchObject({ seeds: RELIEF_SEEDS });
    expect(advance(fresh(), dayMs(C.rules), C).events.some((e) => e.type === 'relief')).toBe(false);
  });
});
