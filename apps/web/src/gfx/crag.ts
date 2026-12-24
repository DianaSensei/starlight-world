import { LAYER, TILE } from './bake';

/**
 * Loose rocks look like the rock face they broke off: the same baked slabs, in the same colour at the same place (see ground.ts),
 * laid on from three sides, with chips close by. `vK` holds the shade in the nooks and the tint, `vS.w` how much moss grows on
 * them, or how much snow lies there where the roughness is .975. The islands of fire and ice change it in their own way.
 */
export const CRAG = `
void cragLay(vec2 p,vec2 dx,vec2 dy,vec3 U,vec3 V,float k,float fine,inout vec3 c,inout vec3 s,inout float h,inout float r){if(k<.02)return;
vec4 a=textureGrad(surfA,vec3(p,${LAYER.rock}.),dx,dy);vec4 b=textureGrad(surfB,vec3(p,${LAYER.rock}.),dx,dy);vec3 col=a.rgb*a.rgb;vec2 e=(b.xy*2.-1.)*.95;float hh=a.a;
if(fine>.01&&k>.45){vec3 q=vec3(p*${(TILE[LAYER.rock] / TILE[LAYER.chip] / 2).toFixed(2)}+.37,${LAYER.chip}.);float m=${(TILE[LAYER.rock] / TILE[LAYER.chip] / 2).toFixed(2)};vec4 ca=textureGrad(surfA,q,dx*m,dy*m);vec2 cs=textureGrad(surfB,q,dx*m,dy*m).xy*2.-1.;col*=mix(1.,ca.g*ca.g*1.5,fine);e+=cs*fine;hh=mix(hh,hh*.5+ca.a*.6,fine);}
c+=col*k;s+=(U*e.x+V*e.y)*k;h+=hh*k;r+=b.z*k;}
vec3 crag(vec3 w,vec3 N){vec3 wx=dFdx(w);vec3 wy=dFdy(w);float px=length(wx)+length(wy);
vec4 na=textureLod(surfA,vec3(w.xz*.0137+.31,${LAYER.noise}.),0.);vec4 nb=textureLod(surfA,vec3(w.zx*vec2(.061,-.061)+.17,${LAYER.noise}.),0.);float n1=clamp((na.r*.7+nb.g*.3-.5)*2.1+.5,0.,1.);
vec3 tint=mix(vec3(.88,.86,.86),vec3(1.12,1.06,.98),n1)*vK/.44;
// Plain stone is what its island is made of: cinder without a trace of green on the one with the fire, and on the one with the ice snow lies on whatever looks up. The places are those of ground.ts.
float hot=smoothstep(64.,46.,distance(w.xz,vec2(130.,-74.)))*step(.01,vS.w);float cold=smoothstep(64.,44.,distance(w.xz,vec2(-104.,-96.)));tint*=mix(vec3(1.),vec3(.46,.38,.38),hot);float dot1=.55*float(textureSize(surfA,0).x);float laid=mix(vS.w,max(vS.w,.62),cold)*(1.-hot);bool snowy=vS.x<.98||cold>.5;
// Which way each side is laid on, slabs are half the size of those of the big faces.
vec3 bw=pow(abs(N),vec3(7.));bw/=bw.x+bw.y+bw.z;bw=max(bw-.17,0.);bw/=bw.x+bw.y+bw.z;const float T=${(2 / TILE[LAYER.rock]).toFixed(4)};float fine=1.-smoothstep(.014,.06,px);
vec3 c=vec3(0.);vec3 s=vec3(0.);float h=0.;float r=0.;vec2 o=vec2(vF.w*3.7,vF.w*5.3);
cragLay(w.zy*T+o,wx.zy*T,wy.zy*T,vec3(0.,0.,1.),vec3(0.,1.,0.),bw.x,fine,c,s,h,r);
cragLay(w.xz*T+o,wx.xz*T,wy.xz*T,vec3(1.,0.,0.),vec3(0.,0.,1.),bw.y,fine,c,s,h,r);
cragLay(w.xy*T+o,wx.xy*T,wy.xy*T,vec3(1.,0.,0.),vec3(0.,1.,0.),bw.z,fine,c,s,h,r);
c*=tint;kR=r-.95;
vec4 z2=nb;if(laid>.01){// It starts in cracks and on what looks up, and its rim is thick enough to throw a little shade.
vec2 mq=w.xz*.55+w.y*vec2(.31,-.23);vec4 z=textureLod(surfA,vec3(mq,${LAYER.noise}.),log2(max(px*dot1,1.)));z2=textureLod(surfA,vec3(mq*4.3+.4,${LAYER.noise}.),log2(max(px*dot1*4.3,1.)));
float grow=N.y*.62+(z.r*.6+z.g*.4-.5)*1.5+(z2.b-.5)*.35+(.45-h)*.55+(laid-.5)*.62;
if(!snowy){float k=smoothstep(.36,.47,grow);float lip=smoothstep(.24,.38,grow)*(1.-k);c*=1.-.42*lip;
if(k>.004){vec3 mp=vec3(bw.y>.4?w.xz:bw.x>bw.z?w.zy:w.xy,${LAYER.grass}.);vec2 mx=bw.y>.4?wx.xz:bw.x>bw.z?wx.zy:wx.xy;vec2 my=bw.y>.4?wy.xz:bw.x>bw.z?wy.zy:wy.xy;mp.xy*=.95;
vec4 a=textureGrad(surfA,mp,mx*.95,my*.95);vec2 e=textureGrad(surfB,mp,mx*.95,my*.95).xy*2.-1.;float g=a.g*a.g;
vec3 moss=mix(vec3(.060,.125,.022),vec3(.175,.285,.050),smoothstep(.25,.75,z2.g*.6+z.b*.5))*(.35+2.6*g);moss=mix(moss,moss*vec3(1.4,1.1,.6),smoothstep(.6,.8,z.b)*.45);
moss=moss*(airYear.x+airYear.y*.92)+airYear.z*moss*vec3(1.25,.98,.7)+airYear.w*moss*vec3(1.05,.9,.75);
c=mix(c,moss*mix(.75,1.,smoothstep(.47,.6,grow))*(.35+.65*vK.g/.485),k);s=mix(s,vec3(e.x,.2,e.y)*.45+(z2.r-.5)*.5,k);kR=mix(kR,-.03,k);}}
else{float k=smoothstep(.20,.34,grow);float lip=smoothstep(.1,.22,grow)*(1.-k);c*=1.-.3*lip;
if(k>.004){vec4 a=textureGrad(surfA,vec3(w.xz/${TILE[LAYER.snow].toFixed(1)},${LAYER.snow}.),wx.xz/${TILE[LAYER.snow].toFixed(1)},wy.xz/${TILE[LAYER.snow].toFixed(1)});vec2 e=textureGrad(surfB,vec3(w.xz/${TILE[LAYER.snow].toFixed(1)},${LAYER.snow}.),wx.xz/${TILE[LAYER.snow].toFixed(1)},wy.xz/${TILE[LAYER.snow].toFixed(1)}).xy*2.-1.;
c=mix(c,a.rgb*a.rgb*vec3(.78,.82,.88)*(.55+.45*vK.g/.485),k);s=mix(s,vec3(e.x,.35,e.y)*1.2,k);kR=mix(kR,-.12,k);}}}
// Pale and rusty lichen in spots, as on the faces around.
if(fine>.01&&!snowy&&hot<.5&&vK.g>.2){vec4 g=z2;float li=fine*step(.6,w.y)*smoothstep(.55,.62,g.g*.5+g.b*.3+n1*.14)*(1.-smoothstep(.2,.4,vS.w-.3));c=mix(c,c*mix(vec3(.98,1.12,.74),vec3(1.28,.92,.5),step(.55,nb.b)),li*.6);}
kG=s;return c;}
`;
