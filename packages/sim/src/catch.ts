import { cargoDef, isFish, sizeOf, weightOf, type Cargo, type FishKind } from './cargo';
import { SPECIES, staler, worth } from './fish';
import type { Game } from './game';
import { clamp, dist, v3, type Vec } from './math';
import { MATS } from './materials';
import type { Player } from './players';
import { PUFF, resize, type Fish } from './swim';
import { HOOK_H, SCALES } from './town';

/** What a town knows of a kind: how many it has caught, how heavy the best one was, kg, and whose that was. */
export interface Caught {
  n: number;
  kg: number;
  who: string;
}
export type Book = Partial<Record<FishKind, Caught>>;

/** With more strength left than that it gets away from two hands, unless it is a small one, kg. */
const TIRED = 0.22;
const SMALL = 1;
/** A shock takes so much of a ray's strength, leaves this much in a cell, Wh, and comes no sooner than after so long, s. */
const SHOCK = 0.3;
const SHOCK_WH = 45;
const AGAIN = 2.2;
/** Ink stays on the face for so long, s. */
const INKED = 50;
/** One piece of fish weighs so much, kg. */
const PIECE = 0.5;
/** Fish that lie about in one town at most. */
const LIE_MOST = 40;
/** So many of a kind sold within some minutes bring the price down to a half. */
const GLUT = 14;

/** So near the hook of a scale, whoever brings a fish gets paid by its weight, metres. */
const AT_SCALE = 5;

export const kgText = (kg: number): string => `${kg < 10 ? kg.toFixed(1).replace('.', ',') : Math.round(kg)} kg`;
const weightIn = (g: Game, it: Cargo): number => g.world.fish.get(it.id)?.kg ?? weightOf(it);

/** Somebody has it in the arms, or some machine has. Once for every fish. */
export function landed(g: Game, f: Fish, who: number): void {
  f.counted = true;
  const w = g.world;
  const p = w.players.get(who);
  const at = { ...w.itemPos(f.id) };
  const had = g.book[f.kind];
  const best = !had || f.kg > had.kg;
  const now = { n: (had?.n ?? 0) + 1, kg: best ? f.kg : had.kg, who: best ? (p?.name ?? '') : had.who };
  g.book[f.kind] = now;
  g.changed = true;
  w.emit({ t: 'catch', at, who, kind: f.kind, kg: Math.round(f.kg * 100) / 100, best: best && !!had });
  const { name, text } = cargoDef(f.kind);
  if (f.kind === 'fish_dep') {
    if (now.n < 2) g.note(who, 'info', 'Câu được một chiếc dép.', text);
    else if (!g.discover('fish_shoe')) g.note(who, 'info', now.n % 2 ? 'Lại một chiếc dép lẻ.' : 'Đủ thêm một đôi dép.');
    return;
  }
  g.discover('fish');
  const mine = `${name} ${kgText(f.kg)}`;
  if (!had) g.note(0, 'good', `Loài mới trong sổ cá: ${mine}`, `${p?.name || 'Một bạn'} vừa bắt được. ${text}`);
  else if (best && f.kg > had.kg * 1.03) g.note(0, 'good', `Kỷ lục của phố: ${mine}`, `Con cũ ${kgText(had.kg)}${had.who ? ` của ${had.who}` : ''}.`);
  else g.note(who, 'info', `Bắt được ${mine.toLowerCase()}.`);
  if (f.kg > 12) g.discover('fish_big');
  if (f.kind === 'fish_den') g.discover('fish_glow');
  if (f.kind === 'fish_muc') {
    if (f.lit) g.discover('fish_lamp');
    if (p && f.wind > 0) {
      p.dust = { k: 'soot', s: INKED };
      w.emit({ t: 'ink', at });
    }
  }
  if (SPECIES.every((k) => g.book[k])) g.discover('fish_all');
}

/** Why a fish cannot be taken just now, if so. */
export function seize(g: Game, p: Player, it: Cargo): string | undefined {
  const f = g.world.fish.get(it.id);
  if (!f || f.kind === 'fish_dep') return undefined;
  if (f.wet && f.mood !== 'hooked') return 'Trượt mất! Dưới nước thì cá nhanh hơn tay.';
  if (f.wet && f.wind > TIRED && f.kg > SMALL) return 'Nó còn khoẻ, giằng ra mất. Quấn dây cho nó mệt thêm đã.';
  return f.kind === 'fish_duoi' && zap(g, f, p) ? 'Bị cá đuối giật tê tay! Nó phóng vài lần là hết điện.' : undefined;
}
/** An electric ray defends itself, and cells close by take up some of that. */
export function zap(g: Game, f: Fish, by?: Player): boolean {
  const w = g.world;
  if (f.wind < 0.1 || w.time - f.zapped < AGAIN) return false;
  const at = { ...w.itemPos(f.id) };
  const all = [...w.players.values()].filter((p) => p === by || (!p.seat && dist(p.body.translation(), at) < 0.85));
  const cells = [...w.machines.values()].filter((m) => m.con.parts.some((p) => p.kind === 'battery' && dist(m.posOf(p), at) < 1.3));
  if (!all.length && !cells.length) return false;
  f.zapped = w.time;
  f.wind = Math.max(0, f.wind - SHOCK);
  w.emit({ t: 'zap', at });
  for (const p of all) {
    w.letGo(p);
    const me = p.body.translation();
    const l = Math.max(0.3, Math.hypot(me.x - at.x, me.z - at.z));
    p.body.setLinvel(v3(((me.x - at.x) / l) * 3, 7.5, ((me.z - at.z) / l) * 3), true);
    p.jumpLock = 0.25;
    p.reels = w.time + 0.7;
  }
  let got = 0;
  for (const m of cells) {
    got += m.charge(SHOCK_WH);
    w.dirty.add(m.con.id);
  }
  g.discover('fish_zap', undefined, got > 1 ? `Cơ của cá đuối điện xếp chồng như một cục pin, mỗi lớp góp một chút điện áp. Cú giật vừa rồi nạp ${Math.round(got)} Wh vào pin đặt cạnh nó.` : undefined);
  return true;
}

/** Hangs a fish on the nearest scale: the one in the arms, the one several carry between them, or one that lies right below. */
export function weigh(g: Game, p: Player): string | undefined {
  const w = g.world;
  const s = SCALES.find((q) => g.near(p, q, AT_SCALE));
  if (!s) return 'Lại gần cân hơn.';
  const mine = w.items.get(p.carry || (p.haul?.id ?? 0));
  const it = mine && isFish(mine.kind) ? mine : [...w.items.values()].filter((i) => isFish(i.kind) && !i.held && dist(w.itemPos(i.id), s) < AT_SCALE).sort((a, b) => weightIn(g, b) - weightIn(g, a))[0];
  if (!it || !isFish(it.kind)) return 'Ôm cá tới đây, cân nặng bao nhiêu trả bấy nhiêu.';
  if (it.kind === 'fish_dep') return 'Một chiếc dép thì ai mua.';
  if (it.kind === 'fish_noc') return 'Cá nóc có độc, không ai dám mua. Thả nó về biển đi.';
  const kg = weightIn(g, it);
  const key = `fish:${it.kind}`;
  const sold = g.trade.tired.get(key) ?? 0;
  const xu = Math.max(1, Math.round(worth(it.kind, kg, it.fresh) / (1 + sold / GLUT)));
  g.trade.tired.set(key, sold + 1);
  g.xu += xu;
  g.stats.earned += xu;
  g.changed = true;
  w.emit({ t: 'weigh', at: v3(s.x, s.y + HOOK_H, s.z), who: p.id, kind: it.kind, kg: Math.round(kg * 100) / 100, r: sizeOf(it), xu });
  w.fish.delete(it.id);
  w.removeItem(it.id);
  if (sold > GLUT) g.note(p.id, 'info', `Hôm nay ${cargoDef(it.kind).name.toLowerCase()} về nhiều quá nên rẻ.`, 'Đổi loài khác, hoặc nấu chín rồi bán ở quầy.');
  return undefined;
}

/** Cuts up the fish in the arms, at a stove or a table. */
export function gut(g: Game, p: Player, at: Vec): string | undefined {
  const w = g.world;
  const it = w.items.get(p.carry);
  if (!it || !isFish(it.kind)) return undefined;
  if (it.kind === 'fish_dep') return 'Dép nấu bao lâu cũng không mềm.';
  if (it.kind === 'fish_noc') return 'Cá nóc có tetrodotoxin trong gan và trứng, nấu chín vẫn còn độc. Đừng ăn.';
  const kg = weightIn(g, it);
  const n = clamp(Math.round((kg / PIECE) * (0.4 + 0.6 * (it.fresh ?? 1))), 1, 60);
  const mat = it.kind === 'fish_muc' ? 'squid' : 'fish';
  g.give({ [mat]: n });
  w.emit({ t: 'gut', at, mat, n });
  g.note(p.id, 'good', `Làm ${cargoDef(it.kind).name.toLowerCase()}: được ${n} ${MATS[mat].name.toLowerCase()}`, 'Nấu món, hoặc móc làm mồi cho con lớn hơn.');
  w.fish.delete(it.id);
  w.removeItem(it.id);
  return undefined;
}

/** Fish goes off, the sooner the warmer it lies. Runs twice a second. */
export function stepStale(g: Game, dt: number): void {
  const w = g.world;
  const lie: number[] = [];
  for (const it of [...w.items.values()]) {
    if (!isFish(it.kind) || w.fish.has(it.id)) continue;
    if (it.kind !== 'fish_dep') it.fresh = Math.max(0, (it.fresh ?? 1) - staler(it.temp, dt));
    if (it.held || it.fixed) continue;
    if (it.fresh === 0) w.removeItem(it.id);
    else lie.push(it.id);
  }
  for (const id of lie.slice(0, Math.max(0, lie.length - LIE_MOST))) w.removeItem(id);
}

export interface CatchSave {
  kind: FishKind;
  r: number;
  fresh: number;
  temp: number;
  p: Vec;
  in?: { c: number; p: number; box: boolean };
}
export function saveCatch(g: Game): CatchSave[] {
  const w = g.world;
  const ids = [...w.constructs.keys()];
  return [...w.items.values()].flatMap((it) => {
    const f = w.fish.get(it.id);
    if (!isFish(it.kind) || f?.wet) return [];
    return [{ kind: it.kind, r: sizeOf(it) / (f?.puffed ? PUFF : 1), fresh: it.fresh ?? 1, temp: it.temp, p: { ...w.itemPos(it.id) }, in: it.fixed && { c: ids.indexOf(it.fixed.c), p: it.fixed.p, box: it.fixed.box } }];
  });
}
/** `cons`: the numbers that the machines have got now, in the order of the save. */
export function loadCatch(g: Game, list: readonly CatchSave[], cons: readonly number[]): void {
  const w = g.world;
  for (const s of list) {
    if (!isFish(s.kind)) continue;
    const it = w.spawnItem(s.kind, s.p);
    resize(w, it, s.r);
    w.itemBody(it.id)?.lockRotations(true, true);
    it.fresh = s.fresh;
    it.temp = s.temp;
    if (s.in && cons[s.in.c]) w.fix(it.id, cons[s.in.c], s.in.p, s.in.box);
  }
}
