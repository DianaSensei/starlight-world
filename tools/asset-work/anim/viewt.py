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
import os
CLIP=os.environ['CLIP']
act=next(a for a in bpy.data.actions if a.name==CLIP or a.name.startswith(CLIP+'_'))
ad.action=act
if act.slots: ad.action_slot=act.slots[0]
before=set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), '../../../packages/runtime/src/nature/own_held.glb'))
TOOL={'mine':'pickaxe','chop':'axe_1handed','dig':'hoe'}[CLIP]
held=None
for o in [o for o in bpy.data.objects if o not in before]:
    if o.name.startswith(TOOL) and o.type=='MESH': held=o
    else: o.hide_render=True
held.data.transform(held.matrix_world); held.parent=None; held.matrix_world.identity()
# glTF (y up) <-> Blender (z up)
C=mathutils.Matrix.Rotation(math.pi/2,4,'X')
held.data.transform(C.inverted())
HS=0.45
import json,struct
b=open(f,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); N=j['nodes']
par={c:i for i,x in enumerate(N) for c in x.get('children',[])}
i=[x.get('name') for x in N].index('handslot.r'); R_REST=mathutils.Quaternion()
while i is not None:
    q=N[i].get('rotation',[0,0,0,1]); R_REST=mathutils.Quaternion((q[3],q[0],q[1],q[2]))@R_REST; i=par.get(i)
turn=mathutils.Matrix.Rotation(math.pi/2,4,'Y')
upright=mathutils.Matrix.Rotation(math.pi/2,4,'Z') if TOOL!='axe_1handed' else mathutils.Matrix.Identity(4)
held.data.transform(mathutils.Matrix.Scale(HS,4)@turn@upright)
views=[(1,0,0.1),(0.7,-0.7,0.4),(0,-1,0.25)]
ph=[0,.25,.4,.5,.58,.75]; tiles=[]
a,b=act.frame_range
for j,p in enumerate(ph):
    x=a+(b-a)*p; sc.frame_set(int(x),subframe=x-int(x)); bpy.context.view_layer.update()
    pb=arm.pose.bones['handslot.r']
    rest=pb.bone.matrix_local
    delta=arm.matrix_world@pb.matrix@rest.inverted()
    held.matrix_world=delta@mathutils.Matrix.Translation(rest.translation)@C@R_REST.to_matrix().to_4x4()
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
