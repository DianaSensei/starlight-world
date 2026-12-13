/** The rigged models and how they are loaded: the hero, the KayKit figures and their shared clips, farm animals (inlined), and the realistic set of residents and bosses (fetched when needed). */
import { MODELS, REAL_MONSTERS } from './realData';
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
import bonearcherUrl from '../figures/bone_archer.glb?inline';
import boneknightUrl from '../figures/bone_knight.glb?inline';
import bonekingUrl from '../figures/bone_king.glb?inline';
import enforcerUrl from '../figures/enforcer.glb?inline';
import greyguardUrl from '../figures/grey_guard.glb?inline';
import sahremUrl from '../figures/sahrem.glb?inline';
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

export const KAY_CHAR_URLS = { Skeleton_Mage: skMageUrl, Skeleton_Minion: skMinionUrl, Skeleton_Rogue: skRogueUrl, Skeleton_Warrior: skWarriorUrl, Knight: knightUrl, Mage: mageUrl, Barbarian: barbarianUrl, Rogue: rogueUrl, Rogue_Hooded: rogueHoodedUrl, Ranger: rangerUrl, bone_archer: bonearcherUrl, bone_knight: boneknightUrl, bone_king: bonekingUrl, enforcer: enforcerUrl, grey_guard: greyguardUrl, sahrem: sahremUrl };
export const ANIMAL_URLS = { chicken, cow, pig, sheep } as const;
/** Body length in tiles (the larger of width and depth, so it holds whichever way the model faces). */
export const ANIMAL_LENGTH: Record<keyof typeof ANIMAL_URLS, number> = { cow: 1.0, sheep: 0.66, pig: 0.55, chicken: 0.34 };

/** Loads what is inlined in the bundle: the hero, the KayKit figures and clips, the farm animals. Each file on its own: one that fails does not take the others with it. */
export async function loadFigures(kit: Kit): Promise<void> {
  const jobs: Promise<boolean>[] = [kit.models.load(HERO_KEY, heroUrl), kit.models.load(KAY_ANIM, animUrl)];
  for (const [k, u] of Object.entries(KAY_CHAR_URLS)) jobs.push(kit.models.load(kayCharKey(k), u));
  for (const [k, u] of Object.entries(ANIMAL_URLS)) jobs.push(kit.models.load(animalKey(k), u));
  await Promise.all(jobs);
}



export const base = (): string => (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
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

/** Whether `who` is drawn with a realistic model right now. */
export const realReady = (kit: Kit, who: string): boolean => !!MODELS[who] && kit.models.has(realKey(MODELS[who].file));
export const realFileKey = (who: string): string => realKey(MODELS[who].file);

/** What decides how `who` is drawn, for the scene to rebuild a figure when it changes: whether the realistic model has arrived. Starts the download the first time. */
export function styleKey(kit: Kit, who: string): string {
  if (MODELS[who]) fetchReal(kit, MODELS[who].file);
  return `real:${realReady(kit, who) ? 1 : 0}`;
}

/** The head height of `who` in world units when a realistic model stands in the world (the scale is the height), for tags and bubbles. */
export function realHeight(kit: Kit, who: string): number | undefined {
  const m = MODELS[who];
  return m && !m.old && realReady(kit, who) ? m.scale : undefined;
}

export const monsterReady = (kit: Kit, id: string): boolean => !!REAL_MONSTERS[id] && kit.models.has(realKey(REAL_MONSTERS[id].file));
export const monsterFileKey = (id: string): string => realKey(REAL_MONSTERS[id].file);
/** What decides how the monster is drawn; starts the download the first time. */
export function monsterKey(kit: Kit, id: string): string {
  if (REAL_MONSTERS[id]) fetchReal(kit, REAL_MONSTERS[id].file);
  return monsterReady(kit, id) ? 'real' : 'code';
}
