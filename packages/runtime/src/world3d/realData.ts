/**
 * The realistic set of story characters and bosses: which file each one is, how tall (the scale IS the height, every Tripo
 * file is normalised to the same size), whether it has a rig, and which clip plays for each thing a boss does. Pure data
 * and clip choice, so it can be tested without a renderer.
 */
import type { ClipWant } from '@starlight/render-babylon/clips';
import type { Anim } from '../anim';

/**
 * Height in world units of each Tripo person, from the character sheets (age and build) with the hero at 1.55: every
 * Tripo file is normalised to the same size whatever the person, so the scale IS the height. Adults run 1.5 to 1.8.
 * The files are 1 to 2 units; the village's people are about 1.5 tiles.
 */
export const MODELS: Record<string, { file: string; scale: number; still?: boolean; old?: boolean }> = {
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
  // The drake is a boss at content scale 1.7 (its wings span about 4 tiles; its model is 1 unit across), the alpha wolf at 1.7 is a big wolf (1.5 to the head).
  ember_drake: { file: 'EmberDrake', base: 2.4, still: true },
  alpha_wolf: { file: 'AlphaWolf', base: 0.9, still: true },
  // the skeleton king stands still-modelled too; content scale 1.9 puts him about 3 tiles high
  bone_king: { file: 'BoneKing', base: 1.6, still: true },
};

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
export function monsterClip(a: Anim, has: (c: string) => boolean): ClipWant {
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



/** How to frame the portrait of a resident who has a realistic model: where the head's middle is (share of the height from the top) and half the height of the shot. Null when there is none. */
export function portraitOf(who: string): { file: string; down: number; half: number } | null {
  const m = MODELS[who];
  if (!m || m.old) return null;
  return m.still ? { file: m.file, down: 0.45, half: 0.6 } : { file: m.file, down: 0.17, half: 0.2 };
}
