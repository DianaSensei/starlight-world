import type { Mirror, PlayerView } from '@starlight/net';
import { dist, type Vec } from '@starlight/sim';

/** The middle of a bean that sits is so near to that of its seat, m. */
const SITS = 1.2;

/** The others in this town who are there right now. */
export const friends = (m: Mirror): PlayerView[] => [...m.players.values()].filter((p) => p.id !== m.you && !p.away);
/** A friend who sits in the seat at that place. */
export const sitter = (m: Mirror, seat: Vec): PlayerView | undefined => friends(m).find((p) => p.seated && dist(p.track.p, seat) < SITS);
