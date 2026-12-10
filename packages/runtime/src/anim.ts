/** What a figure needs each frame from the game (shared by every renderer). */
export interface Anim {
  time: number;
  moving: boolean;
  /** Walk phase 0..1 (distance based) or time based for monsters. */
  phase: number;
  speed: number;
  pose?: { kind: string; k: number; ang: number; flip: 1 | -1; weapon: string; dur?: number; skill?: string };
  guard?: boolean;
  flash?: 'none' | 'hit' | 'wind';
  /** A monster's own state tag, for models with attack animations. */
  state?: string;
  /** The attack a monster is using (swing, slam, bolt…). */
  atk?: string;
  extra?: number;
}

