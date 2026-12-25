import type { Mirror, RopeRow } from '@starlight/net';
import { gripAt, isKite } from '@starlight/sim';
import type { KiteView } from './kites';
import { endPoint } from './ropes';

/** The line of a kite, as long as somebody has it or it is tied to something. */
export const lineRow = (m: Mirror, kite: number): RopeRow | undefined => [...m.ropes.values()].find((r) => r.line === 'kite' && r.a?.k === 'item' && r.a.id === kite);
/** The kite whose line somebody has in the hands, 0 for none. */
export function kiteBy(m: Mirror, who: number): number {
  const r = m.ropes.get(m.players.get(who)?.rope ?? 0);
  return r?.line === 'kite' && r.a?.k === 'item' ? r.a.id : 0;
}

/** Paper kites as the mirror tells them: where each is, who has it or its line, and how hard that pulls. */
export function kitesOf(m: Mirror): (KiteView & { held: number })[] {
  const out: (KiteView & { held: number })[] = [];
  for (const i of m.items.values()) {
    if (!isKite(i.kind)) continue;
    const r = lineRow(m, i.id);
    const who = r?.hands[0]?.[0] ?? 0;
    const p = m.players.get(who);
    const held = [...m.players.values()].find((x) => x.carry === i.id)?.id ?? 0;
    const from = (p && gripAt({ grounded: p.grounded || p.seated, swim: p.swim, face: p.faceNow }, p.track.p, true)) ?? (r?.b && endPoint(m, r.b)) ?? i.track.p;
    out.push({ id: i.id, who, held, kind: i.kind, p: i.track.p, v: i.track.speed(m.shown), from, line: r?.len ?? 0, pull: (r?.load ?? 0) / 100, up: !!i.up && !held });
  }
  return out;
}
