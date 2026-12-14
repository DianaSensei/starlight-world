import bpy,sys,math,mathutils,bmesh
import numpy as np
# straighten.py -- in.glb out.glb tris [flame]  : stand a studio model upright, decimate, pivot at the foot
src,out,tris,*flag=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
o=[o for o in bpy.data.objects if o.type=='MESH'][0]
o.data.transform(o.matrix_world); o.parent=None; o.matrix_world=mathutils.Matrix.Identity(4)
for x in list(bpy.data.objects):
    if x!=o: bpy.data.objects.remove(x)
bpy.context.view_layer.objects.active=o; o.select_set(True)
# a clean shell: voxel remesh a copy, decimate it, then bake the studio model's picture onto it
low=o.copy(); low.data=o.data.copy(); bpy.context.collection.objects.link(low)
o.select_set(False); low.select_set(True); bpy.context.view_layer.objects.active=low
size=max(o.dimensions)
m=low.modifiers.new('s','SOLIDIFY'); m.thickness=size*0.006; m.offset=0; bpy.ops.object.modifier_apply(modifier='s')
m=low.modifiers.new('r','REMESH'); m.mode='VOXEL'; m.voxel_size=size/320; bpy.ops.object.modifier_apply(modifier='r')
m=low.modifiers.new('d','DECIMATE'); m.ratio=min(1,int(tris)/(2*len(low.data.polygons))); bpy.ops.object.modifier_apply(modifier='d')
while low.data.uv_layers: low.data.uv_layers.remove(low.data.uv_layers[0])
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(66),island_margin=0.006); bpy.ops.object.mode_set(mode='OBJECT')
img=bpy.data.images.new('col',1024,1024)
mat=bpy.data.materials.new('m'); mat.use_nodes=True; nt=mat.node_tree
tex=nt.nodes.new('ShaderNodeTexImage'); tex.image=img
bsdf=nt.nodes['Principled BSDF']; bsdf.inputs['Roughness'].default_value=0.9
nt.links.new(tex.outputs['Color'],bsdf.inputs['Base Color']); nt.nodes.active=tex
low.data.materials.clear(); low.data.materials.append(mat)
for p in low.data.polygons: p.material_index=0
for hm in o.data.materials:                       # bake colour only: no metal, which would bake black
    for l in list(hm.node_tree.links):
        if l.to_socket.name in ('Metallic','Roughness'): hm.node_tree.links.remove(l)
    hm.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value=0
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=4
o.select_set(True)
bpy.ops.object.bake(type='DIFFUSE',pass_filter={'COLOR'},use_selected_to_active=True,cage_extrusion=size*0.02,max_ray_distance=size*0.06,margin=6)
img.pack()
bpy.data.objects.remove(o); o=low
me=o.data
N=np.array([p.normal for p in me.polygons]); A=np.array([p.area for p in me.polygons])
# the lean is the turn that leaves the most surface facing straight up or down
def score(a,b):
    R=np.array(mathutils.Euler((math.radians(a),math.radians(b),0)).to_matrix())
    z=np.abs(N@R[2]); return float((A*np.clip((z-0.93)/0.07,0,1)).sum())
best=max((score(a,b),a,b) for a in range(-40,41,2) for b in range(-30,31,2))
import os
if os.environ.get('TILT'): best=(0,*map(float,os.environ['TILT'].split(',')))   # a heap has no flat top to find it by
me.transform(mathutils.Euler((math.radians(best[1]),math.radians(best[2]),0)).to_matrix().to_4x4())
print('TILT',best[1],best[2])
V=np.array([v.co for v in me.vertices]); mn,mx=V.min(0),V.max(0)
me.transform(mathutils.Matrix.Translation((-(mn[0]+mx[0])/2,-(mn[1]+mx[1])/2,-mn[2])))
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB')
