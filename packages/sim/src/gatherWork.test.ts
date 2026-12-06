import { describe, expect, it } from 'vitest';
import { CONTENT as C } from '@starlight/content/content';
import { buildVillage } from './world/world';
import { act, gatherMs, newVillage, type VillageState } from './village';

const W = buildVillage();
const fresh = (): VillageState => ({ ...newVillage(C, W.parcels, 7, 1_000, W.nodes), stamina: 100 });
const ok = (s: VillageState, a: Parameters<typeof act>[1]): VillageState => {
  const r = act(s, a, C);
  if (!r.ok) throw new Error(r.reason);
  return r.state;
};

describe('timed gathering', () => {
  it('every gatherable node type has a work time', () => {
    for (const [id, n] of Object.entries(C.nodeTypes)) if (id !== 'pond') expect(n.workMs, id).toBeGreaterThanOrEqual(500);
  });

  it('starting consumes nothing and records the job', () => {
    const s0 = fresh();
    const s = ok(s0, { kind: 'gatherStart', node: 'tree-1' });
    expect(s.work).toMatchObject({ node: 'tree-1', durMs: gatherMs(s0, 'wood', C) });
    expect(s.stamina).toBe(s0.stamina);
    expect(s.items).toEqual(s0.items);
    expect(s.skills.gathering).toBe(s0.skills.gathering);
  });

  it('cannot be completed early or without a job, and works once the time has passed', () => {
    const start = ok(fresh(), { kind: 'gatherStart', node: 'tree-1' });
    expect(act(fresh(), { kind: 'gather', node: 'tree-1' }, C)).toMatchObject({ ok: false });
    expect(act(start, { kind: 'gather', node: 'tree-1' }, C)).toMatchObject({ ok: false, reason: expect.stringContaining('Chưa xong') });
    const later = { ...start, gameMs: start.gameMs + start.work!.durMs };
    const done = ok(later, { kind: 'gather', node: 'tree-1' });
    expect(done.items['res:log']).toBeGreaterThanOrEqual(1);
    expect(done.work).toBeNull();
    // A second completion needs a new job.
    expect(act(done, { kind: 'gather', node: 'tree-1' }, C)).toMatchObject({ ok: false });
  });

  it('a job on one node cannot complete another', () => {
    const start = ok(fresh(), { kind: 'gatherStart', node: 'tree-1' });
    const later = { ...start, gameMs: start.gameMs + 60_000 };
    expect(act(later, { kind: 'gather', node: 'rock-1' }, C)).toMatchObject({ ok: false });
  });

  it('cancel consumes nothing', () => {
    const before = fresh();
    const s = ok(ok(before, { kind: 'gatherStart', node: 'tree-1' }), { kind: 'gatherCancel' });
    expect(s.work).toBeNull();
    expect(s.items).toEqual(before.items);
    expect(s.stamina).toBe(100);
  });

  it('someone else taking the last unit first refuses the completion and spends nothing', () => {
    const s0 = fresh();
    s0.nodes['tree-1'] = { type: 'wood', stock: 1, regenMs: 0, exhausted: false };
    const start = ok(s0, { kind: 'gatherStart', node: 'tree-1' });
    const taken = { ...start, gameMs: start.gameMs + 9_999, nodes: { ...start.nodes, 'tree-1': { ...start.nodes['tree-1'], stock: 0 } } };
    const r = act(taken, { kind: 'gather', node: 'tree-1' }, C);
    expect(r).toMatchObject({ ok: false, reason: 'Người khác đã lấy trước rồi.' });
  });

  it('a run-down player cannot start', () => {
    expect(act({ ...fresh(), stamina: 0 }, { kind: 'gatherStart', node: 'tree-1' }, C)).toMatchObject({ ok: false });
  });

  it('takes less time with skill and a tool, never below the floor', () => {
    const s = fresh();
    const base = gatherMs(s, 'wood', C);
    expect(base).toBe(C.nodeTypes.wood.workMs);
    const skilled = gatherMs({ ...s, skills: { ...s.skills, gathering: 1e6 } }, 'wood', C);
    expect(skilled).toBeLessThan(base);
    const axe = gatherMs({ ...s, items: { ...s.items, 'tool:axe': 1 } }, 'wood', C);
    expect(axe).toBeLessThan(base);
    const upgraded = gatherMs({ ...s, items: { ...s.items, 'tool:axe': 1 }, toolLevels: { 'tool:axe': 2 } }, 'wood', C);
    expect(upgraded).toBeLessThan(axe);
    for (const id of Object.keys(C.nodeTypes)) if (id !== 'pond') expect(gatherMs({ ...s, skills: { ...s.skills, gathering: 1e6 }, items: { 'tool:axe': 1, 'tool:pick': 1 }, toolLevels: { 'tool:axe': 2, 'tool:pick': 2 } }, id, C)).toBeGreaterThanOrEqual(C.gatherWork.minMs);
  });
});
