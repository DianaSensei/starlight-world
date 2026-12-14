import bpy,sys,math,mathutils
import numpy as np
# frames.py -- out.png model.glb : rows = views (side, three-quarter front, three-quarter back), columns = clip moments
out,f=sys.argv[sys.argv.index('--')+1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='BLENDER_WORKBENCH'
sc.display.shading.light='STUDIO'; sc.display.shading.color_type='TEXTURE'; sc.render.film_transparent=False; sc.world=bpy.data.worlds.new('w'); sc.world.color=(.5,.55,.6)
S=300; sc.render.resolution_x=S; sc.render.resolution_y=S
sc.view_settings.view_transform='Standard'
bpy.ops.import_scene.gltf(filepath=f)
for o in list(bpy.data.objects):
    if o.name.startswith('Icosphere'): bpy.data.objects.remove(o)
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE')
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=float(__import__("os").environ.get("SPAN","2.0"))
co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co
ad=arm.animation_data
for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
moments=[(c,ph) for c in __import__('os').environ['CLIP'].split(',') for ph in (0,.2,.4,.55,.7,.9)]
views=[(1,0,0.1),(0.7,-0.7,0.4),(0,-1,0.6)]
tiles=[]
for j,(clip,ph) in enumerate(moments):
    act=next(a for a in bpy.data.actions if a.name==clip or a.name.startswith(clip+'_'))
    ad.action=act
    if act.slots: ad.action_slot=act.slots[0]
    a,b=act.frame_range; sc.frame_set(int(a+(b-a)*ph))
    for i,d in enumerate(views):
        d=mathutils.Vector(d).normalized()
        co.location=mathutils.Vector((0,0,float(__import__("os").environ.get("MID","0.45"))))+d*5
        co.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler()
        sc.render.filepath=f'{out}.{i}.{j}.png'; bpy.ops.render.render(write_still=True)
        tiles.append((i,j,sc.render.filepath))
sheet=np.zeros((S*len(views),S*len(moments),4),np.float32)
for i,j,p in tiles:
    im=bpy.data.images.load(p); a=np.array(im.pixels[:],np.float32).reshape(S,S,4)
    r=len(views)-1-i
    sheet[r*S:(r+1)*S,j*S:(j+1)*S]=a
o=bpy.data.images.new('s',S*len(moments),S*len(views),alpha=True); o.pixels=sheet.ravel(); o.filepath_raw=out; o.file_format='PNG'; o.save()
import os
for _,_,p in tiles: os.remove(p)
