import RAPIER from '@dimforge/rapier3d-compat';
import { DT } from '@starlight/sim';
import { beforeAll, expect, test } from 'vitest';
import { Gossip, TALK } from './gossip';
import { Host } from './host';
import { Mirror } from './mirror';
import { cleanText, parseClientMsg, type Said, type ServerMsg } from './protocol';

beforeAll(() => RAPIER.init());

/** Somebody in a town with all they hear. */
function seat(h: Host, name: string, tab = ''): { id: number; m: Mirror; heard: string[]; past: Said[]; notes: string[] } {
  const out = { id: 0, m: new Mirror(), heard: [] as string[], past: [] as Said[], notes: [] as string[] };
  out.m.onChat = (s) => out.heard.push(`${s.name}: ${s.text}`);
  out.m.onPast = (l) => out.past.push(...l);
  out.m.onNote = (n) => out.notes.push(n.text);
  const p = h.join((msg: ServerMsg) => out.m.take(JSON.parse(JSON.stringify(msg)) as ServerMsg), name, 2, tab && `mark-${name}`, tab);
  if (typeof p === 'string') throw new Error(p);
  out.id = p.id;
  return out;
}

test('a line goes to everybody, with the place only when it is asked for', () => {
  const h = new Host(RAPIER, 3, true);
  const [a, b] = [seat(h, 'An'), seat(h, 'Bình')];
  const got: Said[] = [];
  b.m.onChat = (s) => got.push(s);
  h.receive(a.id, { t: 'chat', text: 'chào' });
  h.receive(a.id, { t: 'chat', text: 'ra đây', here: true });
  expect(a.heard).toEqual(['An: chào', 'An: ra đây']);
  expect(got.map((s) => [s.from, s.name, s.color, s.text])).toEqual([[a.id, 'An', 2, 'chào'], [a.id, 'An', 2, 'ra đây']]);
  expect(got[0].at).toBeUndefined();
  const at = h.game.world.players.get(a.id)!.body.translation();
  expect(Math.hypot(got[1].at![0] - at.x, got[1].at![1] - at.y, got[1].at![2] - at.z)).toBeLessThan(0.02);
  expect(got[1].when).toBeGreaterThan(got[0].when);
  h.game.world.dispose();
});

test('whoever says too much at once is told so, and may go on after a while', () => {
  const h = new Host(RAPIER, 3, true);
  const [a, b] = [seat(h, 'An'), seat(h, 'Bình')];
  for (let i = 0; i < TALK.burst + 6; i++) h.receive(a.id, { t: 'chat', text: `${i}` });
  expect(b.heard).toHaveLength(TALK.burst);
  h.step();
  expect(a.notes.filter((n) => n.includes('chậm lại'))).toHaveLength(6);
  expect(b.notes.some((n) => n.includes('chậm lại'))).toBe(false);
  // The others are not held up by it.
  h.receive(b.id, { t: 'chat', text: 'ồn quá' });
  expect(a.heard.at(-1)).toBe('Bình: ồn quá');
  for (let i = 0; i < (TALK.every / DT) * 2 + 4; i++) h.step();
  for (let i = 0; i < 5; i++) h.receive(a.id, { t: 'chat', text: 'nữa' });
  expect(b.heard.filter((x) => x.endsWith('nữa'))).toHaveLength(2);
  h.game.world.dispose();
});

test('a newcomer hears what was said last, and nothing of it is saved', () => {
  const h = new Host(RAPIER, 3, true);
  const a = seat(h, 'An');
  expect(a.past).toEqual([]);
  h.receive(a.id, { t: 'chat', text: 'ở Chợ Đêm nhé' });
  const b = seat(h, 'Bình');
  expect(b.past.map((s) => s.text)).toEqual(['ở Chợ Đêm nhé']);
  expect(b.heard).toEqual([]);
  expect(JSON.stringify(h.save())).not.toContain('ở Chợ Đêm nhé');
  h.game.world.dispose();
});

test('the list stays short, forgets what is long past, and no two lines have the same time', () => {
  const g = new Gossip();
  const line = (text: string, clock: number): Said => g.add({ from: 1, name: 'An', color: 1, text }, clock);
  for (let i = 0; i < 50; i++) line(`${i}`, 1000);
  const past = g.recent(1000);
  expect(past).toHaveLength(30);
  expect(past.at(-1)!.text).toBe('49');
  expect(new Set(past.map((l) => l.when)).size).toBe(30);
  expect(g.recent(1000 + 31 * 60_000)).toEqual([]);
});

test('the others see that somebody writes, until the line comes or the pen is put down', () => {
  const h = new Host(RAPIER, 3, true);
  const [a, b] = [seat(h, 'An', 'aaaaaaaa'), seat(h, 'Bình')];
  const writes = (): boolean => b.m.players.get(a.id)!.writes;
  h.receive(a.id, { t: 'writes', on: true });
  expect(writes()).toBe(true);
  expect(a.m.players.get(a.id)!.writes).toBe(false);
  h.receive(a.id, { t: 'chat', text: 'đây' });
  expect(writes()).toBe(false);
  // Its mouth moves for as long as the line takes.
  expect(b.m.players.get(a.id)!.says).toBeGreaterThan(b.m.shown);
  h.receive(a.id, { t: 'writes', on: true });
  h.receive(a.id, { t: 'writes', on: false });
  expect(writes()).toBe(false);
  // A line that breaks in the middle of a word does not leave somebody writing for ever.
  h.receive(a.id, { t: 'writes', on: true });
  h.lost(a.id, 30);
  expect(writes()).toBe(false);
  h.game.world.dispose();
});

test('words are taken as they are meant, without what nobody can see', () => {
  // Written letter by letter with its marks after it, as some keyboards do.
  expect(cleanText('Phố Đậu'.normalize('NFD'), 40)).toBe('Phố Đậu');
  expect(cleanText('a\u202egnp.exe', 40)).toBe('agnp.exe');
  expect(cleanText('\u200b\u2060 \u200b', 40)).toBe('');
  expect(cleanText(`x${'\u0301\u0302\u0303'.repeat(40)}y`, 120).length).toBeLessThan(6);
  expect(cleanText('👨‍👩‍👧 1️⃣', 40)).toBe('👨‍👩‍👧 1️⃣');
  expect(parseClientMsg({ t: 'chat', text: 'đây', here: 1 })).toEqual({ t: 'chat', text: 'đây', here: false });
  expect(parseClientMsg({ t: 'writes', on: 'x' })).toEqual({ t: 'writes', on: false });
});
