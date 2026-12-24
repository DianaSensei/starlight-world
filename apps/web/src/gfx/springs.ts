import { Effect } from '@babylonjs/core/Materials/effect';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { MAP, MAP_D, MAP_W, SKY, type Vec } from '@starlight/sim';
import { AIR_ALL, AIR_UNIFORMS, bindAir, type Air } from './air';
import type { SkyState } from './sky';

/** Middle of a pond from the middle of the island, its radius, and how far its water runs from there to the edge, m. */
const OUT = 9.7;
const R = 2.36;
const RUN = 9.46;
/** The water stands this high over the grass in the pond, and at the edge. */
const HIGH = 0.089;
const LOW = 0.068;
/** Half the width of the rill. */
const HALF = 0.5;
/** Fish in each pond, and feet in the water that make rings. */
const FISH = 5;
const FEET = 4;
const ALL = FISH * 2;
/** The carp know a bell this near their pond, m. */
const HEARS = 20;

// `uv` is the way from the middle of the pond towards the edge, and across it, metres. The same for both ponds, which lie opposite each other.
Effect.ShadersStore.pdSpringVertexShader = 'precision highp float;attribute vec3 position;attribute vec2 uv;uniform mat4 viewProjection;varying vec3 w;varying vec2 q;void main(){w=position;q=uv;gl_Position=viewProjection*vec4(position,1.);}';
Effect.ShadersStore.pdSpringFragmentShader = `precision highp float;varying vec3 w;varying vec2 q;uniform vec3 eye;uniform vec4 p;uniform vec4 fish[${ALL}];uniform vec4 feet[${FEET}];uniform sampler2D lampMap;uniform vec4 area;${AIR_ALL}
float h2(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
float n2(vec2 q){vec2 i=floor(q);vec2 f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
/** Noise and its slope. */
vec3 ng(vec2 q){vec2 i=floor(q);vec2 f=q-i;vec2 u=f*f*(3.-2.*f);vec2 d=6.*f*(1.-f);float A=h2(i),B=h2(i+vec2(1,0)),C=h2(i+vec2(0,1)),D=h2(i+vec2(1,1));return vec3(d*vec2(mix(B-A,D-C,u.y),mix(C-A,D-B,u.x)),mix(mix(A,B,u.x),mix(C,D,u.x),u.y));}
// Where the water goes, m/s: it wells up behind the middle, gathers at the way out and runs to the edge.
vec2 flow(vec2 q){vec2 d=q-vec2(-.7,0.);vec2 o=vec2(2.5,0.)-q;float l=length(o);vec2 a=d/(.35+dot(d,d))*.1+o/(l+.05)*.2/(.35+l);return mix(a,vec2(1.05+.35*smoothstep(7.,9.4,q.x),0.)*(1.-.5*min(1.,q.y*q.y*4.)),smoothstep(1.9,2.8,q.x));}
// Small waves that drift with it. Two sets take turns, so that none is ever drawn out far.
vec3 drift(vec2 q,vec2 v,vec2 k){float t=p.x*.8;float a=fract(t);float b=fract(t+.5);float s=a<.5?a*2.:2.-a*2.;vec3 m=ng((q-v*(a-.5)*1.25)*k+floor(t)*7.3);vec3 n=ng((q-v*(b-.5)*1.25)*k+floor(t+.5)*7.3+3.1);vec3 r=mix(n,m,s);return vec3(r.xy*k*.12,r.z);}
// Pebbles: colour, and how far up the round of one.
vec4 stones(vec2 q){vec2 i=floor(q);vec2 f=q-i;float a=9.;float b=9.;vec2 c=vec2(0.);for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 o=vec2(float(x),float(y));vec2 e=o+.5+.36*vec2(h2(i+o)-.5,h2(i+o+5.7)-.5)*2.-f;float d=dot(e,e);if(d<a){b=a;a=d;c=i+o;}else b=min(b,d);}
float h=h2(c+2.3);vec3 col=mix(vec3(.36,.33,.28),vec3(.62,.56,.45),h);col=mix(col,vec3(.42,.47,.47),step(.7,fract(h*7.3)));col=mix(col,vec3(.8,.76,.68),step(.9,fract(h*13.7)));float near=sqrt(a);return vec4(col,smoothstep(.0,.2,sqrt(b)-near)*smoothstep(.78,.3,near));}
void main(){vec3 v=eye-w;float dist=length(v);v/=dist;float up=max(v.y,.05);float foot=dist*.0011/sqrt(up);float fade=1./(1.+foot*foot*900.);
float rill=smoothstep(1.9,2.6,q.x);vec2 vel=flow(q);
// Round waves in the pond, long ones in the rill; between the two both are looked up.
vec3 a=vec3(0.);vec3 b=vec3(0.);if(rill<1.){a=drift(q,vel,vec2(2.3));b=drift(q+9.7,vel*1.15,vec2(6.1));}if(rill>0.){a=mix(a,drift(q,vel,vec2(2.1,5.2)),rill);b=mix(b,drift(q+9.7,vel*1.15,vec2(5.,13.)),rill);}
vec2 sl=(a.xy*mix(.5,1.15,rill)+b.xy*mix(.22,.62,rill)*fade)*(.9+.8*airWet.z);
// The spring itself: a low dome that boils, with rings that leave it.
vec2 d=q-vec2(-.7,0.);float r=length(d);float boil=exp(-r*r*5.);vec2 e=d/max(r,.05);sl+=e*boil*r*1.1+b.xy*boil*2.2;sl+=e*sin(r*17.-p.x*5.)*.085*exp(-r*1.25)*(1.-rill)*fade;
// Rings around feet.
float splash=0.;for(int i=0;i<${FEET};i++){vec4 f=feet[i];if(f.z<=0.)continue;vec2 o=w.xz-f.xy;float l=length(o);if(l>1.8)continue;sl+=o/max(l,.05)*sin(l*21.-p.x*13.)*exp(-l*2.4)*.42*f.z*fade;splash+=f.z*smoothstep(.42,.2,l);}
// In the rill three stones part the water.
float foam=0.;if(q.x>2.){for(int i=0;i<3;i++){vec2 s=i==0?vec2(4.2,.1):i==1?vec2(6.1,-.16):vec2(8.,.12);vec2 o=q-s;float l=length(o);sl+=o/max(l,.05)*exp(-pow((l-.2)*9.,2.))*.5;float back=smoothstep(.05,.2,o.x)*exp(-o.x*1.5)*smoothstep(.2+.1*o.x,.05,abs(o.y));foam=max(foam,max(back,exp(-pow((l-.17)*13.,2.))*.75));}
foam=max(foam,smoothstep(.36,.5,abs(q.y)+.09*(a.z-.5))*.55);foam=max(foam,smoothstep(8.4,9.5,q.x)*.95);foam*=smoothstep(2.1,2.9,q.x);}
foam=max(foam,boil*.5);foam=max(foam,min(1.,splash)*.8);
vec3 n=normalize(vec3(-sl.x,1.,-sl.y));vec3 sunDir=airDir.xyz;vec3 sun=airSun.rgb*p.z*(1.-.7*airCloud(w.xz));vec3 light=airMid.rgb*.9+airTop.rgb*.7+vec3(.012,.016,.02)+sun*.55*(1.-p.y);
// Looks deeper than the island has room for: the bed is drawn where the bent line of sight would meet it.
float deep=mix(.62*sqrt(max(0.,1.-dot(q,q)*.172))+.06,.17,rill);vec3 o=refract(-v,normalize(vec3(n.x*.6,n.y,n.z*.6)),.752);vec2 go=o.xz/max(-o.y,.3);vec2 at=w.xz+go*deep;
vec4 st=stones(at*5.6);float net=pow(1.-abs(2.*n2(at*3.1+p.x*vec2(.23,.17)+sl*.5)-1.),5.)+pow(1.-abs(2.*n2(at*3.7-p.x*vec2(.19,.27))-1.),5.);
vec3 bed=mix(vec3(.17,.155,.115),st.rgb*(.55+.45*st.a),smoothstep(0.,.45,st.a));bed=mix(bed,vec3(.2,.3,.16),smoothstep(.45,.8,n2(at*1.7+3.))*.55);bed*=light*.72+sun*net*.75*(1.-p.y*.7);
float path=deep*(1.+.4/up*.3);bed*=exp(-path*vec3(1.9,.5,.45));vec3 c=mix(bed,vec3(.016,.15,.155)*light,1.-exp(-path*path*1.7));
// Carp glide between the surface and the bed, each with its shadow.
if(rill<1.)for(int j=0;j<${FISH};j++){int i=w.x<${SKY.x.toFixed(1)}?j:j+${FISH};vec4 f=fish[i];float id=float(i);float down=.1+.05*mod(id,3.);vec2 dir=f.zw;vec2 x=w.xz+go*down-f.xy;vec2 y=at-f.xy+sunDir.xz*.12;if(dot(x,x)>.3&&dot(y,y)>.3)continue;
for(int k=1;k>=0;k--){vec2 g=k==0?x:y;float l=dot(g,dir);float s=dot(g,vec2(-dir.y,dir.x));s+=.045*sin(l*9.+p.x*5.+id*2.1)*smoothstep(.16,-.3,l);
float wide=.078*sqrt(max(0.,1.-pow((l-.03)/.23,2.)))*(1.-.35*smoothstep(0.,-.2,l));wide=max(wide,(.012+.3*max(0.,-l-.17))*step(l,-.12)*step(-.33,l)*(1.-.4*smoothstep(.05,0.,abs(s))*smoothstep(-.25,-.33,l)));wide=max(wide,.135*exp(-pow((l-.07-abs(s)*-.45)*22.,2.)));
float in1=smoothstep(foot*2.+.012,-.004,abs(s)-wide)*step(-.34,l)*step(l,.27);if(in1<=0.)continue;
if(k==1){c*=1.-.42*in1*(1.-.6*p.y);continue;}
float m=n2(vec2(l*8.+id*5.3,s*11.+id));vec3 skin=vec3(.95,.92,.86);vec3 red=vec3(.95,.24,.05);skin=id==3.||id==8.?vec3(.98,.62,.1):id==1.||id==6.?red:mix(skin,red,smoothstep(.5,.58,m));if(id==4.)skin=mix(skin,vec3(.09,.09,.11),smoothstep(.6,.66,n2(vec2(l*9.,s*13.)+20.)));
skin*=.78+.5*smoothstep(.09,0.,abs(s));c=mix(c,skin*(light*.85+sun*.3)*exp(-down*vec3(1.3,.4,.35)),in1*.94);}}
float fr=.02+.98*pow(1.-max(dot(n,v),0.),5.);vec3 rf=reflect(-v,n);rf.y=abs(rf.y);c=mix(c,airSky(rf),fr);
float g=max(dot(rf,sunDir),0.);c+=sun*(pow(g,700.)*7.*fade+pow(g,60.)*.12)*mix(1.,.6,p.y);
// Stone lanterns and hanging ones, mirrored.
if(p.w>0.){float run=max(length(rf.xz),.05);vec2 away=rf.xz/run;float rise=max(rf.y,.02)/run;float high=1.1;vec3 glim=vec3(0.);for(int i=0;i<3;i++){float far=high/rise;if(far<24.){vec4 m=texture2D(lampMap,(w.xz+away*far-area.xy)/area.zw);float l=m.r+m.g+m.b;if(l>.5){float gap=(m.a/l-w.y-high)*.55;float hot=l-.5;glim+=m.rgb/l*hot*hot*exp(-gap*gap);}}high+=.9;}
vec4 m=texture2D(lampMap,(w.xz-area.xy)/area.zw);c+=c*m.rgb*.5*p.w;c+=glim/(1.+dot(glim,vec3(.4)))*(fr+.03)*1.6*p.w;}
if(foam>.02){float fz=drift(q+3.3,vel*1.1,vec2(5.5,14.)).z*.65+b.z*.35;float froth=smoothstep(.78-foam*.62,.92-foam*.55,fz)*smoothstep(.02,.25,foam);c=mix(c,vec3(.93,.97,.98)*(light*.92+.02),froth*.88);}
vec4 hz=airHaze(w,eye);gl_FragColor=vec4(mix(c,hz.rgb,hz.a),1.);}`;

interface Carp {
  x: number;
  z: number;
  /** Heading, radians, and m/s. */
  a: number;
  v: number;
}

/** The two springs of the island in the clouds: water that wells up, carp in it, and the rill that runs to the edge. */
export class Springs {
  private readonly mat: ShaderMaterial;
  private readonly mesh: Mesh;
  private readonly carp: Carp[] = [];
  private readonly shoal = new Float32Array(ALL * 4);
  private readonly feet = new Float32Array(FEET * 4);
  private readonly stir = new Map<number, { x: number; z: number; k: number }>();
  /** Food on the water, and until when they fight for it. */
  private food = { x: 0, z: 0, until: -1 };
  private bell = { x: 0, z: 0, until: -1 };

  constructor(scene: Scene, private readonly air: Air) {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const add = (side: number, along: number, across: number, y: number): number => {
      pos.push(SKY.x + side * (OUT + along), SKY.h + y, SKY.z + side * across);
      return uv.push(along, across) / 2 - 1;
    };
    for (const side of [-1, 1]) {
      const n = 40;
      const mid = add(side, 0, 0, HIGH);
      for (let i = 0; i <= n; i++) {
        const k = add(side, Math.cos((i / n) * Math.PI * 2) * R, Math.sin((i / n) * Math.PI * 2) * R, HIGH);
        if (i) idx.push(mid, k - 1, k);
      }
      // The last hand's breadth bends down to where the fall begins.
      const row = [2.2, 5, 7.6, 9.2, RUN];
      row.forEach((x, j) => {
        const y = x === RUN ? 0.03 : HIGH + (LOW - HIGH) * Math.min(1, (x - 2.2) / 3);
        const k = add(side, x, -HALF, y);
        add(side, x, HALF, y);
        if (j) idx.push(k - 2, k, k - 1, k - 1, k, k + 1);
      });
      for (let i = 0; i < FISH; i++) this.carp.push({ x: Math.cos(i * 1.9 + side) * 1.2, z: Math.sin(i * 1.9 + side) * 1.2, a: i * 1.3, v: 0.2 });
    }
    const d = new VertexData();
    d.positions = pos;
    d.uvs = uv;
    d.indices = idx;
    const m = (this.mesh = new Mesh('springs', scene));
    d.applyToMesh(m);
    this.mat = new ShaderMaterial('springs', scene, 'pdSpring', { attributes: ['position', 'uv'], uniforms: ['viewProjection', 'eye', 'p', 'area', 'fish', 'feet', ...AIR_UNIFORMS], samplers: ['lampMap'] });
    this.mat.backFaceCulling = false;
    m.material = this.mat;
    m.isPickable = false;
  }

  /** Something to eat falls into a pond. */
  feed(at: Vec, time: number): void {
    this.food = { x: at.x, z: at.z, until: time + 5 };
  }
  /** A bell rings near the ponds. Bells mean food, so the carp come to that side of the rim and wait. */
  call(at: Vec, time: number): void {
    if (Math.abs(at.y - SKY.h) < 14 && Math.hypot(at.x - SKY.x, at.z - SKY.z) < HEARS + OUT) this.bell = { x: at.x, z: at.z, until: time + 9 };
  }
  /** `beans`: everybody who may stand by the water or in it; `away`: the golden carp of the eastern pond is somewhere else. */
  update(eye: Vector3, s: SkyState, time: number, dt: number, beans: Iterable<{ id: number; track: { p: Vec } }>, away = false): void {
    const close = Math.hypot(eye.x - SKY.x, eye.y - SKY.h, eye.z - SKY.z) < 60;
    const { mesh, mat } = this;
    mesh.setEnabled(eye.y > SKY.h - 1);
    if (!mesh.isEnabled()) return;
    if (close) this.live(time, dt, [...beans].map((b) => ({ id: b.id, at: b.track.p })).filter((b) => Math.abs(b.at.y - SKY.h) < 2.5));
    if (away) this.shoal.set([0, 0, 1, 0], (FISH + 3) * 4);
    mat.setVector3('eye', eye);
    mat.setVector4('p', { x: time % 3600, y: s.night, z: s.power * 0.4, w: this.air.lamps ? 1.15 * s.night : 0 } as never);
    mat.setVector4('area', { x: MAP.x0, y: MAP.z0, z: MAP_W, w: MAP_D } as never);
    if (this.air.lamps) mat.setTexture('lampMap', this.air.lamps.map);
    mat.setArray4('fish', this.shoal as never);
    mat.setArray4('feet', this.feet as never);
    bindAir(mat, this.air);
  }

  /** Carp swim their rounds, come to whoever stands at the rim, and dart away from feet in the water. */
  private live(time: number, dt: number, beans: readonly { id: number; at: Vec }[]): void {
    this.carp.forEach((c, i) => {
      const side = i < FISH ? -1 : 1;
      const mid = { x: SKY.x + side * OUT, z: SKY.z };
      const k = i % FISH;
      // A lazy round, wide or narrow, each at its own pace.
      const round = time * (0.1 + 0.017 * k) * (k % 2 ? 1 : -1) + i * 2.4;
      const wide = 1.05 + 0.5 * Math.sin(time * 0.07 + i * 1.7);
      let to = { x: Math.cos(round) * wide, z: Math.sin(round) * wide };
      let hurry = 0;
      let near = 4.4;
      for (const b of beans) {
        const o = { x: b.at.x - mid.x, z: b.at.z - mid.z };
        const r = Math.hypot(o.x, o.z);
        if (r > R - 0.1 && r < near) {
          // It hopes to be fed: all of them gather below the rim, side by side.
          near = r;
          const a = Math.atan2(o.z, o.x) + (k - 2) * 0.2;
          const l = 1.72 - 0.16 * (k % 2) + 0.05 * Math.sin(time * 2 + i);
          to = { x: Math.cos(a) * l, z: Math.sin(a) * l };
        }
      }
      if (this.bell.until > time) {
        const o = { x: this.bell.x - mid.x, z: this.bell.z - mid.z };
        if (Math.hypot(o.x, o.z) < HEARS) {
          const a = Math.atan2(o.z, o.x) + (k - 2) * 0.2;
          to = { x: Math.cos(a) * 1.7, z: Math.sin(a) * 1.7 };
          hurry = 0.3;
        }
      }
      for (const b of beans) {
        const o = { x: c.x - (b.at.x - mid.x), z: c.z - (b.at.z - mid.z) };
        const r = Math.hypot(o.x, o.z);
        if (Math.hypot(b.at.x - mid.x, b.at.z - mid.z) > R || r > 1.5) continue;
        hurry = Math.max(hurry, 1 - r / 1.5);
        const l = Math.hypot(c.x + (o.x / Math.max(r, 0.05)) * 1.5, c.z + (o.z / Math.max(r, 0.05)) * 1.5);
        const f = Math.min(1, 1.75 / Math.max(l, 0.1));
        to = { x: (c.x + (o.x / Math.max(r, 0.05)) * 1.5) * f, z: (c.z + (o.z / Math.max(r, 0.05)) * 1.5) * f };
      }
      const { food } = this;
      if (food.until > time && Math.hypot(food.x - mid.x, food.z - mid.z) < R) {
        // Everybody at once, round and round where it fell.
        const a = time * 2.6 + k * 1.26;
        to = { x: food.x - mid.x + Math.cos(a) * 0.34, z: food.z - mid.z + Math.sin(a) * 0.34 };
        hurry = Math.max(hurry, 0.35);
      }
      // They keep a little apart.
      for (let j = side < 0 ? 0 : FISH; j < (side < 0 ? FISH : ALL); j++) {
        const o = this.carp[j];
        const r = Math.hypot(c.x - o.x, c.z - o.z);
        if (j === i || r > 0.5) continue;
        to.x += ((c.x - o.x) / Math.max(r, 0.05)) * (0.5 - r) * 1.6;
        to.z += ((c.z - o.z) / Math.max(r, 0.05)) * (0.5 - r) * 1.6;
      }
      const [dx, dz] = [to.x - c.x, to.z - c.z];
      const d = Math.hypot(dx, dz);
      const turn = Math.atan2(Math.sin(Math.atan2(dz, dx) - c.a), Math.cos(Math.atan2(dz, dx) - c.a));
      // It cannot turn on the spot, and slows down for a sharp bend and near its goal.
      const want = hurry ? 0.5 + 1.5 * hurry : Math.min(0.42, 0.06 + d * 0.5) * (0.45 + 0.55 * Math.max(0, Math.cos(turn)));
      c.v += (want - c.v) * Math.min(1, dt * (hurry ? 9 : 1.6));
      if (d > 0.12) c.a += Math.max(-1, Math.min(1, turn * 1.4)) * dt * (1.1 + c.v * 5);
      c.x += Math.cos(c.a) * c.v * dt;
      c.z += Math.sin(c.a) * c.v * dt;
      const r = Math.hypot(c.x, c.z);
      if (r > 1.86) [c.x, c.z] = [(c.x / r) * 1.86, (c.z / r) * 1.86];
      this.shoal.set([mid.x + c.x, mid.z + c.z, Math.cos(c.a), Math.sin(c.a)], i * 4);
    });
    this.feet.fill(0);
    let n = 0;
    for (const b of beans) {
      const along = Math.abs(b.at.x - SKY.x) - OUT;
      const across = b.at.z - SKY.z;
      const inside = Math.hypot(along, across) < R || (along > 0 && along < RUN && Math.abs(across) < HALF);
      const was = this.stir.get(b.id) ?? { x: b.at.x, z: b.at.z, k: 0 };
      const v = Math.hypot(b.at.x - was.x, b.at.z - was.z) / Math.max(dt, 0.001);
      was.k += ((inside && b.at.y < SKY.h + 1.1 ? 0.22 + Math.min(1, v / 3.5) * 0.78 : 0) - was.k) * Math.min(1, dt * 5);
      [was.x, was.z] = [b.at.x, b.at.z];
      this.stir.set(b.id, was);
      if (was.k > 0.02 && n < FEET) this.feet.set([b.at.x, b.at.z, was.k, 0], n++ * 4);
    }
    if (this.stir.size > 40) this.stir.clear();
  }
}
