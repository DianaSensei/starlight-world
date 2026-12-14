/**
 * Who stands where: picks the figure for a resident, the hero, a creature or a monster from what has loaded (the
 * realistic model, the KayKit figure, or the one built from primitives), and the clips a boss uses for each attack.
 */
import type { Anim } from '../anim';
import { HERO_WINDOW } from '../riggedClip';
import { add } from './build';
import { Character3D } from './character';
import { K } from './ctx';
import { buildAnimal } from './farm';
import { buildHuman, type HumanSpec } from './human';
import { buildKayHuman, buildKayMonster } from './kayHuman';
import { KAY_LOOKS, hasKayMonster } from './kayData';
import { animalReady, buildGlbAnimal } from './animals';
import { buildCodeMonster } from './codeMonsters';
import { MODELS, REAL_MONSTERS, monsterClip } from './realData';
import { HERO_KEY, monsterFileKey, monsterKey, monsterReady, realFileKey, realReady, styleKey } from './rigAssets';
import { buildBeast, buildRig, buildStatic } from './rigged';
import { natureKey } from './kit';

/** Residents who are small animals, and the figure each one wears. */
const CREATURES: Record<string, string> = { hen: 'chicken', frog: 'frog' };
/** The hero is an ordinary young adult among the villagers (their heights run 1.4 to 1.8), not the tallest. */
const HERO_HEIGHT = 1.55;

function buildReal(who: string): Character3D | null {
  const m = MODELS[who];
  if (!m) return null;
  return m.still ? buildStatic(realFileKey(who), m.scale) : buildRig(realFileKey(who), { scale: m.scale, npc: true });
}

/** A maker of the figure for a person: the realistic model if there is one, else KayKit, else primitives. */
export function humanFactory(spec: HumanSpec): () => Character3D {
  const creature = spec.who ? CREATURES[spec.who] : undefined;
  if (creature) {
    // The hen and the frog are not people: a small animal that hops while it moves.
    return () => {
      // the hen is the farm's animated chicken, a touch bigger so she reads as somebody
      const glb = animalReady(creature) ? buildGlbAnimal(creature) : null;
      if (glb) {
        let last = 0;
        const c = new Character3D((a) => {
          glb.update(last ? Math.min(0.1, Math.max(0, a.time - last)) : 0, a.moving);
          last = a.time;
        });
        glb.root.scaling.setAll(1.3);
        add(c.yaw, glb.root);
        c.collect();
        c.onDispose = () => glb.dispose();
        return c;
      }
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
    if (spec.who === 'statue') {
      // stone does not turn to greet anyone
      const own = kit.models.fit(natureKey('own_statue'), 2.0, 'height');
      if (own) {
        const c = new Character3D((_, self) => (self.yaw.rotation.y = 0));
        add(c.yaw, own.root);
        c.collect();
        return c;
      }
    }
    if (spec.who === 'player' && kit.models.has(HERO_KEY)) {
      const h = buildRig(HERO_KEY, { scale: HERO_HEIGHT, hand: 'handslot.r', offHand: 'handslot.l', windows: HERO_WINDOW, weapon: spec.weapon });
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
export const personSig = (who: string): string => (CREATURES[who] ? `animal:${animalReady(CREATURES[who]) ? 1 : 0}` : styleKey(K(), who));
/** What decides how a monster is drawn (a boss's own model arrives after the code figure). */
export const monsterSig = (id: string): string => monsterKey(K(), id);

/** Plain monster models (no skeleton) by sprite: the file, how big it stands in tiles (its height or its length). */
const STILL_MONSTERS: Record<string, { file: string; size: number; by: 'height' | 'width'; brighten?: boolean }> = {
  // its own colour is loud already: brightened like a person it lost all shading and read as a flat blob
  slime: { file: 'mon_slime', size: 0.9, by: 'width', brighten: false },
  wolf: { file: 'mon_wolf', size: 1.1, by: 'width' },
  bat: { file: 'mon_bat', size: 0.9, by: 'width' },
  golem: { file: 'mon_golem', size: 1.7, by: 'height' },
  wraith: { file: 'mon_wraith', size: 1.5, by: 'height' },
};

export function buildMonster(id: string, sprite: string, m: number): Character3D {
  const kit = K();
  const spec = REAL_MONSTERS[id];
  if (spec && monsterReady(kit, id)) {
    const c = spec.still ? buildBeast(monsterFileKey(id), spec.base * m) : buildRig(monsterFileKey(id), { scale: spec.base * m, pick: monsterClip });
    if (c) return c;
  }
  // the ordinary monsters that have a model of their own (the models face +X; the beast figure faces +Z)
  const still = STILL_MONSTERS[sprite];
  if (still) {
    const c = buildBeast(natureKey(still.file), still.size * m, { by: still.by, turn: -Math.PI / 2, brighten: still.brighten });
    if (c) return c;
  }
  if (hasKayMonster(sprite)) {
    const c = buildKayMonster(id, sprite, m);
    if (c) return c;
  }
  return buildCodeMonster(id, sprite, m);
}

void (null as unknown as Anim);

/** The height of `who` in world units when a realistic model stands in the world, for tags and bubbles; undefined for the older figures, which keep the default. */
export function realHeightOf(who: string): number | undefined {
  const m = MODELS[who];
  if (!m || m.old) return undefined;
  try {
    return realReady(K(), who) ? m.scale : undefined;
  } catch {
    return undefined; // no 3D scene yet
  }
}
