import { Color3 } from '@babylonjs/core/Maths/math.color.js';

/** A 0xRRGGBB number as a colour (sRGB values; Babylon's PBR material converts to linear itself). */
export const rgb = (hex: number): Color3 => new Color3(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);

/** Sets `target` to a 0xRRGGBB number in place (no new colour): for values written every frame. */
export const setRgb = (target: Color3, hex: number): Color3 => target.set(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
