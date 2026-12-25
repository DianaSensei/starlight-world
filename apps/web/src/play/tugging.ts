import type { Mirror } from '@starlight/net';
import { clamp, FAIR, fairAt, fairOn, nearTug, REST, sideOf, TUG_B, v3, type Command, type Vec } from '@starlight/sim';
import { Swing, wrap } from './calm';
import type { Say } from './things';

/** The rope reaches so far to both sides of the middle, m. */
const HALF = 5.4;
/** Looking across the rope from the middle of the ground, and a little down: on a low screen more, or the box would hide the teams. */
const ACROSS = Math.atan2(-0.6, -0.8);
const down = (): number => (innerHeight < 480 ? -0.36 : -0.2);
/** So long after taking hold the view goes there by itself, s. */
const TURNS = 2.2;
/** This close to the rope it is meant, wherever one looks, even at a friend, m. */
const OVER = 1;
/** More distance to have both teams in the picture, m. */
export const STEP_BACK = 2.4;

/** The place of this bean at the rope of the tug of war, -1 for none. */
export const myPlace = (m: Mirror): number => m.tug?.at.indexOf(m.you) ?? -1;

/** Beside the rope, or with it in the hands: what E does there, and where the label hangs. `who`: where somebody stands that the reticle is on. */
export function tugging(m: Mirror, at: Vec, dir: Vec, who?: Vec): (Say & { at: Vec }) | null {
  const { a, b } = fairOn(at.x, at.z);
  const p = fairAt(clamp(a, -HALF, HALF), TUG_B);
  const mark = v3(p.x, FAIR.h + 0.2, p.z);
  if (myPlace(m) >= 0) return { tip: { title: 'Kéo co', lines: [], keys: [['E', 'Thả dây']] }, cmd: { c: 'tug' }, at: mark };
  if (!nearTug(at, 2.8)) return null;
  const [dx, dz] = [p.x - at.x, p.z - at.z];
  // Somebody on this side of the rope is meant, but not those who watch from behind it.
  const aside = !!who && (fairOn(who.x, who.z).b - TUG_B) * (b - TUG_B) > 0;
  if (Math.abs(b - TUG_B) > OVER && (aside || dir.x * dx + dir.z * dz < 0.5 * Math.hypot(dx, dz) * Math.hypot(dir.x, dir.z))) return null;
  const on = m.tug && !m.tug.won ? m.tug.at.filter(Boolean) : [];
  if (on.length > 7) return { tip: { title: 'Kéo co', lines: ['Đủ tám đậu rồi, chờ keo sau nhé.'], keys: [] }, cmd: null, at: mark };
  const names = on.map((id) => m.players.get(id)?.name ?? 'Đậu');
  return { tip: { title: 'Kéo co', lines: [names.length ? `${names.join(', ')} đang cầm dây. Đứng đầu nào là vào đội ấy.` : 'Đứng đầu nào là vào đội ấy, người trong phố lo các chỗ còn lại.'], keys: [['E', 'Nắm dây']] }, cmd: { c: 'tug' }, at: mark };
}

/** The last press of the key: seconds beside the DÔ, or a call; and when that was by the clock of the page, s. */
export const press = { off: 0, call: false, at: -9 };
/** The one key at the rope: HÒ when nothing is called, a heave at the DÔ. The rules hear which moment was on this screen. */
export function tugKey(m: Mirror, now: number): Command | null {
  const i = myPlace(m);
  if (i < 0 || !m.tug || m.shown < m.tug.from - 0.4) return null;
  const off = m.shown - Math.max(m.tug.from, m.tug.call[sideOf(i)]);
  Object.assign(press, { off, call: off > REST, at: now });
  return { c: 'heave', t: m.shown };
}

/** Taking hold turns the view to the side of the rope, where both teams are to be seen; after that it is the player's own again. */
class Side {
  private on = 0;
  private readonly swing = new Swing();
  private readonly tilt = new Swing();
  /** What the view should have in it as well. */
  frame(eye: { yaw: number; pitch: number; zoom: number }, m: Mirror, idle: number, dt: number): Vec | null {
    const i = myPlace(m);
    if (i < 0 || !m.pull) {
      this.on = 0;
      return null;
    }
    this.on += dt;
    if (this.on < TURNS && idle > 0.2) {
      // Through the eyes of the bean one looks along the rope instead.
      const to = eye.zoom > 0 ? ACROSS : m.pull.places[i].yaw;
      eye.yaw += this.swing.step(wrap(to - eye.yaw), dt, 1.5, 4.5);
      eye.pitch += this.tilt.step(down() - eye.pitch, dt, 0.8, 4.5);
    } else {
      this.swing.rest();
      this.tilt.rest();
    }
    const p = fairAt(m.pull.x, TUG_B);
    return eye.zoom > 0 ? v3(p.x, FAIR.h + 0.5, p.z) : null;
  }
}
export const side = new Side();
