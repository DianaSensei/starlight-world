import { cargoDef, type Cargo, type CargoKind } from './cargo';
import type { Construct } from './construct';
import type { ActiveOrder, Game } from './game';
import { crew } from './haul';
import { makeRng, v3, type Vec } from './math';
import type { OrderDef } from './orders';
import { isWheel, partDef, type PartKind } from './parts';
import { MEDALS, type Best } from './races';
import { DEPOTS, PLACE_NAMES, ZONES } from './town';

/** What makes a brief a puzzle: the usual way of doing it is closed. */
export type Rule = 'trip' | 'wheels' | 'hands' | 'sky' | 'small' | 'alone' | 'calm';
export interface RuleDef {
  name: string;
  text: string;
}
/** Fall that counts as coming from the sky, m. */
const DROP = 6;
/** Most parts of a tiny machine. */
export const TINY = 14;
export const RULES: Record<Rule, RuleDef> = {
  trip: { name: 'Một chuyến', text: 'Mọi món phải nằm trong vòng cùng một lúc.' },
  wheels: { name: 'Cấm bánh xe', text: 'Máy có bánh chạm vào hàng là hàng quay về kho.' },
  hands: { name: 'Cấm ôm', text: 'Không được ôm hàng. Đẩy, kẹp, cẩu, lùa hay dụ thì được.' },
  sky: { name: 'Từ trên trời', text: `Hàng phải rơi tự do từ ${DROP} m trở lên xuống vòng.` },
  small: { name: 'Máy tí hon', text: `Máy hơn ${TINY} linh kiện chạm vào hàng là hàng quay về kho.` },
  calm: { name: 'Không điện', text: 'Máy chạy điện hay tên lửa chạm vào hàng là hàng quay về kho. Đèn thì được.' },
  alone: { name: 'Không người', text: 'Lúc hàng tới nơi, không đậu nào được đứng trong vòng 25 m.' },
};

/** The part of an order that makes it a brief of the day. */
export interface Brief {
  day: number;
  no: number;
  rule: Rule;
  /** Gold and silver, s. Bronze is for getting there at all. */
  times: readonly [number, number];
}
/** Paid once for each medal of a brief, bronze first; the second and the third brief of a day pay more. */
const PAY = [0, 40, 40, 60] as const;
const TIER_PAY = [1, 1.5, 2.2] as const;
interface Shape {
  rule: Rule;
  kind: CargoKind;
  /** Fewest and most pieces. */
  n: readonly [number, number];
  from: string;
  to: string;
  /** Town level that opens it. */
  level: number;
  /** Gold and silver for the fewest pieces, s, and the share each further piece adds. */
  times: readonly [number, number];
  more: number;
  who: string;
  text: string;
}
const SHAPES: readonly (readonly Shape[])[] = [
  [
    { rule: 'trip', kind: 'crate', n: [4, 6], from: 'home', to: 'market', level: 1, times: [16, 28], more: 0.05, who: 'Cô Sen', text: 'Kho sắp đóng cửa, chở hết một lượt giúp cô.' },
    { rule: 'wheels', kind: 'melon', n: [2, 3], from: 'hill', to: 'market', level: 1, times: [32, 56], more: 0.55, who: 'Dì Út', text: 'Đường dốc đang sửa, cấm xe. Dưa thì tròn, nhưng rơi mạnh là vỡ.' },
    { rule: 'hands', kind: 'hen', n: [2, 3], from: 'market', to: 'home', level: 1, times: [18, 32], more: 0.1, who: 'Bé Na', text: 'Gà nhà em ghét bị bế lắm. Cho ăn thì nó đi theo đấy.' },
    { rule: 'sky', kind: 'crate', n: [1, 2], from: 'hill', to: 'market', level: 1, times: [25, 45], more: 0.9, who: 'Anh Lực', text: 'Anh cá là không ai thả trúng vòng từ trên cao được.' },
    { rule: 'wheels', kind: 'crate', n: [2, 4], from: 'home', to: 'market', level: 1, times: [28, 48], more: 0.5, who: 'Cụ Đồ', text: 'Hôm nay phố đi bộ. Bánh xe để ở nhà nhé.' },
  ],
  [
    { rule: 'trip', kind: 'pho', n: [3, 4], from: 'market', to: 'hill', level: 2, times: [24, 42], more: 0.05, who: 'Cô Sen', text: 'Tiệc trên đồi, phở phải lên cùng lúc và còn nóng.' },
    { rule: 'small', kind: 'crate', n: [3, 5], from: 'home', to: 'market', level: 2, times: [16, 30], more: 0.15, who: 'Thằng Tí', text: 'Hội máy tí hon thách bạn. To xác là bị loại.' },
    { rule: 'hands', kind: 'crate', n: [2, 3], from: 'home', to: 'market', level: 2, times: [20, 38], more: 0.3, who: 'Chị Mận', text: 'Thùng vừa sơn, chạm tay vào là lem.' },
    { rule: 'trip', kind: 'melon', n: [4, 6], from: 'market', to: 'village', level: 2, times: [45, 80], more: 0.12, who: 'Ông Năm', text: 'Làng mở hội, dưa phải ra một thuyền cho kịp giờ cúng.' },
    { rule: 'sky', kind: 'duck', n: [2, 3], from: 'market', to: 'village', level: 2, times: [45, 80], more: 0.5, who: 'Bé Na', text: 'Vịt nhà em muốn biết bay là thế nào.' },
    { rule: 'calm', kind: 'crate', n: [3, 5], from: 'market', to: 'village', level: 2, times: [65, 110], more: 0.12, who: 'Ông Năm', text: 'Hôm nay làng nghỉ máy cho biển yên. Gió thì vẫn thổi đấy.' },
    { rule: 'hands', kind: 'pig', n: [1, 2], from: 'market', to: 'hill', level: 2, times: [18, 32], more: 0.15, who: 'Dì Út', text: 'Heo ăn no rồi, đi bộ lên chùa cho tiêu.' },
  ],
  [
    { rule: 'wheels', kind: 'heavy', n: [1, 2], from: 'home', to: 'market', level: 3, times: [40, 75], more: 0.8, who: 'Ông Năm', text: 'Thùng bảy chục ký, đường mới tráng, cấm bánh lăn.' },
    { rule: 'small', kind: 'cream', n: [1, 2], from: 'market', to: 'forge', level: 3, times: [45, 85], more: 0.4, who: 'Chị Than', text: 'Bến lò rèn chật lắm, máy nhỏ mới cập được. Kem phải còn lạnh.' },
    { rule: 'sky', kind: 'heavy', n: [1, 1], from: 'hill', to: 'market', level: 4, times: [30, 60], more: 0, who: 'Anh Lực', text: 'Bảy chục ký rơi trúng vòng. Anh đứng xa ra xem.' },
    { rule: 'trip', kind: 'eggs', n: [2, 4], from: 'hill', to: 'sky', level: 4, times: [45, 85], more: 0.08, who: 'Sư thầy Mây', text: 'Đàn hạc nở thêm con, cần trứng lên một lượt.' },
    { rule: 'alone', kind: 'crate', n: [1, 2], from: 'market', to: 'home', level: 4, times: [24, 45], more: 0.15, who: 'Bà Tuyết', text: 'Bà muốn xem máy tự về nhà, không ai đi kèm.' },
    { rule: 'calm', kind: 'cream', n: [1, 2], from: 'market', to: 'forge', level: 3, times: [95, 160], more: 0.1, who: 'Chị Than', text: 'Bến lò rèn cúp điện. Kem vẫn phải lạnh, thuyền thì chịu khó đợi gió thuận.' },
    { rule: 'wheels', kind: 'crate', n: [3, 5], from: 'market', to: 'frost', level: 3, times: [70, 120], more: 0.12, who: 'Bà Tuyết', text: 'Tuyết dày quá đầu, xe nào cũng lún.' },
  ],
];

/** Days since 1970 in Vietnam, so that every town turns the page at the same midnight. */
export const calendarDay = (ms: number): number => Math.floor((ms + 7 * 3_600_000) / 86_400_000);
export const briefId = (day: number, no: number): string => `b${day}n${no}`;

/** The three briefs of a day: the same in every town, and no shape twice until its row has been through. */
export function briefsFor(day: number): OrderDef[] {
  return SHAPES.map((row, no) => {
    const s = row[(day + no * 2) % row.length];
    const n = s.n[0] + Math.floor(makeRng(day * 31 + no)() * (s.n[1] - s.n[0] + 1));
    const d = cargoDef(s.kind);
    const slow = 1 + s.more * (n - s.n[0]);
    const times = s.times.map((t) => Math.round(t * slow)) as unknown as Brief['times'];
    return {
      id: briefId(day, no), title: `${n} ${d.name.toLowerCase()} tới ${PLACE_NAMES[s.to]}`, who: s.who, text: s.text, tip: `${RULES[s.rule].name}. ${RULES[s.rule].text}`, kind: 'deliver', cargo: [{ kind: s.kind, n }],
      from: s.from, to: s.to, unmanned: s.rule === 'alone' || undefined, xu: briefPay(no, 0, 3), level: s.level, brief: { day, no, rule: s.rule, times },
    };
  });
}
/** Xu for getting from one medal to a better one. */
export function briefPay(no: number, had: number, medal: number): number {
  let xu = 0;
  for (let m = had + 1; m <= medal; m++) xu += Math.round((PAY[m] * TIER_PAY[no]) / 5) * 5;
  return xu;
}

/** Goods of a brief on their way. */
export interface Trek {
  /** World time when the first piece left the depot. */
  t0?: number;
  /** Highest point since it was last held or lay still, by item. */
  peak: Map<number, number>;
  /** Items that came down from high enough. */
  fell: Set<number>;
}
export const newTrek = (): Trek => ({ peak: new Map(), fell: new Set() });

/** Watches the goods of every open brief: starts the clock, and enforces the rule. */
export function stepBriefs(g: Game): void {
  for (const a of g.active) {
    const b = a.def.brief;
    if (!b || !a.trek) continue;
    const w = g.world;
    const from = DEPOTS[a.def.from!];
    const to = ZONES[a.def.to];
    for (const [i, id] of a.items.entries()) {
      const it = w.items.get(id);
      const body = w.itemBody(id);
      if (!it || !body) continue;
      const p = body.translation();
      if (a.trek.t0 === undefined && (it.held || crew(w, id) || Math.hypot(p.x - from.x, p.z - from.z) > from.r + 1)) {
        a.trek.t0 = w.time;
        g.changed = true;
      }
      if (b.rule === 'sky') falls(a.trek, it, p, body.linvel(), to.y, crew(w, id) > 0);
      if (b.rule === 'hands' && touching(g, it).some((c) => crew(w, c.id))) {
        home(g, it, from, i);
        g.note(0, 'bad', `${RULES.hands.name}: khiêng cả cái đang chở hàng thì cũng là ôm.`, `${cargoDef(it.kind).name} quay về kho.`);
      }
      const bad = b.rule === 'wheels' ? 'có bánh xe' : b.rule === 'small' ? `có hơn ${TINY} linh kiện` : b.rule === 'calm' ? 'chạy điện' : '';
      if (bad && touching(g, it).some(({ parts }) => (b.rule === 'wheels' ? parts.some((x) => isWheel(x.kind)) : b.rule === 'calm' ? parts.some((x) => powered(x.kind)) : parts.length > TINY))) {
        home(g, it, from, i);
        g.note(0, 'bad', `${RULES[b.rule].name}: máy ${bad} vừa chạm vào hàng.`, `${cargoDef(it.kind).name} quay về kho.`);
      }
    }
  }
}
/** Moves things by current or by gas; lamps and sensors do not count. */
const powered = (k: PartKind): boolean => k === 'rocket' || (partDef(k).use ?? 0) > 50;
function falls(t: Trek, it: Cargo, p: Vec, v: Vec, floor: number, hands: boolean): void {
  if (it.held || it.fixed || hands) {
    t.fell.delete(it.id);
    t.peak.set(it.id, p.y);
    return;
  }
  const peak = Math.max(t.peak.get(it.id) ?? p.y, p.y);
  if (peak - p.y >= DROP && p.y < floor + 1.6) t.fell.add(it.id);
  // Lying still somewhere on the way starts the fall over.
  t.peak.set(it.id, Math.hypot(v.x, v.y, v.z) < 0.4 ? p.y : peak);
}
/** Every running machine that holds or touches the item. */
function touching(g: Game, it: Cargo): Construct[] {
  const w = g.world;
  const out = new Set<number>();
  if (it.fixed) out.add(it.fixed.c);
  const col = w.itemCollider(it.id);
  if (col)
    w.phys.contactPairsWith(col, (o) => {
      const h = o.parent()?.handle;
      let near = false;
      w.phys.contactPair(col, o, (c) => (near ||= c.numContacts() > 0));
      if (near) for (const m of w.machines.values()) if ([...m.bodies.values()].some((b) => b.handle === h)) out.add(m.con.id);
    });
  return [...out].flatMap((id) => w.constructs.get(id) ?? []).filter((c) => c.live);
}
/** Puts an item back where it was handed out. */
function home(g: Game, it: Cargo, from: Vec, i: number): void {
  const w = g.world;
  w.unfix(it.id);
  const holder = it.held && w.players.get(it.held);
  if (holder) w.letGo(holder);
  const b = w.itemBody(it.id)!;
  b.setTranslation(v3(from.x + ((i % 3) - 1) * 0.75, from.y + 0.4, from.z + ((Math.floor(i / 3) % 3) - 1) * 0.75), true);
  b.setLinvel(v3(), true);
  b.setAngvel(v3(), true);
}

export const briefMedal = (b: Brief, t: number): number => (t <= b.times[0] ? 3 : t <= b.times[1] ? 2 : 1);
const say = (t: number): string => `${t.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} giây`;

/** The last piece has arrived: medal, pay, and the best of the town for this day. */
export function finishBrief(g: Game, a: ActiveOrder): void {
  const b = a.def.brief!;
  const t = Math.max(0.1, g.world.time - (a.trek?.t0 ?? g.world.time));
  const name = `${RULES[b.rule].name}: ${say(t)}`;
  g.changed = true;
  if (g.sandbox) return g.note(0, 'good', name, 'Chế độ sáng tạo không tính huy chương.');
  const old = g.today.day === b.day ? g.today.best[a.def.id] : undefined;
  const had = old?.medal ?? 0;
  const medal = briefMedal(b, t);
  const xu = briefPay(b.no, had, medal);
  g.xu += xu;
  g.stats.earned += xu;
  if (medal > had) {
    const s = (g.stats.briefs ??= [0, 0, 0, 0]);
    if (had) s[had]--;
    s[medal]++;
  }
  const by = [...new Set([...g.world.players.values()].map((p) => p.name))].slice(0, 3).join(', ');
  const record = !old || t < old.t;
  if (g.today.day === b.day) g.today.best[a.def.id] = { t: record ? Math.round(t * 10) / 10 : old.t, by: record ? by : old.by, medal: Math.max(had, medal) };
  const more = [`Huy chương ${MEDALS[medal]}.`, xu ? `Thưởng ${xu} Xu.` : '', medal < 3 ? `Mốc ${MEDALS[medal + 1]}: ${b.times[2 - medal]} giây. Mở Sổ đơn để làm lại.` : ''];
  g.note(0, 'level', name, more.filter(Boolean).join(' '));
}

/** What the town did with the briefs of one day. */
export interface Today {
  day: number;
  best: Record<string, Best>;
}
