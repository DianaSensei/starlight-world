import type { Mirror } from '@starlight/net';
import { LIFT_LIMIT, LIFT_STRONG } from '@starlight/sim';

/** Something the player ate or drank makes them lift more. */
export const strong = (m: Mirror): boolean => m.me.fx.some(([k]) => k === 'strong');
/** So much they can lift alone, kg. */
export const lifts = (m: Mirror): number => (strong(m) ? LIFT_STRONG : LIFT_LIMIT);
