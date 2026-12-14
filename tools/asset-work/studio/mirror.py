import bpy,sys
# mirror.py -- in.glb out.glb : keep the clean front half (-Y) and mirror it to the back
src,out=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
o=[o for o in bpy.data.objects if o.type=='MESH'][0]; o.data.transform(o.matrix_world); o.matrix_world.identity()
import math,mathutils
# square the keg up: the dominant direction of its flat faces (mod 90) is the barrel axis or its side
sx=sy=0
for p in o.data.polygons:
    n=p.normal
    if abs(n.z)<0.2: a=math.atan2(n.y,n.x)*4; sx+=p.area*math.cos(a); sy+=p.area*math.sin(a)
yaw=math.atan2(sy,sx)/4; print('YAW',math.degrees(yaw))
import os
o.data.transform(mathutils.Matrix.Rotation(-yaw+math.radians(float(os.environ.get('TURN','0'))),4,'Z'))
ys=[v.co.y for v in o.data.vertices]; c=(min(ys)+max(ys))/2
for v in o.data.vertices: v.co.y-=c
m=o.modifiers.new('m','MIRROR'); m.use_axis=(False,True,False); m.use_bisect_axis=(False,True,False); m.use_bisect_flip_axis=(False,True,False)
m.use_mirror_merge=True; m.merge_threshold=1e-3
bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='m')
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB')
