import bpy,bmesh,sys,mathutils
# keep.py -- in.glb out.glb tris : weld, decimate with the model's own UVs, feet at the origin, no tilting
src,out,tris=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
ms=[o for o in bpy.data.objects if o.type=='MESH']
o=ms[0]; o.data.transform(o.matrix_world); o.parent=None; o.matrix_world=mathutils.Matrix.Identity(4)
for x in list(bpy.data.objects):
    if x!=o: bpy.data.objects.remove(x)
bpy.context.view_layer.objects.active=o
bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=max(o.dimensions)*1e-5)
bmesh.ops.triangulate(bm,faces=bm.faces); bm.to_mesh(o.data); bm.free()
n=len(o.data.polygons); print('RAW',n,len(ms))
m=o.modifiers.new('d','DECIMATE'); m.ratio=min(1,int(tris)/n); bpy.ops.object.modifier_apply(modifier='d')
for mat in o.data.materials:
    nt=mat.node_tree; b=nt.nodes['Principled BSDF']
    for l in list(nt.links):
        if l.to_socket.name in ('Metallic','Roughness','Normal'): nt.links.remove(l)
    b.inputs['Metallic'].default_value=0; b.inputs['Roughness'].default_value=0.95
import os,math
o.data.transform(mathutils.Matrix.Rotation(math.radians(float(os.environ.get('YAW','0'))),4,'Z'))
V=[v.co for v in o.data.vertices]
cx=(min(v.x for v in V)+max(v.x for v in V))/2; cy=(min(v.y for v in V)+max(v.y for v in V))/2; z=min(v.z for v in V)
o.data.transform(mathutils.Matrix.Translation((-cx,-cy,-z)))
import os
u=os.environ.get('UNIT')
if u: o.data.transform(mathutils.Matrix.Scale(1/(max(o.dimensions) if u=='max' else max(v.co.z for v in o.data.vertices)),4))
print('OUT',len(o.data.polygons))
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB')
