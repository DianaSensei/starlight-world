import bpy,bmesh,sys
# base.py -- in.glb out.glb fraction : slice off the underside of a heap so it sits on the ground
src,out,f=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
o=[o for o in bpy.data.objects if o.type=='MESH'][0]; o.data.transform(o.matrix_world); o.matrix_world.identity()
H=max(v.co.z for v in o.data.vertices); z=H*float(f)
bm=bmesh.new(); bm.from_mesh(o.data)
bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5)
bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=(0,0,z),plane_no=(0,0,1),clear_inner=True)
bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary],sides=0)
bmesh.ops.translate(bm,verts=bm.verts,vec=(0,0,-z))
bm.to_mesh(o.data); bm.free()
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB')
