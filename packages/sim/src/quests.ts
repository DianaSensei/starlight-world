/**
 * The quest list a resident shows: the story steps tied to them (given by them, handed to them, or told in one of
 * their conversations) and the request they have for you today. Every entry has one of a few kinds, so the window
 * can draw all quests the same way whatever the story is about.
 */
import type { Content, QuestReward, QuestStep } from '@starlight/content/content';
import { dialogueFor } from './dialogue';
import { holdingFor } from './social';
import type { VillageState } from './village';

/** What the player does: talk (or choose), hand over goods, fight, go somewhere, gather, build, wear gear, learn the game. */
export type QuestKind = 'talk' | 'give' | 'fight' | 'go' | 'have' | 'build' | 'equip' | 'learn';
export const KIND_ICON: Record<QuestKind, string> = { talk: '💬', give: '📦', fight: '⚔️', go: '📍', have: '🎒', build: '🔨', equip: '🛡', learn: '📖' };
export const KIND_LABEL: Record<QuestKind, string> = { talk: 'Trò chuyện', give: 'Nộp', fight: 'Chiến đấu', go: 'Đến nơi', have: 'Thu thập', build: 'Xây dựng', equip: 'Trang bị', learn: 'Làm quen' };

export function kindOf(step: QuestStep): QuestKind {
  const c = step.check;
  if (c.give) return 'give';
  if (c.defeat) return 'fight';
  if (c.visit) return 'go';
  if (c.have) return 'have';
  if (c.built !== undefined) return 'build';
  if (c.equip) return 'equip';
  if (c.tutorialDone) return 'learn';
  return 'talk';
}

export interface QuestEntry {
  /** "chapter/step". */
  key: string;
  chapter: string;
  chapterTitle: string;
  text: string;
  kind: QuestKind;
  state: 'active' | 'upcoming' | 'done';
  progress?: { have: number; need: number };
  reward?: QuestReward;
  /** What to hand over, for a `give` step that is active. */
  give?: { key: string; qty: number; enough: boolean };
  /** The monster to fight / place to reach, to say where. */
  target?: { kind: 'monster' | 'place'; id: string };
  /** A conversation with this resident waits at this step. */
  hasConversation: boolean;
}

/** Is this step the resident's? (Given by them, handed to them, or told in a conversation of theirs.) */
function ownedBy(step: QuestStep, chapterId: string, npc: string, content: Content): boolean {
  if (step.giver === npc || step.check.to === npc) return true;
  return content.dialogues.some((d) => d.npc === npc && d.at === `${chapterId}/${step.id}`);
}

/** The story quests of this resident: the active step, the later steps of the same chapter that are theirs, and how many they gave that are done. */
export function questsFor(s: VillageState, npc: string, content: Content): { entries: QuestEntry[]; doneBefore: number } {
  const entries: QuestEntry[] = [];
  let doneBefore = 0;
  const cur = content.chapters[s.story.chapter];
  const curStep = s.story.step;
  const offered = dialogueFor(s, npc, content);
  content.chapters.forEach((ch, ci) => {
    ch.steps.forEach((step, si) => {
      if (!ownedBy(step, ch.id, npc, content)) return;
      const isDone = s.story.done?.includes(ch.id) || (cur && ci === s.story.chapter && si < curStep) || ci < s.story.chapter;
      if (isDone) {
        if (cur && ch.id === cur.id) entries.push(entryOf(s, step, ch.id, ch.title, 'done', offered?.id, content));
        else doneBefore++;
        return;
      }
      if (cur && ch.id === cur.id) entries.push(entryOf(s, step, ch.id, ch.title, si === curStep ? 'active' : 'upcoming', offered?.id, content));
    });
  });
  return { entries, doneBefore };
}

function entryOf(s: VillageState, step: QuestStep, chapter: string, chapterTitle: string, state: QuestEntry['state'], offeredId: string | undefined, content: Content): QuestEntry {
  const c = step.check;
  const kind = kindOf(step);
  const need = c.n ?? 1;
  let progress: QuestEntry['progress'];
  if (state === 'active') {
    if (c.defeat || c.visit) progress = { have: Math.min(s.story.count, need), need };
    else if (c.have) progress = { have: Math.min(holdingFor(s, c.have), need), need };
  }
  const give = c.give ? { key: c.give, qty: need, enough: c.give === 'gold' ? s.gold >= need : holdingFor(s, c.give) >= need } : undefined;
  const target = c.defeat ? { kind: 'monster' as const, id: c.defeat } : c.visit ? { kind: 'place' as const, id: c.visit } : undefined;
  const hasConversation = !!offeredId && content.dialogueById.get(offeredId)?.at === `${chapter}/${step.id}` && state === 'active';
  return { key: `${chapter}/${step.id}`, chapter, chapterTitle, text: step.text, kind, state, progress, reward: step.reward, give, target, hasConversation };
}

/** Where the current step wants the player (centre of the spawn zone or place), for the map marker. */
export function stepTarget(step: QuestStep | null, places: { id: string; x: number; y: number }[], content: Content): { x: number; y: number } | null {
  const c = step?.check;
  if (!c) return null;
  if (c.visit) return places.find((p) => p.id === c.visit) ?? null;
  if (c.flag) {
    // A puzzle that sets this flag is solved at its place.
    const pz = content.puzzles.find((p) => (p.flag ?? `solved:${p.id}`) === c.flag);
    if (pz?.where) return places.find((pl) => pz.where!.includes(pl.id)) ?? null;
  }
  if (c.defeat) {
    const z = content.combat.zones.find((zone) => zone.monster === c.defeat);
    return z ? { x: (z.area[0] + z.area[2]) / 2, y: (z.area[1] + z.area[3]) / 2 } : null;
  }
  return null;
}

/** Compass words for a heading in world axes: +x is east, -y is north (the story's own "phía đông bắc"). */
export function compassWord(dx: number, dy: number): string {
  const names = ['Đông', 'Đông Nam', 'Nam', 'Tây Nam', 'Tây', 'Tây Bắc', 'Bắc', 'Đông Bắc'];
  const a = Math.atan2(dy, dx); // 0 = east, +π/2 = south
  return names[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}

/**
 * The same heading as the player sees it on screen, which follows the view angle (the default view is turned 45°,
 * so world north is not screen-up). `screen` is the heading after `rotateDelta`; down on screen is +y.
 */
export function screenWord(dx: number, dy: number, rotate: (dx: number, dy: number) => { x: number; y: number }): string {
  const r = rotate(dx, dy);
  const sx = r.x - r.y;
  const sy = (r.x + r.y) / 2;
  const names = ['bên phải', 'phía dưới bên phải', 'phía dưới', 'phía dưới bên trái', 'bên trái', 'phía trên bên trái', 'phía trên', 'phía trên bên phải'];
  const a = Math.atan2(sy, sx); // 0 = screen right, +π/2 = screen down
  return names[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}

/**
 * Where the goal on the card wants the player right now: the tutorial's own step on the first day (talk to a
 * resident, the home plot, a workbench or the stove), otherwise the story step's place, monster zone, puzzle or
 * the resident who gives it. Null when the step has no place (build, have, flags set anywhere).
 */
export function goalTarget(
  v: { tutorial: number; story: { chapter: number; step: number } },
  world: { npcs: { id: string; x: number; y: number; hidden?: boolean }[]; stations: { id: string; x: number; y: number }[]; parcels: { id: string; x0: number; y0: number; w: number; h: number }[]; places: { id: string; x: number; y: number }[] },
  content: Content,
): { x: number; y: number } | null {
  const npc = (id: string) => {
    const n = world.npcs.find((m) => m.id === id && !m.hidden);
    return n ? { x: n.x, y: n.y } : null;
  };
  if (v.tutorial < content.tutorial.length) {
    const ev = content.tutorial[v.tutorial].event ?? '';
    if (ev.startsWith('talk:')) return npc(ev.slice(5));
    if (ev === 'plant') {
      const home = world.parcels.find((p) => p.id === 'home');
      return home ? { x: home.x0 + home.w / 2, y: home.y0 + home.h / 2 } : null;
    }
    if (ev.startsWith('queue:')) {
      const st = world.stations.find((m) => m.id === ev.slice(6));
      return st ? { x: st.x, y: st.y } : null;
    }
    return null;
  }
  const step = content.chapters[v.story.chapter]?.steps[v.story.step] ?? null;
  const t = stepTarget(step, world.places, content);
  if (t) return t;
  return step?.giver ? npc(step.giver) : null;
}

/**
 * The resident the current goal is about, so the world can mark them (a gold "!" over their head, as in Stardew
 * Valley): the tutorial's "talk to" step, or the story step's conversation, hand-over target or giver.
 */
export function questNpc(v: { tutorial: number; story: { chapter: number; step: number } }, content: Content): string | null {
  if (v.tutorial < content.tutorial.length) {
    const ev = content.tutorial[v.tutorial].event ?? '';
    return ev.startsWith('talk:') ? ev.slice(5) : null;
  }
  const ch = content.chapters[v.story.chapter];
  const step = ch?.steps[v.story.step];
  if (!ch || !step) return null;
  const kind = kindOf(step);
  if (kind !== 'talk' && kind !== 'give') return null;
  return content.dialogues.find((d) => d.at === `${ch.id}/${step.id}`)?.npc ?? step.check.to ?? step.giver ?? null;
}

/** Where a fight or a trip of a step happens, in words: the landmark, or the region of the monster's zone. */
export function placeWord(target: { kind: 'monster' | 'place'; id: string } | undefined, content: Content): string | null {
  if (!target) return null;
  if (target.kind === 'place') return content.world.landmarks.find((l) => l.id === target.id)?.name ?? (target.id === 'camp' ? 'Trại cũ' : null);
  const z = content.combat.zones.find((zone) => zone.monster === target.id);
  if (!z) return null;
  const cx = (z.area[0] + z.area[2]) / 2;
  const cy = (z.area[1] + z.area[3]) / 2;
  return content.world.regions.find((r) => cx >= r.area[0] && cx <= r.area[2] && cy >= r.area[1] && cy <= r.area[3])?.name ?? null;
}

/** What the goal card says about the current story step: what kind of task it is, with whom, where, what it needs and what it pays. */
export interface StepBrief {
  kind: QuestKind;
  /** The resident to talk to or hand goods to. */
  who?: string;
  where?: string;
  /** Goods to bring: `have` is how many you hold now. */
  need?: { key: string; qty: number; have: number };
  reward?: QuestReward;
}

export function stepBrief(s: VillageState, step: QuestStep | null, chapterId: string, content: Content): StepBrief | null {
  if (!step) return null;
  const c = step.check;
  const kind = kindOf(step);
  const brief: StepBrief = { kind };
  const dlg = content.dialogues.find((d) => d.at === `${chapterId}/${step.id}`);
  const whoId = kind === 'talk' || kind === 'give' ? (dlg?.npc ?? c.to ?? step.giver) : undefined;
  const who = whoId ? content.residentById.get(whoId)?.name : undefined;
  if (who) brief.who = who;
  const where = placeWord(c.defeat ? { kind: 'monster', id: c.defeat } : c.visit ? { kind: 'place', id: c.visit } : undefined, content);
  if (where) brief.where = where;
  const item = c.give ?? c.have;
  if (item) brief.need = { key: item, qty: c.n ?? 1, have: item === 'gold' ? s.gold : holdingFor(s, item) };
  if (step.reward && (step.reward.gold || step.reward.items || step.reward.page)) brief.reward = step.reward;
  return brief;
}
