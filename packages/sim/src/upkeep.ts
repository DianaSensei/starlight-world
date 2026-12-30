import { dist } from './math';
import { onGrid } from './terrain';
import type { World } from './world';

/** Twice a second: clears away what fell off the map, lets resources grow back and charges parked machines. */
export function upkeep(w: World): void {
  for (const it of [...w.items.values()]) {
    const at = w.itemPos(it.id);
    if (at.y < -30 || Math.abs(at.x) > 400 || Math.abs(at.z) > 400) w.removeItem(it.id);
  }
  for (const [id, m] of [...w.machines]) {
    if (!m.con.live || m.anchored) continue;
    const b = m.bodies.get(m.mainGroup())!;
    const at = b.translation();
    if (at.y < -40 || at.y > 400 || Math.abs(at.x) > 420 || Math.abs(at.z) > 420) w.removeConstruct(id);
  }
  if (w.tick % 600 === 0) for (const [id, n] of w.nodeLeft) {
    if (n >= 24) w.nodeLeft.delete(id);
    else w.nodeLeft.set(id, n + 2);
  }
  // Charging stations fill machines parked nearby.
  for (const s of w.machines.values()) {
    if (!s.anchored) continue;
    for (const p of s.con.parts) {
      if (p.kind !== 'charger') continue;
      const at = s.posOf(p);
      if (!onGrid(at.x, at.z)) continue;
      for (const m of w.machines.values()) if (m !== s && m.capacity > 0 && dist(m.posOf(m.con.parts[0]), at) < 6) m.charge(20);
    }
  }
}
