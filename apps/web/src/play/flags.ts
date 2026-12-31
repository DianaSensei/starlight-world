import type { Mirror } from '@starlight/net';
import type { Vec } from '@starlight/sim';
import { partPose } from '../view/machines';

export interface Flag {
  at: Vec;
  cfg: number;
}
/** Every beacon of the town. */
export const flagsOf = (m: Mirror): Flag[] => [...m.cons.values()].flatMap((c) => c.parts.filter((p) => p.kind === 'beacon').map((p) => ({ at: partPose(c, p).p, cfg: p.cfg })));
