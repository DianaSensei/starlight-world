import type { Mirror } from '@starlight/net';
import { BUOYS, carries, strokes, type Hit, type Note, type Terrain, type Toll, type Vec, type WorldEvent } from '@starlight/sim';
import { ZIP } from '../view/pops';
import { Bronze } from './bronze';
import { hall, Music, type Place } from './music';
import { ReelSound } from './reel';
import { StormSound, type Skies } from './storm';
import { DragonSound } from './dragon';
import { FairSound } from './fair';
import { LavaSound } from './lava';
import { LionSound } from './lion';
import { MarchSound } from './march';
import { TugSound } from './heaving';
import { TackleSound } from './tackle';
import { ClaySound } from './clay';
import { FluteSound, type Singer } from './flute';
import { shout, type Shout } from './shout';
import { groundAt, StepSound, type Step } from './steps';
import { TurtleSound } from './turtle';
import { DeepSound, WaterSound, type Wash } from './water';

const PENTA = [0, 2, 4, 7, 9];
const HORN = [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3];
/** How far the small bell on a lantern buoy carries, m. */
const TINKLES = 46;
const hz = (semi: number): number => 220 * Math.pow(2, semi / 12);

/** All sound is made on the spot: no audio files. */
export class Sound {
  private ctx?: AudioContext;
  private music!: GainNode;
  private fx!: GainNode;
  private ears!: BiquadFilterNode;
  private deep!: GainNode;
  private seabed?: DeepSound;
  private noise!: AudioBuffer;
  private seaGain!: GainNode;
  private windGain!: GainNode;
  private hum!: { g: GainNode; o: OscillatorNode; p: OscillatorNode };
  private rumble!: GainNode;
  private tune?: Music;
  private water?: WaterSound;
  private storm?: StormSound;
  private reel?: ReelSound;
  private bronze?: Bronze;
  private flute?: FluteSound;
  private readonly steps = new StepSound(this);
  private readonly turtle = new TurtleSound(this);
  private readonly fair = new FairSound(this);
  private readonly march = new MarchSound(this);
  private readonly lion = new LionSound(this);
  private readonly lava = new LavaSound(this);
  private readonly tug = new TugSound(this, (word, voices, v) => this.say(word, voices, v));
  private readonly clay = new ClaySound(this, (word, voices, v) => this.say(word, voices, v));
  private readonly dragon = new DragonSound(this);
  private readonly tackle = new TackleSound(this);
  private ear: Vec = { x: 0, y: 0, z: 0 };
  /** Direction of the right ear on the ground. */
  private right = { x: 1, z: 0 };
  /** Where new sounds go: straight out, or through the ear that is nearer to them. */
  private to!: AudioNode;
  private birdAt = 0;
  private buoyAt = 0;
  private chirpAt = [0, 0];
  private built = 0;
  private builtAt = -9;
  private levels = { music: 0.5, sound: 0.8 };
  private last = new Map<string, number>();
  private chain = 0;
  /** World time up to which the strokes of the drum have been laid down. */
  private beaten = 0;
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
    // Under water all of it comes through here and loses its bright half.
    this.ears = c.createBiquadFilter();
    this.ears.type = 'lowpass';
    this.ears.frequency.value = 20000;
    this.ears.connect(out);
    this.music.connect(this.ears);
    this.fx.connect(this.ears);
    this.to = this.fx;
    const room = c.createConvolver();
    room.buffer = hall(c, 2.2);
    const wet = (from: AudioNode, k: number): void => {
      const g = c.createGain();
      g.gain.value = k;
      from.connect(g).connect(room);
    };
    wet(this.music, 0.5);
    wet(this.fx, 0.1);
    room.connect(this.ears);
    // What sounds in the water itself stays clear.
    this.deep = c.createGain();
    this.deep.connect(out);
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
    this.rumble = loop(95, 'lowpass');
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
    this.tune = new Music(c, this.music, this.noise);
    this.water = new WaterSound(c, this.fx, this.noise);
    this.storm = new StormSound(c, this.fx, this.noise);
    this.seabed = new DeepSound(c, this.deep, this.noise);
    this.reel = new ReelSound(c, this.fx, this.noise, this);
    this.bronze = new Bronze(c);
    this.flute = new FluteSound(c, this.fx, this.noise);
    this.volume(this.levels.music, this.levels.sound);
  }
  volume(music: number, sound: number): void {
    this.levels = { music, sound };
    if (!this.ctx) return;
    this.music.gain.value = music * 0.95;
    this.fx.gain.value = sound;
    this.deep.gain.value = sound;
  }

  tone(f: number, dur: number, vol: number, type: OscillatorType = 'sine', to = f, when = 0): void {
    // Browsers refuse a curve that leads to silence.
    if (vol < 0.0001) return;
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
    o.connect(g).connect(this.to);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  hiss(freq: number, dur: number, vol: number, type: BiquadFilterType = 'lowpass', to = freq, when = 0): void {
    const c = this.ctx!;
    const t = c.currentTime + when;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.to);
    s.start(t, Math.random());
    s.stop(t + dur);
  }

  /** `power`: how hard nearby machines work, 0..1; `warm`: how much of the year's warm half it is. */
  frame(o: { ear: Vec; yaw: number; place: Place; seaside: number; height: number; power: number; speed: number; night: number; fire: number; cold: number; wash: Wash; breath: number | null; skies: Skies; warm: number; land: Terrain }): void {
    const c = this.ctx;
    this.ear = o.ear;
    this.right = { x: -Math.cos(o.yaw), z: Math.sin(o.yaw) };
    if (!c || c.state !== 'running') return;
    const t = c.currentTime;
    this.seaGain.gain.setTargetAtTime(0.02 + o.seaside * (0.09 + 0.12 * o.skies.gale) * (0.75 + 0.25 * Math.sin(t * 0.6)), t, 0.4);
    this.windGain.gain.setTargetAtTime(Math.min(0.2, o.skies.gale * 0.1 + o.height * 0.0022 + o.speed * 0.0065 + o.cold * 0.03 * (1 + 0.6 * Math.sin(t * 0.37))), t, 0.25);
    this.rumble.gain.setTargetAtTime(o.fire * 0.4 * (0.8 + 0.2 * Math.sin(t * 0.9)), t, 0.6);
    if (o.fire > 0.02 && o.breath === null) this.lava.frame(o.land, o.ear, this.right, t);
    this.hum.g.gain.setTargetAtTime(o.power > 0.02 ? 0.035 + o.power * 0.05 : 0, t, 0.12);
    this.hum.o.frequency.setTargetAtTime(46 + o.power * 90 + o.speed * 3, t, 0.15);
    this.hum.p.frequency.setTargetAtTime(92 + o.power * 182 + o.speed * 6, t, 0.15);
    // Rain and storm silence everything that sings; in the cold the crickets are gone and few birds stay.
    if (Math.max(o.skies.rain, o.skies.snow, o.skies.gale - 0.3) < 0.15) this.life(t, o.place, o.night, o.warm);
    this.storm!.frame(o.skies);
    const under = o.ear.y < 0;
    this.ears.frequency.setTargetAtTime(under ? 620 : 20000, t, under ? 0.05 : 0.09);
    this.seabed!.frame(under, o.breath);
    this.water!.frame(o.ear, this.right, o.wash);
    this.afloat(t, o.skies.gale);
    this.tune!.frame(o.place, o.night, o.speed);
  }

  /** The festival drum somewhere, or nowhere, at this moment of the world's clock. Strokes are laid down a little ahead, so that they come on time. */
  drum(at: Vec | undefined, now: number): void {
    const from = this.beaten;
    this.beaten = Math.max(from, now + 0.12);
    // After a jump of the clock, or a long frame, what was missed stays silent.
    if (from > now + 1) this.beaten = now;
    if (!at || this.ctx?.state !== 'running') return;
    this.drumming(at, (v) => {
      for (const h of strokes(Math.max(from, now - 0.05), this.beaten)) this.stroke(h, v * h.loud, Math.max(0, h.t - now));
    });
  }
  /** A stroke of a player. Their skins are a little higher than Tí's, so that everybody hears their own. */
  beat(at: Vec, rim: boolean): void {
    if (this.ctx?.state === 'running') this.drumming(at, (v) => this.stroke({ kind: rim ? 'cac' : 'tung' }, v, 0, 1.14));
  }
  /** Loud in front of the drum, a thud in the distance from the other end of the market. */
  private drumming(at: Vec, play: (v: number) => void): void {
    const [dx, dz] = [at.x - this.ear.x, at.z - this.ear.z];
    const d = Math.hypot(dx, dz);
    const v = this.near(at, 85) * Math.min(1, 13 / Math.max(13, d)) * (1 - 0.8 * Math.min(1, this.show * 1.4));
    if (v > 0.01) this.from((0.7 * (dx * this.right.x + dz * this.right.z)) / Math.max(4, d), () => play(v));
  }
  private stroke(h: Pick<Hit, 'kind'>, v: number, when: number, up = 1): void {
    if (h.kind === 'cac') {
      this.tone(920, 0.05, 0.16 * v, 'triangle', 610, when);
      this.hiss(2700, 0.035, 0.24 * v, 'bandpass', 1500, when);
      return;
    }
    const f = (h.kind === 'tung' ? 1 : 1.42) * up;
    const long = h.kind === 'tung' ? 0.55 : 0.24;
    this.tone(104 * f, long, 0.36 * v, 'sine', 62 * f, when);
    this.tone(212 * f, long * 0.45, 0.15 * v, 'triangle', 128 * f, when);
    this.hiss(900 * f, 0.05, 0.2 * v, 'lowpass', 220, when);
  }
  /** Pulleys, winches and loaded ropes around the ear of the last frame, the bell of the old turtle, the pole dance, the dragon, kites that sing, and fishing. */
  reels(m: Mirror, dt: number, kites: readonly Singer[]): void {
    if (this.ctx?.state !== 'running') return;
    this.flute!.frame(kites, this.ear, this.right);
    this.reel!.frame(m, this.ear, this.right, dt);
    this.turtle.frame(m, this.ear, this.right, this.ctx.currentTime);
    this.fair.frame(m, this.ear, this.right);
    this.march.frame(m, this.ear, this.right);
    this.lion.frame(m, this.ear, this.right);
    this.tug.frame(m, this.ear, this.right, this.ctx.currentTime);
    this.clay.frame(m, this.ear, this.ctx.currentTime);
    this.dragon.frame(m, this.ear, this.right, this.ctx.currentTime);
    this.tackle.frame(m, this.ear, this.right, this.ctx.currentTime, dt);
    this.music.gain.setTargetAtTime(this.levels.music * 0.95 * (1 - 0.92 * Math.min(1, this.show * 2)), this.ctx.currentTime, 0.5);
  }
  /** Music that belongs to a place or a beast, 0..1: the rest makes way for it. */
  private get show(): number {
    return Math.max(this.fair.loud, this.march.loud, this.lion.loud, this.tug.loud, this.clay.loud, this.dragon.loud);
  }
  /** Runs `f` with every sound it makes coming from one side, -1 left to 1 right. */
  from(side: number, f: () => void): void {
    const p = this.ctx!.createStereoPanner();
    p.pan.value = side;
    p.connect(this.fx);
    this.to = p;
    f();
    this.to = this.fx;
  }
  /** Runs `f` with every sound it makes coming from a place, the way two ears hear it: left or right, before or behind. */
  around(at: Vec, f: () => void): void {
    const c = this.ctx!;
    const [dx, dz] = [at.x - this.ear.x, at.z - this.ear.z];
    const side = dx * this.right.x + dz * this.right.z;
    const ahead = dx * this.right.z - dz * this.right.x;
    const d = Math.max(0.5, Math.hypot(side, ahead));
    const p = new PannerNode(c, { panningModel: 'HRTF', rolloffFactor: 0, positionX: side, positionY: at.y - this.ear.y, positionZ: -Math.sign(ahead || 1) * Math.max(0.3, Math.abs(ahead)) });
    // What is behind the head is duller. That also tells it apart without headphones.
    const dull = c.createBiquadFilter();
    dull.type = 'lowpass';
    dull.frequency.value = 20000 * 0.09 ** Math.max(0, -ahead / d);
    dull.connect(p).connect(this.fx);
    this.to = dull;
    f();
    this.to = this.fx;
  }
  private say(word: Shout, voices: readonly number[], v: number): void {
    if (this.ctx?.state === 'running') shout(this.ctx, this.to, this.noise, word, voices, v);
  }
  /** Birds by day, crickets by night, gulls by the sea. */
  private life(t: number, place: Place, night: number, warm: number): void {
    const green = place === 'home' || place === 'market' || place === 'hill';
    const shore = place === 'village' || place === 'sea';
    if (t > this.birdAt) {
      this.birdAt = t + ((shore ? 5 : 1.8) + Math.random() * (shore ? 9 : 5)) * (1.9 - 0.9 * warm);
      if (night < 0.35 && (green || shore)) this.from(Math.random() * 1.6 - 0.8, () => {
        if (shore) for (let i = 0, n = 2 + Math.floor(Math.random() * 2); i < n; i++) this.tone(1500 - i * 90, 0.34, 0.016, 'triangle', 980 - i * 60, i * 0.4);
        else {
          const f = 2400 + Math.random() * 1700;
          const up = Math.random() < 0.5 ? 1.25 : 0.8;
          const gap = 0.09 + Math.random() * 0.1;
          for (let i = 0, n = 2 + Math.floor(Math.random() * 4); i < n; i++) this.tone(f * (1 + (i % 2) * 0.12), 0.06 + Math.random() * 0.04, 0.02, 'sine', f * up * (1 + (i % 2) * 0.12), i * gap);
        }
      });
    }
    if (night > 0.45 && warm > 0.4 && (green || place === 'village')) this.chirpAt.forEach((at, k) => {
      if (t < at) return;
      this.chirpAt[k] = t + 0.95 + k * 0.38 + Math.random() * 0.5;
      this.from(k ? 0.7 : -0.6, () => {
        for (let i = 0; i < 4; i++) this.tone(4300 + k * 420, 0.028, 0.009, 'sine', 4300 + k * 420, i * 0.052);
      });
    });
  }

  /** One syllable of the paper people: small ones speak high, every letter has its own pitch. */
  babble(at: Vec, colour: number, size: number, letter: number): void {
    if (this.ctx?.state !== 'running') return;
    const v = this.near(at, 14);
    if (v < 0.05) return;
    const f = (300 / size ** 2.2) * (1 + ((colour * 5) % 7) * 0.03) * Math.pow(2, PENTA[letter % 5] / 12);
    this.tone(f * 1.12, 0.075, 0.05 * v, 'triangle', f * (letter % 3 ? 0.94 : 1.1));
    this.tone(f * 2.1, 0.05, 0.012 * v, 'sine', f * 1.9);
  }
  /** Two soft drops: a friend has said something. */
  word(): void {
    if (this.ctx?.state !== 'running') return;
    this.tone(hz(19), 0.12, 0.05);
    this.tone(hz(24), 0.2, 0.045, 'sine', hz(24), 0.075);
  }
  private near(at: Vec, reach = 40): number {
    const d = Math.hypot(at.x - this.ear.x, at.y - this.ear.y, at.z - this.ear.z);
    return Math.max(0, 1 - d / reach) ** 1.5;
  }
  events(list: readonly WorldEvent[]): void {
    if (this.ctx?.state !== 'running') return;
    const now = this.ctx.currentTime;
    for (const e of list) {
      if (e.t === 'bolt') {
        this.rumbleFrom(e.at);
        continue;
      }
      if (e.t === 'beat') {
        this.beat(e.at, e.rim);
        continue;
      }
      if (e.t === 'toll') {
        this.toll(e);
        continue;
      }
      if (e.t === 'whack' || e.t === 'pot' || e.t === 'call') {
        this.clay.event(e, this.ear);
        continue;
      }
      const far = e.t === 'star' ? 420 : e.t === 'boom' || e.t === 'firework' ? 220 : e.t === 'horn' ? 90 : 36;
      const v = this.near(e.at, far);
      // The same sound many times at once is only noise.
      const more = e.t === 'place' && !!e.n;
      if (v < 0.01 || (!more && now - (this.last.get(e.t) ?? -1) < (e.t === 'horn' ? 0 : 0.045))) continue;
      this.last.set(e.t, now);
      const dx = e.at.x - this.ear.x;
      const dz = e.at.z - this.ear.z;
      const side = (dx * this.right.x + dz * this.right.z) / Math.max(4, Math.hypot(dx, dz));
      this.from(side * 0.7, () => this.play(e, v, now));
    }
  }
  /** The swell rings the small bell on the nearest lantern buoy now and then, more often in a storm. */
  private afloat(t: number, gale: number): void {
    if (t < this.buoyAt) return;
    this.buoyAt = t + (3.4 + 4.2 * Math.random()) / (1 + 1.4 * gale);
    const far = BUOYS.map((b) => Math.hypot(b.x - this.ear.x, b.z - this.ear.z));
    const d = Math.min(...far);
    if (d > TINKLES) return;
    const b = BUOYS[far.indexOf(d)];
    const side = ((b.x - this.ear.x) * this.right.x + (b.z - this.ear.z) * this.right.z) / Math.max(4, d);
    this.from(side * 0.7, () => this.bronze?.strike(this.to, -1 - b.no, 7, 0.1 + 0.1 * Math.random(), 0.5 * (1 - d / TINKLES) ** 1.5, 0, false));
  }
  /** The large ones carry across the water, and take their time to get here. */
  private toll(e: Toll): void {
    const [dx, dz] = [e.at.x - this.ear.x, e.at.z - this.ear.z];
    const far = Math.hypot(dx, e.at.y - this.ear.y, dz);
    const v = this.near(e.at, carries(e.note, e.k));
    if (v < 0.01) return;
    const side = (dx * this.right.x + dz * this.right.z) / Math.max(4, Math.hypot(dx, dz));
    this.from(side * 0.7, () => this.bronze?.strike(this.to, e.p, e.note, e.k, v * (e.how === 'wind' ? 0.6 : 1), far / 343, e.how === 'hum'));
  }
  private rumbleFrom(at: Vec): void {
    const [dx, dz] = [at.x - this.ear.x, at.z - this.ear.z];
    const far = Math.hypot(dx, dz);
    this.storm?.thunder(far, (dx * this.right.x + dz * this.right.z) / Math.max(4, far));
  }
  /** Thunder from somewhere behind the clouds. */
  thunder(far: number): void {
    if (this.ctx?.state === 'running') this.storm?.thunder(far, Math.random() * 2 - 1);
  }
  private play(e: WorldEvent, v: number, now: number): void {
    if (this.tackle.event(e, v)) return;
    const r = 0.94 + Math.random() * 0.12;
    switch (e.t) {
      case 'place': {
        // Building without a pause climbs the scale, so a wall is also a little tune.
        // A row laid in one pull runs up it, one note for every other part.
        const wait = (e.n ?? 0) * ZIP;
        if (e.n && (e.n % 2 || e.n > 28)) break;
        this.built = now - this.builtAt < 1.6 ? (this.built + 1) % 15 : 0;
        this.builtAt = now + wait;
        const f = hz(PENTA[this.built % 5] + 12 * Math.floor(this.built / 5));
        if (e.n) {
          this.tone(150 * r, 0.06, 0.14 * v, 'triangle', 90, wait);
          this.tone(f, 0.26, 0.07 * v, 'sine', f, wait);
          break;
        }
        this.hiss(1900 * r, 0.05, 0.3 * v, 'bandpass', 700);
        this.tone(150 * r, 0.08, 0.26 * v, 'triangle', 90);
        this.tone(f, 0.32, 0.11 * v, 'sine');
        this.tone(f * 3.93, 0.08, 0.03 * v, 'sine');
        break;
      }
      case 'deliver': {
        const seq = e.xu ? [0, 4, 7, 12, 16, 19, 24] : [PENTA[(e.n - 1) % 5] + 12 * Math.floor((e.n - 1) / 5)];
        seq.forEach((q, i) => this.tone(hz(q + 12), e.xu ? 0.9 : 0.4, 0.12 * v, 'triangle', hz(q + 12), i * 0.075));
        this.tone(hz(seq[0]), 0.5, 0.12 * v, 'sine');
        this.hiss(900, 0.16, 0.16 * v, 'bandpass', 2600);
        break;
      }
      case 'remove': this.tone(240 * r, 0.12, 0.2 * v, 'triangle', 380); break;
      case 'grab': this.tone(520 * r, 0.09, 0.14 * v, 'sine', 780); break;
      case 'drop': this.tone(300 * r, 0.12, 0.14 * v, 'sine', 170); break;
      case 'tie': this.hiss(700 * r, 0.16, 0.22 * v, 'bandpass', 2100); this.tone(170 * r, 0.09, 0.16 * v, 'triangle', 120); break;
      case 'snap': this.hiss(3600 * r, 0.1, 0.5 * v, 'highpass', 900); this.tone(520 * r, 0.2, 0.26 * v, 'triangle', 70); break;
      case 'wire': this.tone(880 * r, 0.07, 0.1 * v, 'square', 1320); break;
      case 'click': this.tone(1200, 0.035, 0.16 * v, 'square', 700); break;
      case 'mine': this.tone(210 * r, 0.1, 0.3 * v, 'triangle', 120); this.hiss(1800 * r, 0.09, 0.2 * v, 'bandpass'); break;
      case 'start': this.tone(180, 0.3, 0.14 * v, 'sawtooth', 340); break;
      case 'stop': this.tone(300, 0.3, 0.12 * v, 'sawtooth', 130); break;
      case 'jump': this.tone(330 * r, 0.13, 0.09 * v, 'sine', 560); break;
      case 'land': this.hiss(500, 0.12, 0.18 * v); break;
      case 'bounce':
        if (e.k !== undefined) {
          // The stair is a scale; in time with it the fifth above rings along.
          const step = Math.max(0, Math.floor(e.k) - 1);
          const f = hz(PENTA[step % 5] + 12 * Math.floor(step / 5));
          this.tone(f * 0.5, 0.5, 0.2 * v, 'sine', f);
          this.tone(f, 0.9, 0.12 * v, 'triangle', f, 0.03);
          if (e.k % 1) for (const [i, n] of [7, 12].entries()) this.tone(f * 2 ** (n / 12), 0.8, 0.09 * v, 'sine', f * 2 ** (n / 12), 0.05 + i * 0.06);
          this.seabed?.blow(5, v);
          break;
        }
        this.tone(200, 0.24, 0.22 * v, 'sine', 620); break;
      case 'chime':
        for (const [i, n] of [0, 4, 7, 12, 16, 19].slice(0, 3 + e.k * 2).entries()) for (const [f, l, k] of [[1, 2.2, 0.09], [2.76, 1.1, 0.03]] as const) this.tone(hz(12 + 5 * e.k + n) * f, l, k * v, 'sine', hz(12 + 5 * e.k + n) * f, i * 0.07);
        break;
      case 'sap': this.fair.step(e.n, v); break;
      case 'lamp': this.march.lamp(e.k > 0, v); break;
      case 'float': this.march.float(v); break;
      case 'luck': this.lion.event(e, v); break;
      case 'tug': this.tug.event(e, v); break;
      case 'carp':
        // Mouths and tails at the surface, all at once.
        for (let i = 0; i < 9; i++) this.tone(320 + Math.random() * 520, 0.07, 0.11 * v, 'sine', 900 + Math.random() * 500, i * 0.09 + Math.random() * 0.06);
        this.hiss(1300, 0.7, 0.22 * v, 'bandpass', 600);
        break;
      case 'gem':
        for (const [i, n] of [0, 7, 12, 16, 19, 24, 28].entries()) this.tone(hz(12 + n), 1.5, 0.09 * v, 'sine', hz(12 + n), i * 0.06);
        this.hiss(5200, 0.9, 0.07 * v, 'bandpass', 8000);
        break;
      case 'hit': this.hiss(700 * r, 0.1, 0.2 * v); break;
      case 'smash': this.hiss(2600 * r, 0.22, 0.3 * v, 'bandpass', 900); this.tone(150, 0.12, 0.2 * v, 'triangle', 70); break;
      case 'break': this.hiss(1500, 0.3, 0.45 * v, 'bandpass', 300); this.tone(130 * r, 0.22, 0.35 * v, 'sawtooth', 50); break;
      case 'spoil': this.tone(260, 0.4, 0.15 * v, 'sawtooth', 110); break;
      case 'dive':
        this.hiss(900, 0.5, 0.3 * v, 'lowpass', 180);
        this.seabed?.blow(12, v);
        break;
      case 'gasp':
        this.seabed?.blow(22, v);
        this.hiss(1900, 0.5, 0.16 * v, 'bandpass', 3400);
        break;
      case 'pearl':
        for (const [i, n] of [0, 4, 7, 12, 16].entries()) this.tone(hz(24 + n), 0.9, 0.05 * v, 'sine', hz(24 + n), i * 0.075);
        this.seabed?.blow(8, v);
        break;
      case 'bell':
        // A ship's bell: partials that are not quite in tune, the high ones gone first.
        for (const [f, l, k] of [[311, 4.2, 0.13], [622, 3, 0.09], [746, 2.2, 0.06], [932, 1.6, 0.05], [1244, 1, 0.035]] as const) this.tone(f, l, k * v, 'sine', f * 0.997);
        this.hiss(2400, 0.05, 0.12 * v, 'bandpass', 1800);
        break;
      case 'chest':
        this.tone(150, 0.34, 0.12 * v, 'sawtooth', 96);
        for (let i = 0; i < 9; i++) this.tone(hz(31 + [0, 4, 7, 12][i % 4]), 0.14, 0.035 * v, 'triangle', hz(31 + [0, 4, 7, 12][i % 4]), 0.32 + i * 0.055);
        break;
      case 'photo':
        // Mirror up, curtain, mirror down.
        this.hiss(5200, 0.03, 0.3 * v, 'bandpass', 2600);
        this.tone(1900, 0.02, 0.05 * v, 'square', 900);
        setTimeout(() => this.hiss(3600, 0.045, 0.24 * v, 'bandpass', 1500), 85);
        break;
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
      case 'ping': for (const [i, f] of [988, 1319].entries()) this.tone(f, 0.16, 0.12, 'sine', f, i * 0.09); break;
      case 'warp': for (const [i, f] of [523, 659, 784, 1047].entries()) this.tone(f, 0.2, 0.1 * v, 'triangle', f, i * 0.05); break;
      case 'snow': this.hiss(1500 * r, 0.05 + 0.13 * e.k, 0.34 * v * (0.4 + 0.6 * e.k), 'bandpass', 380); if (e.k === 1) this.tone(120 * r, 0.1, 0.22 * v, 'triangle', 60); break;
      case 'steam': this.hiss(4200, 0.8, 0.14 * v, 'highpass', 6500); break;
      case 'boom': this.hiss(900, 1.4, 0.9 * v, 'lowpass', 50); this.tone(90, 0.8, 0.7 * v, 'sine', 28); break;
      case 'horn': this.tone(HORN[e.note & 7], 0.5, 0.2 * v, 'square'); this.tone(HORN[e.note & 7] * 2, 0.4, 0.06 * v, 'sine'); break;
      case 'rocket': this.hiss(900, 1.5, 0.6 * v, 'bandpass', 2400); break;
      case 'firework': this.tone(420, 1.1, 0.1 * v, 'sine', 1900); break;
    }
  }
  /** A coin drops into the box. */
  coin(at: Vec): void {
    if (this.ctx?.state !== 'running') return;
    const v = this.near(at, 40);
    if (v < 0.01) return;
    [1568, 2093].forEach((f, i) => this.tone(f, 0.16, 0.1 * v, 'triangle', f, i * 0.07));
  }
  /** Coins that reach their owner ring one after another. */
  earn(no: number): void {
    if (this.ctx?.state !== 'running') return;
    const f = hz(PENTA[no % 5] + 24 + 12 * Math.floor((no % 10) / 5));
    this.tone(f, 0.14, 0.045, 'triangle');
    this.tone(f * 2.4, 0.07, 0.02, 'sine');
  }
  /** A lantern of a finished order catches fire. */
  lantern(at: Vec, no: number): void {
    if (this.ctx?.state !== 'running') return;
    const v = this.near(at, 70);
    if (v < 0.02) return;
    const f = hz(PENTA[no % 5] + 12 + 12 * Math.floor((no % 10) / 5));
    this.tone(f, 1.1, 0.06 * v, 'sine');
    this.tone(f * 2.76, 0.4, 0.016 * v, 'sine');
    this.hiss(3000, 0.12, 0.05 * v, 'bandpass', 5200);
  }
  /** A foot comes down somewhere near. */
  step(s: Step, land: Terrain, w: { cover: number; wet: number }): void {
    if (this.ctx?.state === 'running' && this.ear.y > 0) this.steps.step(s, groundAt(land, s.at, w.cover, s.on), w.wet, this.ear, this.right);
  }
  bang(at: Vec): void {
    if (this.ctx?.state !== 'running') return;
    const v = this.near(at, 260);
    if (v < 0.01) return;
    this.hiss(1200, 0.9, 0.5 * v, 'lowpass', 90);
    for (let i = 0; i < 5; i++) this.tone(1500 + Math.random() * 1800, 0.12, 0.05 * v, 'square', 900, 0.25 + Math.random() * 0.5);
  }
  note(k: Note['kind']): void {
    if (this.ctx?.state !== 'running') return;
    const seq = k === 'bad' ? [-5, -8] : k === 'good' ? [7, 12] : k === 'info' ? [7] : k === 'found' ? [0, 4, 7, 12, 16] : [0, 4, 7, 12];
    seq.forEach((s, i) => this.tone(hz(s + 12), k === 'bad' ? 0.2 : 0.5, k === 'info' ? 0.05 : 0.13, 'triangle', hz(s + 12), i * (k === 'bad' ? 0.1 : 0.085)));
  }
}
