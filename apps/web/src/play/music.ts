import { coldness, fireness, ISLANDS, SKY, type Vec } from '@starlight/sim';

export type Place = 'home' | 'market' | 'hill' | 'village' | 'frost' | 'forge' | 'sky' | 'sea';

/** Which tune belongs to a spot. */
export function placeAt(p: Vec): Place {
  if (p.y > 38 && Math.hypot(p.x - SKY.x, p.z - SKY.z) < 60) return 'sky';
  if (coldness(p.x, p.z) > 0.5) return 'frost';
  if (fireness(p.x, p.z) > 0.5) return 'forge';
  const names: readonly Place[] = ['home', 'market', 'hill', 'village'];
  let best: Place = 'sea';
  let near = 1.15;
  names.forEach((n, i) => {
    const d = Math.hypot(p.x - ISLANDS[i].x, p.z - ISLANDS[i].z) / ISLANDS[i].r;
    if (d < near) {
      near = d;
      best = n;
    }
  });
  return best;
}

interface Tune {
  /** Eighth note, s. */
  beat: number;
  /** Semitones of the scale the tune wanders in. */
  scale: readonly number[];
  /** Root of each half bar. */
  roots: readonly number[];
  /** Chance of a note on the beat and off it. */
  on: number;
  off: number;
  lead: 'pluck' | 'bell' | 'flute';
  /** Octave of the tune. */
  up: number;
  drum: 'none' | 'wood' | 'low' | 'shaker';
  pad: number;
}
const MAJOR5 = [0, 2, 4, 7, 9] as const;
const MINOR5 = [0, 3, 5, 7, 10] as const;
const TUNES: Record<Place, Tune> = {
  home: { beat: 0.27, scale: MAJOR5, roots: [0, 0, 5, 7], on: 0.78, off: 0.5, lead: 'pluck', up: 0, drum: 'none', pad: 1 },
  market: { beat: 0.23, scale: MAJOR5, roots: [0, 9, 5, 7], on: 0.86, off: 0.58, lead: 'pluck', up: 0, drum: 'wood', pad: 0.8 },
  hill: { beat: 0.34, scale: MAJOR5, roots: [5, 0, 2, 7], on: 0.42, off: 0.12, lead: 'flute', up: 0, drum: 'none', pad: 1.3 },
  village: { beat: 0.29, scale: MAJOR5, roots: [0, 5, 0, 7], on: 0.66, off: 0.44, lead: 'pluck', up: -1, drum: 'shaker', pad: 0.9 },
  frost: { beat: 0.36, scale: MINOR5, roots: [9, 5, 9, 4], on: 0.5, off: 0.16, lead: 'bell', up: 1, drum: 'none', pad: 1.2 },
  forge: { beat: 0.26, scale: MINOR5, roots: [9, 9, 5, 4], on: 0.6, off: 0.3, lead: 'pluck', up: -1, drum: 'low', pad: 1 },
  sky: { beat: 0.38, scale: MAJOR5, roots: [5, 7, 9, 0], on: 0.5, off: 0.2, lead: 'bell', up: 0, drum: 'none', pad: 1.5 },
  sea: { beat: 0.3, scale: MAJOR5, roots: [0, 5, 9, 7], on: 0.5, off: 0.25, lead: 'flute', up: 0, drum: 'none', pad: 1.1 },
};
const hz = (semi: number): number => 220 * Math.pow(2, semi / 12);

/** An endless tune made on the spot, with its own colour for every island, by day and by night. */
export class Music {
  private next: number;
  private beat = 0;
  private step = 5;
  private tune: Tune = TUNES.home;
  /** A short motif that comes back, so the tune is remembered. */
  private motif: number[] = [];

  constructor(private readonly c: BaseAudioContext, private readonly out: AudioNode, private readonly noise: AudioBuffer) {
    this.next = c.currentTime + 0.3;
  }

  frame(place: Place, night: number, fast: number): void {
    const ahead = this.c.currentTime + 0.25;
    if (this.next < this.c.currentTime - 1) this.next = this.c.currentTime;
    while (this.next < ahead) this.note(place, night, fast);
  }

  private voice(f: number, dur: number, vol: number, type: OscillatorType, rise = 0.006, bend = 0): void {
    const { c } = this;
    const t = this.next;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (bend) {
      // A breath of vibrato that grows while the note is held.
      const l = c.createOscillator();
      const d = c.createGain();
      l.frequency.value = 5.2;
      d.gain.setValueAtTime(0, t);
      d.gain.linearRampToValueAtTime(f * bend, t + dur * 0.6);
      l.connect(d).connect(o.frequency);
      l.start(t);
      l.stop(t + dur + 0.05);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + rise);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  private tap(freq: number, dur: number, vol: number, type: BiquadFilterType): void {
    const { c } = this;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = 1.2;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, this.next);
    g.gain.exponentialRampToValueAtTime(0.0001, this.next + dur);
    s.connect(f).connect(g).connect(this.out);
    s.start(this.next, Math.random());
    s.stop(this.next + dur);
  }

  private lead(f: number, vol: number): void {
    const { lead } = this.tune;
    if (lead === 'bell') {
      this.voice(f, 2.4, 0.075 * vol, 'sine');
      this.voice(f * 2.76, 0.9, 0.022 * vol, 'sine');
      this.voice(f * 5.4, 0.25, 0.01 * vol, 'sine');
    } else if (lead === 'flute') {
      this.voice(f, 1.5, 0.085 * vol, 'sine', 0.09, 0.008);
      this.voice(f * 2, 1.1, 0.014 * vol, 'triangle', 0.12, 0.008);
    } else {
      // A plucked string: a bright start over a soft body.
      this.voice(f, 1.3, 0.1 * vol, 'triangle');
      this.voice(f * 2.01, 0.35, 0.045 * vol, 'sine');
    }
  }

  /** One eighth note. */
  private note(place: Place, night: number, fast: number): void {
    const n = this.beat++;
    // Tunes change only where a phrase ends.
    if (n % 16 === 0) this.tune = TUNES[place];
    const t = this.tune;
    const late = night > 0.5;
    const root = t.roots[Math.floor(n / 16) % t.roots.length];
    const low = root > 6 ? root - 12 : root;
    // Chords stay inside one key: some roots carry a minor third.
    const third = root === 9 || root === 4 || root === 2 ? 3 : 4;
    if (n % 16 === 0) for (const k of [0, 7, 12 + third]) this.voice(hz(low + k - 12), 16 * t.beat * 1.15, 0.03 * t.pad, 'sine', 0.8);
    if (n % 8 === 0) this.voice(hz(low - 24), 0.9, 0.12, 'triangle');
    else if (fast > 6 && n % 8 === 4) this.voice(hz(low - 12), 0.5, 0.06, 'triangle');
    this.drums(n, late, fast);
    const phrase = Math.floor(n / 16) % 4;
    const rest = Math.floor(n / 64) % 4 === 3;
    const slot = n % 16;
    if (slot === 0 && phrase === 0) this.motif = [];
    let semi: number | undefined;
    // The third phrase repeats the first one.
    if (phrase === 2 && this.motif[slot] !== undefined) semi = this.motif[slot] < 0 ? undefined : this.motif[slot];
    else {
      if (Math.random() < (rest ? 0.3 : 1) * (n % 2 ? t.off : t.on) * (late ? 0.75 : 1)) {
        this.step = Math.max(1, Math.min(12, this.step + Math.floor(Math.random() * 5) - 2));
        semi = t.scale[this.step % 5] + 12 * Math.floor(this.step / 5) + 12 * t.up;
      }
      if (phrase === 0) this.motif[slot] = semi ?? -1;
    }
    if (semi !== undefined) this.lead(hz(semi - (t.scale === MINOR5 ? 3 : 0)), n % 8 === 0 ? 1.1 : 0.85);
    // Lazy at night, a little swing by day.
    this.next += t.beat * (late ? 1.14 : 1) * (n % 2 ? 0.94 : 1.06) * (fast > 6 ? 0.92 : 1);
  }
  private drums(n: number, late: boolean, fast: number): void {
    const soft = late ? 0.7 : 1;
    const { drum } = this.tune;
    if (drum === 'wood') {
      if (n % 8 === 2 || n % 8 === 5) this.voice(880, 0.07, 0.05 * soft, 'triangle', 0.002);
      if (n % 8 === 0) this.voice(110, 0.16, 0.13 * soft, 'sine', 0.003);
      if (n % 2 === 1) this.tap(6200, 0.045, 0.03 * soft, 'highpass');
    } else if (drum === 'shaker') this.tap(5200, n % 4 === 2 ? 0.1 : 0.05, (n % 4 === 2 ? 0.045 : 0.02) * soft, 'highpass');
    else if (drum === 'low') {
      if (n % 8 === 0 || n % 8 === 3) this.voice(69.3, 0.3, 0.2 * soft, 'sine', 0.004);
      if (n % 8 === 6) this.tap(1900, 0.12, 0.05 * soft, 'bandpass');
    } else if (fast > 6 && n % 2 === 0) this.tap(6400, 0.04, 0.022, 'highpass');
  }
}

/** A soft hall, made of fading noise. */
export function hall(c: BaseAudioContext, seconds: number): AudioBuffer {
  const b = c.createBuffer(2, Math.floor(c.sampleRate * seconds), c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let low = 0;
    for (let i = 0; i < d.length; i++) {
      const u = i / d.length;
      // Highs die first, as they do in a real room.
      low += (Math.random() * 2 - 1 - low) * (0.55 - 0.42 * u);
      d[i] = low * Math.pow(1 - u, 2.6);
    }
  }
  return b;
}
