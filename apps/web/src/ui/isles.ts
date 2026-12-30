import type { Mirror } from '@starlight/net';
import { LANES, seaway, v3, type LaneId, type Vec } from '@starlight/sim';
import { swims } from '../play/trips';
import type { Drive } from './gauge';
import type { Tag } from './hud';

/** Whoever is so near a landing sees it, m. */
const THERE = 12;
/** Where boats land, with the colour of the lanterns that lead there. Every lane begins at the quay of the market. */
const LANDINGS: readonly { id: LaneId | 'quay'; name: string; at: Vec; high: number }[] = [
  { id: 'quay', name: 'Bến Chợ', at: v3(64, 0, 49), high: 5 },
  ...LANES.map((l) => ({ id: l.id, name: l.name, at: l.road[l.road.length - 1], high: 6 })),
];

/** Names of the islands for whoever steers a boat, with the way still to go along the lanterns. */
export function isleTags(m: Mirror, me: Vec, seat: Drive | null): Tag[] {
  // The first rings of a race lie on the way out of the harbour: whoever only came through them still wants to know where to go.
  if (!seat || (m.run && m.run.next > 2) || !swims(seat.con.parts)) return [];
  const named = new Set((m.town?.orders ?? []).map((o) => o.to));
  return LANDINGS.flatMap(({ id, name, at, high }) => {
    // Where an order goes has its own sign.
    if (named.has(id) || Math.hypot(at.x - me.x, at.z - me.z) < THERE) return [];
    return [{ cls: `isle ${id}`, text: `${name} ${Math.round(seaway(me, id) / 5) * 5} m`, p: { x: at.x, y: high, z: at.z }, edge: true }];
  });
}
