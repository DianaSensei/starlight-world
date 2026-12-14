import bpy,sys,numpy as np
# glow.py -- in.glb out.glb : light up the pale carved face on the front of a baked pumpkin
src,out=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
o=[o for o in bpy.data.objects if o.type=='MESH'][0]; me=o.data
nt=me.materials[0].node_tree
img=[n for n in nt.nodes if n.type=='TEX_IMAGE'][0].image
W,H=img.size; C=np.array(img.pixels[:],np.float32).reshape(H,W,4)
V=np.array([o.matrix_world@v.co for v in me.vertices]); mn,mx=V.min(0),V.max(0)
uv=me.uv_layers[0].data
lit=bpy.data.materials.new('lit'); lit.use_nodes=True; b=lit.node_tree.nodes['Principled BSDF']
col=(1.0,0.52,0.08,1)
b.inputs['Base Color'].default_value=col; b.inputs['Emission Color'].default_value=col; b.inputs['Emission Strength'].default_value=0.9; b.inputs['Roughness'].default_value=1
me.materials.append(lit); n=0
# the face's three openings, traced on the front render (360 px a side, the same framing as views.py)
EYES=[[(95,195),(109,170),(125,197)],[(194,212),(214,180),(235,210)]]
MOUTH=[(72,230),(100,252),(122,262),(150,262),(175,268),(205,258),(250,238),(236,266),(205,290),(182,298),(178,282),(165,282),(160,298),(120,290),(88,265)]
mid=(mn+mx)/2; scale=(mx-mn).max()*1.15
d=np.array((0,-1,0.15)); d=d/np.linalg.norm(d); up=np.array((0,0,1.0))-d*d[2]; up/=np.linalg.norm(up)
def inside(x,y,poly):
    hit=False
    for i in range(len(poly)):
        (x1,y1),(x2,y2)=poly[i],poly[i-1]
        if (y1>y)!=(y2>y) and x<(x2-x1)*(y-y1)/(y2-y1)+x1: hit=not hit
    return hit
import bmesh, mathutils
bm=bmesh.new(); bm.from_mesh(me)
# cut the front finer first so the openings have clean edges
front=[e for e in bm.edges if all(v.co.y<mn[1]+(mx[1]-mn[1])*0.4 and v.co.z<mn[2]+(mx[2]-mn[2])*0.65 for v in e.verts)]
bmesh.ops.subdivide_edges(bm,edges=front,cuts=1,use_grid_fill=True)
bm.to_mesh(me); bm.free(); me.update()
for p in me.polygons:
    c=np.array(o.matrix_world@p.center)
    if p.normal.y>0.05 or c[1]>mid[1]: continue
    q=c-mid; x=180+q[0]/scale*360; y=180-np.dot(q,up)/scale*360
    if any(inside(x,y,poly) for poly in EYES+[MOUTH]): p.material_index=1; n+=1
print('LIT',n,len(me.polygons))
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB')
