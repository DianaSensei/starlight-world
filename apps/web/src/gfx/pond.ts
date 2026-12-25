import { POND } from '@starlight/sim';
import { LAYER } from './bake';

const n = (v: number): string => v.toFixed(3);

/**
 * GLSL for the frozen pond, painted onto the level ground by the land material.
 * The eye looks into clear ice: cracks go down as white sheets, bubbles hang frozen in stacks, fish pass below, and the wind has left some snow on top.
 */
export const POND_ICE = `
// The same shore as offPond() of the rules.
float offPond(vec2 g){vec2 d=g-vec2(${n(POND.x)},${n(POND.z)});float a=atan(d.y,d.x);return length(d)-${n(POND.r)}*(1.+.13*sin(2.*a+.6)+.06*sin(3.*a+2.1));}
// One family of long cracks: where the line of sight goes through the sheet, and how deep that is.
void crackSheet(vec2 g,vec2 dn,float fw,vec2 dir,float gap,float seed,float bend,inout float line,inout float sheet){float u=dot(g,dir)/gap+seed+bend;float cell=floor(u);float s=(u-cell-.5)*gap;float along=dot(g,vec2(-dir.y,dir.x));
if(abs(s)>.4+1.25*abs(dot(dn,dir)))return;float r=kh(vec3(cell,seed*7.,3.));vec4 t=textureGrad(surfA,vec3(along*.13+r*5.,cell*.37+seed,${LAYER.noise}.),vec2(fw*.13,0.),vec2(0.,fw*.13));float on=sst(.40,.52,t.r+.25*(r-.5));if(on<.01)return;s+=(t.b-.5)*.07+.10*(abs(fract(along*.21+r*3.)-.5)-.25)+.045*(abs(fract(along*.83+r)-.5)-.25);
line=max(line,on*(1.-sst(.006+.4*fw,.016+1.2*fw,abs(s)))*min(1.,.014/fw+.25));float deep=(.18+.62*t.g)*(.5+r);float e=s+dot(dn,dir)*deep+(r-.5)*.5*deep;if(s*e<0.){float k=s/(s-e);sheet=max(sheet,on*(1.-k)*(.35+.65*t.b)*(.5+.5*sst(0.,.08,k)));}}
void pondIce(vec2 g,vec2 gx,vec2 gy,vec3 eye,float k,float off){float fw=length(gx)+length(gy);vec3 v=normalize(vec3(g.x,${n(POND.h)},g.y)-eye);vec3 rv=refract(v,vec3(0.,1.,0.),.763);vec2 dn=rv.xz/max(-rv.y,.2);
vec4 lo=wide(textureGrad(surfA,vec3(g*.07+.3,${LAYER.noise}.),gx*.07,gy*.07));vec4 mi=wide(textureGrad(surfA,vec3((g+dn*.5)*.31,${LAYER.noise}.),gx*.31,gy*.31));
// Clear and dark over the deep, milky and green near the shore.
float deep=sst(-.4,-4.8,off+1.6*(lo.r-.5));vec3 col=mix(vec3(.22,.42,.47),vec3(.016,.095,.135),deep);col*=.72+.5*mi.r;col=mix(col,vec3(.06,.25,.29),.55*sst(.45,.85,mi.g)*deep);
// Fish take their time in the cold: three carp and their young.
for(int i=0;i<4;i++){float f=float(i);float w=landEnv.x*(.10+.018*f)+f*2.1;vec2 c=vec2(${n(POND.x)},${n(POND.z)})+vec2(cos(w)*(2.6+.9*f),sin(w*1.31+f)*(4.6-.8*f));vec2 h=normalize(vec2(-sin(w)*(2.6+.9*f),1.31*cos(w*1.31+f)*(4.6-.8*f)));vec2 q=g+dn*(.75+.1*f)-c;if(dot(q,q)>.34)continue;float size=i==3?.17:.30-.03*f;vec2 p=vec2(dot(q,h),dot(q,vec2(-h.y,h.x)))/size;if(abs(p.x)>1.9||abs(p.y)>1.)continue;
p.y+=.16*sin(p.x*2.2+landEnv.x*(2.2+f*.3))*sst(1.,-1.6,p.x);float body=length(vec2(p.x*.9,p.y*(2.9+.9*p.x)))-.95;float tail=max(abs(p.x+1.3)-.38,abs(p.y)-(.06+.5*max(0.,-p.x-1.)));float fin=length(vec2(p.x-.25,(abs(p.y)-.38)*1.7))-.2;float m=1.-sst(-.10,.14+fw*2.,min(min(body,tail),fin));
vec3 skin=i==1?vec3(.05,.09,.10):mix(vec3(.62,.21,.06),vec3(.78,.70,.60),step(.56,.5+.5*sin(p.x*3.7+f*2.)*cos(p.y*3.)));col=mix(col,skin*mix(1.,.62,deep),m*.82);}
// Cracks in five directions, bent by the same slow noise.
float line=0.;float sheet=0.;float bend=.05*sin(g.x*.31+1.)+.05*sin(g.y*.27);
crackSheet(g,dn,fw,vec2(.966,.259),5.3,.13,bend,line,sheet);crackSheet(g,dn,fw,vec2(.259,.966),6.1,.47,-bend*.8,line,sheet);crackSheet(g,dn,fw,vec2(-.707,.707),4.4,.71,bend*.6,line,sheet);
if(landEnv.z>.5){crackSheet(g,dn,fw,vec2(.5,.866),2.7,.29,bend*1.4,line,sheet);crackSheet(g,dn,fw,vec2(-.94,.342),3.3,.93,-bend*1.2,line,sheet);}
col=mix(col,vec3(.60,.82,.86),sheet*.62);
// Breath of the pond: bubbles caught on their way up, one stack under the other.
float by=landEnv.z*(1.-sst(.012,.05,fw));if(by>.01){float bub=0.;for(int i=0;i<5;i++){float z=.05+.09*float(i);vec2 q=(g+dn*z)*2.6;vec2 c=floor(q);float h=kh(vec3(c,31.));vec4 at=wide(textureLod(surfA,vec3((c+.5)*.027+.3,${LAYER.noise}.),4.));if(h>=sst(.48,.70,at.b*.6+at.a*.4)*.95)continue;float r=(.09+.18*fract(h*17.))*(1.-.13*float(i))*(.7+.5*fract(h*41.+float(i)*.31));vec2 o=.5+.15*(vec2(fract(h*53.),fract(h*97.))*2.-1.)+.05*sin(vec2(1.7,2.9)*float(i)+h*40.);float d=length(q-c-o)-r;
float ring=1.-sst(.0,.05+2.6*fw,abs(d+.03));float fill=1.-sst(-.04,.02+2.6*fw,d);bub=max(bub,max(ring*.55,fill*(.30+.35*fract(h*71.+float(i)*.43)))*(1.-.17*float(i)));}col=mix(col,vec3(.74,.88,.90),bub*by*.8);}
// Skates have written on it.
float cut=0.;if(by>.01)for(int i=0;i<3;i++){float f=float(i);vec2 q=g/(3.1+f)+f*3.3;vec2 c=floor(q);float h=kh(vec3(c,41.+f));vec2 o=q-c-.5-.3*(vec2(fract(h*13.),fract(h*29.))-.5);float d=abs(length(o)-.18-.16*fract(h*7.))*(3.1+f);float a=atan(o.y,o.x)/6.28318+.5;cut=max(cut,(1.-sst(.003+.5*fw,.008+1.1*fw,d))*sst(0.,.08,fract(a+h))*sst(.75,.5,fract(a+h))*min(1.,.01/fw+.2));}

#ifdef PRINTS
cut=max(cut*.34*by,.8*clamp(-pressed(g*printAt.w),0.,1.)*sst(printAt.z,printAt.z*.7,max(abs(g.x-printAt.x),abs(g.y-printAt.y))));
#else
cut*=.34*by;
#endif
col=mix(col,vec3(.80,.90,.93),max(line*.85,cut));
// Powder blown over it lies in tongues and against the bank.
mat2 m=mat2(.33,.36,-.16,.74);vec4 st=wide(textureGrad(surfA,vec3(m*g*.36+.11*sin(g.yx*.9),${LAYER.noise}.),m*gx*.36,m*gy*.36));vec4 fi=textureGrad(surfA,vec3(g*1.9,${LAYER.noise}.),gx*1.9,gy*1.9);float snow=sst(.60,.80,st.r*.62+lo.a*.22+fi.b*.24)*.92;snow=max(snow,sst(-1.15,-.1,off+.9*(st.b-.5)+.35*(fi.g-.5)));
vec3 white=vec3(.66,.735,.83)*(.9+.2*fi.r);k*=1.-sst(.55,1.,snow)*sst(-.5,.1,off);
gC=mix(gC,mix(col,white,snow),k);vec2 dent=(textureGrad(surfB,vec3(g*.23,${LAYER.noise}.),gx*.23,gy*.23).xy*2.-1.)*.035;gS=mix(gS,mix(vec3(dent.x,0.,dent.y),gS*.6*sst(-1.6,-.9,off),snow),k);gR=mix(gR,mix(.08+.25*line,.85,snow),k);gO=mix(gO,1.,k);gH=mix(gH,.8,k);
float bare=k*(1.-snow);gI*=1.-bare;gD*=1.-k;gP=max(gP,bare*.9);gF=max(gF,bare*.8);gM=bare;}
`;
