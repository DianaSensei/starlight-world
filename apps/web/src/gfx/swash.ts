/**
 * How waves come ashore. The sea draws their fronts, the ground above it the thin sheet of water that runs up and slides back, both by this clock.
 * A wave belongs to the whole number below `swashRun` less a little, so that sea and land agree on how big it is.
 */
export const SWASH = `
float swashRun(vec2 w,float shore,float t){float wob=.5+.22*sin(w.x*.41+1.7*sin(w.y*.23))+.22*sin(w.y*.37+1.3*sin(w.x*.29)+2.);return (shore+t*.42+wob*1.7)/2.4;}
// Most waves are small, now and then a big one comes.
float swashSize(float k){float h=fract(sin(k*12.9898)*43758.5453);return .45+.3*h+.45*h*h*h;}
// How far up it is, 0 to 1, by its age: it shoots up, stands still for a moment and slides back.
float swashUp(float age){float a=1.-age/.24;float b=(age-.24)/.56;return age<.24?1.-a*a:max(0.,1.-b*b);}
float sh2(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
// How far it is to the middle of the nearest bubble.
float holes(vec2 q,float t){vec2 i=floor(q);vec2 f=fract(q);float a=9.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 o=vec2(float(x),float(y));vec2 c=o+.5+.4*sin(t*.5+6.28*vec2(sh2(i+o),sh2(i+o+7.3)))-f;a=min(a,dot(c,c));}return sqrt(a);}
// Where a place lies in the pattern of the froth along a shore, on both sides of the edge of the water.
vec2 swashAt(vec2 w){return w*2.7+vec2(sin(w.y*1.9+2.*sin(w.x*.8)),sin(w.x*2.3+2.*sin(w.y*.7)+1.))*.42;}
// Froth, k thick: dense at 1, then round holes open in it until only threads and dots are left.
float frothOf(float k,float big,float small,float soft){return smoothstep(.8-k*.72,.95-k*.72+soft,max(big,small*.9));}`;
/** So high the biggest wave runs up on a calm day, m. A storm adds up to seven tenths. */
export const REACH = 0.2;
