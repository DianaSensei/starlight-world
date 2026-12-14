import bpy,sys,json,os
import numpy as np
# flat.py -- model_dir : repaint a model's colour picture as flat inked tones and make its material matte
d=sys.argv[sys.argv.index('--')+1]
j=json.load(open(f'{d}/m.gltf'))
mat=j['materials'][0]; pbr=mat['pbrMetallicRoughness']
ti=pbr['baseColorTexture']; img_i=j['textures'][ti['index']]
src=img_i.get('source',img_i.get('extensions',{}).get('EXT_texture_webp',{}).get('source'))
uri=j['images'][src]['uri']
# which texels a triangle actually uses (so no ink is drawn along the edges of the picture's pieces)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{d}/m.gltf')
tr=ti.get('extensions',{}).get('KHR_texture_transform',{}); sx,sy=tr.get('scale',[1,1]); ox,oy=tr.get('offset',[0,0])
im=bpy.data.images.load(f'{d}/{uri}'); W,H=im.size
C=np.array(im.pixels[:],np.float32).reshape(H,W,4)
used=np.zeros((H,W),bool)
for o in bpy.data.objects:
    if o.type!='MESH' or not o.data.uv_layers: continue
    me=o.data; me.calc_loop_triangles(); uv=me.uv_layers[0].data
    for t in me.loop_triangles:
        p=np.array([uv[l].uv for l in t.loops],np.float64)
        p[:,1]=1-p[:,1]                       # back to glTF's own, to apply the file's transform
        p=p*(sx,sy)+(ox,oy)
        q=np.stack([p[:,0]*W,(1-p[:,1])*H],1)  # Blender stores rows bottom-up
        lo=np.floor(q.min(0)).astype(int)-1; hi=np.ceil(q.max(0)).astype(int)+2
        lo=np.maximum(lo,0); hi=np.minimum(hi,(W,H))
        if (hi<=lo).any(): continue
        X,Y=np.meshgrid(np.arange(lo[0],hi[0])+0.5,np.arange(lo[1],hi[1])+0.5)
        a,b,c=q
        area=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
        if abs(area)<1e-9: continue
        w0=((b[0]-X)*(c[1]-Y)-(b[1]-Y)*(c[0]-X))/area
        w1=((c[0]-X)*(a[1]-Y)-(c[1]-Y)*(a[0]-X))/area
        used[lo[1]:hi[1],lo[0]:hi[0]]|=(w0>-0.06)&(w1>-0.06)&(1-w0-w1>-0.06)
print('USED',round(float(used.mean()),3),W,H)
LUM=np.array([0.3,0.59,0.11],np.float32)
def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def box(a,r):
    for ax in (0,1):
        c=np.cumsum(np.pad(a,[(r+1,r) if i==ax else (0,0) for i in range(a.ndim)],mode='edge'),ax,dtype=np.float64)
        n=a.shape[ax]
        a=(np.take(c,range(2*r+1,2*r+1+n),ax)-np.take(c,range(0,n),ax))/(2*r+1)
    return a.astype(np.float32)
step=max(1,W//1024)
rgb=C[...,:3].copy()
m=used.astype(np.float32)[...,None]
# surface blur: average only with neighbours of about the same colour, so creases and grain melt into flat paint
# while the edges of eyes, collar and hoops stay sharp
# gentle surface blur: a dense neighbourhood with soft weights, so no patch gets its own hard tone
orig=rgb.copy()
for radius,gap,sigma in ((6,2,0.11),(3,1,0.08)):
    total=np.zeros_like(rgb); weight=np.zeros_like(m)
    for dy in range(-radius,radius+1,gap):
        for dx in range(-radius,radius+1,gap):
            o=np.roll(rgb,(dy*step,dx*step),(0,1)); om=np.roll(m,(dy*step,dx*step),(0,1))
            wt=np.exp(-((o-rgb)**2).sum(2,keepdims=True)/(2*sigma*sigma)-(dx*dx+dy*dy)/(2*(radius*0.7)**2))*om
            total+=o*wt; weight+=wt
    rgb=np.where((used&(weight[...,0]>0))[...,None],total/np.maximum(weight,1e-6),rgb)
rgb=rgb*0.85+orig*0.15
lum=rgb@LUM
# painted shine: what is brighter than its surroundings (on the same piece) comes part of the way down
R=18*step
mean=box(lum*m[...,0],R)/np.maximum(box(m[...,0],R),1e-3)
new=np.where(lum>mean,mean+(lum-mean)*0.75,lum)
rgb*=((new+0.015)/(lum+0.015))[...,None]
grey=(rgb@LUM)[...,None]; rgb=np.clip(grey+(rgb-grey)*1.08,0,1)
# ink where one patch of paint meets another
flat=rgb@LUM
gy=np.abs(np.roll(flat,2*step,0)-np.roll(flat,-2*step,0)); gx=np.abs(np.roll(flat,2*step,1)-np.roll(flat,-2*step,1))
inside=used.copy()
for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)): inside&=np.roll(used,(3*step*dy,3*step*dx),(0,1))
edge=smooth(0.22,0.45,np.hypot(gx,gy))*inside
INK=np.array([0.20,0.14,0.11],np.float32)
rgb+=(INK-rgb)*(edge*float(os.environ.get("INK","0.25")))[...,None]
C[...,:3]=np.clip(rgb,0,1)
out=bpy.data.images.new('o',W,H,alpha=True); out.pixels=C.ravel()
out.filepath_raw=f'{d}/flat.png'; out.file_format='PNG'; out.save()
j['images'][src]={'uri':'flat.png','mimeType':'image/png'}
if 'source' not in img_i:
    img_i.clear(); img_i['source']=src
    for k in ('extensionsUsed','extensionsRequired'):
        if k in j: j[k]=[e for e in j[k] if e!='EXT_texture_webp']
for m_ in j['materials']:
    m_.pop('normalTexture',None); p=m_.setdefault('pbrMetallicRoughness',{})
    p.pop('metallicRoughnessTexture',None); p['metallicFactor']=0; p['roughnessFactor']=0.95
json.dump(j,open(f'{d}/flat.gltf','w'))
print('INKED',int((edge>0.5).sum()))
