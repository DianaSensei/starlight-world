/**
 * Smooths other players' positions. The server sends presence a few times a
 * second at most, so the client glides each player from where it was drawn to
 * the newest position over roughly the time between updates.
 */
export interface Pos {
  x: number;
  y: number;
}

interface Track {
  name: string;
  from: Pos;
  to: Pos;
  t0: number;
  /** ms to travel from `from` to `to`. */
  span: number;
  lastUpdate: number;
}

const MIN_SPAN = 100;
const MAX_SPAN = 2000;

export class Interpolator {
  private tracks = new Map<string, Track>();

  /** A new presence list arrived at client time `now`. Players missing from it are dropped. */
  update(others: { id: string; name: string; x: number; y: number }[], now: number): void {
    const keep = new Set<string>();
    for (const o of others) {
      keep.add(o.id);
      const t = this.tracks.get(o.id);
      if (!t) {
        this.tracks.set(o.id, { name: o.name, from: { x: o.x, y: o.y }, to: { x: o.x, y: o.y }, t0: now, span: MIN_SPAN, lastUpdate: now });
        continue;
      }
      const here = this.at(t, now);
      t.from = here;
      t.to = { x: o.x, y: o.y };
      t.t0 = now;
      t.span = Math.min(MAX_SPAN, Math.max(MIN_SPAN, now - t.lastUpdate));
      t.lastUpdate = now;
      t.name = o.name;
    }
    for (const id of [...this.tracks.keys()]) if (!keep.has(id)) this.tracks.delete(id);
  }

  private at(t: Track, now: number): Pos {
    const k = Math.min(1, Math.max(0, (now - t.t0) / t.span));
    return { x: t.from.x + (t.to.x - t.from.x) * k, y: t.from.y + (t.to.y - t.from.y) * k };
  }

  /** Where to draw everyone at client time `now`. */
  sample(now: number): { id: string; name: string; x: number; y: number }[] {
    return [...this.tracks.entries()].map(([id, t]) => ({ id, name: t.name, ...this.at(t, now) }));
  }

  clear(): void {
    this.tracks.clear();
  }
}
