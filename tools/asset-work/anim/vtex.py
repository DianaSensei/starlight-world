import bpy,sys,math,mathutils
# views.py -- out.png model.glb [model2.glb ...]  : one row per model, columns front/right/left/top
args=sys.argv[sys.argv.index('--')+1:]
out=args[0]; files=args[1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='BLENDER_WORKBENCH'
sc.display.shading.light='STUDIO'; sc.display.shading.color_type='TEXTURE'; sc.display.shading.show_backface_culling=True
sc.render.resolution_x=640; sc.render.resolution_y=640
sc.render.film_transparent=False
w=bpy.data.worlds.new('w'); sc.world=w; w.color=(0.5,0.55,0.5)
sc.view_settings.view_transform='Standard'
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co
tiles=[]
for i,f in enumerate(files):
    before=set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f)
    new=[o for o in bpy.data.objects if o not in before]
    for o in new:
        if o.name.startswith('Icosphere'): bpy.data.objects.remove(o)
    new=[o for o in bpy.data.objects if o not in before]
    for o in before:
        if o.type!='CAMERA': o.hide_render=True
    for o in new:
        if o.type=='ARMATURE': o.data.pose_position='REST'
    bpy.context.view_layer.update()
    pts=[o.matrix_world@v.co for o in new if o.type=='MESH' for v in o.data.vertices]
    mn=mathutils.Vector([min(p[a] for p in pts) for a in range(3)]); mx=mathutils.Vector([max(p[a] for p in pts) for a in range(3)])
    c=(mn+mx)/2; cam.ortho_scale=max(mx-mn)*1.15
    for j,(d,up) in enumerate([((0,-1,0.15),'Z'),((1,0,0.15),'Z'),((0,1,0.15),'Z'),((0,0,1),'Y')]):
        d=mathutils.Vector(d).normalized()
        co.location=c+d*5
        co.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler()
        sc.render.filepath=out+f'.{i}.{j}.png'; bpy.ops.render.render(write_still=True)
        tiles.append((i,j,sc.render.filepath))
import numpy as np
S=640
sheet=np.zeros((S*len(files),S*4,4),np.float32)
for i,j,p in tiles:
    im=bpy.data.images.load(p); a=np.array(im.pixels[:],np.float32).reshape(S,S,4)
    r=len(files)-1-i
    sheet[r*S:(r+1)*S,j*S:(j+1)*S]=a
o=bpy.data.images.new('s',S*4,S*len(files),alpha=True); o.pixels=sheet.ravel(); o.filepath_raw=out; o.file_format='PNG'; o.save()
