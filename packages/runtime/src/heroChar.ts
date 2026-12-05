/**
 * The hero (male): one rigged model of our own (Tripo mesh and rig, Mixamo clips retargeted, 65 joints,
 * 24 clips of its own; see assets/pipeline/SOURCES.md) in place of the KayKit stand-in for the player.
 * Weapons and tools sit in its `handslot.r` joint (added in the second export of the model).
 * If the file fails to load the game keeps the KayKit figure.
 */
import { Container3D, Model3D, type AnimationState, type Scene3DSource } from '@pixi/3d';
import { Assets } from 'pixi.js';
import heroUrl from '../../../assets/runtime/characters/Hero_m.glb?inline';
import type { Anim } from './chars3d';
import { Character3D } from './chars3d';
import { kayHas, kayProp, kayReady, skinnedMesh } from './kay';
import { UPRIGHT, WEAPON_HAND, boneMatrix, place, plainTool } from './kayChars';

let loaded: Scene3DSource | null = null;
let loading: Promise<boolean> | null = null;

export function loadHero(): Promise<boolean> {
  if (loaded) return Promise.resolve(true);
  loading ??= (async () => {
    try {
      loaded = await Assets.load<Scene3DSource>({ src: heroUrl, alias: 'hero:m' });
      return true;
    } catch (e) {
      console.warn('hero model unavailable, using the stand-in', e);
      return false;
    }
  })();
  return loading;
}
export const heroReady = (): boolean => loaded !== null;

/** The model stands 1 m tall in the file; the village's people are about 1.5 tiles; the hero is a little taller (a grown man among chibi neighbours). */
const HEIGHT = 1.7;

interface Want {
  name: string;
  once: boolean;
}

/** Which of the hero's clips plays for what the game is doing. */
export function heroClip(a: Anim, weapon: string): Want {
  const p = a.pose;
  if (p) {
    if (p.kind === 'chop' || p.kind === 'thrust') return { name: 'attack', once: true };
    if (p.kind === 'mine' || p.kind === 'dig' || p.kind === 'smash' || p.kind === 'spin') return { name: 'heavyAttack', once: true };
    if (p.kind === 'pick') return { name: 'shrug', once: true };
    if (p.kind === 'hurt') return { name: 'hit', once: true };
    if (p.kind === 'roll') return { name: 'jump', once: true };
    if (p.kind === 'cast') return { name: 'point', once: true };
    if (p.kind === 'swing') return { name: weapon === 'dagger' ? 'attack' : 'swordSlash', once: true };
    if (p.kind === 'guard') return { name: 'block', once: false };
  }
  if (a.guard) return { name: 'block', once: false };
  if (!a.moving && a.extra === 1) return { name: 'nodYes', once: false };
  if (a.moving) return { name: a.speed > 3.2 ? 'run' : 'walk', once: false };
  return { name: 'idle', once: false };
}

/** What the held thing is turned by in the hand slot (X along the fingers, Y towards the thumb, Z out of the palm). */
const HAND_ROT: [number, number, number] = [0, Math.PI / 2, 0];
/** KayKit weapons are made for figures 2.3 tall; the hero is 1 tall in the file and scaled up by HEIGHT. */
const HELD_SCALE = 0.7 / HEIGHT;

export function buildHero(weapon?: string): Character3D | null {
  if (!loaded) return null;
  const model = new Model3D({ source: loaded, autoUpdate: false, castShadow: true, receiveShadow: true });
  const player = model.player;
  if (!player) return null;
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
  const base = WEAPON_HAND[weapon ?? 'sword'] ?? 'sword_1handed';
  const held = new Map<string, Container3D | null>();
  const heldFor = (name: string): Container3D | null => {
    if (!held.has(name)) held.set(name, make(name));
    return held.get(name) ?? null;
  };
  heldFor(base);

  const live = new Map<string, { st: AnimationState; w: number }>();
  let last = -1;
  let lastKind = '';
  let lastK = 0;

  function animate(a: Anim): void {
    const dt = last < 0 ? 1 / 60 : Math.min(0.1, Math.max(0, a.time - last));
    last = a.time;
    const want = heroClip(a, weapon ?? '');
    const p = a.pose;
    const key = p?.kind ?? '';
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
      st.gotoAndPlay(0);
      if (want.once) st.animationSpeed = st.animation.duration / Math.max(0.12, p?.dur ?? 0.5);
    } else if (fresh) {
      entry.st.loop = false;
      entry.st.gotoAndPlay(0);
      entry.st.animationSpeed = entry.st.animation.duration / Math.max(0.12, p?.dur ?? 0.5);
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
    const w = heldFor(name);
    for (const [n, h] of held) if (h) h.visible = n === name;
    const m = w ? boneMatrix(model, 'handslot.r') : null;
    if (w && m) {
      place(w, m);
    }
  }
  c.collect();
  return c;
}
