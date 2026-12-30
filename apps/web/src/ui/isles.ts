import type { Mirror } from '@starlight/net';
import { LANES, LIGHTHOUSE, NEST, seaway, v3, type LaneId, type Vec } from '@starlight/sim';
import { swims } from '../play/trips';
import type { Drive } from './gauge';
import type { Tag } from './hud';
import { lampLine } from './marks';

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

/** From so near on the lighthouse tells what it wants, m. */
const BY_LAMP = 24;
export function lampTags(m: Mirror, me: Vec): Tag[] {
  const l = m.town?.lamp;
  const d = Math.hypot(LIGHTHOUSE.x - me.x, LIGHTHOUSE.z - me.z);
  if (!l || m.run || d > BY_LAMP) return [];
  // Up on the stairs it would hang in front of whoever climbs.
  if (me.y > LIGHTHOUSE.y + 2.5) return [];
  return [{ cls: 'isle light', text: `Hải đăng: ${lampLine(l)[0].toLowerCase()}${lampLine(l).slice(1, -1)}`, p: { x: LIGHTHOUSE.x, y: LIGHTHOUSE.y + 3.4, z: LIGHTHOUSE.z } }];
}

/** From so near on the nest tells how its young fare, m. */
const BY_NEST = 30;
export function nestTags(m: Mirror, me: Vec): Tag[] {
  const b = m.town?.brood;
  if (!b || m.run || Math.hypot(NEST.x - me.x, NEST.z - me.z) > BY_NEST) return [];
  return [{ cls: 'isle nest', text: b.safe === b.of ? `Cả ${b.of} rùa con đã ra biển` : `Rùa con ra biển: ${b.safe}/${b.of}`, p: { x: NEST.x, y: NEST.y + 1.5, z: NEST.z } }];
}
