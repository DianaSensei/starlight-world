import type { Blueprint } from './blueprint';
import type { KiteKind } from './cargo';
import type { Coat } from './coat';
import type { Dir } from './grid';
import type { Vec } from './math';
import type { Bag, MatId } from './materials';
import type { PartKind } from './parts';
import type { Job } from './regulars';
import type { End } from './rope';
import type { Cell } from './row';
import type { Snap } from './snaps';
import type { WeatherKind } from './weather';

/** Everything a player can ask the town for. The rules decide what comes of it. */
export type Command =
  /** `both` puts the same on the other side of a vehicle too. */
  | { c: 'place'; kind: PartKind; con: number; x: number; y: number; z: number; dir: Dir; yaw: number; paint: number; on?: number; both?: boolean }
  /** Many of one kind, from the cell of `place` to the far corner `to`. */
  | { c: 'row'; kind: PartKind; con: number; x: number; y: number; z: number; dir: Dir; yaw: number; paint: number; on?: number; both?: boolean; to: Cell }
  | { c: 'remove'; con: number; part: number }
  | { c: 'undo' }
  | { c: 'wire'; con: number; a: number; b: number }
  | { c: 'live'; con: number; on: boolean }
  | { c: 'cfg'; con: number; part: number; v: number }
  | { c: 'paint'; con: number; part: number; paint: number }
  | { c: 'smear'; con: number; part: number; mat: Coat | 'water' }
  | { c: 'use'; con: number; part: number }
  | { c: 'pack'; con: number; part: number; mat: 'heatpack' | 'coldpack' }
  | { c: 'grab'; item: number }
  /** Sets goods down on a spot within reach, or simply lets go of them. With `yaw` they go over a rim and stand square with that direction. */
  | { c: 'drop'; at?: Vec; yaw?: number }
  | { c: 'throw' }
  | { c: 'lift'; who: number }
  | { c: 'treat'; who: number; mat: MatId }
  | { c: 'feed'; item: number; mat: MatId }
  /** Hands on something heavy, to carry it with others: goods, or a block of a machine. */
  | { c: 'haul'; item?: number; con?: number; part?: number }
  /** Starts a rope at a place, or ties the end in hand there. */
  | { c: 'tie'; to: End }
  /** Takes hold of a rope, `s` metres along it; `drop` lets go. */
  | { c: 'rope'; id: number; s: number }
  /** Takes a kite from the rack, or hangs the one in the arms there again; takes the line of a kite, by the number of that, or one for fish that is tied to something. */
  | { c: 'kite'; kind: KiteKind }
  | { c: 'line'; id: number }
  /** Takes the fishing rod out, or puts it away; throws the hook out with `k` of a full swing; pulls at the bite, at the world time `t` on the player's screen; puts a fish on the scale. */
  | { c: 'rod'; on: boolean }
  | { c: 'cast'; k: number; bait?: MatId }
  | { c: 'strike'; t: number }
  | { c: 'weigh' }
  /** Stops paying out the rope in hand, to drag what hangs on it. */
  | { c: 'taut' }
  /** Throws the loose end in hand to a friend. */
  | { c: 'pass'; who: number }
  | { c: 'reel'; id: number; by: number }
  | { c: 'untie'; id: number; end?: 'a' | 'b' }
  /** Shows everybody a spot; `what` names what is there. */
  | { c: 'ping'; at: Vec; what?: string }
  /** Goes to a friend at once. */
  | { c: 'visit'; who: number }
  | { c: 'stand' }
  | { c: 'mine'; node: number }
  | { c: 'scoop' }
  /** Presses a ball out of the snow underfoot. */
  | { c: 'snow' }
  | { c: 'buy'; mat: MatId; n: number }
  /** Several materials at once: what a plan or a row still needs. */
  | { c: 'shop'; goods: Bag }
  | { c: 'sell'; mat: MatId; n: number }
  | { c: 'stock'; con: number; part: number; mat: MatId; n: number }
  | { c: 'crate'; mat: MatId }
  | { c: 'unpack'; item: number }
  | { c: 'mix'; con: number; part: number; mix: Bag; heat: string }
  /** Takes on a customer who wants goods every day, or stops. */
  | { c: 'deal'; place: string; on: boolean }
  /** Says who makes the goods for a customer, or brings them, when several beans work together. */
  | { c: 'job'; place: string; job: Job; on: boolean }
  /** Wants the signs to lead to machines that bring the goods there by themselves. */
  | { c: 'auto'; place: string; on: boolean }
  /** What a packing machine puts into its crates. */
  | { c: 'choose'; con: number; part: number; mat: MatId }
  | { c: 'eat'; mat: MatId }
  | { c: 'accept'; id: string }
  | { c: 'abandon'; id: string }
  | { c: 'resend'; id: string }
  | { c: 'stamp'; plan: Blueprint; x: number; y: number; z: number; yaw: number }
  | { c: 'scrap'; con: number }
  | { c: 'sleep'; to: 'day' | 'night' | 'season' }
  /** Sandbox: any season and weather; what is left out follows the calendar. */
  | { c: 'sky'; season?: number; kind?: WeatherKind }
  | { c: 'emote'; e: number }
  /** A picture was taken, and this is worth seeing in it. */
  | { c: 'photo'; of: Snap[] }
  /** Strikes the drum; `t` is the world time at which the player heard it, `ear` the friend it heard at the same moment. */
  | { c: 'beat'; rim: boolean; t: number; ear?: number }
  /** Takes hold of the rope of the tug of war, or lets go of it; one heave, at the world time `t` on the player's screen. */
  | { c: 'tug' }
  | { c: 'heave'; t: number }
  /** Takes the cloth and the stick at the clay pots, or gives them back; swings the stick along `yaw`; calls a word to whoever wears a cloth; rattles a pot. */
  | { c: 'cloth' }
  | { c: 'whack'; yaw: number }
  | { c: 'call'; w: number }
  | { c: 'rattle'; i: number }
  /** Gets into lion number `i`, or out of the one it is in; its mouth snaps or its tail wags; both knees are straight again, at the world time `t` on the player's screen. */
  | { c: 'lion'; i: number }
  /** `t`: the world time on the screen of whoever does it, here and below. */
  | { c: 'snap'; t: number }
  | { c: 'spring'; t: number }
  | { c: 'hat'; hat: string }
  | { c: 'sandbox'; on: boolean }
  /** Shared towns: who may change what. `who` is a number in the deeds. */
  | { c: 'law'; own: boolean }
  | { c: 'pal'; who: number; on: boolean }
  /** The first words with somebody of the town, by their number, and something for them. */
  | { c: 'greet'; who: number }
  | { c: 'present'; who: number; mat: MatId }
  | { c: 'unstick' };
