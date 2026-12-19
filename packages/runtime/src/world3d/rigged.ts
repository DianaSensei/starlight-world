/**
 * A rigged model of our own (Tripo mesh and rig, Mixamo clips retargeted, see assets/pipeline/SOURCES.md) as a game
 * character: the clip that plays follows what the game says the character is doing, and a held weapon or tool sits in
 * a hand joint. Used for the hero, the realistic set of the story characters and the bosses with a model of their own.
 * Also the still figures (no skeleton) that move in code: Zeph the seed, the guardians, the four-legged bosses.
 */
import { ClipPlayer, type ClipWant, type ClipWindows } from '@starlight/render-babylon/clips';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup.js';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { Quaternion as Q } from '@babylonjs/core/Maths/math.vector.js';
import { Quaternion } from '@babylonjs/core/Maths/math.vector.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Anim } from '../anim';
import { CLIP_WINDOW, riggedClip } from '../riggedClip';
import { add, group } from './build';
import { Character3D } from './character';
import { K } from './ctx';
import { WEAPON_HAND } from './kayData';
import { boneOf, heldModel, place, skinnedMesh, UPRIGHT } from './held';

export interface RigOptions {
  /** Scale of the whole model (the files are 1 to 2 units tall; the village's people are about 1.5 tiles). */
  scale: number;
  /** The joint a held thing follows, or none for a character that holds nothing. */
  hand?: string;
  /** The part of each clip that is played (the hero's strikes are cut to the blow itself). */
  windows?: ClipWindows;
  /** The joint of the other hand, where a bow is held. */
  offHand?: string;
  /** The game's weapon type, to pick what is held and how it strikes. */
  weapon?: string;
  /** A resident: talks when the player is near. */
  npc?: boolean;
  /** Picks the clip for what the character is doing, in place of the people's own choice (used by monsters). */
  pick?: (a: Anim, has: (clip: string) => boolean) => ClipWant;
}

/** What the held thing is turned by in the hand slot (X along the fingers, Y towards the thumb, Z out of the palm). */
const HAND_ROT: [number, number, number] = [0, Math.PI / 2, 0];
/** Carried-upright turn (radians, x y z) of a held weapon in the skinned mesh's space, for weapons whose long axis must not follow the wrist. */
const CARRY: Record<string, [number, number, number]> = { spear: [-Math.PI / 2, 0, -0.3], staff: [-Math.PI / 2, 0, -0.3], hammer: [Math.PI / 2, 0, 0], bow: [0, 0, Math.PI / 2] };
/** A shaft laid level, pointing the way the hero faces. */
const AIM: [number, number, number] = [0, 0, 0];
/**
 * Size of each held thing next to the hero, on top of the KayKit scale: those weapons are drawn for stocky figures with big
 * heads, so on the hero a sword was as long as they are tall and a hammer head covered the face.
 */
const HELD_FIT: Record<string, number> = { sword_1handed: 0.6, dagger: 0.5, warhammer: 0.7, spear: 0.95, staff: 0.85, bow: 0.65, axe_1handed: 0.7, pickaxe: 0.75, hoe: 0.8 };
/** KayKit weapons are made for figures 2.3 tall, which the game shows at this scale. */
const KAY_HEIGHT = 0.7;

/** Clips whose travel is the point (falling, sitting down, getting up) and the residents' idle business keep their own path. */
const TRAVELS = /^(npc|death|sit|standUp|getUp)/;
/**
 * The mocap clips walk the hips away from where the figure stands (the punch ran two tiles off and snapped back). The game
 * moves characters itself, so the hips stay over the feet's spot and only rise and fall.
 */
function inPlace(groups: Map<string, AnimationGroup>): void {
  for (const [name, g] of groups) {
    if (TRAVELS.test(name)) continue;
    for (const t of g.targetedAnimations) {
      if (t.animation.targetProperty !== 'position' || !String((t.target as { name?: string }).name).startsWith('Hips')) continue;
      const keys = t.animation.getKeys();
      const home = keys[0].value as Vector3;
      for (const k of keys) (k.value as Vector3).set(home.x, (k.value as Vector3).y, home.z);
    }
  }
}

export function buildRig(key: string, o: RigOptions): Character3D | null {
  const kit = K();
  const rig = kit.models.rig(key);
  if (!rig) return null;
  inPlace(rig.groups);
  const weapon = o.weapon;
  const HEIGHT = o.scale;
  const HELD_SCALE = KAY_HEIGHT / HEIGHT;
  const player = new ClipPlayer(rig.groups, o.windows ?? CLIP_WINDOW, 0.5);
  const c = new Character3D((a) => animate(a));
  rig.root.scaling.scaleInPlace(HEIGHT);
  const holder = group();
  add(holder, rig.root);
  add(c.yaw, holder);
  kit.models.cast(rig.root);

  const skin = skinnedMesh(rig.root);
  // a bow is held out in the off hand while the other draws the string
  const joint = weapon === 'bow' ? o.offHand ?? o.hand : o.hand;
  const handBone = joint && skin ? boneOf(skin, joint) : null;
  const make = (name: string | undefined): TransformNode | null => {
    if (!name || !skin) return null;
    const n = heldModel(name);
    if (!n) return null;
    if (UPRIGHT.has(name)) n.rotation.z = Math.PI / 2;
    const turn = group();
    turn.rotation.set(...HAND_ROT);
    turn.scaling.setAll(HELD_SCALE * (HELD_FIT[name] ?? 0.8));
    add(turn, n);
    const wrap = group();
    add(wrap, turn);
    wrap.setEnabled(false);
    wrap.parent = skin;
    return wrap;
  };
  // Bare-handed ('fist') holds nothing; no weapon given means the old sword.
  const base = weapon === 'fist' ? '' : WEAPON_HAND[weapon ?? 'sword'] ?? 'sword_1handed';
  const held = new Map<string, TransformNode | null>();
  const heldFor = (name: string): TransformNode | null => {
    if (!held.has(name)) held.set(name, make(name));
    return held.get(name) ?? null;
  };
  if (o.hand) heldFor(base);

  let last = -1;
  function animate(a: Anim): void {
    const dt = last < 0 ? 1 / 60 : Math.min(0.1, Math.max(0, a.time - last));
    last = a.time;
    const want = o.pick ? o.pick(a, (n) => player.has(n)) : riggedClip(a, weapon ?? '', !!o.npc, (n) => player.has(n));
    const p = a.pose;
    player.update(want, { dt, moving: a.moving, speed: a.speed, poseK: p?.k, poseDur: p?.dur });
    if (!o.hand || !skin) return;
    const work = a.pose && ['chop', 'mine', 'dig', 'pick'].includes(a.pose.kind);
    const name = work ? WEAPON_HAND[a.pose!.weapon] ?? base : base;
    const w = heldFor(name);
    for (const [n, h] of held) h?.setEnabled(n === name);
    if (w && handBone) {
      skin.skeleton?.prepare(true);
      place(w, handBone);
      // Long weapons are carried upright when the hero is not striking (the idle and run clips turn the hand every which way),
      // a bow and a staff stay upright while they shoot, and a spear points where it is thrust.
      const carry = !a.pose && !a.guard ? CARRY[weapon ?? ''] : weapon === 'bow' || weapon === 'staff' ? CARRY[weapon] : weapon === 'spear' && p?.kind === 'thrust' ? AIM : undefined;
      if (carry && !work) (w.rotationQuaternion as Q).copyFrom(Quaternion.FromEulerAngles(...carry));
    }
  }
  c.onSleep = (on) => player.sleep(on);
  c.onDispose = () => {
    player.dispose();
    for (const s of rig.skeletons) s.dispose();
  };
  c.collect();
  return c;
}

/** A figure with no skeleton (Zeph the seed has no limbs): a still model that breathes and sways in code. */
export function buildStatic(key: string, scale: number): Character3D | null {
  const kit = K();
  const rig = kit.models.rig(key);
  if (!rig) return null;
  rig.root.scaling.scaleInPlace(scale);
  const holder = group();
  add(holder, rig.root);
  kit.models.cast(rig.root);
  const c = new Character3D((a) => {
    const t = a.time;
    const k = a.moving ? 2.2 : 1;
    const squash = 1 + 0.03 * Math.sin(t * 2.4 * k);
    holder.scaling.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
    holder.rotation.z = 0.05 * Math.sin(t * 1.3 * k);
    holder.position.y = a.moving ? Math.abs(Math.sin(t * 6)) * 0.06 : 0;
  });
  add(c.yaw, holder);
  c.collect();
  return c;
}

/**
 * A skeleton-less beast (the ember drake, the alpha wolf) that fights in code: it rocks as it walks, rears back in the
 * wind-up, lunges on the strike, recoils when hit and tips over when it dies. The feet are at the origin, the model faces +Z.
 */
export function buildBeast(key: string, scale: number, still?: { by: 'height' | 'width'; turn: number; brighten?: boolean }): Character3D | null {
  const kit = K();
  const holder = group();
  if (still) {
    // a plain model (no skeleton), scaled so its height or length is `scale` tiles, turned to face +Z and set on its feet
    const placed = kit.models.fit(key, scale, still.by, still.turn);
    if (!placed) return null;
    add(holder, placed.root);
  } else {
    const rig = kit.models.rig(key);
    if (!rig) return null;
    rig.root.scaling.scaleInPlace(scale);
    add(holder, rig.root);
    kit.models.cast(rig.root);
  }
  let pitch = 0;
  let lunge = 0;
  let sink = 0;
  let roll = 0;
  let last = -1;
  const c = new Character3D((a) => {
    const dt = last < 0 ? 1 / 60 : Math.min(0.1, Math.max(0, a.time - last));
    last = a.time;
    const ease = Math.min(1, dt * 10);
    const wantPitch = a.state === 'windup' ? -0.3 : a.state === 'act' ? 0.32 : a.state === 'stagger' ? -0.4 : 0;
    const wantLunge = a.state === 'act' ? 0.3 * scale : a.state === 'windup' ? -0.1 * scale : 0;
    const wantRoll = a.state === 'dead' ? Math.PI / 2.3 : 0;
    const wantSink = a.state === 'dead' ? -0.15 * scale : 0;
    pitch += (wantPitch - pitch) * ease;
    lunge += (wantLunge - lunge) * ease;
    roll += (wantRoll - roll) * Math.min(1, dt * 5);
    sink += (wantSink - sink) * ease;
    const t = a.time;
    const walk = a.moving ? 1 : 0;
    const breathe = 1 + 0.018 * Math.sin(t * 2.2);
    holder.scaling.set(1 / Math.sqrt(breathe), breathe, 1 / Math.sqrt(breathe));
    holder.rotation.set(pitch + walk * 0.04 * Math.sin(t * 9), 0, roll + walk * 0.05 * Math.sin(t * 4.5));
    holder.position.set(0, sink + walk * Math.abs(Math.sin(t * 9)) * 0.035 * scale, lunge);
  });
  add(c.yaw, holder);
  c.collect(still?.brighten);
  return c;
}
