import bpy,bmesh,sys,math,mathutils
# flame.py -- in.glb out.glb : swap the studio candle's grey flame for a lit one
src,out=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
o=[o for o in bpy.data.objects if o.type=='MESH'][0]
me=o.data; H=max((o.matrix_world@v.co).z for v in me.vertices); M=o.matrix_world
bm=bmesh.new(); bm.from_mesh(me)
gone=[v for v in bm.verts if (M@v.co).z>H*0.81]
c=sum((M@v.co for v in gone),mathutils.Vector())/len(gone)
bmesh.ops.delete(bm,geom=gone,context='VERTS')
bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary],sides=0)
bm.to_mesh(me); bm.free()
def part(name,prof,color,glow,z0,h,r):
    bm=bmesh.new(); seg=10
    rings=[[bm.verts.new((c.x+r*w*math.cos(2*math.pi*k/seg),c.y+r*w*math.sin(2*math.pi*k/seg),z0+h*t)) for k in range(seg)] for t,w in prof]
    for a,b in zip(rings,rings[1:]):
        for k in range(seg): bm.faces.new((a[k],a[(k+1)%seg],b[(k+1)%seg],b[k]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    m=bpy.data.meshes.new(name); bm.to_mesh(m); bm.free()
    mat=bpy.data.materials.new(name); mat.use_nodes=True; b=mat.node_tree.nodes['Principled BSDF']
    rgb=[((int(color[i:i+2],16)/255)**2.2) for i in (0,2,4)]+[1]
    b.inputs['Base Color'].default_value=rgb; b.inputs['Emission Color'].default_value=rgb; b.inputs['Emission Strength'].default_value=glow; b.inputs['Roughness'].default_value=1
    m.materials.append(mat); bpy.context.collection.objects.link(bpy.data.objects.new(name,m))
prof=[(0,0.35),(0.15,0.85),(0.35,1),(0.6,0.7),(0.8,0.38),(1,0.04)]
part('wick',[(0,1),(1,0.7)],'2a1a10',0,H*0.74,H*0.08,H*0.012)
part('flame',prof,'ff9a22',0.9,H*0.80,H*0.23,H*0.065)
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB')
