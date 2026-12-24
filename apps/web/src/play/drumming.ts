import type { Mirror } from '@starlight/net';
import { DRUM_AT, type Command } from '@starlight/sim';
import { band } from '../view/band';
import type { Sound } from './sound';

/** One's own stroke is heard and seen at once; the rules hear when that was. */
export function drum(a: { sound: Sound; mirror: Mirror }, rim: boolean): Command {
  a.sound.beat(DRUM_AT, rim);
  band.strike(a.mirror.you);
  return { c: 'beat', rim, t: a.mirror.shown };
}
