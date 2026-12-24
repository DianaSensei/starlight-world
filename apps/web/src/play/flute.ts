import type { Vec } from '@starlight/sim';

/** A kite with flutes that flies: where, how fast the air goes past, m/s, and which note of the scale it sings, 0..9. */
export interface Singer {
  id: number;
  p: Vec;
  air: number;
  note: number;
}
/** They are heard over half the town, m. */
const REACH = 210;
/** Below this wind the flutes are mute, and with this one they sing out, m/s. */
const WAKES = 2.6;
const FULL = 8;
/** The five notes of the scale, half tones, over two octaves, the deepest first. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21] as const;
/** The A below everything else that is played in town, so that they go with the music. */
const LOWEST = 110;
/** The three flutes on a kite: the big one, a fifth above it, and the octave; and how loud they are. */
const PIPES = [[1, 1], [1.5, 0.5], [2, 0.34]] as const;
/** So many are heard at once: the nearest. */
const VOICES = 3;

export const pitchOf = (note: number): number => LOWEST * 2 ** (SCALE[Math.max(0, Math.min(SCALE.length - 1, note))] / 12);

interface Voice {
  id: number | undefined;
  tones: OscillatorNode[];
  /** Air that hisses past the mouths of the pipes, tuned with them. */
  reeds: BiquadFilterNode[];
  out: GainNode;
  pan: StereoPannerNode;
  far: BiquadFilterNode;
}

/** The flutes of the river villages high up in the wind: three pipes that hum as the air comes and goes. */
export class FluteSound {
  private voices: Voice[] = [];
  /** How loud it is at the ear, 0..1. */
  loud = 0;

  constructor(private readonly c: AudioContext, private readonly to: AudioNode, private readonly noise: AudioBuffer) {}

  frame(list: readonly Singer[], ear: Vec, right: { x: number; z: number }): void {
    const { c } = this;
    const t = c.currentTime;
    const near = list
      .map((s) => ({ s, d: Math.hypot(s.p.x - ear.x, s.p.y - ear.y, s.p.z - ear.z) }))
      .filter((x) => x.d < REACH && x.s.air > WAKES)
      .sort((a, b) => a.d - b.d)
      .slice(0, VOICES);
    this.loud = 0;
    if (!near.length && !this.voices.length) return;
    while (this.voices.length < Math.min(VOICES, near.length)) this.voices.push(this.make());
    // One that is already heard keeps its voice, so that nothing jumps.
    const free = this.voices.filter((v) => !near.some((n) => n.s.id === v.id));
    for (const v of free) {
      v.out.gain.setTargetAtTime(0, t, 0.25);
      v.id = undefined;
    }
    for (const { s, d } of near) {
      let v = this.voices.find((x) => x.id === s.id);
      const fresh = !v;
      if (!v) {
        v = free.pop();
        if (!v) continue;
        v.id = s.id;
      }
      const blow = Math.max(0, Math.min(1, (s.air - WAKES) / (FULL - WAKES)));
      const k = (1 - d / REACH) ** 1.6 * (0.25 + 0.75 * blow);
      this.loud = Math.max(this.loud, k);
      // More wind drives the note up a little; it slides to a new one as line is let out.
      const f = pitchOf(s.note) * (1 + 0.012 * blow + 0.004 * Math.sin(t * 0.9 + s.id));
      PIPES.forEach(([up], i) => {
        for (const p of [v!.tones[i].frequency, v!.reeds[i].frequency]) {
          if (fresh) p.setValueAtTime(f * up, t);
          else p.setTargetAtTime(f * up, t, 0.18);
        }
      });
      const [dx, dz] = [s.p.x - ear.x, s.p.z - ear.z];
      v.pan.pan.setTargetAtTime((0.75 * (dx * right.x + dz * right.z)) / Math.max(12, Math.hypot(dx, dz)), t, 0.1);
      v.far.frequency.setTargetAtTime(3200 - 2300 * (d / REACH), t, 0.2);
      v.out.gain.setTargetAtTime(0.048 * k, t, 0.3);
    }
  }

  private make(): Voice {
    const { c } = this;
    const out = c.createGain();
    out.gain.value = 0;
    const far = c.createBiquadFilter();
    far.type = 'lowpass';
    const pan = c.createStereoPanner();
    out.connect(far).connect(pan).connect(this.to);
    const air = c.createBufferSource();
    air.buffer = this.noise;
    air.loop = true;
    air.start(0, Math.random());
    const tones: OscillatorNode[] = [];
    const reeds: BiquadFilterNode[] = [];
    PIPES.forEach(([, loud], i) => {
      const o = c.createOscillator();
      o.type = i ? 'sine' : 'triangle';
      // Never quite the same distance from each other: that is the shimmer of real ones.
      o.detune.value = (Math.random() - 0.5) * 14;
      const g = c.createGain();
      g.gain.value = loud;
      const slow = c.createOscillator();
      slow.frequency.value = 0.7 + i * 0.43 + Math.random() * 0.3;
      const deep = c.createGain();
      deep.gain.value = loud * 0.32;
      slow.connect(deep).connect(g.gain);
      o.connect(g).connect(out);
      const reed = c.createBiquadFilter();
      reed.type = 'bandpass';
      reed.Q.value = 14;
      const breath = c.createGain();
      breath.gain.value = loud * 2.2;
      air.connect(reed).connect(breath).connect(out);
      o.start();
      slow.start();
      tones.push(o);
      reeds.push(reed);
    });
    return { id: undefined, tones, reeds, out, pan, far };
  }
}
