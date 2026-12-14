import type { Anim } from './anim';
import { BASIC_ATTACK, SKILL_LOOK } from './skillLook';

export interface Want {
  name: string;
  once: boolean;
  /** Identifies a one-shot action, so a new one restarts the clip (defaults to the pose kind). */
  key?: string;
  /** Seconds a one-shot clip should take (defaults to the pose's duration). */
  dur?: number;
}

/** Which clip plays for what the game is doing; `npc` characters talk when the player is near and do not fight. */
/**
 * Work (chopping, mining, digging, picking up) plays a clip made for it when the model has one, so it does not read as
 * a fight; models without those clips (the hero has only combat and talk clips so far) fall back to the closest others.
 */
const WORK_CLIPS: Record<string, readonly string[]> = {
  chop: ['chop', 'attack'],
  mine: ['mine', 'heavyAttack'],
  dig: ['dig', 'heavyAttack'],
  pick: ['pickUp', 'shrug'],
};
const pickClip = (names: readonly string[], has?: (clip: string) => boolean): string => (has ? names.find(has) : undefined) ?? names[names.length - 1];

export function riggedClip(a: Anim, weapon: string, npc: boolean, has?: (clip: string) => boolean): Want {
  const p = a.pose;
  if (p) {
    if (WORK_CLIPS[p.kind]) return { name: pickClip(WORK_CLIPS[p.kind], has), once: true };
    // A skill has its own move; an ordinary swing follows the weapon in hand (and the second blow of a chain comes from the other side).
    const look = p.skill && !p.skill.startsWith('_') ? SKILL_LOOK[p.skill] : undefined;
    if (look) return { name: pickClip(look.clips, has), once: true, key: `skill:${p.skill}`, dur: look.dur };
    const basic = !npc && ['swing', 'thrust', 'smash'].includes(p.kind) ? BASIC_ATTACK[weapon] : undefined;
    if (basic) return { name: pickClip(basic.clips[(p.flip === 1 ? 0 : 1) % basic.clips.length], has), once: true, key: `hit:${p.flip}`, dur: basic.dur };
    if (p.kind === 'thrust') return { name: 'attack', once: true };
    if (p.kind === 'smash' || p.kind === 'spin') return { name: 'heavyAttack', once: true };
    // A blow on the hero: guarding shows the shield taking it, a boss-sized one staggers, the rest flinch.
    if (p.kind === 'hurt') return { name: p.skill === '_block' ? pickClip(['blockHit', 'hit'], has) : p.skill === '_heavy' ? pickClip(['stunned', 'hit'], has) : 'hit', once: true, dur: p.skill === '_heavy' ? 0.5 : undefined };
    if (p.kind === 'roll') return { name: 'jump', once: true };
    if (p.kind === 'cast') return { name: 'point', once: true };
    if (p.kind === 'swing') return { name: weapon === 'dagger' ? 'attack' : 'swordSlash', once: true };
    if (p.kind === 'guard') return { name: 'block', once: false };
  }
  if (a.guard) return { name: 'block', once: false };
  if (!a.moving && a.extra === 1) return { name: npc ? pickClip(['talk', 'nodYes'], has) : 'nodYes', once: false };
  if (a.moving) return { name: a.speed > 3.2 ? 'run' : 'walk', once: false };
  return { name: 'idle', once: false };
}

/**
 * The hero's combat clips are mocap takes of one to eight seconds, each with a long lead in and settle. A blow lands in a
 * third of a second, so only the wind-up, the strike and the follow-through are played: squeezed whole, they read as a twitch.
 */
export const HERO_WINDOW: Record<string, readonly [number, number]> = {
  pickUp: [0.09, 0.3],
  attack: [0.38, 0.68],
  kick: [0.3, 0.75],
  swordSlash: [0.18, 0.52],
  axeAttack: [0.18, 0.55],
  heavyAttack: [0.2, 0.68],
  spearThrust: [0.25, 0.55],
  staffCast: [0.2, 0.62],
  skillStorm: [0.1, 0.75],
  skillWave: [0.15, 0.55],
  skillQuake: [0.1, 0.55],
  skillThunderClap: [0.05, 0.4],
  skillPowerUp: [0.05, 0.45],
  skillBlast: [0.15, 0.45],
  skillProjectile: [0.58, 0.78],
  castBuff: [0.1, 0.5],
  castHeal: [0.1, 0.55],
  prayer: [0.2, 0.7],
  dodgeBack: [0.15, 0.65],
  stoneThrow: [0.2, 0.6],
  jump: [0.3, 0.7],
  stunned: [0, 0.35],
};

/**
 * The part of a work clip that is played, as fractions of its length: the mocap clips are long (picking something up and standing with it), and the game plays a work pose in well under a second, so only the
 * bend, the stroke or the grab is shown. Clips not listed play whole.
 */
export const CLIP_WINDOW: Record<string, readonly [number, number]> = {
  pickUp: [0.09, 0.3],
};
