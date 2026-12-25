import { LAYER } from './bake';

/** Curtains of light in the northern night sky, for whoever looks along `d`; the sky draws them, and the frozen pond gives them back. */
export const AURORA = `
vec3 aurora(vec3 d){float north=smoothstep(-.1,.75,dot(normalize(d.xz+1e-4),vec2(-.66,-.75)));if(north<.01||d.y<.02)return vec3(0.);vec3 au=vec3(0.);for(int i=0;i<12;i++){float h=.9+float(i)*.09;vec2 q=d.xz/(d.y+.16)*h;vec4 t=texture(surfA,vec3(q*.05+vec2(airDir.w*.0016,airDir.w*.0009),${LAYER.noise}.));float cur=pow(1.-min(1.,abs(t.r-.5)*9.),3.)*(.35+.65*t.b);au+=mix(vec3(.05,.9,.5),vec3(.45,.2,.9),float(i)/11.)*cur*exp(-float(i)*.22);}
return au*north*smoothstep(.03,.2,d.y)*smoothstep(.95,.4,d.y)*.22;}`;
