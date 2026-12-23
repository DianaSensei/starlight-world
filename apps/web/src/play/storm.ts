/** What the ears get of the weather around them. */
export interface Skies {
  rain: number;
  snow: number;
  gale: number;
  /** Something keeps the rain off the head: it drums above instead of rustling all around. */
  roof: boolean;
}

/** Rain, a howling gale and thunder. */
export class StormSound {
  private readonly patter: GainNode;
  private readonly drum: GainNode;
  private readonly drops: BiquadFilterNode;
  private readonly howl: { f: BiquadFilterNode; g: GainNode }[];
  private dripAt = 0;

  constructor(private readonly c: AudioContext, private readonly out: AudioNode, private readonly noise: AudioBuffer) {
    const band = (type: BiquadFilterType, freq: number, q: number, rate = 1): { f: BiquadFilterNode; g: GainNode } => {
      const s = c.createBufferSource();
      s.buffer = noise;
      s.loop = true;
      s.playbackRate.value = rate;
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = c.createGain();
      g.gain.value = 0;
      s.connect(f).connect(g).connect(out);
      s.start(0, Math.random());
      return { f, g };
    };
    const high = band('bandpass', 3700, 0.4, 0.93);
    this.patter = high.g;
    this.drops = high.f;
    this.drum = band('lowpass', 620, 0.5, 0.71).g;
    this.howl = [band('bandpass', 420, 7, 0.83), band('bandpass', 760, 11, 1.07)];
  }

  frame(w: Skies): void {
    const { c } = this;
    const t = c.currentTime;
    this.patter.gain.setTargetAtTime(w.rain * (w.roof ? 0.024 : 0.07), t, 0.35);
    this.drops.frequency.setTargetAtTime(w.roof ? 1900 : 3700, t, 0.3);
    this.drum.gain.setTargetAtTime(w.rain * (w.roof ? 0.3 : 0.1), t, 0.35);
    // Two voices of the wind that wander against each other.
    const blow = Math.max(0, w.gale - 0.25) / 0.75;
    this.howl.forEach(({ f, g }, i) => {
      const sway = 0.5 + 0.5 * Math.sin(t * (0.31 + i * 0.17) + i * 2.1) * Math.sin(t * 0.13 + i);
      f.frequency.setTargetAtTime((i ? 640 : 330) * (1 + 0.75 * sway * (0.4 + blow)), t, 0.5);
      g.gain.setTargetAtTime(blow * (w.roof ? 0.4 : 1) * (i ? 0.13 : 0.3) * (0.25 + 0.75 * sway), t, 0.4);
    });
    // Single drops from the eaves.
    if (w.roof && w.rain > 0.1 && t > this.dripAt) {
      this.dripAt = t + 0.12 + Math.random() * 0.5;
      const o = c.createOscillator();
      const g = c.createGain();
      const p = c.createStereoPanner();
      p.pan.value = Math.random() * 1.6 - 0.8;
      const f = 900 + Math.random() * 900;
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 1.7, t + 0.05);
      g.gain.setValueAtTime(0.02, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      o.connect(g).connect(p).connect(this.out);
      o.start(t);
      o.stop(t + 0.08);
    }
  }

  /** A stroke `far` metres away: the sound comes late, and from afar only the deep part of it is left. */
  thunder(far: number, side = 0): void {
    const { c } = this;
    const at = c.currentTime + Math.min(5, far / 340);
    const near = Math.max(0, 1 - far / 260);
    const pan = c.createStereoPanner();
    pan.pan.value = side * 0.6;
    pan.connect(this.out);
    const roll = (when: number, freq: number, to: number, dur: number, vol: number): void => {
      const s = c.createBufferSource();
      s.buffer = this.noise;
      s.loop = true;
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(freq, when);
      f.frequency.exponentialRampToValueAtTime(to, when + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(vol, when + 0.02 + 0.25 * (1 - near));
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      s.connect(f).connect(g).connect(pan);
      s.start(when, Math.random());
      s.stop(when + dur + 0.05);
    };
    const loud = 0.25 + 0.75 * Math.max(0, 1 - far / 1900) ** 2;
    if (near > 0) roll(at, 7000, 500, 0.35, 0.8 * near);
    // The echo rolls on in a few uneven steps.
    let when = at;
    for (let i = 0; i < 4; i++) {
      roll(when, 260 + 500 * near, 45, 1.3 + Math.random() * 1.6, loud * (0.8 - i * 0.16));
      when += 0.25 + Math.random() * 0.7;
    }
  }
}
