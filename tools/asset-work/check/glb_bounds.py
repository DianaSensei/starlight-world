import bpy,sys
from mathutils import Vector
for f in sys.argv[sys.argv.index('--')+1:]:
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f)
    bpy.context.view_layer.update()
    P=[o.matrix_world@Vector(c) for o in bpy.data.objects if o.type=='MESH' for c in o.bound_box]
    print('BOUNDS',f.split('/')[-2],f.split('/')[-1],[round(min(p[i] for p in P),2) for i in range(3)],[round(max(p[i] for p in P),2) for i in range(3)])
