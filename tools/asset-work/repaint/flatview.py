import bpy,sys,mathutils,json,os
import numpy as np
# flatview.py -- out.png a.gltf b.gltf : the pictures as they are (no lighting), front / back and a close head-and-chest
out,*files=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
sc.render.engine='BLENDER_WORKBENCH'; sc.display.shading.light='FLAT'; sc.display.shading.color_type='TEXTURE'
sc.render.resolution_x=sc.render.resolution_y=640; sc.view_settings.view_transform='Standard'
w=bpy.data.worlds.new('w'); sc.world=w; w.color=(0.45,0.5,0.45)
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co
tiles=[]
for i,f in enumerate(files):
    before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f)
    new=[o for o in bpy.data.objects if o not in before]
    for o in before:
        if o.type!='CAMERA': o.hide_render=True
    j=json.load(open(f))
    tr=j['materials'][0]['pbrMetallicRoughness']['baseColorTexture'].get('extensions',{}).get('KHR_texture_transform',{})
    sx,sy=tr.get('scale',[1,1]); ox,oy=tr.get('offset',[0,0])
    for o in new:
        if o.type=='ARMATURE': o.data.pose_position='REST'
        if o.type=='MESH' and o.name.startswith('Icosphere'): o.hide_render=True; continue
        if o.type=='MESH':
            for l in o.data.uv_layers[0].data:
                u,v=l.uv; l.uv=(u*sx+ox, 1-((1-v)*sy+oy))
    bpy.context.view_layer.update()
    pts=[o.matrix_world@v.co for o in new if o.type=='MESH' and not o.hide_render for v in o.data.vertices]
    mn=mathutils.Vector([min(p[a] for p in pts) for a in range(3)]); mx=mathutils.Vector([max(p[a] for p in pts) for a in range(3)])
    c=(mn+mx)/2; H=mx.z-mn.z
    views=[((0,-1,0.1),c,max(mx-mn)*1.1),((0,1,0.1),c,max(mx-mn)*1.1),((0.5,-1,0.3),mathutils.Vector((c.x,c.y,mn.z+H*0.76)),H*0.55)]
    for k,(d,at,size) in enumerate(views):
        d=mathutils.Vector(d).normalized(); cam.ortho_scale=size; co.location=at+d*5; co.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler()
        sc.render.filepath=f'{out}.{i}.{k}.png'; bpy.ops.render.render(write_still=True); tiles.append((i,k,sc.render.filepath))
S=640; sheet=np.zeros((S*len(files),S*3,4),np.float32)
for i,k,p in tiles:
    im=bpy.data.images.load(p); a=np.array(im.pixels[:],np.float32).reshape(S,S,4)
    r=len(files)-1-i; sheet[r*S:(r+1)*S,k*S:(k+1)*S]=a; os.remove(p)
o=bpy.data.images.new('s',S*3,S*len(files),alpha=True); o.pixels=sheet.ravel(); o.filepath_raw=out; o.file_format='PNG'; o.save()
