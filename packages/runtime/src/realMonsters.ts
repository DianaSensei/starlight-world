/**
 * The bosses that have a model of their own (Tripo mesh and rig, Mixamo clips: assets/pipeline/SOURCES.md) in place of
 * the code-built figures of monsters3d.ts. Same rules as the realistic residents (realChars.ts): the file is fetched
 * when the realistic style is on and the monster comes into the world, the code figure stands in until it arrives,
 * and if the file fails to load the code figure stays. They are keyed by the monster's id, not its sprite, because
 * several bosses borrow a sprite (the bog matron borrows the ember eater's).
 */
import type { Scene3DSource } from '@pixi/3d';
import { Assets } from 'pixi.js';
import type { Anim, Character3D } from './chars3d';
import { getCharStyle } from './realChars';
import { buildRig } from './rigged';
import { buildBeast } from './stillRig';
import type { Want } from './riggedClip';

/**
 * `base` is the height in world units at the content's own scale of 1 (combat.json multiplies it per monster):
 * every Tripo file is normalised to the same size, so the scale IS the height. The hero is 1.55.
 */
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

const sources = new Map<string, Scene3DSource>();
const loading = new Map<string, Promise<void>>();
const failed = new Set<string>();
const base = (): string => (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';

function load(id: string): void {
  const m = REAL_MONSTERS[id];
  if (!m || sources.has(m.file) || failed.has(m.file) || loading.has(m.file)) return;
  loading.set(
    m.file,
    Assets.load<Scene3DSource>({ src: `${base()}characters/${m.file}.glb`, alias: `realmon:${m.file}` })
      .then((s) => void sources.set(m.file, s))
      .catch((e) => {
        failed.add(m.file);
        console.warn(`monster model "${m.file}" unavailable, keeping the code figure`, e);
      }),
  );
}

const ready = (id: string): boolean => getCharStyle() === 'real' && !!REAL_MONSTERS[id] && sources.has(REAL_MONSTERS[id].file);

/** What decides how the monster is drawn, for the scene to rebuild it when it changes; starts the download the first time. */
export function monsterKey(id: string): string {
  if (getCharStyle() === 'real') load(id);
  return ready(id) ? 'real' : 'code';
}

/** The clips for each attack the game has (combat.json `type`), with the seconds the whole move takes (wind-up and strike). */
const ATTACK: Record<string, { clips: readonly string[]; dur: number }> = {
  swing: { clips: ['attack', 'swordSlash'], dur: 1.0 },
  slam: { clips: ['skillQuake', 'heavyAttack'], dur: 1.4 },
  bolt: { clips: ['skillProjectile', 'staffCast'], dur: 1.2 },
  volley: { clips: ['skillBlast', 'skillProjectile'], dur: 1.4 },
  summon: { clips: ['skillPowerUp', 'castBuff'], dur: 1.6 },
  charge: { clips: ['sprint', 'run'], dur: 0.9 },
  pounce: { clips: ['jump', 'kick'], dur: 0.9 },
  // The new boss moves: ground markers and rings are cast with a power-up or a quake, a cone is breathed or blasted out, a line is struck down.
  rain: { clips: ['skillPowerUp', 'castBuff', 'skillBlast'], dur: 1.4 },
  line: { clips: ['heavyAttack', 'skillQuake', 'attack'], dur: 1.2 },
  nova: { clips: ['skillQuake', 'skillPowerUp', 'heavyAttack'], dur: 1.2 },
  cone: { clips: ['skillBlast', 'skillProjectile', 'staffCast'], dur: 1.3 },
};
const first = (names: readonly string[], has: (c: string) => boolean): string => names.find(has) ?? names[names.length - 1];

/** Which clip plays for what the monster is doing. */
export function monsterClip(a: Anim, has: (c: string) => boolean): Want {
  switch (a.state) {
    case 'dead':
      return { name: 'death', once: true, key: 'dead', dur: 1.2 };
    case 'stagger':
      return { name: first(['hit', 'stunned'], has), once: true, key: `hit:${Math.floor(a.time * 4)}`, dur: 0.6 };
    case 'windup':
    case 'act': {
      const m = ATTACK[a.atk ?? 'swing'] ?? ATTACK.swing;
      return { name: first(m.clips, has), once: true, key: `atk:${a.atk}`, dur: m.dur };
    }
    default:
      return a.moving ? { name: 'run', once: false } : { name: first(['combatIdle', 'idle'], has), once: false };
  }
}

/** The boss with its own model, or null while it has none (or has not arrived): the caller builds the code figure. */
export function buildRealMonster(id: string, m: number): Character3D | null {
  const spec = REAL_MONSTERS[id];
  const source = spec && ready(id) ? sources.get(spec.file) : undefined;
  if (!spec || !source) return null;
  return spec.still ? buildBeast(source, spec.base * m) : buildRig(source, { scale: spec.base * m, pick: monsterClip });
}
