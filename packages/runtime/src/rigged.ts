/**
 * A rigged model of our own (Tripo mesh and rig, Mixamo clips retargeted, see assets/pipeline/SOURCES.md) as a
 * game character: the clip that plays follows what the game says the character is doing, and a held weapon or tool
 * sits in a hand bone. Used for the hero and for the realistic set of the story characters.
 */
import { Container3D, Model3D, type AnimationState, type Scene3DSource } from '@pixi/3d';
import type { Anim } from './chars3d';
import { Character3D } from './chars3d';
import { kayHas, kayProp, kayReady, skinnedMesh } from './kay';
import { CLIP_WINDOW, riggedClip, type Want } from './riggedClip';
import { UPRIGHT, WEAPON_HAND, boneMatrix, place, plainTool } from './kayChars';

export interface RigOptions {
  /** Scale of the whole model (the files are 1 to 2 units tall; the village's people are about 1.5 tiles). */
  scale: number;
  /** The joint a held thing follows, or none for a character that holds nothing. */
  hand?: string;
  /** The game's weapon type, to pick what is held and how it strikes. */
  weapon?: string;
  /** A resident: talks when the player is near. */
  npc?: boolean;
  /** Picks the clip for what the character is doing, in place of the people's own choice (used by monsters). */
  pick?: (a: Anim, has: (clip: string) => boolean) => Want;
}

/** What the held thing is turned by in the hand slot (X along the fingers, Y towards the thumb, Z out of the palm). */
const HAND_ROT: [number, number, number] = [0, Math.PI / 2, 0];
/** Carried-upright turn (radians, x y z) of a held weapon in the skinned mesh's space, for weapons whose long axis must not follow the wrist. */
const CARRY: Record<string, [number, number, number]> = { spear: [-Math.PI / 2, 0, 0], staff: [-Math.PI / 2, 0, 0], hammer: [-Math.PI / 2, 0, 0] };
/** KayKit weapons are made for figures 2.3 tall, which the game shows at this scale. */
const KAY_HEIGHT = 0.7;

export function buildRig(source: Scene3DSource, o: RigOptions): Character3D | null {
  const weapon = o.weapon;
  const HEIGHT = o.scale;
  const HELD_SCALE = KAY_HEIGHT / HEIGHT;
  const model = new Model3D({ source, autoUpdate: false, castShadow: true, receiveShadow: true });
  const player = model.player;
  if (!player) return null;
  const clipNames = new Set<string>(player.animationLabels);
  const has = (n: string) => clipNames.has(n);
  const c = new Character3D((a) => animate(a));
  model.scale.set(HEIGHT, HEIGHT, HEIGHT);
  const holder = new Container3D();
  holder.addChild(model);
  c.yaw.addChild(holder);

  const skin = skinnedMesh(model);
  // The skinned mesh's own transform carries the model's quantization scale; the joints' matrices are in that space.
  const parent: Container3D = skin ?? model;
  const make = (name: string | undefined): Container3D | null => {
    if (!name || !kayReady()) return null;
    const n = kayHas('weapons', name) ? kayProp('weapons', name) : plainTool(name);
    if (!n) return null;
    if (UPRIGHT.has(name)) n.rotation.z = Math.PI / 2;
    const turn = new Container3D();
    turn.rotation.set(...HAND_ROT);
    turn.scale.set(HELD_SCALE, HELD_SCALE, HELD_SCALE);
    turn.addChild(n);
    const wrap = new Container3D();
    wrap.addChild(turn);
    wrap.visible = false;
    parent.addChild(wrap);
    return wrap;
  };
  // Bare-handed ('fist') holds nothing; no weapon given means the old sword.
  const base = weapon === 'fist' ? '' : WEAPON_HAND[weapon ?? 'sword'] ?? 'sword_1handed';
  const held = new Map<string, Container3D | null>();
  const heldFor = (name: string): Container3D | null => {
    if (!held.has(name)) held.set(name, make(name));
    return held.get(name) ?? null;
  };
  if (o.hand) heldFor(base);

  const live = new Map<string, { st: AnimationState; w: number }>();
  let last = -1;
  let lastKind = '';
  let lastK = 0;

  function animate(a: Anim): void {
    const dt = last < 0 ? 1 / 60 : Math.min(0.1, Math.max(0, a.time - last));
    last = a.time;
    const want = o.pick ? o.pick(a, has) : riggedClip(a, weapon ?? '', !!o.npc, has);
    const p = a.pose;
    const key = want.key ?? p?.kind ?? '';
    const fresh = want.once && (key !== lastKind || (!!p && p.k < lastK - 0.2));
    lastKind = key;
    lastK = p?.k ?? 0;
    let entry = live.get(want.name);
    if (!entry) {
      const st = player!.getState(want.name);
      entry = { st, w: want.once ? 0.35 : 0 };
      live.set(want.name, entry);
      st.loop = !want.once;
      st.weight = entry.w;
      const win = want.once ? CLIP_WINDOW[want.name] : undefined;
      st.gotoAndPlay(win ? win[0] * st.animation.duration : 0);
      if (want.once) st.animationSpeed = (st.animation.duration * (win ? win[1] - win[0] : 1)) / Math.max(0.12, want.dur ?? p?.dur ?? 0.5);
    } else if (fresh) {
      entry.st.loop = false;
      const win = CLIP_WINDOW[want.name];
      entry.st.gotoAndPlay(win ? win[0] * entry.st.animation.duration : 0);
      entry.st.animationSpeed = (entry.st.animation.duration * (win ? win[1] - win[0] : 1)) / Math.max(0.12, want.dur ?? p?.dur ?? 0.5);
      entry.w = Math.max(entry.w, 0.5);
    }
    if (!want.once) entry.st.animationSpeed = a.moving ? Math.max(0.7, Math.min(1.6, a.speed / (want.name === 'run' ? 4.2 : 2.0))) : 1;
    for (const [name, e] of live) {
      const goal = name === want.name ? 1 : 0;
      e.w += (goal - e.w) * Math.min(1, dt * (want.once ? 16 : 9));
      e.st.weight = Math.max(0.0001, e.w);
      if (goal === 0 && e.w < 0.03) {
        e.st.stop();
        live.delete(name);
      }
    }
    player!.update({ deltaMS: dt * 1000 } as never);
    const work = a.pose && ['chop', 'mine', 'dig', 'pick'].includes(a.pose.kind);
    const name = work ? WEAPON_HAND[a.pose!.weapon] ?? base : base;
    const w = o.hand ? heldFor(name) : null;
    for (const [n, h] of held) if (h) h.visible = n === name;
    const m = w && o.hand ? boneMatrix(model, o.hand) : null;
    if (w && m) {
      place(w, m);
      // Long weapons are carried upright when the hero is not striking (the idle and run clips turn the hand every which way).
      const carry = CARRY[weapon ?? ''];
      if (carry && !a.pose && !a.guard) w.quaternion.set(Math.sin(carry[0] / 2), 0, 0, Math.cos(carry[0] / 2));
    }
  }
  c.collect();
  return c;
}
