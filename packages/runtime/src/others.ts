/**
 * Drawing support for other players in a shared world (online). Pure helpers
 * so they can be tested without a canvas: a stable look per player and the
 * walk-cycle state derived from how far their drawn position moved.
 */
import { isoProjection, type ViewProjection } from './view';
import { advancePhase, IDLE_SPEED, settlePhase } from './anim/motion';

export interface OtherPlayer {
  id: string;
  name: string;
  x: number;
  y: number;
  /** What they just said in chat (shown as a bubble over their head for a few seconds). */
  say?: string;
}

const TUNICS = ['#3d6fb5', '#b5483d', '#4f9d5d', '#8a5ab5', '#c9893d', '#3d9da8', '#b5527f', '#7d8a3d'];
const HAIRS = ['#2b1b10', '#e8742a', '#e9c46a', '#6b6b6b', '#8a4a2a', '#1b1b1b'];
const SKINS = ['#f1c9a5', '#d9a77c', '#f4d3b5', '#b98259', '#8f5f3f'];

export function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Same id, same look, on every client. */
export function otherLook(id: string): { tunic: string; hair: string; skin: string; ring: string } {
  const h = hashId(id);
  const tunic = TUNICS[h % TUNICS.length];
  return { tunic, hair: HAIRS[(h >>> 4) % HAIRS.length], skin: SKINS[(h >>> 8) % SKINS.length], ring: tunic };
}

export interface OtherMotion {
  x: number;
  y: number;
  phase: number;
  facing: 1 | -1;
  speed: number;
  /** Heading in tile space (atan2(dx, dy)) for the 3D figure. */
  heading: number;
}

/** Moves a player's motion state to a new drawn position over `dt` seconds. */
export function stepOtherMotion(m: OtherMotion | undefined, x: number, y: number, dt: number, view: ViewProjection = isoProjection): OtherMotion {
  if (!m) return { x, y, phase: 0, facing: 1, speed: 0, heading: 0 };
  const dx = x - m.x;
  const dy = y - m.y;
  const dist = Math.hypot(dx, dy);
  const speed = dt > 0 ? dist / dt : 0;
  let phase = m.phase;
  let facing = m.facing;
  let heading = m.heading;
  if (speed > IDLE_SPEED) {
    phase = advancePhase(phase, dist);
    heading = Math.atan2(dx, dy);
    const side = view.sideOf(dx, dy);
    if (side !== 0) facing = side > 0 ? 1 : -1;
  } else {
    phase = settlePhase(phase, dt);
  }
  return { x, y, phase, facing, speed, heading };
}

export const isStepping = (m: OtherMotion): boolean => m.speed > IDLE_SPEED || (m.phase !== 0 && m.phase !== 0.5);
