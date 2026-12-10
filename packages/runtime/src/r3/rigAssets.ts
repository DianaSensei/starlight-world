/** The rigged models and how they are loaded: the hero, the KayKit figures and their shared clips, farm animals (inlined), and the realistic set of residents and bosses (fetched when needed). */
import { getCharStyle } from './style';
import animUrl from '../kay/anim.glb?inline';
import barbarianUrl from '../kay/Barbarian.glb?inline';
import skMageUrl from '../kay/Skeleton_Mage.glb?inline';
import skMinionUrl from '../kay/Skeleton_Minion.glb?inline';
import skRogueUrl from '../kay/Skeleton_Rogue.glb?inline';
import skWarriorUrl from '../kay/Skeleton_Warrior.glb?inline';
import knightUrl from '../kay/Knight.glb?inline';
import mageUrl from '../kay/Mage.glb?inline';
import rangerUrl from '../kay/Ranger.glb?inline';
import rogueHoodedUrl from '../kay/Rogue_Hooded.glb?inline';
import rogueUrl from '../kay/Rogue.glb?inline';
import chicken from '../animals/Chicken.glb?inline';
import cow from '../animals/Cow.glb?inline';
import pig from '../animals/Pig.glb?inline';
import sheep from '../animals/Sheep.glb?inline';
import heroUrl from '../../../../assets/runtime/characters/Hero_m.glb?inline';
import type { Kit } from './kit';

/** Model keys in the library. */
export const kayCharKey = (c: string): string => `kaychar:${c}`;
export const KAY_ANIM = 'kay:anim';
export const HERO_KEY = 'hero:m';
export const animalKey = (k: string): string => `animal:${k}`;
const realKey = (file: string): string => `real:${file}`;

const KAY_CHAR_URLS = { Skeleton_Mage: skMageUrl, Skeleton_Minion: skMinionUrl, Skeleton_Rogue: skRogueUrl, Skeleton_Warrior: skWarriorUrl, Knight: knightUrl, Mage: mageUrl, Barbarian: barbarianUrl, Rogue: rogueUrl, Rogue_Hooded: rogueHoodedUrl, Ranger: rangerUrl };
export const ANIMAL_URLS = { chicken, cow, pig, sheep } as const;
/** Body length in tiles (the larger of width and depth, so it holds whichever way the model faces). */
export const ANIMAL_LENGTH: Record<keyof typeof ANIMAL_URLS, number> = { cow: 1.05, sheep: 0.78, pig: 0.78, chicken: 0.42 };

/** Loads what is inlined in the bundle: the hero, the KayKit figures and clips, the farm animals. Each file on its own: one that fails does not take the others with it. */
export async function loadFigures(kit: Kit): Promise<void> {
  const jobs: Promise<boolean>[] = [kit.models.load(HERO_KEY, heroUrl), kit.models.load(KAY_ANIM, animUrl)];
  for (const [k, u] of Object.entries(KAY_CHAR_URLS)) jobs.push(kit.models.load(kayCharKey(k), u));
  for (const [k, u] of Object.entries(ANIMAL_URLS)) jobs.push(kit.models.load(animalKey(k), u));
  await Promise.all(jobs);
}

const MODELS: Record<string, { file: string; scale: number; still?: boolean; old?: boolean }> = {
  // Zeph, the talking seed (canon: no arms or legs, about knee high next to the hoe): a still model, animated in code.
  zeph: { file: 'ZephSeed', scale: 0.75, still: true },
  healer: { file: 'Ilva', scale: 1.52 },
  guard: { file: 'Kael', scale: 1.78 },
  lira: { file: 'Lira', scale: 1.42 },
  valdor: { file: 'Valdor', scale: 1.62 },
  isolde: { file: 'Isolde', scale: 1.62 },
  rook: { file: 'Rook', scale: 1.68 },
  neris: { file: 'Neris', scale: 1.62 },
  skadira: { file: 'Skadira', scale: 1.65 },
  merchant: { file: 'Mira', scale: 1.6 },
  // The guardians: huge (the story calls them "rất lớn"). Veyra (the serpent of stone and roots), Naiya (in her basin)
  // and Ordun (chained to the machine) are still models animated in code; Kalrath, the ember dragon-man, has a rig.
  veyra: { file: 'Veyra', scale: 1.8, still: true },
  naiya: { file: 'Naiya', scale: 1.9, still: true },
  ordun: { file: 'Ordun', scale: 3, still: true },
  kalrath: { file: 'Kalrath', scale: 2.6 },
  // Tripo set (24 clips, 30k triangles, 2026-12-06): the villagers who had no realistic model yet.
  farmer: { file: 'Pell', scale: 1.65 },
  smith: { file: 'Borra', scale: 1.78 },
  herbalist: { file: 'Thessa', scale: 1.6 },
  hermit: { file: 'Orrin', scale: 1.6 },
  miner: { file: 'Tor', scale: 1.7 },
  builder: { file: 'Bram', scale: 1.78 },
  hunter: { file: 'Sera', scale: 1.65 },
  fisher: { file: 'Pip', scale: 1.62 },
  baker: { file: 'Marta', scale: 1.55 },
  nomad: { file: 'Zahir', scale: 1.72 },
};

export const REAL_MONSTERS: Record<string, { file: string; base: number; still?: boolean }> = {
  ember_eater: { file: 'EmberEater', base: 2.2 },
  bog_matron: { file: 'BogMatron', base: 2.6 },
  crag_titan: { file: 'CragTitan', base: 2.15 },
  cinder_lord: { file: 'CinderLord', base: 2.2 },
  frost_queen: { file: 'FrostQueen', base: 1.4 },
  slime_king: { file: 'SlimeKing', base: 1.0 },
  // The four-legged ones have no rig (a biped skeleton does not fit them): still models that fight in code (buildBeast).
  // The drake is a boss at content scale 1.7 (about 3.2 high, twice the heroes and above the others), the alpha wolf at 1.7 is a big wolf (1.5 to the head).
  ember_drake: { file: 'EmberDrake', base: 1.9, still: true },
  alpha_wolf: { file: 'AlphaWolf', base: 0.9, still: true },
};

const base = (): string => (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
const failed = new Set<string>();
const loadingReal = new Map<string, Promise<boolean>>();

/** Starts fetching a realistic model file the first time it is wanted. */
function fetchReal(kit: Kit, file: string): void {
  if (failed.has(file) || loadingReal.has(file) || kit.models.has(realKey(file))) return;
  loadingReal.set(
    file,
    kit.models.load(realKey(file), `${base()}characters/${file}.glb`).then((ok) => {
      if (!ok) failed.add(file);
      return ok;
    }),
  );
}

export const realModel = (who: string) => MODELS[who];
/** Whether `who` is drawn with a realistic model right now. */
export const realReady = (kit: Kit, who: string): boolean => getCharStyle() === 'real' && !!MODELS[who] && kit.models.has(realKey(MODELS[who].file));
export const realFileKey = (who: string): string => realKey(MODELS[who].file);

/** What decides how `who` is drawn, for the scene to rebuild a figure when it changes: the style and whether the realistic model has arrived. Starts the download the first time. */
export function styleKey(kit: Kit, who: string): string {
  if (getCharStyle() === 'real' && MODELS[who]) fetchReal(kit, MODELS[who].file);
  return `${getCharStyle()}:${realReady(kit, who) ? 1 : 0}`;
}

/** The head height of `who` in world units when a realistic model stands in the world (the scale is the height), for tags and bubbles. */
export function realHeight(kit: Kit, who: string): number | undefined {
  const m = MODELS[who];
  return m && !m.old && realReady(kit, who) ? m.scale : undefined;
}

export const monsterReady = (kit: Kit, id: string): boolean => getCharStyle() === 'real' && !!REAL_MONSTERS[id] && kit.models.has(realKey(REAL_MONSTERS[id].file));
export const monsterFileKey = (id: string): string => realKey(REAL_MONSTERS[id].file);
/** What decides how the monster is drawn; starts the download the first time. */
export function monsterKey(kit: Kit, id: string): string {
  if (getCharStyle() === 'real' && REAL_MONSTERS[id]) fetchReal(kit, REAL_MONSTERS[id].file);
  return monsterReady(kit, id) ? 'real' : 'code';
}
