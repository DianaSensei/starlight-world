import { checkBlueprint, type Blueprint, type SaveData } from '@starlight/sim';
import type { Tier } from '../gfx/stage';
import { SLIDES, type Slide } from './scroll';

/** A phone or tablet: fingers first, no mouse. */
export const FINGERS = matchMedia('(hover: none) and (pointer: coarse)').matches;

export interface Settings {
  name: string;
  color: number;
  tier: Tier;
  /** Which set of quality levels `tier` was chosen from. */
  look?: number;
  /** A picture at every refresh of a fast screen, not an even 60 a second; until somebody chooses, only the lightest looks have it. */
  fast?: boolean;
  /** How quickly the view turns, each for itself: with a mouse, with two fingers on a trackpad or one on a screen, and with the arrows. */
  mouse: number;
  pad: number;
  turn: number;
  /** Up and down, next to left and right. */
  tall: number;
  /** How far a step of the wheel, a pinch and the keys for it go. */
  zoom: number;
  /** How softly the view follows the hand, 0..1: 0 is at once. */
  soft: number;
  /** How much more than usual the view shows to all sides. */
  wide: number;
  /** How much blasts, landings and speed shake and stretch the view, 0..1. */
  stir: number;
  /** Up and down the other way round. */
  flip: boolean;
  /** No acceleration by the system. */
  raw: boolean;
  slide: Slide;
  music: number;
  sound: number;
  /** Hat worn last, put on again wherever the town owns it. */
  hat: string;
}
const read = (k: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? 'null') as unknown;
  } catch {
    return null;
  }
};
/** Returns false when the browser refuses (private mode, full disk). */
const write = (k: string, v: unknown): boolean => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
};
const SETTINGS = 'phodau.settings';
const SAVE = 'phodau.save';
const PLANS = 'phodau.plans';
const BAR = 'phodau.bar';
const USED = 'phodau.used';
const KEY = 'phodau.key';
const LAST = 'phodau.town';
const TAB = 'phodau.tab';
const IN = 'phodau.in';
const ANEW = 'phodau.anew';
/** A tab that is loaded again within this time goes on where it was, ms. */
const BACK_MS = 30 * 60_000;

/** Speeds go from this many times slower to as many times faster. */
export const SPEED = 5;
/** How it feels before anybody has changed anything. */
export const FEEL = { mouse: 1, pad: 1, turn: 1, tall: 1, zoom: 1, soft: 0, wide: 1, stir: 0 } as const;
export const WIDE = [0.85, 1.3] as const;

/** Goes up when the levels mean something new, so that old choices are forgotten. */
const LOOK = 2;
export const loadSettings = (): Settings => {
  const s = (read(SETTINGS) ?? {}) as Partial<Settings>;
  const n = (v: unknown, d: number, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  const speed = (v: unknown, d: number): number => n(v, d, 1 / SPEED, SPEED);
  // There was one speed for all of them once: nobody who had set it finds the others changed.
  const mouse = speed(s.mouse, FEEL.mouse);
  const feel = { mouse, pad: speed(s.pad, mouse), turn: speed(s.turn, mouse), tall: speed(s.tall, FEEL.tall), zoom: speed(s.zoom, FEEL.zoom), soft: n(s.soft, FEEL.soft, 0, 1), wide: n(s.wide, FEEL.wide, ...WIDE), stir: n(s.stir, FEEL.stir, 0, 1) };
  return { name: typeof s.name === 'string' ? s.name.slice(0, 16) : '', color: Math.floor(n(s.color, 3, 1, 9)), tier: s.look === LOOK && (s.tier === 'low' || s.tier === 'mid' || s.tier === 'high') ? s.tier : FINGERS ? 'low' : 'high', look: LOOK, fast: typeof s.fast === 'boolean' ? s.fast : undefined, ...feel, flip: s.flip === true, raw: s.raw === true, slide: SLIDES.find((x) => x === s.slide) ?? 'auto', music: n(s.music, 0.5, 0, 1), sound: n(s.sound, 0.8, 0, 1), hat: typeof s.hat === 'string' ? s.hat.slice(0, 20) : '' };
};
/** Size of the picture that this screen came to with these looks; `swift`: with a picture at every refresh. */
const sizeKey = (tier: Tier, swift: boolean): string => `phodau.size.${tier}.${swift ? 'fast.' : ''}${screen.width}x${screen.height}`;
const sizeOf = (r: unknown): number | undefined => (typeof r === 'number' && r >= 0.5 && r <= 4 ? r : undefined);
const round = (ratio: number): number => Math.round(ratio * 100) / 100;
export const loadSize = (tier: Tier, swift = false): number | undefined => sizeOf(read(sizeKey(tier, swift)));
export const saveSize = (tier: Tier, ratio: number, swift = false): boolean => write(sizeKey(tier, swift), round(ratio));
/** For so long, ms, it is remembered that a size was too heavy. The computer may have been busy with something else that day. */
const REMEMBERS = 2 * 86400000;
const topOf = (tier: Tier, swift: boolean): { r: number; at: number } | null => {
  const t = read(`${sizeKey(tier, swift)}.top`) as { r?: unknown; at?: unknown } | null;
  const [r, at] = [sizeOf(t?.r), Number(t?.at)];
  return r && Math.abs(Date.now() - at) < REMEMBERS ? { r, at } : null;
};
/** And the size that was too heavy for it lately; nothing when there is none. */
export const loadTop = (tier: Tier, swift = false): number | undefined => topOf(tier, swift)?.r;
export const saveTop = (tier: Tier, ratio: number | undefined, swift = false): boolean => {
  const old = topOf(tier, swift);
  const r = ratio && round(ratio);
  // Still the same one: that does not make it any newer.
  return r === old?.r || write(`${sizeKey(tier, swift)}.top`, r ? { r, at: Date.now() } : null);
};
const fresh = (bytes: number): string => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
let secret = '';
/** Secret of this browser, so that a shared town knows its beans again. */
export const myKey = (): string => {
  const old = read(KEY);
  if (typeof old === 'string' && /^[a-z0-9]{16,64}$/.test(old)) return old;
  // A browser that keeps nothing is the same one at least until the page is closed.
  write(KEY, (secret ||= fresh(20)));
  return secret;
};
/** What this one tab remembers, also over being loaded again: a phone throws pages away that nobody looks at. */
const tab = (key: string, v?: string): string => {
  try {
    if (v !== undefined) sessionStorage.setItem(key, v);
    return sessionStorage.getItem(key) ?? '';
  } catch {
    return v ?? '';
  }
};
let mine = '';
/** Which tab this is, so that a shared town gives it its bean back after the line broke. */
export const myTab = (): string => (mine ||= tab(TAB) || tab(TAB, fresh(8)));
/** The shared town this tab is in, empty for none. */
export const stayIn = (code: string): void => void tab(IN, code && `${code} ${Date.now()}`);
/** The one it was in a short while ago. */
export const stayedIn = (): string => {
  const [code, at] = tab(IN).split(' ');
  return code && Date.now() - Number(at) < BACK_MS ? code : '';
};
/** So soon, ms, a page that has just loaded itself anew does not do so again. */
const SOON_MS = 60_000;
/** Notes that this page loads itself anew. False when it did a short while ago, or when the browser lets it remember nothing. */
export const startsOver = (): boolean => {
  if (Date.now() - Number(tab(ANEW)) < SOON_MS) return false;
  tab(ANEW, String(Date.now()));
  return !!tab(ANEW);
};
/** Code of the town that was shared last from here. */
export const lastTown = (): string => {
  const c = read(LAST);
  return typeof c === 'string' ? c.slice(0, 10) : '';
};
export const saveTown = (code: string): boolean => write(LAST, code);
export const saveSettings = (s: Settings): boolean => write(SETTINGS, s);
export const loadGame = (): SaveData | null => {
  const s = read(SAVE) as SaveData | null;
  return s && s.v === 1 && Array.isArray(s.constructs) ? s : null;
};
/** Mark of the save that is kept now, another one each time it is written: empty for one from before there were marks, null for none. */
export const markOfSave = (): string | null => {
  try {
    if (localStorage.getItem(SAVE) === null) return null;
  } catch {
    return null;
  }
  const { mark } = (read(SAVE) ?? {}) as { mark?: unknown };
  return typeof mark === 'string' ? mark : '';
};
/** Gives the mark it was saved with, or null when the browser refuses. */
export const saveGame = (s: SaveData): string | null => {
  const mark = fresh(6);
  return write(SAVE, { mark, ...s }) ? mark : null;
};
export const clearGame = (): void => localStorage.removeItem(SAVE);
/** So many saves that could not be played any more are kept. */
const ASIDE = 5;
/** Puts a save that cannot be played any more away under another name. False when the browser has no room for it: then it stays where it is, and nothing may be saved over it. */
export function setAside(): boolean {
  try {
    const raw = localStorage.getItem(SAVE);
    if (raw === null) return true;
    const name = Array.from({ length: ASIDE }, (_, i) => `${SAVE}.broken${i + 1}`).find((k) => localStorage.getItem(k) === null);
    if (!name) return false;
    // There may be no room for two of them, so the first one goes before the second one comes.
    clearGame();
    try {
      localStorage.setItem(name, raw);
      return true;
    } catch {
      localStorage.setItem(SAVE, raw);
      return false;
    }
  } catch {
    return false;
  }
}
export const loadPlans = (): Blueprint[] => {
  const l = read(PLANS);
  return Array.isArray(l) ? l.map(checkBlueprint).filter((x): x is Blueprint => !!x) : [];
};
export const savePlans = (l: Blueprint[]): boolean => write(PLANS, l);
export const loadBar = (): unknown => read(BAR);
export const saveBar = (l: unknown): boolean => write(BAR, l);
/** How often each menu key was pressed, up to the point where its reminder goes away. */
export const loadUsed = (): Record<string, number> => {
  const u = read(USED);
  return u && typeof u === 'object' && !Array.isArray(u) ? Object.fromEntries(Object.entries(u).filter((x): x is [string, number] => typeof x[1] === 'number')) : {};
};
export const saveUsed = (u: Record<string, number>): boolean => write(USED, u);
