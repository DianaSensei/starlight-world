import bpy,sys,math,mathutils,bmesh
# arrange.py -- in.glb out.glb mode : squash a heap onto the ground, or stack a brick pair into a pile
src,out,mode=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
o=[o for o in bpy.data.objects if o.type=='MESH'][0]; o.data.transform(o.matrix_world); o.parent=None; o.matrix_world.identity()
import numpy as np
dim=lambda a:tuple(float(x) for x in np.percentile([v.co[a] for v in o.data.vertices],(0.5,99.5)))
if mode=='heap':
    H=dim(2)[1]; o.data.transform(mathutils.Matrix.Scale(0.62,4,(0,0,1)))
else:
    # square the pair up first, then two pairs side by side and one across the top
    sx=sy=0
    for p in o.data.polygons:
        n=p.normal
        if abs(n.z)<0.3: a=math.atan2(n.y,n.x)*4; sx+=p.area*math.cos(a); sy+=p.area*math.sin(a)
    o.data.transform(mathutils.Matrix.Rotation(-math.atan2(sy,sx)/4,4,'Z'))
    x0,x1=dim(0); y0,y1=dim(1); z0,z1=dim(2)
    o.data.transform(mathutils.Matrix.Translation((-(x0+x1)/2,-(y0+y1)/2,-z0)))
    if x1-x0<y1-y0: o.data.transform(mathutils.Matrix.Rotation(math.pi/2,4,'Z'))
    x0,x1=dim(0); y0,y1=dim(1); W,D,H=x1-x0,y1-y0,dim(2)[1]
    for pos,turn in (((0,D*0.54,0),math.pi),((0,0,H*0.99),math.pi/2+0.12)):
        c=o.copy(); bpy.context.collection.objects.link(c); c.rotation_mode='XYZ'; c.location=pos; c.rotation_euler=(0,0,turn)
    o.location=(0,-D*0.54,0)
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB')
