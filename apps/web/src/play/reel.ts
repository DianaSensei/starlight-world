import type { ConView, Mirror } from '@starlight/net';
import { clamp, ROPE_BREAK, type End, type Vec } from '@starlight/sim';
import { endPoint, ranOver, viaPoint } from '../view/ropes';

/** Rope that runs between two knocks of a wheel with five spokes, and between two clicks of a winch's ratchet, metres. */
const SPOKE = 0.176;
const TOOTH = 0.085;
/** How far away wheels, winches and creaking ropes are heard, metres. */
const WHEEL = 24;
const WINCH = 46;
const ROPE = 26;
/** Share of the pull that tears a rope from which on it creaks, and a rise of it in one step that makes it creak once. */
const CREAKS = 0.3;
const TAUT = 0.05;
/** Speed at which a winch sounds as fast as it can, m/s. */
const FAST = 1.5;

/** Something that rope runs over: how far and how fast, evenly, although the news comes in steps. */
export class Run {
  v = 0;
  /** Spokes or teeth that have come past. */
  n = 0;
  private from: number;

  constructor(
    private s: number,
    private readonly step: number,
  ) {
    this.from = s;
  }
  /** Goes on to `s`. True when the next spoke or tooth has come past; one that only trembles back and forth stays silent. */
  to(s: number, dt: number): boolean {
    const gap = s - this.s;
    if (Math.abs(gap) > 1.5) {
      this.s = this.from = s;
      this.v = 0;
      return false;
    }
    const d = gap * (1 - Math.exp(-14 * dt));
    this.s += d;
    this.v += (d / Math.max(dt, 1e-3) - this.v) * (1 - Math.exp(-10 * dt));
    const gone = this.s - this.from;
    if (Math.abs(gone) < this.step) return false;
    this.from = this.s - (gone % this.step);
    this.n++;
    return true;
  }
}

/** What makes the short sounds. */
export interface Voice {
  from(side: number, f: () => void): void;
  /** Everything `f` sounds comes from a place in the round, also from behind. */
  around(at: Vec, f: () => void): void;
  tone(f: number, dur: number, vol: number, type?: OscillatorType, to?: number, when?: number): void;
  hiss(freq: number, dur: number, vol: number, type?: BiquadFilterType, to?: number, when?: number): void;
}

/** Ropes at work: wheels that knock and squeak, winches that hum, click and brake, and ropes that creak before they tear. */
export class ReelSound {
  private readonly runs = new Map<number, Run>();
  private readonly ropes = new Map<number, { share: number; next: number }>();
  private readonly motor: { g: GainNode; o: OscillatorNode; p: OscillatorNode; pan: StereoPannerNode };
  private readonly brake: GainNode;

  constructor(
    private readonly c: AudioContext,
    out: AudioNode,
    noise: AudioBuffer,
    private readonly voice: Voice,
  ) {
    const pan = c.createStereoPanner();
    pan.connect(out);
    const g = c.createGain();
    g.gain.value = 0;
    const low = c.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 640;
    const o = c.createOscillator();
    const p = c.createOscillator();
    o.type = 'sawtooth';
    p.type = 'square';
    o.connect(low);
    p.connect(low);
    low.connect(g).connect(pan);
    o.start();
    p.start();
    this.motor = { g, o, p, pan };
    const s = c.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    const band = c.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1500;
    band.Q.value = 1.4;
    this.brake = c.createGain();
    this.brake.gain.value = 0;
    s.connect(band).connect(this.brake).connect(pan);
    s.start();
  }

  frame(m: Mirror, ear: Vec, right: { x: number; z: number }, dt: number): void {
    const near = (p: Vec, reach: number): number => Math.max(0, 1 - Math.hypot(p.x - ear.x, p.y - ear.y, p.z - ear.z) / reach) ** 1.5;
    const side = (p: Vec): number => {
      const [dx, dz] = [p.x - ear.x, p.z - ear.z];
      return 0.7 * ((dx * right.x + dz * right.z) / Math.max(4, Math.hypot(dx, dz)));
    };
    const heard = new Set<number>();
    const run = (id: number, s: number, step: number): Run => {
      heard.add(id);
      let r = this.runs.get(id);
      if (!r) this.runs.set(id, (r = new Run(s, step)));
      return r;
    };
    let best = { loud: 0, side: 0, v: 0, up: false, share: 0 };
    for (const id of this.ropes.keys()) if (!m.ropes.has(id)) this.ropes.delete(id);
    for (const r of m.ropes.values()) {
      // The line of a kite tells its pull in percent and makes no sound of its own.
      if (r.line) continue;
      const share = (r.load * 9.81) / ROPE_BREAK;
      for (const via of r.via ?? []) {
        const p = viaPoint(m, via);
        const v = p ? near(p, WHEEL) : 0;
        if (!v) continue;
        const s = ranOver(m, r, via);
        const wheel = run(via[1], s, SPOKE);
        if (wheel.to(s, dt)) this.voice.from(side(p!), () => this.knock(via[1], wheel, v, share));
      }
      for (const e of [r.a, r.b]) {
        const c = winchOf(m, e);
        const p = c && endPoint(m, e!);
        const v = p ? near(p, WINCH) : 0;
        if (!v) continue;
        const { id } = e as { id: number };
        const want = c!.served < 0.05 ? 0 : (c!.effort.get(id) ?? 0);
        const drum = run(id, -r.len, TOOTH);
        if (drum.to(-r.len, dt) && drum.v > 0 && want > 0) this.voice.from(side(p!), () => this.click(v, drum.n));
        const loud = v * Math.max(Math.abs(want), Math.min(1, Math.abs(drum.v) * 2));
        if (loud > best.loud) best = { loud, side: side(p!), v: Math.abs(drum.v), up: want > 0, share };
      }
      this.strain(r.id, share, () => {
        const ends = [r.a, r.b].flatMap((e) => (e && endPoint(m, e)) ?? []);
        const p = ends.reduce<Vec | undefined>((a, b) => (a && near(a, ROPE) > near(b, ROPE) ? a : b), undefined);
        return p && { v: near(p, ROPE), side: side(p) };
      });
    }
    for (const id of this.runs.keys()) if (!heard.has(id)) this.runs.delete(id);
    this.hum(best);
  }

  /** The motor of the winch that is heard best: high when it runs, deep and shaking when the load is too much for it. */
  private hum(w: { loud: number; side: number; v: number; up: boolean; share: number }): void {
    const t = this.c.currentTime;
    const { g, o, p, pan } = this.motor;
    const fast = clamp(w.v / FAST, 0, 1);
    const stuck = w.up && w.v < 0.06 ? 1 : 0;
    const f = w.up ? 52 + 66 * fast : 40 + 22 * fast;
    const shake = stuck ? 0.75 + 0.25 * Math.sin(t * 31) : 1;
    g.gain.setTargetAtTime(w.loud * (w.up ? 0.034 + 0.1 * Math.min(0.3, w.share) : 0.016) * shake, t, stuck ? 0.02 : 0.09);
    o.frequency.setTargetAtTime(f, t, 0.14);
    p.frequency.setTargetAtTime(f * 2.01, t, 0.14);
    pan.pan.setTargetAtTime(w.side, t, 0.12);
    this.brake.gain.setTargetAtTime(w.up ? 0 : w.loud * fast * (0.05 + 0.3 * Math.min(0.3, w.share)), t, 0.08);
  }
  /** Wood on an axle, and once a turn the axle squeaks under its load. Every wheel has its own voice. */
  private knock(id: number, r: Run, v: number, share: number): void {
    const own = 1 + ((id * 7) % 9) * 0.035;
    const k = v * Math.min(1, 0.35 + Math.abs(r.v)) * (0.6 + Math.min(1, share * 3) * 0.4);
    this.voice.tone(430 * own, 0.05, 0.15 * k, 'triangle', 250 * own);
    this.voice.hiss(2300 * own, 0.022, 0.12 * k, 'bandpass', 1200);
    if (r.n % 5 || share < 0.04) return;
    const f = (r.v > 0 ? 1480 : 1300) * own;
    this.voice.tone(f, 0.13, 0.014 * k, 'triangle', f * 1.22);
    this.voice.tone(f * 1.2, 0.1, 0.01 * k, 'triangle', f * 0.98, 0.12);
  }
  private click(v: number, n: number): void {
    const f = n % 2 ? 2050 : 1880;
    this.voice.tone(f, 0.016, 0.03 * v, 'square', f * 0.6);
    this.voice.hiss(4200, 0.012, 0.09 * v, 'bandpass', 2600);
  }

  /** A rope creaks when it takes up a load, and more and more, and higher, the nearer it is to tearing. */
  private strain(id: number, share: number, where: () => { v: number; side: number } | undefined): void {
    const t = this.c.currentTime;
    const was = this.ropes.get(id) ?? { share, next: 0 };
    const took = share - was.share > TAUT;
    const k = clamp((share - CREAKS) / (0.95 - CREAKS), 0, 1);
    const creaks = share > CREAKS && t > was.next;
    this.ropes.set(id, { share, next: creaks ? t + (1.7 - 1.52 * k) * (0.6 + Math.random() * 0.8) : was.next });
    const at = took || creaks ? where() : undefined;
    if (at && at.v > 0.01) this.voice.from(at.side, () => this.creak(at.v * (0.45 + 0.55 * k), k));
  }
  /** Fibres that hold and slip in turn: a low rattle in a narrow band. */
  private creak(v: number, k: number): void {
    const f = 1 + Math.random() * 0.5;
    this.voice.tone((115 + 80 * k) * f, 0.12 + Math.random() * 0.14, 0.12 * v, 'sawtooth', (160 + 190 * k) * f);
    this.voice.hiss((700 + 900 * k) * f, 0.16, 0.34 * v, 'bandpass', (1100 + 1500 * k) * f);
    if (k > 0.5) this.voice.hiss(5200, 0.014, 0.4 * v, 'highpass', 3800);
  }
}

function winchOf(m: Mirror, e: End | undefined): ConView | undefined {
  const c = e?.k === 'part' ? m.cons.get(e.c) : undefined;
  return c?.byId.get((e as { id: number }).id)?.kind === 'winch' ? c : undefined;
}
