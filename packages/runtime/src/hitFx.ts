/**
 * What a blow looks like where it lands, for the hero's hits on monsters and for monsters' hits on the hero. The style
 * follows the weapon (a blade cuts across, a hammer thumps, a spear stabs, a staff bursts) or the attacker (claws rake,
 * an element splashes its colour). Drawing only: damage and shake are decided by the caller.
 */
import type { Vec2 } from '@starlight/sim/data/model';
import type { CombatFx } from './combatFx';

export type HitStyle = 'slash' | 'blunt' | 'pierce' | 'magic' | 'claw';

export const WEAPON_HIT: Record<string, HitStyle> = { fist: 'blunt', sword: 'slash', dagger: 'slash', hammer: 'blunt', spear: 'pierce', bow: 'pierce', staff: 'magic' };

export interface HitLook {
  style: HitStyle;
  color: string;
  /** Bigger for a critical or heavy blow, and for a boss. */
  big?: boolean;
}

/** Draws the impact at `at`, for a blow that came from `from` (tile space). */
export function hitFx(fx: CombatFx, at: Vec2, from: Vec2, look: HitLook): void {
  const dx = at.x - from.x;
  const dy = at.y - from.y;
  const l = Math.hypot(dx, dy) || 1;
  const ux = dx / l;
  const uy = dy / l;
  const side = { x: -uy, y: ux };
  const k = look.big ? 1.4 : 1;
  const c = look.color;
  switch (look.style) {
    case 'slash': // a bright cut across the body, sparks thrown along the blow
      fx.streak({ x: at.x - ux * 0.5 - side.x * 0.8 * k, y: at.y - uy * 0.5 - side.y * 0.8 * k }, { x: at.x + ux * 0.5 + side.x * 0.8 * k, y: at.y + uy * 0.5 + side.y * 0.8 * k }, '#ffffff', 0.3);
      fx.streak({ x: at.x - ux * 0.3 - side.x * 0.6 * k, y: at.y - uy * 0.3 - side.y * 0.6 * k - 0.15 }, { x: at.x + ux * 0.3 + side.x * 0.6 * k, y: at.y + uy * 0.3 + side.y * 0.6 * k - 0.15 }, c, 0.3);
      fx.pop(at, c, 0.9 * k);
      fx.burst(at, c, Math.round(10 * k), 130, 30, 0.4, 2.8);
      break;
    case 'blunt': // a thump: ring on the ground and grit
      fx.ring(at, 0.9 * k, c, 0.28, 0.2, false);
      fx.burst(at, '#e8dcc0', Math.round(6 * k), 90, 20, 0.4, 2.8);
      break;
    case 'pierce': // a short stab straight through, a pin of light
      fx.streak({ x: at.x - ux * 1.1, y: at.y - uy * 1.1 }, { x: at.x + ux * 0.4, y: at.y + uy * 0.4 }, '#ffffff', 0.26);
      fx.pop(at, c, 0.8 * k);
      fx.burst({ x: at.x + ux * 0.3, y: at.y + uy * 0.3 }, c, Math.round(6 * k), 80, 40, 0.3, 2);
      break;
    case 'magic': // the element splashes: coloured ring and rising motes
      fx.ring(at, 1.2 * k, c, 0.4, 0.2);
      fx.burst(at, c, Math.round(10 * k), 60, 90, 0.6, 2.6);
      break;
    case 'claw': // three raking lines
      for (let i = -1; i <= 1; i++) {
        const o = i * 0.32;
        fx.streak({ x: at.x - ux * 0.3 + side.x * (o + 0.5) - side.x * 0.0, y: at.y - uy * 0.3 + side.y * (o + 0.5) }, { x: at.x + ux * 0.5 + side.x * (o - 0.5), y: at.y + uy * 0.5 + side.y * (o - 0.5) }, i === 0 ? '#ffffff' : c, 0.22);
      }
      fx.burst(at, c, Math.round(6 * k), 90, 40, 0.35, 2.4);
      break;
  }
}

/** How a monster's blow looks on the hero, from the attack's type (and its element colour, if any). */
export function monsterHitStyle(atk: string | undefined): HitStyle {
  switch (atk) {
    case 'slam':
    case 'charge':
    case 'nova':
      return 'blunt';
    case 'bolt':
    case 'volley':
    case 'line':
    case 'cone':
    case 'rain':
      return 'magic';
    default:
      return 'claw'; // swing, pounce, and the rest
  }
}
