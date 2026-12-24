/**
 * What is shouted on the festival ground. At the rope: a long low call, and the short high answer on which everybody heaves.
 * At the clay pots: left, right, on, back, turn round, and hit! Also a laugh.
 */
export type Shout = 'ho' | 'do' | 'trai' | 'phai' | 'toi' | 'lui' | 'quay' | 'dap' | 'ha';

/** The shape of a mouth: middles of the three loudest bands, Hz, how wide they are, and how loud. */
const WIDE = [80, 95, 160];
const LOUD = [1, 0.62, 0.16];
/** The same at the end of a word that closes on an I: that one is bright. */
const BRIGHT = [0.8, 1.7, 1.5];
interface Word {
  /** Bands at the start and once the vowel is reached, and how long that takes, s. */
  from: readonly number[];
  to: readonly number[];
  turn: number;
  /** Bands at the very end, for a vowel that glides into another one. */
  end?: readonly number[];
  /** Pitch at the start, at the bend, and at the end, as a share of the voice; and where the bend is, as a share of its length (0.3). */
  pitch: readonly [number, number, number];
  bend?: number;
  long: number;
  /** How much breath comes before the voice. */
  breath: number;
  /** The voice is there after this time, s. */
  attack: number;
  /** A consonant of pure air before it: its band, Hz, how long, s, and how loud. */
  air?: readonly [f: number, long: number, v: number];
  /** Cut off at the end by lips or throat, instead of fading. */
  cut?: boolean;
}
/** Tongue high and in front, as at the end of "trái", "phải", "tới" and "lùi". */
const I = [340, 2350, 3000];
/** The wide open A. */
const A = [860, 1380, 2600];
const WORDS: Record<Shout, Word | readonly Word[]> = {
  // "Hò": breath, then an open O that sinks.
  ho: { from: [600, 900, 2500], to: [590, 880, 2500], turn: 0.05, pitch: [0.96, 0.9, 0.7], long: 0.52, breath: 0.5, attack: 0.07 },
  // "Dô": the tongue leaves the roof of the mouth, then a round O, high and level.
  do: { from: [310, 2100, 2900], to: [460, 820, 2600], turn: 0.085, pitch: [1.12, 1.3, 1.16], long: 0.34, breath: 0.12, attack: 0.018 },
  // The tone of a Vietnamese word is half of it: "trái" and "tới" climb at the end, "phải" falls and just turns up again, "lùi" sinks.
  trai: { from: [420, 1750, 2500], to: A, turn: 0.05, end: I, pitch: [1.08, 1.02, 1.55], bend: 0.55, long: 0.5, breath: 0.06, attack: 0.02, air: [2700, 0.07, 0.5] },
  phai: { from: [600, 1150, 2400], to: A, turn: 0.05, end: I, pitch: [1.2, 0.74, 0.9], bend: 0.72, long: 0.5, breath: 0.1, attack: 0.03, air: [5600, 0.13, 0.34] },
  toi: { from: [400, 1700, 2700], to: [540, 1250, 2550], turn: 0.045, end: I, pitch: [1.12, 1.04, 1.6], bend: 0.5, long: 0.42, breath: 0.05, attack: 0.015, air: [4200, 0.025, 0.6] },
  lui: { from: [330, 1250, 2700], to: [370, 780, 2400], turn: 0.06, end: I, pitch: [0.92, 0.84, 0.66], long: 0.46, breath: 0.05, attack: 0.05 },
  // "Quay" stays level, "lại" falls and is caught in the throat.
  quay: [
    { from: [340, 700, 2300], to: A, turn: 0.1, end: I, pitch: [1.16, 1.16, 1.16], long: 0.27, breath: 0.08, attack: 0.03, air: [1500, 0.03, 0.4] },
    { from: [340, 1250, 2700], to: A, turn: 0.05, end: I, pitch: [0.9, 0.84, 0.62], long: 0.27, breath: 0.04, attack: 0.03, cut: true },
  ],
  // "Đập": lips shut on it at once.
  dap: { from: [300, 1750, 2700], to: [800, 1320, 2500], turn: 0.03, end: [420, 900, 2300], pitch: [1.25, 1.18, 0.86], long: 0.2, breath: 0.05, attack: 0.008, cut: true },
  ha: { from: A, to: [800, 1350, 2600], turn: 0.05, pitch: [1.1, 1.2, 1], long: 0.13, breath: 0.55, attack: 0.045 },
};

/**
 * A few beans shout together, never quite at the same moment or pitch. `voices`: pitch of each, Hz. `v`: loudness 0..1.
 * A voice is a buzz sent through the bands of a mouth.
 */
export function shout(c: AudioContext | OfflineAudioContext, to: AudioNode, noise: AudioBuffer, word: Shout, voices: readonly number[], v: number): void {
  let when = c.currentTime + 0.005;
  for (const w of [WORDS[word]].flat() as Word[]) {
    speak(c, to, noise, w, voices, v, when);
    when += w.long + 0.03;
  }
}
function speak(c: AudioContext | OfflineAudioContext, to: AudioNode, noise: AudioBuffer, w: Word, voices: readonly number[], v: number, when: number): void {
  voices.forEach((f, i) => {
    const before = when + ((i * 0.37) % 1) * 0.045;
    const t = before + (w.air ? w.air[1] * 0.8 : 0);
    const end = t + w.long * (0.92 + ((i * 0.61) % 1) * 0.16);
    const level = c.createGain();
    level.gain.value = (0.5 * v) / Math.sqrt(voices.length);
    level.connect(to);
    // Small people have small mouths: their bands lie higher.
    const size = (f / 230) ** 0.35;
    const bands = LOUD.map((loud, k) => {
      const b = c.createBiquadFilter();
      b.type = 'bandpass';
      b.Q.value = w.to[k] / WIDE[k] / 1.4;
      b.frequency.setValueAtTime(w.from[k] * size, t);
      b.frequency.linearRampToValueAtTime(w.to[k] * size, t + w.turn);
      if (w.end) {
        b.frequency.setValueAtTime(w.to[k] * size, t + w.long * 0.4);
        b.frequency.linearRampToValueAtTime(w.end[k] * size, t + w.long * 0.74);
      }
      const g = c.createGain();
      g.gain.setValueAtTime(loud * 2.4, t);
      if (w.end === I) {
        g.gain.setValueAtTime(loud * 2.4, t + w.long * 0.4);
        g.gain.linearRampToValueAtTime(BRIGHT[k] * 2.4, t + w.long * 0.74);
      }
      b.connect(g).connect(level);
      return b;
    });
    const buzz = c.createOscillator();
    buzz.type = 'sawtooth';
    buzz.frequency.setValueAtTime(f * w.pitch[0], t);
    buzz.frequency.linearRampToValueAtTime(f * w.pitch[1], t + w.long * (w.bend ?? 0.3));
    buzz.frequency.linearRampToValueAtTime(f * w.pitch[2], end);
    const voice = c.createGain();
    voice.gain.setValueAtTime(0, t);
    voice.gain.linearRampToValueAtTime(1, t + w.attack);
    voice.gain.setValueAtTime(1, end - w.long * (w.cut ? 0.12 : w.end ? 0.2 : 0.4));
    voice.gain.exponentialRampToValueAtTime(0.004, end);
    buzz.connect(voice);
    const air = c.createBufferSource();
    air.buffer = noise;
    air.loop = true;
    const breath = c.createGain();
    breath.gain.setValueAtTime(0, t - 0.004);
    breath.gain.linearRampToValueAtTime(w.breath, t + 0.02);
    breath.gain.linearRampToValueAtTime(0.03, t + w.attack + 0.05);
    breath.gain.linearRampToValueAtTime(0, end);
    air.connect(breath);
    for (const b of bands) {
      voice.connect(b);
      breath.connect(b);
    }
    buzz.start(t);
    buzz.stop(end + 0.02);
    air.start(t, (i * 0.13) % 0.5);
    air.stop(end + 0.02);
    if (!w.air) return;
    const [band, long, loud] = w.air;
    const puff = c.createBufferSource();
    puff.buffer = noise;
    const teeth = c.createBiquadFilter();
    teeth.type = 'bandpass';
    teeth.frequency.value = band * size;
    teeth.Q.value = 0.9;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, before);
    g.gain.linearRampToValueAtTime(loud, before + Math.min(0.02, long * 0.4));
    g.gain.linearRampToValueAtTime(0.0001, before + long);
    puff.connect(teeth).connect(g).connect(level);
    puff.start(before, (i * 0.29) % 0.5);
    puff.stop(before + long + 0.02);
  });
}
