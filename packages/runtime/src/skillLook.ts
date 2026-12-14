/**
 * How the hero's body plays each skill: the clips it prefers (best first; the hero's first clip set is the fallback, the
 * larger Mixamo set the first choice), the seconds the move takes and the old pose kind the 2D figure falls back to.
 * Pure data, so the clip choice can be tested without the renderer. The visual effects of each skill are in skillFx.ts.
 */
export interface SkillLook {
  clips: readonly string[];
  dur: number;
  pose: 'swing' | 'thrust' | 'spin' | 'smash' | 'cast';
}

export const SKILL_LOOK: Record<string, SkillLook> = {
  // bare-handed basics
  punch_combo: { clips: ['attack', 'kick'], dur: 0.57, pose: 'swing' },
  sweep_kick: { clips: ['kick', 'attack'], dur: 0.69, pose: 'spin' },
  guard: { clips: ['blockHit', 'block'], dur: 0.52, pose: 'cast' },
  second_wind: { clips: ['prayer', 'shrug'], dur: 1.15, pose: 'cast' },
  // sword
  power_strike: { clips: ['heavyAttack', 'swordSlash'], dur: 0.63, pose: 'swing' },
  whirl: { clips: ['skillStorm', 'heavyAttack'], dur: 0.8, pose: 'spin' },
  moon_wave: { clips: ['skillWave', 'swordSlash'], dur: 0.57, pose: 'swing' },
  parry: { clips: ['blockHit', 'block'], dur: 0.5, pose: 'cast' },
  war_cry: { clips: ['skillPowerUp', 'prayer'], dur: 1.03, pose: 'cast' },
  // blade
  ember_slash: { clips: ['axeAttack', 'swordSlash'], dur: 0.57, pose: 'swing' },
  rend: { clips: ['attack', 'swordSlash'], dur: 0.5, pose: 'swing' },
  execute: { clips: ['skillThunderClap', 'heavyAttack'], dur: 0.8, pose: 'smash' },
  verdict: { clips: ['skillThunderClap', 'heavyAttack'], dur: 0.98, pose: 'smash' },
  // hammer
  quake: { clips: ['skillQuake', 'heavyAttack'], dur: 0.92, pose: 'smash' },
  stun: { clips: ['heavyAttack', 'attack'], dur: 0.57, pose: 'smash' },
  forge_slam: { clips: ['skillQuake', 'heavyAttack'], dur: 1.09, pose: 'smash' },
  hammer_beat: { clips: ['skillPowerUp', 'heavyAttack'], dur: 0.92, pose: 'smash' },
  // dagger
  dash: { clips: ['dodgeBack', 'sprint', 'jump'], dur: 0.5, pose: 'thrust' },
  frenzy: { clips: ['skillPowerUp', 'attack'], dur: 0.92, pose: 'cast' },
  shadow_stab: { clips: ['attack', 'kick'], dur: 0.5, pose: 'thrust' },
  night_step: { clips: ['dodgeBack', 'jump'], dur: 0.5, pose: 'thrust' },
  // spear
  pierce: { clips: ['spearThrust', 'attack'], dur: 0.5, pose: 'thrust' },
  seal_strike: { clips: ['spearThrust', 'heavyAttack'], dur: 0.69, pose: 'smash' },
  spear_sweep: { clips: ['skillStorm', 'heavyAttack'], dur: 0.8, pose: 'spin' },
  spear_throw: { clips: ['stoneThrow', 'spearThrust', 'point'], dur: 0.57, pose: 'thrust' },
  // bow
  quick_shot: { clips: ['bowShoot', 'point'], dur: 0.5, pose: 'thrust' },
  arrow_rain: { clips: ['bowShoot', 'skillProjectile', 'point'], dur: 0.92, pose: 'cast' },
  pin_shot: { clips: ['bowShoot', 'point'], dur: 0.52, pose: 'thrust' },
  snipe: { clips: ['bowShoot', 'point'], dur: 1.03, pose: 'thrust' },
  // staff
  fire_bolt: { clips: ['skillProjectile', 'staffCast', 'point'], dur: 0.57, pose: 'cast' },
  frost_nova: { clips: ['skillBlast', 'castChannel', 'prayer'], dur: 0.92, pose: 'cast' },
  arcane_ward: { clips: ['castBuff', 'prayer'], dur: 0.8, pose: 'cast' },
  mend: { clips: ['castHeal', 'prayer'], dur: 1.15, pose: 'cast' },
  // faction skills (any weapon)
  village_warmth: { clips: ['castHeal', 'prayer'], dur: 1.15, pose: 'cast' },
  village_shield: { clips: ['castBuff', 'block'], dur: 0.8, pose: 'cast' },
};

/** The ordinary attack of each weapon type: [clips for the first, second... swing of the chain], seconds, 2D pose. */
export const BASIC_ATTACK: Record<string, { clips: readonly (readonly string[])[]; dur: number }> = {
  fist: { clips: [['attack'], ['kick', 'attack']], dur: 0.34 },
  sword: { clips: [['swordSlash']], dur: 0.34 },
  blade: { clips: [['axeAttack', 'swordSlash'], ['swordSlash']], dur: 0.36 },
  hammer: { clips: [['axeAttack', 'heavyAttack']], dur: 0.45 },
  dagger: { clips: [['attack'], ['attack', 'kick']], dur: 0.25 },
  spear: { clips: [['spearThrust', 'attack']], dur: 0.4 },
  bow: { clips: [['bowShoot', 'point']], dur: 0.35 },
  staff: { clips: [['staffCast', 'skillProjectile', 'point']], dur: 0.4 },
};
