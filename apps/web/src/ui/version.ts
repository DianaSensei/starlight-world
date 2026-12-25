import { version } from '../../../../package.json';

/** How a page tells which one it is. Between two releases the number in package.json ends in "-dev". */
export const editionOf = (v: string): string => (v.endsWith('-dev') ? `Bản thử ${v.slice(0, -4)}` : `Bản ${v}`);
export const EDITION = editionOf(version);
