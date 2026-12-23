import { climateAt, fallAt, type Climate, type Vec } from '@starlight/sim';

const FIELDS = ['cloud', 'gale', 'fog', 'thunder', 'wet', 'cover', 'bow'] as const;
type Field = (typeof FIELDS)[number];

/** Season and weather as they are drawn: the values of the rules, eased, so that a jump in time does not cut the picture. */
export class Weather implements Record<Field, number> {
  /** Shares of spring, summer, autumn and winter. */
  readonly season = [1, 0, 0, 0];
  /** Shares of the colours of dusk: gold, coral, violet, crimson. */
  readonly dusk = [0, 1, 0, 0];
  cloud = 0.2;
  gale = 0;
  fog = 0;
  thunder = 0;
  wet = 0;
  cover = 0;
  bow = 0;
  /** What falls around the eye. */
  rain = 0;
  snow = 0;
  /** Light of a stroke of lightning, fading. */
  flash = 0;
  /** Changes in larger steps, for what is costly to follow: the mirrored sky, and which trees have leaves. */
  sign = '';
  private set = false;

  step(c: Climate, eye: Vec, dt: number): void {
    const k = this.set ? 1 - Math.exp(-dt * 1.1) : 1;
    this.set = true;
    for (const f of FIELDS) this[f] += (c[f] - this[f]) * k;
    const { rain, snow } = fallAt(c, eye.x, eye.z);
    this.rain += (rain - this.rain) * k;
    this.snow += (snow - this.snow) * k;
    for (let i = 0; i < 4; i++) {
      this.season[i] += (c.season[i] - this.season[i]) * k;
      this.dusk[i] += (Number(c.dusk === i) - this.dusk[i]) * k;
    }
    this.flash = Math.max(0, this.flash - dt * 3.4);
    this.sign = [this.cloud, this.cover, this.thunder, this.snow, ...this.season, ...this.dusk].map((v) => Math.round(v * 14)).join();
  }
  /** Clouds beyond those of a fair day: 0 open sky, 1 closed. */
  get gloom(): number {
    const x = Math.min(1, Math.max(0, (this.cloud - 0.32) / 0.6));
    return x * x * (3 - 2 * x);
  }
}
/** Weather for pictures taken outside a running town. */
export const fairWeather = (): Weather => {
  const w = new Weather();
  w.step(climateAt(0), { x: 0, y: 0, z: 0 }, 0);
  return w;
};
