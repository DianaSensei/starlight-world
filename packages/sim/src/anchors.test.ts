import { describe, expect, it } from 'vitest';
import { CONTENT } from '@starlight/content/content';
import { anchorFor, isInReach, NPC_RANGE, WORK_RANGE } from './anchors';
import { buildVillage, findPath, walkable } from './world/world';

describe('anchors', () => {
  it('needs no place for self actions', () => {
    expect(anchorFor({ kind: 'eat', key: 'x' }, CONTENT)).toBeNull();
    expect(isInReach(null, 999, 999)).toBe(true);
  });
  it('anchors talking to the resident', () => {
    const a = anchorFor({ kind: 'talk', npc: 'smith' }, CONTENT);
    expect(isInReach(a, 7, 8)).toBe(true);
    expect(isInReach(a, 60, 60)).toBe(false);
  });
  it('an unknown resident is never reachable', () => {
    expect(isInReach(anchorFor({ kind: 'talk', npc: 'nobody' }, CONTENT), 0, 0)).toBe(false);
  });
  it('anchors seed buying to Pell (and the market), selling to the merchant', () => {
    const pell = CONTENT.residents.find((r) => r.id === 'farmer')!.places.work;
    expect(isInReach(anchorFor({ kind: 'buy', crop: 'wheat', qty: 1 }, CONTENT), pell[0], pell[1])).toBe(true);
    expect(isInReach(anchorFor({ kind: 'buy', crop: 'wheat', qty: 1 }, CONTENT), 70, 148)).toBe(false);
  });
  it('spare gear sells from anywhere, as the character sheet offers it', () => {
    const gear = [...CONTENT.goods.entries()].find(([, g]) => g.gear)![0];
    expect(anchorFor({ kind: 'sell', key: gear, qty: 1 }, CONTENT)).toBeNull();
  });
  it('a delivery from the notice board needs no place', () => {
    expect(anchorFor({ kind: 'deliver', npc: 'hermit' }, CONTENT)).toBeNull();
  });
  it('anchors the shop to the merchant', () => {
    expect(isInReach(anchorFor({ kind: 'buy', crop: 'wheat', qty: 1 }, CONTENT), 21, 13)).toBe(true);
    expect(isInReach(anchorFor({ kind: 'sell', key: 'wheat', qty: 1 }, CONTENT), 70, 148)).toBe(false);
  });
  it('a fight must be near the monster\'s zone, a chest near a chest area', () => {
    const z = CONTENT.combat.zones[0];
    const [x0, y0, x1, y1] = z.area;
    const a = anchorFor({ kind: 'defeat', monster: z.monster }, CONTENT);
    expect(isInReach(a, (x0 + x1) / 2, (y0 + y1) / 2)).toBe(true);
    expect(isInReach(a, x1 + 200, y1 + 200)).toBe(false);
    expect(isInReach(anchorFor({ kind: 'hurt', monster: z.monster }, CONTENT), x0 - 3, y0)).toBe(true);
    const c = CONTENT.combat.chests.areas[0].area;
    expect(isInReach(anchorFor({ kind: 'openChest', tier: 'wood' }, CONTENT), c[0], c[1])).toBe(true);
    expect(isInReach(anchorFor({ kind: 'openChest', tier: 'wood' }, CONTENT), c[2] + 200, c[3] + 200)).toBe(false);
    // Gold chests come up only in the far areas: the southern clearing, well away from them, does not count for one.
    const [sx, sy] = [30, 60];
    expect(CONTENT.combat.chests.areas.some((a) => !a.weights.gold && sx >= a.area[0] && sx <= a.area[2] && sy >= a.area[1] && sy <= a.area[3])).toBe(true);
    expect(isInReach(anchorFor({ kind: 'openChest', tier: 'gold' }, CONTENT), sx, sy)).toBe(false);
    expect(isInReach(anchorFor({ kind: 'openChest', tier: 'wood' }, CONTENT), sx, sy)).toBe(true);
  });
  it("counts a resident on their way round what this player built", () => {
    // A long wall across the middle of Pell's walk to work, as a player's fences or houses could make it.
    const open = { ...buildVillage(), openStage: Infinity };
    const pell = CONTENT.residents.find((r) => r.id === 'farmer')!;
    const [home, work] = [pell.places.home, pell.places.work];
    const route = findPath(open, { x: home[0], y: home[1] }, { x: work[0], y: work[1] })!;
    const mid = route[Math.floor(route.length / 2)];
    const [mx, my] = [Math.round(mid.x), Math.round(mid.y)];
    const walk = (x: number, y: number) => walkable(open, x, y) && !(y === my && Math.abs(x - mx) <= 6);
    const blocked = open.blocked.map((row, y) => row.map((_, x) => !walk(x, y)));
    const detour = findPath({ ...open, blocked, gates: [], openStage: Infinity }, { x: home[0], y: home[1] }, { x: work[0], y: work[1] })!;
    const shared = anchorFor({ kind: 'talk', npc: 'farmer' }, CONTENT)!;
    const off = (x: number, y: number) => Math.min(...shared.spots.map(([sx, sy]) => Math.hypot(sx - x, sy - y)));
    const far = detour.reduce((a, b) => (off(b.x, b.y) > off(a.x, a.y) ? b : a));
    // The way round takes Pell past where the shared map would let a player talk to them.
    expect(off(far.x, far.y)).toBeGreaterThan(NPC_RANGE);
    expect(isInReach(shared, far.x, far.y)).toBe(false);
    const own = anchorFor({ kind: 'talk', npc: 'farmer' }, CONTENT, walk);
    expect(isInReach(own, far.x, far.y)).toBe(true);
    expect(isInReach(anchorFor({ kind: 'buy', crop: 'wheat', qty: 1 }, CONTENT, walk), far.x, far.y)).toBe(true);
    // Somewhere nobody walks is still too far.
    expect(isInReach(own, 70, 148)).toBe(false);
  });
});

describe('work anchors', () => {
  it('a plot tile, a pond and a workshop need the player close by', () => {
    const tile = anchorFor({ kind: 'till', x: 3, y: 27 }, CONTENT);
    expect(isInReach(tile, 3, 27)).toBe(true);
    expect(isInReach(tile, 3 + WORK_RANGE + 1, 27)).toBe(false);
    const pond = anchorFor({ kind: 'fish', pond: 'pond-1', perfect: false }, CONTENT);
    expect(isInReach(pond, 15, 17)).toBe(true);
    expect(isInReach(pond, 5, 5)).toBe(false);
    const forge = anchorFor({ kind: 'queue', station: 'forge', recipe: 'x' }, CONTENT);
    expect(isInReach(forge, 7, 6)).toBe(true);
    expect(isInReach(forge, 20, 20)).toBe(false);
  });
  it('a workshop or pond that is not on the shared map is not checked', () => {
    expect(anchorFor({ kind: 'collect', station: 'sawmill' }, CONTENT)).toBeNull();
    expect(anchorFor({ kind: 'fish', pond: 'dug-3-4', perfect: false }, CONTENT)).toBeNull();
  });
});
