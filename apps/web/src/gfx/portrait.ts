import { add as plus, addScaled, CELL, dist, isWheel, partRot, QID, qMul, rotate, scale, sub, v3, type Blueprint, type PartKind, type Quat, type Vec } from '@starlight/sim';
import { aim } from '../view/aim';
import { dress, grows } from '../view/blocks';
import { Gears } from '../view/gear';
import { fittings, SHELL } from '../view/pieces';
import { PAINT_RGB, type Model } from './kit';

/** Size of a picture on screen, px. It is painted at twice that. */
export const PIC = { w: 288, h: 168 } as const;
/** Where the light comes from. */
const LIGHT = v3(0.4, 0.82, 0.41);
/** From the machine to the eye: the front of a machine points along +x. */
const VIEW = v3(0.72, 0.5, 0.84);
const FOV = 0.42;
/** How much light a part takes from what is behind it. */
const THIN = new Set<PartKind>(['bamboo', 'bell', 'lamp', 'seat', 'fan', 'prop', 'clamp', 'eye', 'lever', 'glass', 'turbine', 'wedge', 'sail', 'rudder', 'pulley']);

const VERT = `#version 300 es
layout(location=0) in vec3 at;layout(location=1) in vec3 nor;layout(location=2) in vec3 col;layout(location=3) in vec4 surf;layout(location=4) in vec2 seen;layout(location=5) in vec3 own;
uniform mat4 cam;out vec3 w;out vec3 n;out vec3 c;out vec4 s;out vec2 k;out vec3 o;
void main(){w=at;n=nor;c=col;s=surf;k=seen;o=own;gl_Position=cam*vec4(at,1.);}`;
const FRAG = `#version 300 es
precision highp float;in vec3 w;in vec3 n;in vec3 c;in vec4 s;in vec2 k;in vec3 o;uniform vec3 eye;uniform vec3 light;uniform float veil;out vec4 px;
float h1(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x);vec3 f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){if(s.x>1.5){float a=1.-k.x*k.y;px=vec4(0.,0.,0.,a*.62);return;}
vec3 a=c;if(abs(s.x-.72)<.028){vec3 g=s.x<.71?vec3(2.,26.,26.):s.x<.73?vec3(26.,2.,26.):vec3(26.,26.,2.);a*=.8+.4*vn(o*g);}
vec3 N=normalize(n);vec3 V=normalize(eye-w);if(dot(N,V)<0.)N=-N;vec3 H=normalize(light+V);
float nl=max(dot(N,light),0.)*k.y;float r=clamp(s.x,.08,1.);float p=2./(r*r*r*r+1e-3);float sp=pow(max(dot(N,H),0.),p)*(p+2.)*.05*nl;
vec3 f0=mix(vec3(.04),a,s.y);vec3 up=mix(vec3(.30,.24,.34),vec3(.62,.70,1.),N.y*.5+.5);float face=1.-max(dot(N,V),0.);
vec3 l=a*(1.-.75*s.y)*(vec3(1.,.93,.8)*nl*1.55+up*.62*k.x)+f0*(vec3(1.,.93,.8)*sp+up*k.x*(.35+.9*(1.-r)))+up*pow(face,3.)*.22*k.x+c*s.z*1.1;
l=l/(1.+max(max(l.r,l.g),l.b)*.32);l=pow(l,vec3(1./2.2));float v=veil<1.?max(veil,.12+.5*pow(face,3.)):1.;px=vec4(l*v,v);}`;

interface Solid {
  /** Cells along each edge of the cube that holds the whole machine. */
  m: number;
  grid: Float32Array;
}
/** Which cells are filled. */
function solidOf(b: Blueprint): Solid {
  const m = Math.max(...b.parts.map((p) => Math.max(p.x, p.y, p.z))) + 1;
  const grid = new Float32Array(m ** 3);
  for (const p of b.parts) grid[(p.y * m + p.z) * m + p.x] = isWheel(p.kind) ? 0.5 : THIN.has(p.kind) ? 0.3 : 1;
  return { m, grid };
}
/** How full a place is, metres. */
function full(grid: Float32Array, m: number, x: number, y: number, z: number): number {
  if (x < 0 || y < 0 || z < 0) return 0;
  const i = (x / CELL) | 0;
  const j = (y / CELL) | 0;
  const k = (z / CELL) | 0;
  return i >= m || j >= m || k >= m ? 0 : grid[(j * m + k) * m + i];
}
/** Directions all around, the two places that are looked at along each, and those on the way to the light. Bare numbers in a row: a page of plans asks for them a million times. */
const RAYS = Float64Array.from(Array.from({ length: 26 }, (_, i) => {
  const y = 1 - (i + 0.5) / 13;
  const r = Math.sqrt(1 - y * y);
  return [Math.cos(i * 2.399) * r, y, Math.sin(i * 2.399) * r];
}).flat());
const NEAR = RAYS.map((x) => x * 0.3);
const WIDER = RAYS.map((x) => x * 0.62);
const SUNWARD = ((): Float64Array => {
  const out: number[] = [];
  for (let l = 0.24; l < 3; l += 0.2) out.push(LIGHT.x * l, LIGHT.y * l, LIGHT.z * l);
  return Float64Array.from(out);
})();
/** Open sky and sunlight at a point of a surface, 0..1 each. */
const seen = { sky: 0, sun: 0 };
/** Finds them for a place `p` and the way `n` the surface faces there. */
function sight({ m, grid }: Solid, px: number, py: number, pz: number, nx: number, ny: number, nz: number): void {
  let shut = 0;
  let all = 0;
  let ox = px + nx * 0.04;
  let oy = py + ny * 0.04;
  let oz = pz + nz * 0.04;
  for (let i = 0; i < RAYS.length; i += 3) {
    const d = RAYS[i] * nx + RAYS[i + 1] * ny + RAYS[i + 2] * nz;
    if (d < 0.25) continue;
    all += d * 2;
    shut += d * full(grid, m, ox + NEAR[i], oy + NEAR[i + 1], oz + NEAR[i + 2]);
    shut += d * full(grid, m, ox + WIDER[i], oy + WIDER[i + 1], oz + WIDER[i + 2]);
  }
  let sun = 1;
  ox = px + nx * 0.1;
  oy = py + ny * 0.1;
  oz = pz + nz * 0.1;
  for (let i = 0; i < SUNWARD.length && sun > 0.1; i += 3) sun *= 1 - 0.55 * full(grid, m, ox + SUNWARD[i], oy + SUNWARD[i + 1], oz + SUNWARD[i + 2]);
  seen.sky = 1 - 0.85 * (all ? shut / all : 0);
  seen.sun = sun;
}

/** Length of the model of a rope, metres. */
const PIECE = 0.3;
/** Where the ropes of a drawing run, from knot to wheel to knot. Blocks and drums turn to them. */
function cordsOf(b: Blueprint, gears: Gears): { way: Vec[]; hook: boolean }[] {
  const at = (i: number): { p: Vec; q: Quat } => {
    const p = b.parts[i];
    return { p: v3((p.x + 0.5) * CELL, (p.y + 0.5) * CELL, (p.z + 0.5) * CELL), q: partRot(p.dir, p.yaw) };
  };
  const drum = (i: number | undefined): i is number => i !== undefined && b.parts[i].kind === 'winch';
  return (b.ropes ?? []).map((r) => {
    const via = r.via ?? [];
    const mids = [plus(at(r.a.p).p, r.a.at), ...via.map((i) => at(i).p)];
    const end = r.b && plus(at(r.b.p).p, r.b.at);
    const way = [mids[0]];
    via.forEach((i, k) => {
      const lead = gears.pulley(i, at(i), mids[k], mids[k + 2] ?? end ?? plus(at(i).p, v3(0, -1, 0)), 0, 0, 0);
      way.push(lead.into, lead.out);
    });
    if (end) way.push(end);
    const from = way[way.length - 1];
    if (drum(r.a.p)) way[0] = gears.drum(r.a.p, at(r.a.p), way[1] ?? plus(from, v3(0, -1, 0)), r.len, 0);
    if (r.b && drum(r.b.p)) way[way.length - 1] = gears.drum(r.b.p, at(r.b.p), way[way.length - 2], r.len, 0);
    const left = Math.max(0, r.len - way.slice(1).reduce((sum, p, k) => sum + dist(p, way[k]), 0));
    // What is loose hangs down as far as the floor.
    if (!end) way.push(v3(from.x, Math.max(0.03, from.y - left), from.z));
    else if (left > 0.05) {
      const [q, p] = [way.pop()!, way[way.length - 1]];
      const sag = Math.sqrt(0.375 * (dist(p, q) + left) * left);
      for (let i = 1; i <= 10; i++) way.push(v3(p.x + ((q.x - p.x) * i) / 10, Math.max(0.03, p.y + ((q.y - p.y) * i) / 10 - sag * 0.4 * i * (1 - i / 10)), p.z + ((q.z - p.z) * i) / 10));
    }
    return { way, hook: !end && (via.length > 0 || drum(r.a.p)) };
  });
}

/** Numbers of one corner: place, normal, colour, surface, open sky and sun, place on its own part. */
const WIDE = 18;
/** So long a picture may be worked on in one go, ms, and so many corners between two looks at the clock. The game goes on behind the panel. */
const SLICE = 4;
const CORNERS = 64;

interface Shot {
  pic: HTMLCanvasElement;
  /** Places that asked before it was painted. */
  wait: HTMLCanvasElement[] | null;
}
function blank(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.className = 'pic';
  c.width = PIC.w * 2;
  c.height = PIC.h * 2;
  return c;
}

/** A small photo studio of its own: pictures of machines made from the real models, whatever the hour outside. */
export class Portraits {
  private readonly canvas = document.createElement('canvas');
  private readonly gl: WebGL2RenderingContext;
  private readonly prog: WebGLProgram;
  private readonly done = new Map<string, Shot>();
  private readonly queue: Iterator<void>[] = [];

  constructor(private readonly kit: ReadonlyMap<string, Model>) {
    this.canvas.width = PIC.w * 2;
    this.canvas.height = PIC.h * 2;
    const gl = this.canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
    if (!gl) throw new Error('trình duyệt không có WebGL2');
    this.gl = gl;
    const p = (this.prog = gl.createProgram()!);
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`portrait shader: ${gl.getShaderInfoLog(s)}`);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
  }

  /** A picture of a plan. A new one is painted a moment later, a little of it in each frame. */
  of(b: Blueprint): HTMLCanvasElement {
    const key = JSON.stringify([b.parts.map((p) => [p.kind, p.x, p.y, p.z, p.dir, p.yaw, p.paint]), b.ropes]);
    const c = blank();
    const old = this.done.get(key);
    if (old) {
      if (old.wait) old.wait.push(c);
      else c.getContext('2d')!.drawImage(old.pic, 0, 0);
      return c;
    }
    const one: Shot = { pic: blank(), wait: [c] };
    this.done.set(key, one);
    this.queue.push(this.paint(b, one));
    if (this.queue.length === 1) requestAnimationFrame(this.next);
    return c;
  }
  private readonly next = (): void => {
    const until = performance.now() + SLICE;
    let done: boolean | undefined;
    // One that fails says it is done when it is asked again, and the others get their turn.
    try {
      do done = this.queue[0].next().done;
      while (!done && performance.now() < until);
    } finally {
      if (done) this.queue.shift();
      if (this.queue.length) requestAnimationFrame(this.next);
    }
  };
  private *paint(b: Blueprint, one: Shot): Generator<void, void> {
    yield* this.shoot(b);
    for (const x of [one.pic, ...one.wait!]) x.getContext('2d')!.drawImage(this.canvas, 0, 0);
    one.wait = null;
  }

  /** Whoever goes on with it may stop for the next frame at every step. */
  private *shoot(b: Blueprint): Generator<void, void> {
    const { gl } = this;
    const s = solidOf(b);
    type Thing = { m: Model; p: Vec; q: Quat; paint: readonly number[]; long?: number; size?: number };
    const list: Thing[] = [];
    // Panes and the skin of ice are laid over the rest.
    const thin: Thing[] = [];
    const gears = new Gears();
    for (const { way, hook } of cordsOf(b, gears)) {
      const [rope, claw] = [this.kit.get('l_rope'), this.kit.get('rope.hook')];
      way.slice(1).forEach((to, k) => {
        const d = sub(to, way[k]);
        const l = Math.hypot(d.x, d.y, d.z);
        const n = Math.ceil(l / PIECE);
        for (let i = 0; rope && l > 0.01 && i < n; i++) list.push({ m: rope, p: addScaled(way[k], d, i / n), q: aim(scale(d, 1 / l)), paint: PAINT_RGB[0], long: l / n / PIECE });
      });
      if (hook && claw) list.push({ m: claw, p: way[way.length - 1], q: QID, paint: PAINT_RGB[1] });
    }
    for (const pieces of dress(b.parts.map((p, id) => ({ ...p, id }))).values())
      for (const x of pieces) {
        const m = this.kit.get(x.model);
        if (m && x.model !== 'bamboo.tie') (x.model === 'glass.pane' ? thin : list).push({ m, p: v3(x.p.x + CELL / 2, x.p.y + CELL / 2, x.p.z + CELL / 2), q: x.q, paint: x.tint });
      }
    for (const [i, p] of b.parts.entries()) {
      if (grows(p.kind)) continue;
      const at = v3((p.x + 0.5) * CELL, (p.y + 0.5) * CELL, (p.z + 0.5) * CELL);
      const q = partRot(p.dir, p.yaw);
      const paint = PAINT_RGB[p.paint] ?? PAINT_RGB[0];
      const add = (name: string, o = v3(), turn = QID, size = 1, long = 1): void => {
        const m = this.kit.get(name);
        if (m) (name === SHELL[p.kind] ? thin : list).push({ m, p: plus(at, rotate(q, o)), q: qMul(q, turn), paint, size, long });
      };
      add(p.kind);
      if (SHELL[p.kind]) add(SHELL[p.kind]!);
      // A block with a rope over it turns to where the rope pulls.
      const pose = gears.poses.get(i);
      for (const f of fittings(this.kit, p.kind, q, p.cfg)) if (p.kind === 'pulley' && pose) add(f.model, pose.p, pose.q);
        else add(f.model, f.p, f.q, f.size, f.long);
      if (p.kind === 'winch' && pose) add('winch.rope');
    }
    const ground = 1600;
    const all = [...list, ...thin];
    const v = new Float32Array((all.reduce((n, x) => n + x.m.pos.length / 3, 0) + ground) * WIDE);
    const idx = new Uint32Array(all.reduce((n, x) => n + x.m.idx.length, 0) + 39 * 39 * 6);
    let n = 0;
    let i = 0;
    const lo = v3(1e9, 1e9, 1e9);
    const hi = v3(-1e9, -1e9, -1e9);
    const mesh = function* ({ m, p, q, paint, long = 1, size = 1 }: Thing): Generator<void, void> {
      const first = n;
      const { pos, nor, col, surf } = m;
      const [r, g, bl] = [paint[0] - 1, paint[1] - 1, paint[2] - 1];
      for (let k = 0; k < pos.length / 3; k++, n++) {
        if (k % CORNERS === 0) yield;
        const [ox, oy, oz] = [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]];
        // The turning of `rotate`, for the place and for the normal, without a new object for each of them.
        const [ax, ay, az] = [ox * size, oy * long * size, oz * size];
        let [tx, ty, tz] = [2 * (q.y * az - q.z * ay), 2 * (q.z * ax - q.x * az), 2 * (q.x * ay - q.y * ax)];
        const x = ax + q.w * tx + q.y * tz - q.z * ty + p.x;
        const y = ay + q.w * ty + q.z * tx - q.x * tz + p.y;
        const z = az + q.w * tz + q.x * ty - q.y * tx + p.z;
        const [bx, by, bz] = [nor[k * 3], nor[k * 3 + 1], nor[k * 3 + 2]];
        [tx, ty, tz] = [2 * (q.y * bz - q.z * by), 2 * (q.z * bx - q.x * bz), 2 * (q.x * by - q.y * bx)];
        const nx = bx + q.w * tx + q.y * tz - q.z * ty;
        const ny = by + q.w * ty + q.z * tx - q.x * tz;
        const nz = bz + q.w * tz + q.x * ty - q.y * tx;
        sight(s, x, y, z, nx, ny, nz);
        const w = surf[k * 4 + 3];
        const o = n * WIDE;
        v[o] = x;
        v[o + 1] = y;
        v[o + 2] = z;
        v[o + 3] = nx;
        v[o + 4] = ny;
        v[o + 5] = nz;
        v[o + 6] = col[k * 3] * (1 + r * w);
        v[o + 7] = col[k * 3 + 1] * (1 + g * w);
        v[o + 8] = col[k * 3 + 2] * (1 + bl * w);
        v[o + 9] = surf[k * 4];
        v[o + 10] = surf[k * 4 + 1];
        v[o + 11] = surf[k * 4 + 2];
        v[o + 12] = w;
        v[o + 13] = seen.sky;
        v[o + 14] = seen.sun;
        v[o + 15] = ox;
        v[o + 16] = oy;
        v[o + 17] = oz;
        lo.x = Math.min(lo.x, x);
        lo.y = Math.min(lo.y, y);
        lo.z = Math.min(lo.z, z);
        hi.x = Math.max(hi.x, x);
        hi.y = Math.max(hi.y, y);
        hi.z = Math.max(hi.z, z);
      }
      for (const x of m.idx) idx[i++] = first + x;
    };
    for (const x of list) yield* mesh(x);
    // The floor only shows the shadow that falls on it.
    const wide = 1.6;
    const g0 = n;
    for (let z = 0; z < 40; z++) {
      yield;
      for (let x = 0; x < 40; x++, n++) {
        const at = v3(lo.x - wide + ((hi.x - lo.x + wide * 2) * x) / 39, lo.y, lo.z - wide + ((hi.z - lo.z + wide * 2) * z) / 39);
        sight(s, at.x, at.y, at.z, 0, 1, 0);
        v.set([at.x, at.y, at.z, 0, 1, 0, 0, 0, 0, 2, 0, 0, 0, seen.sky, 0.45 + 0.55 * seen.sun], n * WIDE);
        if (x < 39 && z < 39) for (const o of [0, 1, 40, 40, 1, 41]) idx[i++] = g0 + z * 40 + x + o;
      }
    }
    const whole = i;
    for (const x of thin) yield* mesh(x);
    yield;
    const { cam, eye } = frameOf(lo, hi);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(this.prog);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.prog, 'cam'), false, cam);
    gl.uniform3f(gl.getUniformLocation(this.prog, 'eye'), eye.x, eye.y, eye.z);
    const l = Math.hypot(LIGHT.x, LIGHT.y, LIGHT.z);
    gl.uniform3f(gl.getUniformLocation(this.prog, 'light'), LIGHT.x / l, LIGHT.y / l, LIGHT.z / l);
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, v, gl.STREAM_DRAW);
    let o = 0;
    for (const [k, size] of [3, 3, 3, 4, 2, 3].entries()) {
      gl.enableVertexAttribArray(k);
      gl.vertexAttribPointer(k, size, gl.FLOAT, false, WIDE * 4, o * 4);
      o += size;
    }
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STREAM_DRAW);
    const veil = gl.getUniformLocation(this.prog, 'veil');
    gl.disable(gl.BLEND);
    gl.uniform1f(veil, 1);
    gl.drawElements(gl.TRIANGLES, whole, gl.UNSIGNED_INT, 0);
    if (i > whole) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.uniform1f(veil, 0.3);
      gl.drawElements(gl.TRIANGLES, i - whole, gl.UNSIGNED_INT, whole * 4);
      gl.depthMask(true);
    }
    gl.deleteBuffer(vb);
    gl.deleteBuffer(ib);
  }
}

/** Moves the camera back along its line of sight until the whole box is in the picture, and centres it. */
function frameOf(lo: Vec, hi: Vec): { cam: Float32Array; eye: Vec } {
  const l = Math.hypot(VIEW.x, VIEW.y, VIEW.z);
  const f = v3(VIEW.x / l, VIEW.y / l, VIEW.z / l);
  const side = Math.hypot(f.x, f.z);
  const r = v3(f.z / side, 0, -f.x / side);
  const u = v3(f.y * r.z - f.z * r.y, f.z * r.x - f.x * r.z, f.x * r.y - f.y * r.x);
  const dot = (a: Vec, b: Vec): number => a.x * b.x + a.y * b.y + a.z * b.z;
  const pts = [lo.x, hi.x].flatMap((x) => [lo.y, hi.y].flatMap((y) => [lo.z, hi.z].map((z) => v3(x, y, z))));
  const ty = Math.tan(FOV / 2);
  const tx = (ty * PIC.w) / PIC.h;
  let c = v3((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, (lo.z + hi.z) / 2);
  let far = 10;
  for (let t = 0; t < 5; t++) {
    const eye = v3(c.x + f.x * far, c.y + f.y * far, c.z + f.z * far);
    const q = pts.map((p) => {
      const d = v3(p.x - eye.x, p.y - eye.y, p.z - eye.z);
      const deep = -dot(d, f);
      return [dot(d, r) / deep / tx, dot(d, u) / deep / ty];
    });
    const [x0, x1, y0, y1] = [Math.min(...q.map((a) => a[0])), Math.max(...q.map((a) => a[0])), Math.min(...q.map((a) => a[1])), Math.max(...q.map((a) => a[1]))];
    const [mx, my] = [((x0 + x1) / 2) * tx * far, ((y0 + y1) / 2) * ty * far];
    c = v3(c.x + r.x * mx + u.x * my, c.y + r.y * mx + u.y * my, c.z + r.z * mx + u.z * my);
    far *= Math.max(x1 - x0, y1 - y0) / 2 / 0.93;
  }
  const eye = v3(c.x + f.x * far, c.y + f.y * far, c.z + f.z * far);
  const [near, end] = [far * 0.2, far * 4];
  const [a, b] = [(end + near) / (near - end), (2 * end * near) / (near - end)];
  const cam = new Float32Array(16);
  [r, u, f].forEach((e, i) => {
    const k = [1 / tx, 1 / ty][i];
    const t = -dot(e, eye);
    [e.x, e.y, e.z, t].forEach((x, j) => {
      if (i < 2) cam[j * 4 + i] = x * k;
      else {
        cam[j * 4 + 2] = x * a + (j === 3 ? b : 0);
        cam[j * 4 + 3] = -x;
      }
    });
  });
  return { cam, eye };
}
