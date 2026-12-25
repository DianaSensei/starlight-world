import { clamp } from '@starlight/sim';

/*
 * Fish bend from nose to tail as they swim, and fold like a bow when they lie on the ground and throw themselves about. How is told by the
 * one number of an instance that fish have no other use for (`iPaint.w`): its whole part is how hard, up to 31 for swimming and from 32 on
 * for flapping, and the rest of it is where in the beat they are, as a share of a turn.
 */
const STEPS = 31;
const packed = (from: number, hard: number, beat: number): number => from + Math.round(clamp(hard, 0, 1) * STEPS) + Math.min(0.999, beat - Math.floor(beat));
export const swims = (hard: number, beat: number): number => packed(0, hard, beat);
export const flaps = (hard: number, beat: number): number => packed(32, hard, beat);

/**
 * Fish are one metre long, nose at z = .5, and known by their roughness, squid by another one: see tools/art/fishes.py. A wave runs down
 * the middle line and grows towards the tail; every slice of the body stays square to that line, so nothing gets thinner where it bends,
 * and the light follows. A squid pumps with its mantle, waves the fin around it and trails its arms.
 */
export const SWIM = `
bool squid=abs(kSurf.x-.2314)<.003;if(squid||abs(kSurf.x-.2902)<.003){
 float sm=floor(iPaint.w);float sp=fract(iPaint.w)*6.2831853;vec3 a=position;vec3 sn=normal;float f=0.;float g=0.;
 if(sm>31.5){float am=(sm-32.)*.0105*cos(sp);a.z*=1.-10.7*am*am*a.z*a.z;f=am*(4.*a.z*a.z-.3);g=8.*am*a.z;}
 else if(squid){float am=sm/31.;float rim=clamp((abs(a.x)-.085)*9.,0.,1.)*step(a.z,.09);float w=(.014+.03*am)*rim;
  a.xy*=1.+(.03+.12*am)*smoothstep(.13,.02,a.z)*(1.-rim)*sin(sp);a.y+=w*sin(sp+15.*a.z);sn.z-=15.*w*cos(sp+15.*a.z)*sn.y;
  float arm=max(a.z-.215,0.);a.xy*=1.-.4*am*smoothstep(.21,.3,a.z);a.xy+=arm*arm*(.9-.4*am)*vec2(sin(sp-9.*a.z+a.x*20.),cos(sp-8.*a.z+a.y*20.));}
 else{float am=sm*.0052;float s=.5-a.z;float e=.2+s*(1.6*s-.8);float w=sp-5.5*s;f=am*e*sin(w);g=am*(5.5*e*cos(w)-(3.2*s-.8)*sin(w));}
 float c=inversesqrt(1.+g*g);float t=g*c;mat3 wm=mat3(finalWorld);
 worldPos=finalWorld*vec4(f+a.x*c,a.y,a.z-a.x*t,1.);vPositionW=worldPos.xyz;vNormalW=normalize(wm*vec3(sn.x*c+sn.z*t,sn.y,sn.z*c-sn.x*t));}`;
