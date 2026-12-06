/**
 * Set dressing from the KayKit packs, mixed by place so the map tells where you are:
 * workshop stock (Resource Bits) by the forge and the carpenter, pumpkins and banners
 * (Halloween Bits, Platformer) around the village, signposts and lanterns at the crossroads
 * and the bridge, and a graveyard with a jack-o'-lantern in the wilds.
 * Pure decoration: nothing here blocks a tile.
 */
import { Container3D } from '@pixi/3d';
import { groundHeight } from '@starlight/sim/world/iso';
import { kayProp, type KayPack } from './kay';
import { natureFadeMaterials, natureFit, type NatureName } from './nature';
import { DECOR, NATURE_DECOR } from './decorData';

/** A tall piece of set dressing that fades while it hides the hero (like the trees do); it never changes size. */
export interface Duck {
  /** Its own materials (not shared with other copies), faded by the scene. */
  mats: { alpha: number; alphaMode: string }[];
  x: number;
  z: number;
  /** Half its width in tiles: a wide roof covers someone standing off its centre. */
  r: number;
  /** How far (tiles) behind its own spot it still covers: a roof two tiles up hides ground about 3.5 tiles behind it from the camera. */
  back: number;
  /** 1 = solid, lower = faded (eased by the scene). */
  alpha: number;
}

/** Taller than this many tiles, a piece can hide the hero. */
const TALL = 0.75;

export function buildDecor(): { root: Container3D; ducks: Duck[] } {
  const root = new Container3D();
  const ducks: Duck[] = [];
  const track = (m: Container3D, mats: Duck['mats'], x: number, z: number, s: number): void => {
    if (!mats.length) return;
    const size = m.getLocalBounds().getSize();
    if (size.y * s > TALL) ducks.push({ mats, x, z, r: (Math.max(size.x, size.z) * s) / 2, back: Math.min(2.5, Math.max(0, size.y * s - 0.6)), alpha: 1 });
  };
  for (const [pack, name, x, z, ry = 0, s = 1] of DECOR) {
    const m = kayProp(pack as KayPack, name, true);
    if (!m) continue;
    m.position.set(x, groundHeight(x, z), z);
    m.rotation.set(0, ry, 0);
    m.scale.set(s, s, s);
    root.addChild(m);
    track(m, m.materials as unknown as Duck['mats'], x, z, s);
  }
  for (const [name, x, z, ry, size, by] of NATURE_DECOR) {
    const m = natureFit(name as NatureName, size, by, ry, true);
    if (!m) continue;
    m.position.set(x, groundHeight(x, z), z);
    root.addChild(m);
    track(m, natureFadeMaterials(m), x, z, m.scale.x);
  }
  return { root, ducks };
}
