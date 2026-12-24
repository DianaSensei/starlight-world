/** What a side shouts at the rope: a long low call, and the short high answer on which everybody heaves. */
export type Shout = 'ho' | 'do';

/** The shape of a mouth: middles of the three loudest bands, Hz, how wide they are, and how loud. */
const WIDE = [80, 95, 160];
const LOUD = [1, 0.62, 0.16];
interface Word {
  /** Bands at the start and once the vowel is reached, and how long that takes, s. */
  from: readonly number[];
  to: readonly number[];
  turn: number;
  /** Pitch at the start, soon after, and at the end, as a share of the voice. */
  pitch: readonly [number, number, number];
  long: number;
  /** How much breath comes before the voice. */
  breath: number;
  /** The voice is there after this time, s. */
  attack: number;
}
const WORDS: Record<Shout, Word> = {
  // "Hò": breath, then an open O that sinks.
  ho: { from: [600, 900, 2500], to: [590, 880, 2500], turn: 0.05, pitch: [0.96, 0.9, 0.7], long: 0.52, breath: 0.5, attack: 0.07 },
  // "Dô": the tongue leaves the roof of the mouth, then a round O, high and level.
  do: { from: [310, 2100, 2900], to: [460, 820, 2600], turn: 0.085, pitch: [1.12, 1.3, 1.16], long: 0.34, breath: 0.12, attack: 0.018 },
};

/**
 * A few beans shout together, never quite at the same moment or pitch. `voices`: pitch of each, Hz. `v`: loudness 0..1.
 * A voice is a buzz sent through the bands of a mouth.
 */
export function shout(c: AudioContext | OfflineAudioContext, to: AudioNode, noise: AudioBuffer, word: Shout, voices: readonly number[], v: number): void {
  const w = WORDS[word];
  voices.forEach((f, i) => {
    const t = c.currentTime + 0.005 + ((i * 0.37) % 1) * 0.045;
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
      const g = c.createGain();
      g.gain.value = loud * 2.4;
      b.connect(g).connect(level);
      return b;
    });
    const buzz = c.createOscillator();
    buzz.type = 'sawtooth';
    buzz.frequency.setValueAtTime(f * w.pitch[0], t);
    buzz.frequency.linearRampToValueAtTime(f * w.pitch[1], t + w.long * 0.3);
    buzz.frequency.linearRampToValueAtTime(f * w.pitch[2], end);
    const voice = c.createGain();
    voice.gain.setValueAtTime(0, t);
    voice.gain.linearRampToValueAtTime(1, t + w.attack);
    voice.gain.setValueAtTime(1, end - w.long * 0.4);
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
  });
}
