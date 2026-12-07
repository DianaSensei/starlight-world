import type { Anim } from './chars3d';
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
    if (basic) return { name: pickClip(basic.clips[(p.flip === 1 ? 0 : 1) % basic.clips.length], has), once: true, dur: basic.dur };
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
 * The part of a work clip that is played, as fractions of its length: the mocap clips are long (digging and planting,
 * picking something up and standing with it), and the game plays a work pose in well under a second, so only the
 * bend, the stroke or the grab is shown. Clips not listed play whole.
 */
export const CLIP_WINDOW: Record<string, readonly [number, number]> = {
  dig: [0.1, 0.4],
  pickUp: [0.09, 0.3],
};
