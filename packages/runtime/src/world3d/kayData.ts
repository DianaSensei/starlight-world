/** The KayKit figures: who wears which model, what the game's weapon types hold, and how clips follow what a figure is doing (pure data, no renderer). */
import type { Anim } from '../anim';

export type KayChar = 'Knight' | 'Mage' | 'Barbarian' | 'Rogue' | 'Rogue_Hooded' | 'Ranger' | 'Skeleton_Mage' | 'Skeleton_Minion' | 'Skeleton_Rogue' | 'Skeleton_Warrior' | OwnFigure;

/** Our own hand-painted figures, built on the same skeleton as the KayKit ones so they take the same clips. */
export type OwnFigure = 'bone_archer' | 'bone_knight' | 'bone_king' | 'enforcer' | 'grey_guard' | 'sahrem';

export interface KayLook {
  char: KayChar;
  /** Size next to the other residents (default 1): a hen or a frog is small. */
  size?: number;
  tint?: number;
  /** Held in the right hand: a KayKit weapon name, or a plain tool built here. */
  hand?: string;
  /** Held in the left hand. */
  off?: string;
  /** Idle clip. */
  idle?: string;
}

/** The residents. Two share a model and differ by tint and what they hold. */
export const KAY_LOOKS: Record<string, KayLook> = {
  player: { char: 'Rogue' },
  smith: { char: 'Barbarian', hand: 'hammer' },
  healer: { char: 'Mage', hand: 'wand', idle: 'Idle_B' },
  farmer: { char: 'Ranger', hand: 'hoe' },
  merchant: { char: 'Rogue_Hooded', tint: 0xe0b0f0, hand: 'mug_full', idle: 'Idle_B' },
  guard: { char: 'Knight', hand: 'spear', off: 'shield_badge_color' },
  herbalist: { char: 'Rogue_Hooded', hand: 'basket' },
  hermit: { char: 'Mage', tint: 0xb4d0a8, hand: 'cane', idle: 'Idle_B' },
  builder: { char: 'Barbarian', tint: 0xe0c090, hand: 'hammer' },
  hunter: { char: 'Ranger', hand: 'dagger', off: 'bow' },
  fisher: { char: 'Rogue_Hooded', tint: 0x9fc4ff, hand: 'basket', idle: 'Idle_B' },
  miner: { char: 'Barbarian', tint: 0xc4b4a0, hand: 'pickaxe' },
  baker: { char: 'Rogue_Hooded', tint: 0xf0e0c0, hand: 'basket' },
  lira: { char: 'Rogue', tint: 0xe0c0a0, hand: 'basket' },
  zeph: { char: 'Mage', tint: 0xa8a8d8, hand: 'cane', idle: 'Idle_B' },
  valdor: { char: 'Knight', tint: 0xd09090, hand: 'sword_1handed', off: 'shield_badge_color' },
  rook: { char: 'Rogue_Hooded', tint: 0xa8b8a0, hand: 'dagger' },
  veyra: { char: 'Mage', tint: 0x9fe0a0, hand: 'staff', idle: 'Idle_B' },
  neris: { char: 'Rogue_Hooded', tint: 0x9fd0b8, hand: 'basket' },
  naiya: { char: 'Mage', tint: 0x8fc0e0, hand: 'staff', idle: 'Idle_B' },
  hen: { char: 'Rogue', tint: 0xf0e0b0, size: 0.45, hand: undefined },
  frog: { char: 'Rogue_Hooded', tint: 0x7fc07f, size: 0.4 },
  skadira: { char: 'Mage', tint: 0xcfe8ff, hand: 'staff', idle: 'Idle_B' },
  ordun: { char: 'Barbarian', tint: 0x9a9ea8, size: 1.7, hand: 'axe_2handed' },
  kalrath: { char: 'Barbarian', tint: 0xe8806a, size: 1.7, hand: 'axe_2handed' },
  sahrem: { char: 'sahrem', size: 1.9, hand: 'axe_2handed' },
  statue: { char: 'Barbarian', tint: 0x9a9ea8, size: 1.1 },
  isolde: { char: 'Mage', tint: 0xf0ecff, hand: 'wand', idle: 'Idle_B' },
  nomad: { char: 'Mage', tint: 0xe0c090, hand: 'cane', idle: 'Idle_B' },
};

/** What the game's weapon types hold in the hand. */
export const WEAPON_HAND: Record<string, string> = { axe: 'axe_1handed', pickaxe: 'pickaxe', hoe: 'hoe', sword: 'sword_1handed', blade: 'sword_1handed', dagger: 'dagger', hammer: 'warhammer', spear: 'spear', staff: 'staff', bow: 'bow' };

/** Held with their long side up when the arm hangs (blades keep pointing forward). */
export const UPRIGHT = new Set(['staff', 'spear', 'hammer', 'hoe', 'pickaxe', 'cane', 'axe_2handed', 'sword_2handed', 'mug_full', 'bow', 'warhammer']);


/** Heading of the clip's strike: where in the clip (0..1) the blow lands, and the span we play around it. */
export const KAY_WINDOW: Record<string, [number, number]> = {
  Melee_1H_Attack_Slice_Horizontal: [0.12, 0.62],
  Melee_1H_Attack_Slice_Diagonal: [0.12, 0.62],
  Melee_1H_Attack_Stab: [0.1, 0.6],
  Melee_1H_Attack_Chop: [0.1, 0.62],
  Melee_2H_Attack_Chop: [0.12, 0.7],
  Melee_2H_Attack_Stab: [0.1, 0.6],
  Melee_2H_Attack_Spin: [0.05, 0.85],
  Ranged_Magic_Shoot: [0.05, 0.75],
  Ranged_Magic_Spellcasting: [0.05, 0.9],
  Hit_A: [0, 0.9],
  Chop: [0.05, 0.8],
  Pickaxe: [0.05, 0.8],
  Dig: [0.05, 0.8],
  PickUp: [0, 0.8],
  Dodge_Forward: [0, 1],
};

export function clipFor(a: Anim, weapon: string): { name: string; once: boolean } {
  const p = a.pose;
  if (p) {
    if (p.kind === 'chop') return { name: 'Chop', once: true };
    if (p.kind === 'mine') return { name: 'Pickaxe', once: true };
    if (p.kind === 'dig') return { name: 'Dig', once: true };
    if (p.kind === 'pick') return { name: 'PickUp', once: true };
    if (p.kind === 'hurt') return { name: 'Hit_A', once: true };
    if (p.kind === 'roll') return { name: 'Dodge_Forward', once: true };
    if (p.kind === 'spin') return { name: 'Melee_2H_Attack_Spin', once: true };
    if (p.kind === 'cast') return { name: 'Ranged_Magic_Shoot', once: true };
    if (p.kind === 'smash') return { name: 'Melee_2H_Attack_Chop', once: true };
    if (p.kind === 'thrust') return { name: weapon === 'spear' ? 'Melee_2H_Attack_Stab' : 'Melee_1H_Attack_Stab', once: true };
    if (p.kind === 'swing') return { name: weapon === 'dagger' ? 'Melee_1H_Attack_Chop' : p.flip > 0 ? 'Melee_1H_Attack_Slice_Horizontal' : 'Melee_1H_Attack_Slice_Diagonal', once: true };
    if (p.kind === 'guard') return { name: 'Melee_Blocking', once: false };
  }
  if (a.guard) return { name: 'Melee_Blocking', once: false };
  if (!a.moving && a.extra === 1) return { name: 'Waving', once: false };
  if (a.moving) return { name: a.speed > 3.2 ? 'Running_A' : 'Walking_A', once: false };
  return { name: '', once: false };
}

/** Skeleton monsters on the KayKit skeleton models, with the clips picked from what the monster is doing. */
export const SKELETONS: Record<string, { look: KayLook; bow?: boolean }> = {
  skeleton: { look: { char: 'Skeleton_Rogue', hand: 'dagger', off: 'bow', idle: 'Skeletons_Idle' }, bow: true },
  skeleton_nobow: { look: { char: 'Skeleton_Minion', hand: 'dagger', idle: 'Skeletons_Idle' } },
  knight: { look: { char: 'Skeleton_Warrior', hand: 'sword_1handed', off: 'shield_round_color', idle: 'Skeletons_Idle' } },
  wraith: { look: { char: 'Skeleton_Mage', tint: 0x9fc4ff, hand: 'staff', idle: 'Skeletons_Idle' } },
};

/** Monsters with a figure of their own, by monster id (before the sprite's skeleton). `living`: stands, walks and falls like a person. */
export const OWN_MONSTERS: Record<string, { look: KayLook; bow?: boolean; living?: boolean }> = {
  bone_archer: { look: { char: 'bone_archer', hand: 'dagger', off: 'bow', idle: 'Skeletons_Idle' }, bow: true },
  bone_knight: { look: { char: 'bone_knight', hand: 'sword_1handed', off: 'shield_round_color', idle: 'Skeletons_Idle' } },
  bone_king: { look: { char: 'bone_king', hand: 'sword_1handed', off: 'shield_round_color', idle: 'Skeletons_Idle' } },
  enforcer: { look: { char: 'enforcer', hand: 'sword_1handed', off: 'shield_badge_color' }, living: true },
  grey_guard: { look: { char: 'grey_guard', hand: 'sword_1handed', off: 'shield_round_color' }, living: true },
};

export const hasKayMonster = (sprite: string): boolean => sprite in SKELETONS;
