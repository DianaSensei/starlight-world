import { bellSize } from '@starlight/sim';

/** Strike notes of the eight bells, Hz: Đô Rê Mi Son La and up again. */
const NOTES = [523.3, 587.3, 659.3, 784, 880, 1046.5, 1174.7, 1318.5];
/** What a cast bell sounds of: pitch over its strike note, loudness, and how long that rings in the largest one, s. The two low ones lie close together, which makes the slow throbbing of a temple bell. */
const PARTIALS = [
  [0.5, 0.42, 7], [0.5035, 0.3, 6.4], [1, 1, 3.6], [1.0025, 0.35, 3], [1.19, 0.5, 2.6], [1.5, 0.2, 1.6], [2, 0.6, 1.9], [2.52, 0.2, 1], [3.02, 0.2, 0.8], [4.16, 0.12, 0.45], [5.43, 0.07, 0.28], [6.8, 0.04, 0.18],
] as const;
const RATE = 24000;
/** So many bells ring at once at most: in a storm there may be many. */
const VOICES = 14;

interface Voice {
  id: number;
  g: GainNode;
  end: number;
}

/** Bells, cast once for each note and then only struck. */
export class Bronze {
  private readonly cast = new Map<number, AudioBuffer>();
  private voices: Voice[] = [];

  constructor(private readonly ctx: AudioContext) {}

  /** Bell `id` is struck so hard, `k`, and heard so loud, `v`, a while later. `hum`: another one sets it going. */
  strike(to: AudioNode, id: number, note: number, k: number, v: number, wait: number, hum: boolean): void {
    const { ctx } = this;
    const now = ctx.currentTime;
    const at = now + wait;
    this.voices = this.voices.filter((x) => x.end > now);
    // The next stroke takes over from the one before.
    for (const x of this.voices.length >= VOICES ? this.voices.slice(0, 1) : this.voices.filter((x) => x.id === id)) {
      x.g.gain.setTargetAtTime(0, at, 0.12);
      x.end = at + 0.5;
    }
    const buffer = this.bell(note);
    const s = ctx.createBufferSource();
    s.buffer = buffer;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    // A gentle stroke is dull, and so is one from far away.
    f.frequency.value = hum ? NOTES[note] * 1.4 : 700 + 11000 * k * (0.25 + 0.75 * v);
    const g = ctx.createGain();
    const loud = 0.62 * v * k ** 0.7;
    if (hum) {
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(loud, at + 0.4);
    } else g.gain.setValueAtTime(loud, at);
    s.connect(f).connect(g).connect(to);
    s.start(at);
    this.voices.push({ id, g, end: at + buffer.duration });
  }

  /** Sum of dying sines, each made from its last two values, and the knock of the clapper. */
  private bell(note: number): AudioBuffer {
    const old = this.cast.get(note);
    if (old) return old;
    const size = bellSize(note);
    const n = Math.round(RATE * PARTIALS[0][2] * Math.sqrt(size));
    const b = this.ctx.createBuffer(1, n, RATE);
    const d = b.getChannelData(0);
    for (const [ratio, loud, rings] of PARTIALS) {
      const w = (2 * Math.PI * NOTES[note] * ratio) / RATE;
      const r = Math.exp(-6.9 / (rings * Math.sqrt(size) * RATE));
      const [c1, c2] = [2 * r * Math.cos(w), r * r];
      let [y1, y2] = [0, -(loud * Math.sin(w)) / r];
      for (let i = 0; i < n; i++) {
        const y = c1 * y1 - c2 * y2;
        d[i] += y;
        y2 = y1;
        y1 = y;
      }
    }
    for (let i = 0; i < RATE * 0.02; i++) d[i] += (Math.random() * 2 - 1) * 0.9 * Math.exp(-i / (RATE * 0.004));
    let top = 0;
    for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(d[i]));
    for (let i = 0; i < n; i++) d[i] *= Math.min(1, (n - i) / 600) / top;
    this.cast.set(note, b);
    return b;
  }
}
