import type { Content } from '@starlight/content/content';
import type { VillageEvent, VillageState } from './village';

/** Drawing water at a well fills the watering can. `well` is a built well's structure id, or `prop:well@x,y` for the one standing from the start. */
export type WaterCanAction = { kind: 'drawWater'; well: string };

/** Tiles one fill of the can waters; 0 means the can never runs dry. */
export const canCapacity = (content: Content): number => content.rules.farming.canCapacity;

/** Waterings left in the can. A save from before the can existed starts with it full. */
export const canLeft = (s: VillageState, content: Content): number => {
  const cap = canCapacity(content);
  return Math.min(cap, s.can ?? cap);
};

/** Why `well` cannot be drawn from, or null. */
function wellProblem(s: VillageState, well: string, content: Content): string | null {
  if (well.startsWith('prop:')) {
    const key = well.slice(5);
    const m = /^well@(\d{1,3}),(\d{1,3})$/.exec(key);
    if (!m || !content.building.defaults?.well) return 'Đây không phải giếng.';
    if (s.removedProps?.includes(key)) return 'Giếng này đã bị dỡ.';
    return null;
  }
  const st = s.structures.find((x) => x.id === well);
  if (!st || !content.building.buildables[st.kind]?.waterRadius) return 'Đây không phải giếng.';
  return null;
}

/** Draw a can of water: costs a little stamina, fills the can. Returns the refusal, or null. */
export function drawWaterAct(s: VillageState, action: WaterCanAction, content: Content, events: VillageEvent[]): string | null {
  const cap = canCapacity(content);
  if (cap <= 0) return 'Bình tưới của bạn không bao giờ cạn, không cần kéo nước.';
  const bad = wellProblem(s, action.well, content);
  if (bad) return bad;
  if (canLeft(s, content) >= cap) return 'Bình tưới đã đầy nước.';
  const cost = content.rules.stamina.drawWater;
  if (s.stamina < cost) return 'Hết thể lực. Nghỉ một lát (thể lực hồi theo thời gian).';
  s.stamina -= cost;
  s.can = cap;
  events.push({ type: 'drewWater', can: cap });
  return null;
}

/** Spend one watering from the can (a no-op when the can is unlimited). Returns the refusal, or null. */
export function spendCan(s: VillageState, content: Content): string | null {
  const cap = canCapacity(content);
  if (cap <= 0) return null;
  const left = canLeft(s, content);
  if (left < 1) return 'Bình tưới đã cạn. Ra giếng kéo nước rồi quay lại.';
  s.can = left - 1;
  return null;
}
