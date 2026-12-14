import bpy,sys,math,mathutils
# top.py -- out.png in.glb : straight-down and front pictures, to read which way a model faces
out,src=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
ms=[o for o in bpy.context.scene.objects if o.type=='MESH']
pts=[o.matrix_world@v.co for o in ms for v in o.data.vertices]
mn=mathutils.Vector([min(p[a] for p in pts) for a in range(3)]); mx=mathutils.Vector([max(p[a] for p in pts) for a in range(3)])
c=(mn+mx)/2; sc=bpy.context.scene; sc.render.engine='BLENDER_WORKBENCH'; sc.display.shading.color_type='TEXTURE'
sc.render.resolution_x=sc.render.resolution_y=600
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=max(mx-mn)*1.1; co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co
for k,d in enumerate(((0,0,1),(0,-1,0))):
    d=mathutils.Vector(d); co.location=c+d*5; co.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=f'{out}.{k}.png'; bpy.ops.render.render(write_still=True)
