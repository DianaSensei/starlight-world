import { add as plus, addScaled, AXLE, bellSize, CELL, dist, isWheel, partRot, qAxis, QID, qMul, rotate, scale, sub, v3, type Blueprint, type PartKind, type Quat, type Vec } from '@starlight/sim';
import { aim } from '../view/aim';
import { dress, grows } from '../view/blocks';
import { Gears, idle } from '../view/gear';
import { PAINT_RGB, type Model } from './kit';

/** Size of a picture on screen, px. It is painted at twice that. */
export const PIC = { w: 288, h: 168 } as const;
/** Where the light comes from. */
const LIGHT = v3(0.4, 0.82, 0.41);
/** From the machine to the eye: the front of a machine points along +x. */
const VIEW = v3(0.72, 0.5, 0.84);
const FOV = 0.42;
const X = v3(1, 0, 0);

/** Moving pieces that are models of their own: name, place on the part and turn. */
const PIECES: Partial<Record<PartKind, [model: string, at: Vec, turn?: Quat]>> = {
  belt: ['belt.top', v3()], fan: ['fan.spin', v3()], prop: ['prop.spin', v3()], drill: ['drill.spin', v3()], gyro: ['gyro.spin', v3(0, 0.01, 0)],
  sail: ['sail.cloth', v3(0, 0.64, 0)], rudder: ['rudder.blade', v3()], turbine: ['turbine.spin', v3(0, 0.22, 0.16)], lever: ['lever.arm', v3(0, -0.11, 0), qAxis(X, -0.6)], winch: ['winch.drum', v3()],
};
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
  at(x: number, y: number, z: number): number;
}
/** Which cells are filled, asked by place in metres. */
function solidOf(b: Blueprint): Solid {
  const m = Math.max(...b.parts.map((p) => Math.max(p.x, p.y, p.z))) + 1;
  const grid = new Float32Array(m ** 3);
  for (const p of b.parts) grid[(p.y * m + p.z) * m + p.x] = isWheel(p.kind) ? 0.5 : THIN.has(p.kind) ? 0.3 : 1;
  return {
    at(x, y, z) {
      const [i, j, k] = [Math.floor(x / CELL), Math.floor(y / CELL), Math.floor(z / CELL)];
      return i < 0 || j < 0 || k < 0 || i >= m || j >= m || k >= m ? 0 : grid[(j * m + k) * m + i];
    },
  };
}
/** Open sky and sunlight at a point of a surface, 0..1 each. */
function sight(s: Solid, p: Vec, n: Vec): [sky: number, sun: number] {
  let shut = 0;
  let all = 0;
  for (const [x, y, z] of ROUND) {
    const d = x * n.x + y * n.y + z * n.z;
    if (d < 0.25) continue;
    all += d * 2;
    for (const l of [0.3, 0.62]) shut += d * s.at(p.x + n.x * 0.04 + x * l, p.y + n.y * 0.04 + y * l, p.z + n.z * 0.04 + z * l);
  }
  let sun = 1;
  for (let l = 0.24; l < 3 && sun > 0.1; l += 0.2) sun *= 1 - 0.55 * s.at(p.x + n.x * 0.1 + LIGHT.x * l, p.y + n.y * 0.1 + LIGHT.y * l, p.z + n.z * 0.1 + LIGHT.z * l);
  return [1 - 0.85 * (all ? shut / all : 0), sun];
}
const ROUND: readonly (readonly [number, number, number])[] = Array.from({ length: 26 }, (_, i) => {
  const y = 1 - (i + 0.5) / 13;
  const r = Math.sqrt(1 - y * y);
  return [Math.cos(i * 2.399) * r, y, Math.sin(i * 2.399) * r] as const;
});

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
  private queue: (() => void)[] = [];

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

  /** A picture of a plan. A new one is painted a moment later, one each frame. */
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
    this.queue.push(() => {
      this.shoot(b);
      for (const x of [one.pic, ...one.wait!]) x.getContext('2d')!.drawImage(this.canvas, 0, 0);
      one.wait = null;
    });
    if (this.queue.length === 1) requestAnimationFrame(this.next);
    return c;
  }
  private readonly next = (): void => {
    this.queue.shift()?.();
    if (this.queue.length) requestAnimationFrame(this.next);
  };

  private shoot(b: Blueprint): void {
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
      const add = (name: string, o: Vec, turn?: Quat, size = 1): void => {
        const m = this.kit.get(name);
        const d = rotate(q, o);
        if (m) (name === 'ice.shell' ? thin : list).push({ m, p: v3(at.x + d.x, at.y + d.y, at.z + d.z), q: turn ? qMul(q, turn) : q, paint, size });
      };
      add(p.kind, v3());
      if (p.kind === 'ice') add('ice.shell', v3());
      const piece = PIECES[p.kind];
      if (piece) add(...piece);
      const pose = gears.poses.get(i);
      if (p.kind === 'pulley') for (const name of ['pulley.block', 'pulley.wheel']) add(name, (pose ?? idle(q)).p, (pose ?? idle(q)).q);
      if (p.kind === 'winch' && pose) add('winch.rope', v3());
      if (p.kind === 'bell') for (const name of ['bell.cup', 'bell.tongue']) add(name, v3(0, AXLE, 0), undefined, bellSize(p.cfg ?? 0));
    }
    const ground = 1600;
    const all = [...list, ...thin];
    const v = new Float32Array((all.reduce((n, x) => n + x.m.pos.length / 3, 0) + ground) * WIDE);
    const idx = new Uint32Array(all.reduce((n, x) => n + x.m.idx.length, 0) + 39 * 39 * 6);
    let n = 0;
    let i = 0;
    const lo = v3(1e9, 1e9, 1e9);
    const hi = v3(-1e9, -1e9, -1e9);
    const mesh = ({ m, p, q, paint, long = 1, size = 1 }: Thing): void => {
      const first = n;
      for (let k = 0; k < m.pos.length / 3; k++, n++) {
        const own = v3(m.pos[k * 3], m.pos[k * 3 + 1], m.pos[k * 3 + 2]);
        const a = rotate(q, v3(own.x * size, own.y * long * size, own.z * size));
        const at = v3(a.x + p.x, a.y + p.y, a.z + p.z);
        const nor = rotate(q, v3(m.nor[k * 3], m.nor[k * 3 + 1], m.nor[k * 3 + 2]));
        const w = m.surf[k * 4 + 3];
        const col = [0, 1, 2].map((j) => m.col[k * 3 + j] * (1 + (paint[j] - 1) * w));
        const [sky, sun] = sight(s, at, nor);
        v.set([at.x, at.y, at.z, nor.x, nor.y, nor.z, col[0], col[1], col[2], m.surf[k * 4], m.surf[k * 4 + 1], m.surf[k * 4 + 2], w, sky, sun, own.x, own.y, own.z], n * WIDE);
        for (const e of ['x', 'y', 'z'] as const) {
          lo[e] = Math.min(lo[e], at[e]);
          hi[e] = Math.max(hi[e], at[e]);
        }
      }
      for (const x of m.idx) idx[i++] = first + x;
    };
    list.forEach(mesh);
    // The floor only shows the shadow that falls on it.
    const wide = 1.6;
    const g0 = n;
    for (let z = 0; z < 40; z++)
      for (let x = 0; x < 40; x++, n++) {
        const at = v3(lo.x - wide + ((hi.x - lo.x + wide * 2) * x) / 39, lo.y, lo.z - wide + ((hi.z - lo.z + wide * 2) * z) / 39);
        const [sky, sun] = sight(s, at, v3(0, 1, 0));
        v.set([at.x, at.y, at.z, 0, 1, 0, 0, 0, 0, 2, 0, 0, 0, sky, 0.45 + 0.55 * sun], n * WIDE);
        if (x < 39 && z < 39) for (const o of [0, 1, 40, 40, 1, 41]) idx[i++] = g0 + z * 40 + x + o;
      }
    const whole = i;
    thin.forEach(mesh);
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
