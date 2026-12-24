import { CRATER } from '@starlight/sim';

const AT = `vec2(${CRATER.x}.,${CRATER.z}.)`;

/** Lava on the ground: goes with the ground shader, after its noise and its globals. `gV` is what glows, `gW` how near the glowing cracks in the ash are to a stream. */
export const LAVA = `
vec3 gV=vec3(0.);float gW=0.;
/** From a dull skin to the yellow heart. */
vec3 heat(float t){return mix(mix(vec3(.05,.006,.002),vec3(1.75,.26,.02),sst(.08,.55,t)),vec3(4.3,1.6,.17),sst(.52,1.,t));}
/** Cracks between plates that drift along: x bright lines, y how thick the skin is. */
vec2 plates(vec3 p,float fine){float a=kn(p);float b=kn(p*2.6+7.);float r=1.-abs(a*2.-1.);float q=1.-abs(b*2.-1.);return vec2(max(sst(.78,.97,r),.75*sst(.8,.98,q)*fine),a*.45+b*.55);}
void lava(vec3 w,vec3 wx,vec3 wy,vec3 N){vec2 d=w.xz-${AT};float r=length(d);if(r>60.||w.y<-.4)return;float t=landEnv.x;float px=length(wx)+length(wy);float fine=sst(.45,.08,px);
float la=atan(d.y,d.x)*.7957747+.17*sin(r*.4+.6)+.1*sin(r*.93+2.1)+.03*sin(r*2.1+.7);float k=floor(la+.5);float i=mod(k+5.,5.);float x=(la-k+.06*sin(r*.55+i*2.4))*r/.7957747;
float off=abs(x)*.7957747*(.115+.03*sin(i*2.6+1.))/.125;float end=36.+6.*sin(i*1.9+.4);gW=sst(5.,.8,off)*sst(end+6.,end-9.,r);if(r>9.5&&(off>2.6||r>end+1.))return;
// 0 in the middle of the stream, 1 at its bank; it runs out in a tongue. The same sums stand in sim/lava.ts.
float rel=off+((kn(w*1.1)-.5)*.05+(kn(w*2.9)-.5)*.034)/.125+1.25*sst(end-8.,end,r)+3.*sst(end-2.,end+2.,r);
float pool=r<9.2?sst(8.3,7.3,r+(kn(w*1.2)-.5)*1.6):0.;float run=max(sst(1.04,.96,rel),pool);float bank=sst(2.1,1.05,rel)*(1.-run)*sst(6.5,8.5,r);if(run+bank<.004)return;
// Metres down the slope. The middle runs, the sides hardly move.
float s=r*.6-w.y*.8;float mid=sst(.8,.25,rel);vec2 c=vec2(0.);
if(pool<1.){vec2 a=mid<1.?plates(vec3(x*1.15,s*.5-t*.07,k*9.+4.),fine):c;vec2 b=mid>0.?plates(vec3(x*1.05,s*.34-t*.3,k*9.),fine):c;c=mix(a,b,mid);}
if(pool>0.)c=mix(c,plates(vec3(d*.42+d/max(r,.5)*-t*.02,t*.035),fine),pool);
float cool=mix(sst(5.,40.,r)*.62+rel*rel*.42,.44,pool);float skin=sst(-.12,.16,cool-c.y+.15)*(1.-c.x);
float glow=mix(.98-.34*cool+.3*(c.y-.5),.1+.1*c.y,skin);glow=max(glow,c.x*(.86-.3*cool));
gV=heat(glow)*run*(.92+.08*sin(t*.7+w.x*.2))+vec3(.42,.055,.006)*bank*bank;
gC=mix(gC*(1.-.55*bank),vec3(.032,.024,.024)*(.7+.9*c.y),run);gR=mix(gR,mix(.5,.86,skin),run);gO=mix(gO,1.,run);
// The skin stands a little above the cracks, and what has run over the bank has set there.
float h=.09*skin*run+.24*exp(-pow((rel-1.2)*3.4,2.))*sst(7.,9.,r);vec3 e=cross(wy,N);vec3 f=cross(N,wx);float D=dot(wx,e);vec3 G=(dFdx(h)*e+dFdy(h)*f)*sign(D)/max(abs(D),1e-6);
gS=mix(gS,gS*.3,run)-G*min(1.,.9/max(length(G),1e-3))*fine;gW*=1.-run;}
/** What shines out of the cracks in the ash beside a stream: dull at their edges, and it comes and goes along them. */
vec3 embers(vec3 w,float ash){float c=sst(.30,.03,ash)*gW;if(c<.01)return vec3(0.);float n=kn(vec3(w.x*.7,w.z*.7,landEnv.x*.22));return heat(c*(.3+.62*n))*sst(.0,.35,c);}
`;
