import bpy,sys,math,mathutils
import numpy as np
out,f=sys.argv[sys.argv.index('--')+1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene; sc.render.engine='BLENDER_WORKBENCH'
sc.display.shading.light='STUDIO'; sc.display.shading.color_type='MATERIAL'
S=300; sc.render.resolution_x=S; sc.render.resolution_y=S; sc.view_settings.view_transform='Standard'
sc.world=bpy.data.worlds.new('w'); sc.world.color=(.5,.55,.6)
bpy.ops.import_scene.gltf(filepath=f)
for o in list(bpy.data.objects):
    if o.name.startswith('Icosphere'): bpy.data.objects.remove(o)
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE')
for m in bpy.data.materials: m.diffuse_color=(.75,.55,.4,1)
def mat(c):
    m=bpy.data.materials.new('c'); m.diffuse_color=c; return m
# the game's hoe: shaft along the hand slot's +Z (glTF), blade along +Y
def part(name,size,pos,color):
    bpy.ops.mesh.primitive_cube_add(size=1); o=bpy.context.object; o.scale=size; o.location=pos; o.data.materials.append(mat(color)); return o
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=1.5
co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co
ad=arm.animation_data
for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
act=next(a for a in bpy.data.actions if a.name=='dig' or a.name.startswith('dig_'))
ad.action=act
if act.slots: ad.action_slot=act.slots[0]
shaft=part('s',(.025,.025,.63),(0,0,0),(.3,.15,.05,1)); blade=part('b',(.04,.07,.11),(0,0,0),(.3,.3,.35,1))
views=[(1,0,0.1),(0.7,-0.7,0.4),(0,-1,0.25)]
ph=[0,.34,.45,.54,.72,1]; tiles=[]
a,b=act.frame_range
for j,p in enumerate(ph):
    x=a+(b-a)*p; sc.frame_set(int(x),subframe=x-int(x)); bpy.context.view_layer.update()
    r=arm.matrix_world@arm.pose.bones['RightHand'].matrix
    l=arm.matrix_world@arm.pose.bones['LeftHand'].matrix
    rs=arm.matrix_world@arm.pose.bones['handslot.r'].head; ls=arm.matrix_world@arm.pose.bones['handslot.l'].head
    d=(rs-ls).normalized()
    shaft.location=rs+d*(0.52-0.11)/2; shaft.rotation_euler=d.to_track_quat('Z','Y').to_euler()
    blade.location=rs+d*0.52; blade.rotation_euler=shaft.rotation_euler
    for i,v in enumerate(views):
        v=mathutils.Vector(v).normalized(); co.location=mathutils.Vector((0,-.1,.55))+v*5
        co.rotation_euler=(-v).to_track_quat('-Z','Y').to_euler()
        sc.render.filepath=f'{out}.{i}.{j}.png'; bpy.ops.render.render(write_still=True); tiles.append((i,j,sc.render.filepath))
sheet=np.zeros((S*3,S*len(ph),4),np.float32)
for i,j,p in tiles:
    im=bpy.data.images.load(p); px=np.array(im.pixels[:],np.float32).reshape(S,S,4); sheet[(2-i)*S:(3-i)*S,j*S:(j+1)*S]=px
o=bpy.data.images.new('s',S*len(ph),S*3,alpha=True); o.pixels=sheet.ravel(); o.filepath_raw=out; o.file_format='PNG'; o.save()
import os
for _,_,p in tiles: os.remove(p)
