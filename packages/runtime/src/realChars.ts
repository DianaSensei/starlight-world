/**
 * The realistic set of story characters: the project's own rigged models (assets/runtime/characters, about 6 MB
 * each) in place of the chibi KayKit figures. They are not inlined: each is fetched when the player has chosen the
 * realistic style and the character comes into the world, and the chibi figure stands in until it arrives. If a file
 * fails to load that character stays chibi. The choice is a setting (`pref:chars`, kept on the server with the others).
 */
import type { Scene3DSource } from '@pixi/3d';
import { Assets } from 'pixi.js';
import type { Character3D } from './chars3d';
import { buildRig } from './rigged';
import { buildStatic } from './stillRig';

export type CharStyle = 'real' | 'chibi';
const KEY = 'starlight-world:pref:chars';

let style: CharStyle = readStyle();
function readStyle(): CharStyle {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    return raw !== null && raw !== undefined && JSON.parse(raw) === 'chibi' ? 'chibi' : 'real';
  } catch {
    return 'real';
  }
}
export const getCharStyle = (): CharStyle => style;
export function setCharStyle(s: CharStyle): void {
  style = s;
}

/**
 * Height in world units of each Tripo person, from the character sheets (age and build) with the hero at 1.55 (heroChar.ts): every
 * Tripo file is normalised to the same size whatever the person, so the scale IS the height. Adults run 1.5 to 1.8.
 */
/** Residents that have a realistic model: the file and the scale (the files are 1 to 2 units; the village's people are about 1.5 tiles). */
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

const sources = new Map<string, Scene3DSource>();
const loading = new Map<string, Promise<void>>();
const failed = new Set<string>();

const base = (): string => (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';

function load(who: string): void {
  const m = MODELS[who];
  if (!m || sources.has(m.file) || failed.has(m.file) || loading.has(m.file)) return;
  loading.set(
    m.file,
    Assets.load<Scene3DSource>({ src: `${base()}characters/${m.file}.glb`, alias: `real:${m.file}` })
      .then((s) => void sources.set(m.file, s))
      .catch((e) => {
        failed.add(m.file);
        console.warn(`realistic model "${m.file}" unavailable, keeping the chibi figure`, e);
      }),
  );
}

/** Whether `who` is drawn with a realistic model right now. */
export const realReady = (who: string): boolean => style === 'real' && !!MODELS[who] && sources.has(MODELS[who].file);

/**
 * What decides how `who` is drawn, for the scene to rebuild a figure when it changes: the style and whether the
 * realistic model has arrived. Calling it starts the download the first time the realistic style needs it.
 */
export function styleKey(who: string): string {
  if (style === 'real') load(who);
  return `${style}:${realReady(who) ? 1 : 0}`;
}

export function buildReal(who: string): Character3D | null {
  const m = MODELS[who];
  const source = m && sources.get(m.file);
  if (!source) return null;
  return m.still ? buildStatic(source, m.scale) : buildRig(source, { scale: m.scale, npc: true });
}

/**
 * The head height of `who` in world units when a realistic Tripo model stands in the world (the scale is the height),
 * for tags and bubbles; undefined for the older kit figures, which keep the default.
 */
export function realHeight(who: string): number | undefined {
  const m = MODELS[who];
  return m && !m.old && realReady(who) ? m.scale : undefined;
}

/** The realistic model of `who` once loaded (null when the style is chibi, there is none, or it failed), and how to frame its portrait. */
export async function realPortrait(who: string): Promise<{ source: Scene3DSource; down: number; half: number } | null> {
  const m = MODELS[who];
  if (style !== 'real' || !m || m.old) return null;
  load(who);
  await loading.get(m.file);
  const source = sources.get(m.file);
  if (!source) return null;
  return m.still ? { source, down: 0.45, half: 0.6 } : { source, down: 0.17, half: 0.2 };
}
