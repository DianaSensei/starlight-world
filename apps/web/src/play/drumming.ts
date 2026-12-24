import type { Mirror } from '@starlight/net';
import { DRUM_AT, type Command } from '@starlight/sim';
import { band } from '../view/band';
import type { Sound } from './sound';

/** Both hands free for the sticks. */
export function bare(m: Mirror): boolean {
  const p = m.players.get(m.you);
  return !!p && !p.carry && !p.haul && !p.lifting && !p.rope && !p.seated && !p.held;
}
/** One's own stroke is heard and seen at once; the rules hear when that was, and which friend it went with. */
export function drum(a: { sound: Sound; mirror: Mirror }, rim: boolean): Command {
  const ear = band.ear();
  a.sound.beat(DRUM_AT, rim);
  band.strike(a.mirror.you);
  return { c: 'beat', rim, t: a.mirror.shown, ...(ear === undefined ? {} : { ear }) };
}
