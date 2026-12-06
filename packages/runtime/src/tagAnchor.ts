/** Rest-pose head top of every character, in world units (the hero is 1.7 tall; residents match). */
export const HEAD_WORLD = 1.7;
/** Screen px per world unit of height at the 30° view (see scene3d PXV). */
export const PX_PER_UNIT = 32 * Math.SQRT2 * Math.cos(Math.PI / 6);
/** The constant pixel gap between a head and the tag above it. */
export const TAG_GAP = 4;

/**
 * The screen y (device px) of the point `lift` CSS px above the head of a character standing at
 * screen y `groundY`: a fixed rest-pose head height that grows with the zoom like the model, plus a
 * constant pixel gap. It never reads animated bounds, so tags do not bob with clips.
 */
export const headAnchorY = (groundY: number, zoom: number, scale: number, lift = 0, head = HEAD_WORLD): number => groundY - (head * PX_PER_UNIT * zoom + TAG_GAP + lift) * scale;
