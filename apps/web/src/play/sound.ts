import type { Note, Vec, WorldEvent } from '@starlight/sim';

const PENTA = [0, 2, 4, 7, 9];
const HORN = [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3];
const hz = (semi: number): number => 220 * Math.pow(2, semi / 12);

/** All sound is made on the spot: no audio files. */
export class Sound {
  private ctx?: AudioContext;
  private music!: GainNode;
  private fx!: GainNode;
  private noise!: AudioBuffer;
  private seaGain!: GainNode;
  private windGain!: GainNode;
  private hum!: { g: GainNode; o: OscillatorNode; p: OscillatorNode };
  private next = 0;
  private beat = 0;
  private step = 5;
  private ear: Vec = { x: 0, y: 0, z: 0 };
  private levels = { music: 0.5, sound: 0.8 };
  private last = new Map<string, number>();
  private night = 0;
  private chain = 0;
  private chainAt = -9;

  /** Browsers only allow sound after a click. */
  start(): void {
    if (this.ctx) return void this.ctx.resume();
    const c = (this.ctx = new AudioContext());
    const out = c.createDynamicsCompressor();
    out.threshold.value = -14;
    out.connect(c.destination);
    this.music = c.createGain();
    this.fx = c.createGain();
    this.music.connect(out);
    this.fx.connect(out);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (freq: number, type: BiquadFilterType): GainNode => {
      const s = c.createBufferSource();
      s.buffer = this.noise;
      s.loop = true;
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = 0.6;
      const g = c.createGain();
      g.gain.value = 0;
      s.connect(f).connect(g).connect(this.fx);
      s.start();
      return g;
    };
    this.seaGain = loop(420, 'lowpass');
    this.windGain = loop(700, 'bandpass');
    const g = c.createGain();
    g.gain.value = 0;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    const o = c.createOscillator();
    const p = c.createOscillator();
    o.type = 'sawtooth';
    p.type = 'triangle';
    o.connect(lp);
    p.connect(lp);
    lp.connect(g).connect(this.fx);
    o.start();
    p.start();
    this.hum = { g, o, p };
    this.next = c.currentTime + 0.3;
    this.volume(this.levels.music, this.levels.sound);
  }
  volume(music: number, sound: number): void {
    this.levels = { music, sound };
    if (!this.ctx) return;
    this.music.gain.value = music * 0.5;
    this.fx.gain.value = sound;
  }

  private tone(f: number, dur: number, vol: number, type: OscillatorType = 'sine', to = f, when = 0, out: AudioNode = this.fx): void {
    const c = this.ctx!;
    const t = c.currentTime + when;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  private hiss(freq: number, dur: number, vol: number, type: BiquadFilterType = 'lowpass', to = freq): void {
    const c = this.ctx!;
    const t = c.currentTime;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.fx);
    s.start(t, Math.random());
    s.stop(t + dur);
  }

  /** `power`: how hard nearby machines work, 0..1. */
  frame(ear: Vec, seaside: number, height: number, power: number, speed: number, night: number): void {
    const c = this.ctx;
    this.ear = ear;
    this.night = night;
    if (!c || c.state !== 'running') return;
    const t = c.currentTime;
    this.seaGain.gain.setTargetAtTime(0.02 + seaside * 0.09 * (0.75 + 0.25 * Math.sin(t * 0.6)), t, 0.4);
    this.windGain.gain.setTargetAtTime(Math.min(0.17, height * 0.0022 + speed * 0.0065), t, 0.25);
    this.hum.g.gain.setTargetAtTime(power > 0.02 ? 0.035 + power * 0.05 : 0, t, 0.12);
    this.hum.o.frequency.setTargetAtTime(46 + power * 90 + speed * 3, t, 0.15);
    this.hum.p.frequency.setTargetAtTime(92 + power * 182 + speed * 6, t, 0.15);
    while (this.next < t + 0.25) this.bar();
  }
  /** One eighth note of an endless plucked tune. */
  private bar(): void {
    const at = this.next - this.ctx!.currentTime;
    const n = this.beat++;
    this.next += this.night > 0.5 ? 0.31 : 0.27;
    const root = [0, 0, 5, 7][Math.floor(n / 16) % 4] - 0;
    if (n % 16 === 0) for (const k of [0, 7, 16]) this.tone(hz(root + k - 12), 4.2, 0.035, 'sine', hz(root + k - 12), at, this.music);
    if (n % 8 === 0) this.tone(hz(root - 24), 0.9, 0.12, 'triangle', hz(root - 24), at, this.music);
    const rest = Math.floor(n / 64) % 3 === 2;
    if (rest ? n % 8 !== 0 : Math.random() < (n % 2 ? 0.45 : 0.22)) return;
    this.step = Math.max(0, Math.min(13, this.step + Math.floor(Math.random() * 5) - 2));
    const semi = PENTA[this.step % 5] + 12 * Math.floor(this.step / 5);
    const f = hz(semi + 3);
    // A plucked string: a bright start over a soft body.
    this.tone(f, 1.3, 0.1, 'triangle', f, at, this.music);
    this.tone(f * 2.01, 0.35, 0.045, 'sine', f * 2.01, at, this.music);
    if (n % 16 === 14) this.tone(f * 1.5, 0.9, 0.05, 'triangle', f * 1.5, at + 0.09, this.music);
  }

  private near(at: Vec, reach = 40): number {
    const d = Math.hypot(at.x - this.ear.x, at.y - this.ear.y, at.z - this.ear.z);
    return Math.max(0, 1 - d / reach) ** 1.5;
  }
  events(list: readonly WorldEvent[]): void {
    if (this.ctx?.state !== 'running') return;
    const now = this.ctx.currentTime;
    for (const e of list) {
      const far = e.t === 'star' ? 420 : e.t === 'boom' || e.t === 'firework' ? 220 : e.t === 'horn' ? 90 : 36;
      const v = this.near(e.at, far);
      // The same sound many times at once is only noise.
      if (v < 0.01 || now - (this.last.get(e.t) ?? -1) < (e.t === 'horn' ? 0 : 0.045)) continue;
      this.last.set(e.t, now);
      const r = 0.94 + Math.random() * 0.12;
      switch (e.t) {
        case 'place': this.tone(330 * r, 0.09, 0.22 * v, 'triangle', 190); this.hiss(2400, 0.05, 0.12 * v, 'bandpass'); break;
        case 'remove': this.tone(240 * r, 0.12, 0.2 * v, 'triangle', 380); break;
        case 'grab': this.tone(520 * r, 0.09, 0.14 * v, 'sine', 780); break;
        case 'drop': this.tone(300 * r, 0.12, 0.14 * v, 'sine', 170); break;
        case 'wire': this.tone(880 * r, 0.07, 0.1 * v, 'square', 1320); break;
        case 'click': this.tone(1200, 0.035, 0.16 * v, 'square', 700); break;
        case 'mine': this.tone(210 * r, 0.1, 0.3 * v, 'triangle', 120); this.hiss(1800 * r, 0.09, 0.2 * v, 'bandpass'); break;
        case 'start': this.tone(180, 0.3, 0.14 * v, 'sawtooth', 340); break;
        case 'stop': this.tone(300, 0.3, 0.12 * v, 'sawtooth', 130); break;
        case 'jump': this.tone(330 * r, 0.13, 0.09 * v, 'sine', 560); break;
        case 'land': this.hiss(500, 0.12, 0.18 * v); break;
        case 'bounce': this.tone(200, 0.24, 0.22 * v, 'sine', 620); break;
        case 'hit': this.hiss(700 * r, 0.1, 0.2 * v); break;
        case 'smash': this.hiss(2600 * r, 0.22, 0.3 * v, 'bandpass', 900); this.tone(150, 0.12, 0.2 * v, 'triangle', 70); break;
        case 'break': this.hiss(1500, 0.3, 0.45 * v, 'bandpass', 300); this.tone(130 * r, 0.22, 0.35 * v, 'sawtooth', 50); break;
        case 'spoil': this.tone(260, 0.4, 0.15 * v, 'sawtooth', 110); break;
        case 'splash': this.hiss(1500, 0.5, 0.35 * v, 'lowpass', 300); break;
        case 'puff': this.tone(118 * r, 0.26, 0.24 * v, 'sawtooth', 62); if (e.hot) this.hiss(1300, 0.35, 0.3 * v, 'bandpass', 400); break;
        case 'eat': for (const [i, f] of (e.drink ? [520, 610, 700] : [240, 200, 230]).entries()) this.tone(f * r, 0.07, 0.12 * v, e.drink ? 'sine' : 'triangle', f * 0.8, i * 0.13); break;
        case 'smear': this.hiss(e.mat === 'glue' ? 500 : 2600, 0.16, 0.16 * v, 'bandpass', e.mat === 'glue' ? 260 : 3400); break;
        case 'flame': {
          // Flames caught one after another climb the scale.
          this.chain = now - this.chainAt < 3.2 ? Math.min(this.chain + 1, 11) : 0;
          this.chainAt = now;
          const f = hz(PENTA[this.chain % 5] + 12 * Math.floor(this.chain / 5) + 12);
          for (const [i, k] of [1, 1.5, 2].entries()) this.tone(f * k, 0.5, 0.11 * v, 'triangle', f * k, i * 0.06);
          this.hiss(5200, 0.3, 0.05 * v, 'highpass', 8000);
          break;
        }
        case 'ring': {
          const seq = e.k ? [PENTA[(e.k - 1) % 5] + 12 * Math.floor((e.k - 1) / 5)] : [0, 4, 7, 12, 16, 19];
          seq.forEach((s, i) => this.tone(hz(s + 12), e.k ? 0.35 : 0.6, 0.16 * v, 'triangle', hz(s + 12), i * 0.08));
          this.tone(hz(seq[0] + 24), 0.3, 0.07 * v, 'sine', hz(seq[0] + 24), 0.05);
          this.hiss(1600, 0.25, 0.12 * v, 'bandpass', 4200);
          break;
        }
        case 'star':
          if (e.landed) {
            this.hiss(700, 1.1, 0.9 * v, 'lowpass', 45);
            this.tone(74, 0.9, 0.7 * v, 'sine', 30);
            for (const [i, f] of [0, 4, 7, 11, 14].entries()) this.tone(hz(f + 24), 0.8, 0.08 * v, 'sine', hz(f + 24), 0.15 + i * 0.09);
          } else {
            this.tone(1500, 3.2, 0.13 * v, 'sine', 330);
            this.hiss(5200, 3.2, 0.2 * v, 'bandpass', 700);
          }
          break;
        case 'open': this.hiss(700, 0.22, 0.3 * v, 'bandpass', 2300); this.tone(196, 0.3, 0.1 * v, 'sine', 392); break;
        case 'roll': this.hiss(420, 0.24, 0.3 * v, 'lowpass', 1100); this.tone(150, 0.2, 0.14 * v, 'triangle', 300); break;
        case 'toss': this.tone(420 * r, 0.55, 0.16 * v, 'sine', 1300); this.hiss(1400, 0.2, 0.14 * v, 'bandpass', 2600); break;
        case 'cry':
          if (e.kind === 'hen') for (let i = 0; i < (e.mad ? 5 : 3); i++) this.tone((e.mad ? 880 : 640) * r, 0.07, 0.09 * v, 'square', (e.mad ? 560 : 430) * r, i * (e.mad ? 0.1 : 0.17) + (i === 2 ? 0.05 : 0));
          else if (e.kind === 'duck') for (let i = 0; i < (e.mad ? 4 : 2); i++) this.tone(430 * r, 0.12, 0.09 * v, 'sawtooth', 290 * r, i * 0.17);
          else for (let i = 0; i < (e.mad ? 4 : 2); i++) this.tone((e.mad ? 420 : 150) * r, e.mad ? 0.13 : 0.1, 0.12 * v, 'sawtooth', (e.mad ? 760 : 95) * r, i * 0.15);
          break;
        case 'crow': for (const [f, to, d, at] of [[520, 760, 0.16, 0], [780, 900, 0.2, 0.2], [940, 1010, 0.3, 0.44], [980, 560, 0.55, 0.76]]) this.tone(f, d, 0.13 * v, 'sawtooth', to, at); break;
        case 'dig': this.hiss(900 * r, 0.1, 0.24 * v, 'bandpass', 400); break;
        case 'egg': this.tone(500, 0.12, 0.2 * v, 'sine', 1100); this.tone(900, 0.1, 0.12 * v, 'sine', 1500, 0.1); break;
        case 'jar': for (const [i, f] of [784, 988, 1175, 1568, 1976].entries()) this.tone(f, 0.16, 0.13 * v, 'triangle', f, i * 0.07); break;
        case 'burst': this.hiss(3200, 1.2, 0.5 * v, 'highpass', 1200); this.tone(180, 0.7, 0.25 * v, 'sine', 900); break;
        case 'steam': this.hiss(4200, 0.8, 0.14 * v, 'highpass', 6500); break;
        case 'boom': this.hiss(900, 1.4, 0.9 * v, 'lowpass', 50); this.tone(90, 0.8, 0.7 * v, 'sine', 28); break;
        case 'horn': this.tone(HORN[e.note & 7], 0.5, 0.2 * v, 'square'); this.tone(HORN[e.note & 7] * 2, 0.4, 0.06 * v, 'sine'); break;
        case 'rocket': this.hiss(900, 1.5, 0.6 * v, 'bandpass', 2400); break;
        case 'firework': this.tone(420, 1.1, 0.1 * v, 'sine', 1900); break;
      }
    }
  }
  /** A coin drops into the box. */
  coin(at: Vec): void {
    if (this.ctx?.state !== 'running') return;
    const v = this.near(at, 40);
    if (v < 0.01) return;
    [1568, 2093].forEach((f, i) => this.tone(f, 0.16, 0.1 * v, 'triangle', f, i * 0.07));
  }
  bang(at: Vec): void {
    if (this.ctx?.state !== 'running') return;
    const v = this.near(at, 260);
    this.hiss(1200, 0.9, 0.5 * v, 'lowpass', 90);
    for (let i = 0; i < 5; i++) this.tone(1500 + Math.random() * 1800, 0.12, 0.05 * v, 'square', 900, 0.25 + Math.random() * 0.5);
  }
  note(k: Note['kind']): void {
    if (this.ctx?.state !== 'running') return;
    const seq = k === 'bad' ? [-5, -8] : k === 'good' ? [7, 12] : k === 'info' ? [7] : k === 'found' ? [0, 4, 7, 12, 16] : [0, 4, 7, 12];
    seq.forEach((s, i) => this.tone(hz(s + 12), k === 'bad' ? 0.2 : 0.5, k === 'info' ? 0.05 : 0.13, 'triangle', hz(s + 12), i * (k === 'bad' ? 0.1 : 0.085)));
  }
}
