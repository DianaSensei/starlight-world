import type { Toll } from './bell';
import { cargoDef } from './cargo';
import type { Mind } from './critters';
import type { Game } from './game';
import { dist, type Vec } from './math';
import { bellSize, partDef } from './parts';

/** Food so soon after a bell belongs to it, s. */
const SOON = 14;
/** After so many such meals an animal knows the note. One that has given it up needs a single one. */
const MEALS = 3;
/** So often it comes for nothing before it gives up. */
const FAITH = 5;
/** It stops this far from the bell, m, waits so long, s, and has gone as far as it can when it gets no closer for a while, s. */
const NEAR = 1.7;
const WAITS = 12;
const STUCK = 2.5;
/** Tired of waiting, it does not listen to that note for so long, s. */
const BORED = 25;
/** The lowest bell calls from this far, the smallest from less, m. */
const reach = (e: Toll): number => (12 + 68 * bellSize(e.note)) * (0.5 + 0.5 * e.k);

/** What an animal makes of bells. */
export interface Ear {
  /** The note it heard last, and when. */
  last?: { note: number; t: number };
  /** Notes it has had food after: how many times, and how often it will still come for nothing. */
  notes: Map<number, { meals: number; faith: number; deaf: number }>;
  /** Where a bell calls it to. `best`: the closest it has got, and when. */
  call?: { note: number; at: Vec; best: number; since: number; waits: number; meant: boolean };
}
/** As it is saved: note, meals, faith. */
export type EarSave = [note: number, meals: number, faith: number][];

export const newEar = (s?: EarSave): Ear => ({ notes: new Map((s ?? []).map(([n, meals, faith]) => [n, { meals, faith, deaf: 0 }])) });
export const earSave = (e?: Ear): EarSave => [...(e?.notes ?? [])].map(([n, k]) => [n, k.meals, k.faith]);
/** The notes it comes to. */
export const knows = (e: Ear): number[] => [...e.notes].flatMap(([n, k]) => (k.faith > 0 ? [n] : []));

/** The notes an animal comes to as one number, a bit for each, and what they are called. */
export const earBits = (m?: Mind): number => (m ? knows(m.ear).reduce((s, n) => s | (1 << n), 0) : 0);
export const earNames = (bits: number): string => partDef('bell').cfg!.names!.filter((_, n) => bits & (1 << n)).join(', ');
const nameOf = (note: number): string => earNames(1 << note);

/** A bell rings. Whoever knows the note comes running, whatever made it ring. */
export function rung(g: Game, e: Toll): void {
  const w = g.world;
  for (const [id, m] of g.minds) {
    const it = w.items.get(id);
    if (!it || it.held || it.fixed) continue;
    const p = w.itemPos(id);
    const far = dist(p, e.at);
    if (far > reach(e)) continue;
    const { ear } = m;
    ear.last = { note: e.note, t: w.time };
    const k = ear.notes.get(e.note);
    if (!k || k.faith < 1 || w.time < k.deaf) continue;
    const meant = e.how !== 'wind' && e.how !== 'hum' && e.how !== 'bump';
    if (ear.call?.note === e.note && dist(ear.call.at, e.at) < 1) {
      ear.call.meant ||= meant;
      continue;
    }
    ear.call = { note: e.note, at: e.at, best: far, since: w.time, waits: 0, meant };
    w.emit({ t: 'cry', at: p, kind: m.kind, mad: false });
  }
}

/** It has just been given food: does that go with a bell? */
export function fed(g: Game, m: Mind, by: number): void {
  const { ear } = m;
  const w = g.world;
  ear.call = undefined;
  const { last } = ear;
  if (!last || w.time - last.t > SOON) return;
  // One meal for one bell.
  ear.last = undefined;
  const k = ear.notes.get(last.note) ?? { meals: 0, faith: 0, deaf: 0 };
  ear.notes.set(last.note, k);
  k.meals++;
  k.deaf = 0;
  const [who, note] = [cargoDef(m.kind).name, nameOf(last.note)];
  if (k.meals < MEALS) return g.note(by, 'info', `${who} nghe chuông ${note} rồi được ăn.`, `Rung rồi cho ăn thêm ${MEALS - k.meals} lần nữa xem sao.`);
  if (!k.faith) g.note(by, 'good', `${who} đã quen chuông ${note}.`, 'Đi ra xa rồi rung thử mà xem.');
  k.faith = FAITH;
}

/** Where a bell calls it to: how far that still is, or that it waits there. Nothing when no bell calls. */
export function called(g: Game, m: Mind, p: Vec, dt: number): { at: Vec; go: boolean } | undefined {
  const { call } = m.ear;
  if (!call) return;
  const { time } = g.world;
  const far = Math.hypot(call.at.x - p.x, call.at.z - p.z);
  if (far < call.best - 0.4) Object.assign(call, { best: far, since: time });
  if (!call.waits && far > NEAR && time - call.since < STUCK) return { at: call.at, go: true };
  if (!call.waits) {
    m.cry = 0;
    if (far < 6) g.discover('pavlov');
  }
  call.waits += dt;
  // It asks for its food.
  m.cry = Math.min(m.cry, 2.5);
  if (call.waits < WAITS) return { at: call.at, go: false };
  m.ear.call = undefined;
  const k = m.ear.notes.get(call.note);
  if (!k) return;
  k.deaf = time + BORED;
  if (call.meant && --k.faith < 1) g.note(m.friend || 0, 'info', `${cargoDef(m.kind).name} không tin chuông ${nameOf(call.note)} nữa.`, 'Gọi mãi mà không có gì ăn. Rung rồi cho ăn một lần là nó nhớ lại.');
  return undefined;
}
