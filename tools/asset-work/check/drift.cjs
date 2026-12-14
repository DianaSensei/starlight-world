const fs=require('fs'); const root=process.argv[2];
const M=require(root+'/node_modules/meshoptimizer/meshopt_decoder.cjs'); const MeshoptDecoder=M.MeshoptDecoder||M.default||M||globalThis.MeshoptDecoder;
(async()=>{ await MeshoptDecoder.ready;
const b=fs.readFileSync(root+'/assets/runtime/characters/Hero_m.glb');
const n=b.readUInt32LE(12); const j=JSON.parse(b.slice(20,20+n).toString()); const bin=b.slice(20+n+8);
const views=j.bufferViews.map(v=>{const x=v.extensions?.EXT_meshopt_compression; if(!x) return bin.slice(v.byteOffset||0,(v.byteOffset||0)+v.byteLength);
 const out=new Uint8Array(x.count*x.byteStride); MeshoptDecoder.decodeGltfBuffer(out,x.count,x.byteStride,new Uint8Array(bin.buffer,bin.byteOffset+(x.byteOffset||0),x.byteLength),x.mode,x.filter); return Buffer.from(out.buffer);});
const NC={SCALAR:1,VEC3:3,VEC4:4};
const read=(i)=>{const a=j.accessors[i],v=views[a.bufferView],nc=NC[a.type],o=a.byteOffset||0,st=j.bufferViews[a.bufferView].byteStride;
 const [sz,f,norm]={5126:[4,'readFloatLE',1],5122:[2,'readInt16LE',32767],5120:[1,'readInt8',127],5123:[2,'readUInt16LE',65535],5121:[1,'readUInt8',255]}[a.componentType];
 return Array.from({length:a.count},(_,k)=>Array.from({length:nc},(_,c)=>{const x=v[f](o+k*(st||sz*nc)+c*sz); return a.normalized?x/norm:x;}));};
const parent={}; j.nodes.forEach((nd,i)=>(nd.children||[]).forEach(c=>parent[c]=i));
const idx=(name)=>j.nodes.findIndex(x=>x.name===name);
const qm=(q,v)=>{const [x,y,z,w]=q,[a,b_,c]=v; const tx=2*(y*c-z*b_),ty=2*(z*a-x*c),tz=2*(x*b_-y*a); return [a+w*tx+y*tz-z*ty, b_+w*ty+z*tx-x*tz, c+w*tz+x*ty-y*tx];};
const res={};
for(const an of j.animations){
 const tr={}; let dur=0;
 for(const ch of an.channels){const s=an.samplers[ch.sampler]; const t=read(s.input).map(x=>x[0]); dur=Math.max(dur,t[t.length-1]); (tr[ch.target.node]??={})[ch.target.path]={t,v:read(s.output)};}
 const at=(c,t)=>{let i=0; while(i<c.t.length-1&&c.t[i+1]<=t)i++; const k=Math.min(i+1,c.t.length-1); const f=k===i?0:(t-c.t[i])/(c.t[k]-c.t[i]); const r=c.v[i].map((x,m)=>x+(c.v[k][m]-x)*Math.max(0,Math.min(1,f))); if(r.length===4){const l=Math.hypot(...r); return r.map(x=>x/l);} return r;};
 const world=(node,t)=>{let p=[0,0,0]; for(let i=node;i!==undefined;i=parent[i]){const nd=j.nodes[i],c=tr[i]||{}; const S=c.scale?at(c.scale,t):nd.scale||[1,1,1], R=c.rotation?at(c.rotation,t):nd.rotation||[0,0,0,1], T=c.translation?at(c.translation,t):nd.translation||[0,0,0]; p=qm(R,[p[0]*S[0],p[1]*S[1],p[2]*S[2]]).map((x,m)=>x+T[m]);} return p;};
 res[an.name]={dur,at:(name,t)=>world(idx(name),t)};
}
for(const nm of Object.keys(res)){const a=res[nm]; let mx=0; const p0=a.at("Hips",0); if(idx("Hips")<0){console.log(j.nodes.map(x=>x.name).filter(x=>/hip|root/i.test(x)));break;} for(let k=0;k<=30;k++){const p=a.at("Hips",a.dur*k/30); mx=Math.max(mx,Math.hypot(p[0]-p0[0],p[2]-p0[2]));} const e=a.at("Hips",a.dur); console.log(nm, "drift",mx.toFixed(2),"end",Math.hypot(e[0]-p0[0],e[2]-p0[2]).toFixed(2), "h0",a.at("HeadTop_End",0)[1].toFixed(2));} return;
 const names=[];
for(const nm of names){const a=res[nm]; if(!a){console.log(nm,'MISSING');continue;} const N=40; const rows=[];
 const pts=(t)=>['handslot.r','LeftHand','RightFoot','HeadTop_End','LeftFoot'].map(x=>a.at(x,t));
 let prev=pts(0); const sp=[];
 for(let k=1;k<=N;k++){const p=pts(a.dur*k/N); sp.push(Math.max(...p.map((q,i)=>i===3?0:Math.hypot(q[0]-prev[i][0],q[1]-prev[i][1],q[2]-prev[i][2])))); prev=p;}
 const mx=Math.max(...sp); console.log(nm.padEnd(18),a.dur.toFixed(2),'peak',((sp.indexOf(mx)+0.5)/N).toFixed(2),sp.map(v=>'▁▂▃▄▅▆▇█'[Math.min(7,Math.floor(v/mx*7.99))]).join(''));}
})();
