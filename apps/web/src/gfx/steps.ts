/** The steps by which a model gets lighter: how far each may move its surface, m. */
export const OFF: readonly number[] = Array.from({ length: 8 }, (_, k) => 0.0075 * 1.5 ** k);
/** Nobody sees a surface that has moved by less than this much of a dot of the picture. */
export const HALF = 0.5;
/** The lightest step that still looks the same where a dot of the picture is `dot` metres wide; below zero for none. The part behind the point tells how far it is on the way to the next one. */
export const stepFor = (dot: number): number => Math.min(OFF.length - 1, Math.log((HALF * Math.max(1e-9, dot)) / OFF[0]) / Math.log(1.5));
