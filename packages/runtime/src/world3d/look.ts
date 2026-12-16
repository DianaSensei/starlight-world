/**
 * The look of the world. `?look=clean` (in the address) switches to a stylized, clean picture: flat-coloured low-poly trees,
 * calmer ground, livelier colour. Without it the semi-realistic look stays as it is. It is a flag so the two can be
 * compared side by side (docs/game/DREAM_LOOP.md); once the clean look is confirmed it becomes the default.
 */
export const CLEAN: boolean = typeof location !== 'undefined' && new URLSearchParams(location.search).get('look') === 'clean';
