/**
 * The player and the residents as KayKit adventurers: one of six models, a tint, and a tool or weapon in each hand.
 * Clips come from one shared file and are picked from what the game is doing (standing, walking, running, a combat
 * pose) and blended so nothing snaps. The skeleton monsters use the same skeleton models.
 */
import { ClipPlayer, type ClipWant } from '@starlight/render-babylon/clips';
import { rgb } from '@starlight/render-babylon/world/index';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Anim } from '../anim';
import { add, group } from './build';
import { Character3D } from './character';
import { K } from './ctx';
import { KAY_WINDOW, OWN_MONSTERS, SKELETONS, UPRIGHT, WEAPON_HAND, clipFor, type KayLook } from './kayData';
import { boneOf, heldModel, place, skinnedMesh } from './held';
import { KAY_ANIM, kayCharKey } from './rigAssets';

const SCALE = 0.7; // KayKit figures stand ~2.3 units tall; the village's are ~1.5

interface RigOpts {
  scale?: number;
  choose?: (a: Anim) => ClipWant;
}

export const kayReady = (): boolean => K().models.has(KAY_ANIM);

export function buildKayHuman(look: KayLook, weapon?: string, opts: RigOpts = {}): Character3D | null {
  const kit = K();
  const rig = kit.models.rig(kayCharKey(look.char), { cloneMaterials: look.tint !== undefined });
  if (!rig || !kit.models.has(KAY_ANIM)) return null;
  if (look.tint !== undefined) {
    for (const m of rig.root.getChildMeshes(false)) if (m.material instanceof PBRMaterial) m.material.albedoColor = rgb(look.tint);
  }
  const clips = kit.models.retarget(KAY_ANIM, rig);
  const player = new ClipPlayer(clips, KAY_WINDOW, 0.3);
  const c = new Character3D((a) => animate(a));
  const S = opts.scale ?? SCALE;
  rig.root.scaling.scaleInPlace(S);
  add(c.yaw, rig.root);
  kit.models.cast(rig.root);

  const skin = skinnedMesh(rig.root);
  const make = (name: string | undefined): TransformNode | null => {
    if (!name || !skin) return null;
    const n = heldModel(name);
    if (!n) return null;
    const wrap = group();
    add(wrap, n);
    // The hand hangs with the slot's +Y pointing forward; things held upright turn a quarter about Z.
    if (UPRIGHT.has(name)) n.rotation.z = Math.PI / 2;
    wrap.parent = skin;
    return wrap;
  };
  const base = look.hand ?? WEAPON_HAND[weapon ?? 'sword'] ?? 'sword_1handed';
  const hands = new Map<string, TransformNode | null>();
  const handFor = (name: string | undefined): TransformNode | null => {
    if (!name) return null;
    if (!hands.has(name)) {
      const w = make(name);
      w?.setEnabled(false);
      hands.set(name, w);
    }
    return hands.get(name) ?? null;
  };
  handFor(base);
  const off = make(look.off);
  const boneR = skin ? boneOf(skin, 'handslot.r') : null;
  const boneL = skin ? boneOf(skin, 'handslot.l') : null;
  const idle = look.idle ?? 'Idle_A';
  let last = -1;

  function animate(a: Anim): void {
    const dt = last < 0 ? 1 / 60 : Math.min(0.1, Math.max(0, a.time - last));
    last = a.time;
    const want: ClipWant = opts.choose ? opts.choose(a) : clipFor(a, weapon ?? '');
    const target = want.name || idle;
    const p = a.pose;
    player.update({ ...want, name: target }, { dt, moving: a.moving, speed: a.speed, poseK: p?.k, poseDur: p?.dur });
    const work = a.pose && ['chop', 'mine', 'dig', 'pick'].includes(a.pose.kind);
    const held = work ? WEAPON_HAND[a.pose!.weapon] : base;
    const hand = handFor(held);
    for (const [n, h] of hands) h?.setEnabled(n === held);
    if ((hand || off) && skin) {
      skin.skeleton?.prepare(true);
      if (hand && boneR) place(hand, boneR);
      if (off && boneL) place(off, boneL);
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

export function buildKayMonster(id: string, sprite: string, m: number): Character3D | null {
  const spec: { look: KayLook; bow?: boolean; living?: boolean } | undefined = OWN_MONSTERS[id] ?? SKELETONS[sprite];
  if (!spec) return null;
  const choose = (a: Anim): ClipWant => {
    const s = a.state;
    if (s === 'dead') return { name: spec.living ? 'Death_A' : 'Skeletons_Death', once: true, key: 'dead' };
    if (s === 'stagger') return { name: 'Hit_A', once: true, key: 'stagger' };
    if (s === 'windup' || s === 'act' || s === 'recover') {
      const t = a.atk ?? 'swing';
      if (t === 'slam') return { name: 'Melee_2H_Attack_Chop', once: true, key: t };
      if (t === 'bolt' || t === 'volley') return { name: spec.bow ? 'Ranged_Bow_Release' : 'Ranged_Magic_Shoot', once: true, key: t };
      if (t === 'summon') return { name: 'Ranged_Magic_Summon', once: true, key: t };
      if (t === 'charge') return { name: 'Running_A', once: false, speed: 1.3 };
      return { name: 'Melee_1H_Attack_Slice_Horizontal', once: true, key: t };
    }
    if (a.moving) return { name: spec.living ? 'Walking_A' : 'Skeletons_Walking', once: false, speed: 1.15 };
    return { name: '', once: false };
  };
  return buildKayHuman(spec.look, undefined, { scale: SCALE * m, choose });
}
