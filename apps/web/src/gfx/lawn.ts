import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { Scene } from '@babylonjs/core/scene';
import { BUILDINGS, CELL, coldness, fireness, MAP, MAP_D, MAP_W, noise2, qYaw, SKY, type Terrain, type Vec } from '@starlight/sim';
import { Batch, type Model } from './kit';
import { breathe, type Air } from './air';
import type { Surfaces } from './bake';
import { GRASS, WIDE } from './ground';
import { NOISE, SURFACES } from './material';
import type { Sight } from './sight';

/** Blade height before scaling, metres. */
const TALL = 0.3;

class LawnPlugin extends MaterialPluginBase {
  eye: Vec = { x: 0, y: 0, z: 0 };
  time = 0;
  constructor(m: PBRMaterial, private readonly range: number, private readonly surf: Surfaces) {
    super(m, 'Lawn', 200, { LAWN: false });
    this._enable(true);
  }
  getClassName(): string {
    return 'LawnPlugin';
  }
  prepareDefines(d: Record<string, unknown>): void {
    d.LAWN = true;
  }
  getSamplers(s: string[]): void {
    s.push('surfA');
  }
  getUniforms(): { ubo: { name: string; size: number; type: string }[]; vertex: string } {
    return { ubo: [{ name: 'lawnEye', size: 4, type: 'vec4' }, { name: 'lawnTime', size: 4, type: 'vec4' }], vertex: 'uniform vec4 lawnEye;uniform vec4 lawnTime;' };
  }
  bindForSubMesh(u: UniformBuffer): void {
    u.setTexture('surfA', this.surf.a);
    u.updateFloat4('lawnEye', this.eye.x, this.eye.y, this.eye.z, this.range);
    u.updateFloat4('lawnTime', this.time, 0, 0, 0);
  }
  getCustomCode(type: string): Record<string, string> | null {
    if (type === 'vertex')
      return {
        CUSTOM_VERTEX_DEFINITIONS: `varying vec3 vG;${SURFACES}${NOISE}${WIDE}`,
        // Blades shrink into the ground at the edge of the lawn, sway, and duck in front of the eye. Only a few dry ones look out of the snow.
        CUSTOM_VERTEX_UPDATE_WORLDPOS: `
vec3 w=finalWorld[3].xyz;float tip=position.y/${TALL.toFixed(2)};
float grow=(1.-smoothstep(lawnEye.w*.62,lawnEye.w*.98,distance(w.xz,lawnEye.xz)))*smoothstep(.5,1.5,distance(w,lawnEye.xyz))*(1.-smoothstep(.2,.9,airWet.y)*mix(.45,1.,step(.3,fract(sin(dot(floor(w.xz*4.),vec2(12.99,78.23)))*43758.5))));
worldPos.xyz=w+(worldPos.xyz-w)*vec3(1.,grow,1.);
float gust=sin(lawnTime.x*1.7+w.x*.35+w.z*.22)+.5*sin(lawnTime.x*3.1+w.x*.9-w.z*.6)+airWet.z*(1.4+1.2*sin(lawnTime.x*4.3+w.x*.5+w.z*.31));
worldPos.xz+=vec2(.05,.03)*gust*tip*tip*grow*(1.+airWet.z);vPositionW=worldPos.xyz;
${GRASS}
vG=grass*mix(.8,1.55,tip*tip)*(.88+.24*kh(w));vG=mix(vG,vec3(.56,.44,.26)*(.75+.5*tip),smoothstep(.1,.7,airWet.y));vG*=1.-.3*airWet.x;`,
      };
    return { CUSTOM_FRAGMENT_DEFINITIONS: 'varying vec3 vG;', CUSTOM_FRAGMENT_UPDATE_ALBEDO: 'surfaceAlbedo=vG;', CUSTOM_FRAGMENT_MAIN_END: 'gl_FragColor.a=2.-(2.-gl_FragColor.a)*.35;' };
  }
}

/** One tuft: thin blades, lit like the ground below them. */
function tuft(blades: number): Model {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < blades; i++) {
    const a = i * 2.4;
    const r = 0.05 + 0.13 * Math.sqrt((i + 0.5) / blades);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const turn = a * 1.7;
    const wx = Math.cos(turn) * 0.016;
    const wz = Math.sin(turn) * 0.016;
    const h = TALL * (0.6 + 0.4 * Math.abs(Math.sin(i * 1.9)));
    const lx = Math.cos(a) * 0.09;
    const lz = Math.sin(a) * 0.09;
    const o = pos.length / 3;
    pos.push(x - wx, 0, z - wz, x + wx, 0, z + wz, x - wx * 0.8 + lx * 0.3, h * 0.55, z - wz * 0.8 + lz * 0.3, x + wx * 0.8 + lx * 0.3, h * 0.55, z + wz * 0.8 + lz * 0.3, x + lx, h, z + lz);
    idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4);
  }
  const n = pos.length / 3;
  const nor = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) nor[i * 3 + 1] = 1;
  return { name: 'lawn', pos: Float32Array.from(pos), nor, col: new Float32Array(n * 3), surf: new Float32Array(n * 4), idx: Uint16Array.from(idx), size: TALL };
}

const POOLS = BUILDINGS.filter((b) => b.kind === 'pool');
/** Whether grass grows here on the sky island: not in the springs, nor in the brooks that run from them over the edge. */
const cloudLawn = (x: number, z: number): boolean => Math.hypot(x - SKY.x, z - SKY.z) < SKY.r - 0.9 && !POOLS.some((p) => Math.hypot(x - p.x, z - p.z) < 2.8 || (Math.abs(z - p.z) < 0.95 && Math.abs(x - SKY.x) > Math.abs(p.x - SKY.x)));
const UNKNOWN = -999;
const NONE = -998;

/** Thick grass around the player, refilled as they walk. Ground under buildings stays bare. */
export class Lawn {
  private readonly batch: Batch;
  private readonly plugin: LawnPlugin;
  private readonly w = Math.ceil(MAP_W / CELL);
  private readonly d = Math.ceil(MAP_D / CELL);
  private readonly ground: Float32Array;
  private at = { x: 1e9, z: 1e9, up: false };

  constructor(scene: Scene, sight: Sight, private readonly t: Terrain, private readonly range: number, private readonly every: number, air: Air, surf: Surfaces, private readonly free: (x: number, z: number) => boolean) {
    const m = new PBRMaterial('lawn', scene);
    m.metallic = 0;
    m.roughness = 0.9;
    m.specularIntensity = 0.3;
    m.maxSimultaneousLights = 2;
    // Each blade is seen from both sides.
    m.backFaceCulling = false;
    this.plugin = new LawnPlugin(m, range, surf);
    breathe(m, air);
    this.batch = new Batch(scene, tuft(7), m, true).within(sight, false, true);
    this.ground = new Float32Array(this.w * this.d).fill(UNKNOWN);
  }

  private height(i: number, j: number): number {
    if (i < 0 || j < 0 || i >= this.w || j >= this.d) return NONE;
    const k = j * this.w + i;
    let y = this.ground[k];
    if (y !== UNKNOWN) return y;
    const x = MAP.x0 + (i + 0.5) * CELL;
    const z = MAP.z0 + (j + 0.5) * CELL;
    y = this.t.at(x, z);
    const bare = y < 1.75 || this.t.slope(x, z) > 0.62 || coldness(x, z) > 0.12 || fireness(x, z) > 0.12 || Math.hypot(x - 128, z - 72) < 45 || (y > 23 && Math.hypot(x - 24, z + 62) < 13.6) || !this.free(x, z);
    return (this.ground[k] = bare ? NONE : y);
  }

  /** `changed` asks for a refill even when the eye has not moved. */
  update(eye: Vec, time: number, changed: boolean, covered: (x: number, z: number) => boolean): void {
    this.plugin.eye = eye;
    this.plugin.time = time;
    // Whoever is up there sees the meadow of the sky island, not the one below it.
    const up = eye.y > SKY.h - 4 && Math.hypot(eye.x - SKY.x, eye.z - SKY.z) < SKY.r + this.range;
    const b = this.batch;
    if (!changed && up === this.at.up && Math.hypot(eye.x - this.at.x, eye.z - this.at.z) < 2) return b.sort();
    this.at = { x: eye.x, z: eye.z, up };
    b.begin();
    const R = this.range + 2;
    const i0 = Math.floor((eye.x - R - MAP.x0) / CELL);
    const j0 = Math.floor((eye.z - R - MAP.z0) / CELL);
    const n = Math.ceil((R * 2) / CELL);
    for (let j = j0; j <= j0 + n; j++)
      for (let i = i0; i <= i0 + n; i++) {
        const h = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 0;
        if (h % 100 >= this.every * 100) continue;
        const x = MAP.x0 + (i + 0.2 + 0.6 * (((h >>> 7) & 255) / 255)) * CELL;
        const z = MAP.z0 + (j + 0.2 + 0.6 * (((h >>> 15) & 255) / 255)) * CELL;
        if (Math.hypot(x - eye.x, z - eye.z) > R) continue;
        const y = !up ? this.height(i, j) : cloudLawn(x, z) && this.free(x, z) ? SKY.h : NONE;
        if (y === NONE || covered(x, z)) continue;
        const s = 0.75 + 0.5 * noise2(x * 0.16, z * 0.16, 5) + 0.35 * (((h >>> 3) & 63) / 63);
        if (s < 0.45) continue;
        b.add({ x, y: (up ? y : this.t.at(x, z)) - 0.02, z }, qYaw(h % 7), 1.15, s, 1.15);
      }
    b.end();
    b.sort();
  }
}
