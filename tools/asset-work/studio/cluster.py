import bpy,sys,math,mathutils
# cluster.py -- in.glb out.glb : one mushroom becomes a clump of three sharing the same mesh
src,out=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
o=[o for o in bpy.data.objects if o.type=='MESH'][0]; o.data.transform(o.matrix_world); o.parent=None; o.matrix_world.identity()
xs=[v.co.x for v in o.data.vertices]; ys=[v.co.y for v in o.data.vertices]; zs=[v.co.z for v in o.data.vertices]
o.data.transform(mathutils.Matrix.Translation((-(min(xs)+max(xs))/2,-(min(ys)+max(ys))/2,-min(zs))))
W=max(xs)-min(xs)
for dx,dy,s,turn,lean in ((0.72,0.18,0.62,2.1,0.2),(-0.55,-0.45,0.45,4.3,-0.24)):
    c=o.copy(); bpy.context.collection.objects.link(c)
    c.location=(dx*W,dy*W,0); c.scale=(s,s,s); c.rotation_mode='XYZ'; c.rotation_euler=(0,lean,turn)
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB')
