import bpy,sys,math,mathutils
src,out,deg=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
o=[o for o in bpy.data.objects if o.type=='MESH'][0]; o.data.transform(o.matrix_world); o.matrix_world.identity()
o.data.transform(mathutils.Matrix.Rotation(math.radians(float(deg)),4,'Z'))
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB')
