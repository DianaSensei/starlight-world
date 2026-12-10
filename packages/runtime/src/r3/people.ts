/**
 * Who stands where: picks the figure for a resident, the hero, a creature or a monster from what has loaded (the
 * realistic model, the KayKit figure, or the one built from primitives), and the clips a boss uses for each attack.
 */
import type { ClipWant } from '@starlight/render-babylon/clips';
import type { Anim } from '../anim';
import { add } from './build';
import { Character3D } from './character';
import { K } from './ctx';
import { buildAnimal } from './farm';
import { buildHuman, type HumanSpec } from './human';
import { buildKayHuman, buildKayMonster } from './kayHuman';
import { KAY_LOOKS, hasKayMonster } from './kayData';
import { buildCodeMonster } from './codeMonsters';
import { HERO_KEY, REAL_MONSTERS, monsterFileKey, monsterKey, monsterReady, realFileKey, realModel, realReady, styleKey } from './rigAssets';
import { buildBeast, buildRig, buildStatic } from './rigged';
import { getCharStyle } from './style';

/** Residents who are small animals, and the figure each one wears. */
const CREATURES: Record<string, string> = { hen: 'chicken', frog: 'frog' };
/** The hero is an ordinary young adult among the villagers (their heights run 1.4 to 1.8), not the tallest. */
const HERO_HEIGHT = 1.55;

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


function buildReal(who: string): Character3D | null {
  const m = realModel(who);
  if (!m) return null;
  return m.still ? buildStatic(realFileKey(who), m.scale) : buildRig(realFileKey(who), { scale: m.scale, npc: true });
}

/** A maker of the figure for a person: the realistic model if there is one, else KayKit, else primitives. */
export function humanFactory(spec: HumanSpec): () => Character3D {
  const creature = spec.who ? CREATURES[spec.who] : undefined;
  if (creature) {
    // The hen and the frog are not people: a small animal that hops while it moves.
    return () => {
      const c = new Character3D((a, self) => {
        self.yaw.position.y = a.moving ? Math.abs(Math.sin(a.phase * Math.PI * 2)) * 0.06 : 0;
      });
      add(c.yaw, buildAnimal(creature));
      c.collect();
      return c;
    };
  }
  return () => {
    const kit = K();
    if (spec.who === 'player' && kit.models.has(HERO_KEY) && getCharStyle() === 'real') {
      const h = buildRig(HERO_KEY, { scale: HERO_HEIGHT, hand: 'handslot.r', weapon: spec.weapon });
      if (h) return h;
    }
    if (spec.who && realReady(kit, spec.who)) {
      const r = buildReal(spec.who);
      if (r) return r;
    }
    const look = spec.who ? KAY_LOOKS[spec.who] : undefined;
    if (look) {
      const c = buildKayHuman(look, spec.weapon, look.size ? { scale: 0.7 * look.size } : undefined);
      if (c) return c;
    }
    return buildHuman(spec);
  };
}

/** What decides how a person is drawn (style, and whether the realistic model is in): the figure is rebuilt when it changes. */
export const personSig = (who: string): string => styleKey(K(), who);
/** What decides how a monster is drawn (a boss's own model arrives after the code figure). */
export const monsterSig = (id: string): string => monsterKey(K(), id);

export function buildMonster(id: string, sprite: string, m: number): Character3D {
  const kit = K();
  const spec = REAL_MONSTERS[id];
  if (spec && monsterReady(kit, id)) {
    const c = spec.still ? buildBeast(monsterFileKey(id), spec.base * m) : buildRig(monsterFileKey(id), { scale: spec.base * m, pick: monsterClip });
    if (c) return c;
  }
  if (hasKayMonster(sprite)) {
    const c = buildKayMonster(sprite, m);
    if (c) return c;
  }
  return buildCodeMonster(id, sprite, m);
}

void (null as unknown as Anim);
