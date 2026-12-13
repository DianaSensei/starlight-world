import type { Action } from '@starlight/sim/village';

/** The move the hero makes for a farm action that went through: the hoe only for tilling, a bend for the rest. */
export const farmPose = (kind: Action['kind']): 'dig' | 'pick' => (kind === 'till' ? 'dig' : 'pick');
