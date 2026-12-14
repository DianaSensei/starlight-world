import bpy,bmesh,sys,math,mathutils
# flame.py -- in.glb out.glb : swap the studio candle's grey flame for a lit one
src,out=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
o=[o for o in bpy.data.objects if o.type=='MESH'][0]
me=o.data; H=max((o.matrix_world@v.co).z for v in me.vertices); M=o.matrix_world
bm=bmesh.new(); bm.from_mesh(me)
gone=[v for v in bm.verts if (M@v.co).z>H*0.735]
c=sum((M@v.co for v in gone),mathutils.Vector())/len(gone)
bmesh.ops.delete(bm,geom=gone,context='VERTS')
bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary],sides=0)
bm.to_mesh(me); bm.free()
def mat(name,color,glow):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    rgb=[((int(color[i:i+2],16)/255)**2.2) for i in (0,2,4)]+[1]
    b.inputs['Base Color'].default_value=rgb; b.inputs['Emission Color'].default_value=rgb; b.inputs['Emission Strength'].default_value=glow; b.inputs['Roughness'].default_value=1
    return m
# one teardrop with a small lean at the tip: yellow at the root, orange, red at the tip
prof=[(0,.75,0),(.12,1,0),(.28,1.02,0),(.45,.82,.05),(.62,.58,.12),(.78,.34,.25),(.9,.17,.38),(1,.02,.5)]
seg=12; r=H*0.085; z0=H*0.725; h=H*0.30
bm=bmesh.new()
rings=[[bm.verts.new((c.x+r*(w*math.cos(2*math.pi*k/seg)+lean),c.y+r*w*math.sin(2*math.pi*k/seg),z0+h*t)) for k in range(seg)] for t,w,lean in prof]
for i,(a,b) in enumerate(zip(rings,rings[1:])):
    for k in range(seg): bm.faces.new((a[k],a[(k+1)%seg],b[(k+1)%seg],b[k])).material_index=0 if i<2 else 1 if i<5 else 2
bm.faces.new(rings[0][::-1])
m=bpy.data.meshes.new('flame'); bm.to_mesh(m); bm.free()
for args in (('y','ffd84a',1.0),('o','ff8c1a',0.9),('red','f0521a',0.8)): m.materials.append(mat(*args))
bpy.context.collection.objects.link(bpy.data.objects.new('flame',m))
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB')
