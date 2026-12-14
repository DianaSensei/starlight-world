import bpy,sys,numpy as np
# shear.py -- in.glb out.glb : stand a leaning stack straight by sliding each height back over the foot
src,out=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
o=[o for o in bpy.data.objects if o.type=='MESH'][0]; me=o.data
V=np.array([o.matrix_world@v.co for v in me.vertices]); H=V[:,2].max()
def mid(lo,hi):
    s=V[(V[:,2]>=H*lo)&(V[:,2]<=H*hi)]; return (s[:,:2].max(0)+s[:,:2].min(0))/2
a,b=mid(0.88,1.0),mid(0.4,0.52)
k=(a-b)/(H*(0.94-0.46))
for v in me.vertices:
    v.co=o.matrix_world@v.co
    z=max(0,v.co.z-H*0.15); v.co.x-=k[0]*z; v.co.y-=k[1]*z
o.matrix_world.identity(); print('SHEAR',k)
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB')
